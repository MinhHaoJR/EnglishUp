import { z } from 'zod';
import { create } from 'zustand';
import { markNewAccount } from './storage';

/** Tokens live outside Dexie (localStorage when remembered, sessionStorage otherwise), never in backups. */
const STORAGE_KEY = 'englishup.session';
const REMEMBER_KEY = 'englishup.remember';
const REMEMBER_EMAIL_KEY = 'englishup.rememberEmail';
const sessionSchema = z.object({
  email: z.string().email(),
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number(),
});
type Session = z.infer<typeof sessionSchema>;
const tokensSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresIn: z.number().positive(),
});

export type AuthErrorKind = 'invalid' | 'locked' | 'exists' | 'password' | 'email' | 'network';
export class AuthError extends Error {
  constructor(readonly kind: AuthErrorKind) {
    super(kind);
  }
}

export const useAuth = create<{ email: string | null }>(() => ({ email: null }));

export function getRememberedLogin(): { email: string; remember: boolean } {
  try {
    const remember = localStorage.getItem(REMEMBER_KEY) !== '0';
    const email = remember ? (localStorage.getItem(REMEMBER_EMAIL_KEY) ?? '') : '';
    return { email, remember };
  } catch {
    return { email: '', remember: true };
  }
}

function readSession(): Session | null {
  for (const store of [localStorage, sessionStorage]) {
    try {
      const parsed = sessionSchema.safeParse(JSON.parse(store.getItem(STORAGE_KEY) ?? 'null'));
      if (parsed.success) return parsed.data;
    } catch {
      /* Try next storage or return null. */
    }
  }
  return null;
}

function writeSession(session: Session | null, remember?: boolean) {
  try {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    if (session) {
      const persist = remember ?? localStorage.getItem(REMEMBER_KEY) !== '0';
      (persist ? localStorage : sessionStorage).setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    /* Storage blocked: the session still works until reload. */
  }
  useAuth.setState({ email: session?.email ?? null });
}

async function post(path: string, body: unknown) {
  try {
    return await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AuthError('network');
  }
}
async function storeTokens(email: string, response: Response, remember?: boolean) {
  const tokens = tokensSchema.parse(await response.json());
  writeSession(
    {
      email,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: Date.now() + tokens.expiresIn * 1000,
    },
    remember,
  );
}

export async function login(email: string, password: string, remember = true) {
  const trimmed = email.trim();
  const response = await post('/api/login', { email: trimmed, password });
  if (response.status === 401) {
    const problem = (await response.json().catch(() => ({}))) as { detail?: string };
    throw new AuthError(problem.detail === 'LockedOut' ? 'locked' : 'invalid');
  }
  if (!response.ok) throw new AuthError('network');
  try {
    localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
    if (remember) localStorage.setItem(REMEMBER_EMAIL_KEY, trimmed);
    else localStorage.removeItem(REMEMBER_EMAIL_KEY);
  } catch {
    /* Storage optional. */
  }
  await storeTokens(trimmed, response, remember);
}

export async function register(email: string, password: string, remember = true) {
  const trimmed = email.trim();
  const response = await post('/api/register', { email: trimmed, password });
  if (response.status === 400) {
    const { errors = {} } = (await response.json().catch(() => ({}))) as {
      errors?: Record<string, string[]>;
    };
    const codes = Object.keys(errors);
    throw new AuthError(
      codes.some((code) => code.startsWith('Duplicate'))
        ? 'exists'
        : codes.some((code) => code.startsWith('Password'))
          ? 'password'
          : 'email',
    );
  }
  if (!response.ok) throw new AuthError('network');
  // The guest who created this account keeps what they learnt on this device.
  markNewAccount(trimmed);
  await login(trimmed, password, remember);
}

/** The sign-in providers the server has set up; Google's client id is public, so the page can show its button. */
const providersSchema = z.object({
  google: z.object({ clientId: z.string().min(1) }).nullable(),
});
export async function fetchProviders(): Promise<{ googleClientId: string | null }> {
  try {
    const response = await fetch('/api/auth/providers');
    if (!response.ok) return { googleClientId: null };
    const providers = providersSchema.parse(await response.json());
    return { googleClientId: providers.google?.clientId ?? null };
  } catch {
    return { googleClientId: null };
  }
}

/** The email inside a Google ID token, read only to label the session; the server verifies the token itself. */
export function googleTokenEmail(credential: string): string {
  try {
    const part = credential.split('.')[1] ?? '';
    const json = atob(
      part
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .padEnd(Math.ceil(part.length / 4) * 4, '='),
    );
    const bytes = Uint8Array.from(json, (c) => c.charCodeAt(0));
    const email = (JSON.parse(new TextDecoder().decode(bytes)) as { email?: unknown }).email;
    return typeof email === 'string' ? email : '';
  } catch {
    return '';
  }
}

/**
 * Signs in (or signs up) with the ID token Google Identity Services hands the page. The server checks the token,
 * links or creates the account and answers like /api/login. A locked account is refused with "LockedOut".
 */
export async function loginWithGoogle(credential: string, remember = true) {
  const response = await post('/api/auth/google', { credential });
  if (response.status === 401 || response.status === 403) {
    const problem = (await response.json().catch(() => ({}))) as { detail?: string };
    throw new AuthError(problem.detail === 'LockedOut' ? 'locked' : 'invalid');
  }
  if (!response.ok) throw new AuthError('network');
  const email = googleTokenEmail(credential);
  if (!email) throw new AuthError('invalid');
  // The server says when this sign-in created the account, so the guest's progress moves into it.
  if (response.headers.get('X-Account-Created') === 'true') markNewAccount(email);
  try {
    localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
    if (remember) localStorage.setItem(REMEMBER_EMAIL_KEY, email);
    else localStorage.removeItem(REMEMBER_EMAIL_KEY);
  } catch {
    /* Storage optional. */
  }
  await storeTokens(email, response, remember);
}

/** Changes the password through Identity's manage endpoint; the current one is required. */
export async function changePassword(oldPassword: string, newPassword: string) {
  const response = await authFetch('/api/manage/info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPassword, newPassword }),
  });
  if (response.status === 400) {
    const { errors = {} } = (await response.json().catch(() => ({}))) as {
      errors?: Record<string, string[]>;
    };
    throw new AuthError('PasswordMismatch' in errors ? 'invalid' : 'password');
  }
  if (!response.ok) throw new AuthError('network');
}

export function logout() {
  // shortcut: bearer tokens expire on their own (1 h, refresh 14 days); add server revocation if accounts are shared devices.
  writeSession(null);
}

async function refresh(session: Session) {
  const persist = localStorage.getItem(STORAGE_KEY) !== null;
  const response = await post('/api/refresh', { refreshToken: session.refreshToken });
  if (!response.ok) {
    logout();
    return null;
  }
  await storeTokens(session.email, response, persist);
  return readSession();
}

/** Calls the API as the signed-in learner, refreshing an expiring token first. */
export async function authFetch(path: string, init: RequestInit = {}) {
  let session = readSession();
  if (!session) throw new AuthError('invalid');
  if (session.expiresAt - 30_000 < Date.now()) session = await refresh(session);
  if (!session) throw new AuthError('invalid');
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${session.accessToken}`);
  let response: Response;
  try {
    response = await fetch(path, { ...init, headers });
  } catch {
    throw new AuthError('network');
  }
  if (response.status === 401) {
    logout();
    throw new AuthError('invalid');
  }
  return response;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail?: string,
  ) {
    super(`HTTP ${status}`);
  }
}

/** Extracts an optional ProblemDetails `detail` string without throwing on non-JSON responses. */
export async function readApiError(response: Response): Promise<ApiError> {
  let detail: string | undefined;
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body?.detail === 'string' && body.detail.trim()) detail = body.detail.trim();
  } catch {
    /* Non-JSON error body. */
  }
  return new ApiError(response.status, detail);
}

/** Calls the API and validates the JSON reply; rejects with ApiError on HTTP errors. */
export async function fetchJson<T>(schema: z.ZodType<T>, path: string, init?: RequestInit) {
  const response = await authFetch(path, init);
  if (!response.ok) throw await readApiError(response);
  return schema.parse(await response.json());
}

/** Restores the saved session; an offline server keeps it, a rejected token clears it. */
export async function restoreSession() {
  const session = readSession();
  useAuth.setState({ email: session?.email ?? null });
  if (!session) return;
  try {
    await authFetch('/api/manage/info');
  } catch {
    /* authFetch already signed out when the server rejected the session. */
  }
}
