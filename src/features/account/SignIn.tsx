import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useBi } from '../../i18n';
import { Notice } from '../../components/shared';
import SkillIcon from '../../components/SkillIcon';
import { TutorAvatar } from '../assistant/Chat';
import { useApp } from '../../app/store';
import { hasCompletedMandatoryOnboarding } from '../../app/gate';
import {
  AuthError,
  fetchProviders,
  getRememberedLogin,
  login,
  loginWithGoogle,
  register,
  useAuth,
  type AuthErrorKind,
} from '../../services/auth';
import { ensureGmailLearnerReady, prepareAccountSettings } from '../../services/storage';
import { syncNow } from '../../services/sync';
import { refreshAdmin, useAdmin } from '../../services/admin';
import '../../styles/signin-google.css';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdConfiguration {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  ux_mode?: 'popup' | 'redirect';
  auto_select?: boolean;
  context?: 'signin' | 'signup' | 'use';
}

interface GoogleButtonConfiguration {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number;
  locale?: string;
}

interface GoogleAccountsId {
  initialize: (config: GoogleIdConfiguration) => void;
  renderButton: (parent: HTMLElement, options: GoogleButtonConfiguration) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

function measureGoogleButtonWidth(container: HTMLElement): number {
  const measured = Math.floor(container.getBoundingClientRect().width || container.clientWidth);
  return measured > 0 ? Math.min(400, measured) : 400;
}

/** Only same-site paths, so a crafted link cannot send a learner to another site after signing in. */
export function safeNext(raw: string | null) {
  return raw?.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/login') ? raw : '/';
}

/** The server's Identity rules (ASP.NET defaults plus 8 characters), shown live while creating an account. */
export const passwordRules = [
  { test: (p: string) => p.length >= 8, vi: 'Ít nhất 8 ký tự', en: 'At least 8 characters' },
  { test: (p: string) => /[a-z]/.test(p), vi: 'Một chữ thường', en: 'A lower-case letter' },
  { test: (p: string) => /[A-Z]/.test(p), vi: 'Một chữ hoa', en: 'An upper-case letter' },
  { test: (p: string) => /\d/.test(p), vi: 'Một chữ số', en: 'A digit' },
  { test: (p: string) => /[^a-zA-Z0-9]/.test(p), vi: 'Một ký tự đặc biệt', en: 'A symbol' },
];

/** A live checklist of the password rules; used when creating an account and changing a password. */
export function PasswordRules({ id, password }: { id: string; password: string }) {
  const bi = useBi();
  return (
    <ul className="signin-rules" id={id}>
      {passwordRules.map((rule) => {
        const met = rule.test(password);
        return (
          <li key={rule.en} className={met ? 'met' : undefined}>
            <span aria-hidden="true">{met && <SkillIcon skill="check" size={14} />}</span>
            {bi(rule.vi, rule.en)}
            <span className="sr-only">
              {met ? bi(': đạt', ': met') : bi(': chưa đạt', ': not met')}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The station entrance: a sign-blue plate saying what an account adds, beside the form.
 * Lives outside the app shell; practice never needs it.
 */
export default function SignIn() {
  const bi = useBi();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const email = useAuth((state) => state.email);
  const { settings, update } = useApp();
  const [remembered] = useState(() => getRememberedLogin());
  const [mode, setMode] = useState<'login' | 'register'>(
    params.get('mode') === 'register' ? 'register' : 'login',
  );
  const [form, setForm] = useState({ email: remembered.email, password: '' });
  const [remember, setRemember] = useState(remembered.remember);
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<{ source: 'email' | 'google'; kind: AuthErrorKind } | null>(
    null,
  );
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [gsiReady, setGsiReady] = useState(false);
  const [googleFailed, setGoogleFailed] = useState(false);
  const [gmailHint, setGmailHint] = useState(false);

  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const rememberRef = useRef(remember);
  const busyRef = useRef(busy);
  const lastWidthRef = useRef<number | null>(null);

  const creating = mode === 'register';
  const isDark = settings.theme === 'dark';
  const language = settings.language;
  const useGsiButton =
    typeof googleClientId === 'string' && googleClientId.length > 0 && !googleFailed && gsiReady;

  const { isAdmin, checkedFor } = useAdmin();
  const checked = !!email && checkedFor === email;
  useEffect(() => {
    if (email && !syncing && checkedFor !== email) void refreshAdmin();
  }, [email, syncing, checkedFor]);

  useEffect(() => {
    rememberRef.current = remember;
  }, [remember]);

  useEffect(() => {
    let cancelled = false;
    void fetchProviders().then(({ googleClientId: clientId }) => {
      if (!cancelled && clientId) setGoogleClientId(clientId);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!googleClientId || googleFailed) return;
    if (window.google?.accounts?.id) {
      setGsiReady(true);
      return;
    }

    let active = true;
    const markReady = () => {
      if (!active) return;
      if (window.google?.accounts?.id) setGsiReady(true);
      else setGoogleFailed(true);
    };
    const markError = () => {
      if (!active) return;
      setGoogleFailed(true);
    };

    const existing = document.head.querySelector<HTMLScriptElement>(
      `script[src="${GSI_SCRIPT_SRC}"]`,
    );
    if (existing) {
      if (existing.dataset.gsiStatus === 'error') {
        setGoogleFailed(true);
        return;
      }
      if (existing.dataset.gsiStatus === 'loaded') {
        markReady();
        return;
      }
      const prevOnLoad = existing.onload;
      const prevOnError = existing.onerror;
      existing.onload = (event) => {
        existing.dataset.gsiStatus = 'loaded';
        prevOnLoad?.call(existing, event);
        markReady();
      };
      existing.onerror = (...args) => {
        existing.dataset.gsiStatus = 'error';
        prevOnError?.apply(existing, args);
        markError();
      };
      return () => {
        active = false;
      };
    }

    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.gsiStatus = 'loaded';
      markReady();
    };
    script.onerror = () => {
      script.dataset.gsiStatus = 'error';
      markError();
    };
    document.head.appendChild(script);

    return () => {
      active = false;
    };
  }, [googleClientId, googleFailed]);

  const completeSignIn = useCallback(
    async (authenticate: () => Promise<void>, source: 'email' | 'google') => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setSyncing(true);
      setError(null);
      try {
        await authenticate();
        const signedInEmail = useAuth.getState().email;
        if (signedInEmail) await prepareAccountSettings(signedInEmail);
        await syncNow();
        if (
          signedInEmail &&
          (source === 'google' || signedInEmail.trim().toLowerCase().endsWith('@gmail.com'))
        ) {
          await ensureGmailLearnerReady(signedInEmail);
        }
        await useApp.getState().load();
        await refreshAdmin();
      } catch (e: unknown) {
        setError({ source, kind: e instanceof AuthError ? e.kind : 'network' });
      } finally {
        busyRef.current = false;
        setBusy(false);
        setSyncing(false);
      }
    },
    [],
  );

  const handleGoogleResponse = useCallback(
    ({ credential }: GoogleCredentialResponse) => {
      if (!credential) {
        setError({ source: 'google', kind: 'invalid' });
        return;
      }
      void completeSignIn(() => loginWithGoogle(credential, rememberRef.current), 'google');
    },
    [completeSignIn],
  );

  useEffect(() => {
    if (email || !googleClientId || googleFailed || !gsiReady) return;
    const container = googleButtonRef.current;
    const gsi = window.google?.accounts?.id;
    if (!container || !gsi) return;

    const width = measureGoogleButtonWidth(container);
    const buttonConfig: GoogleButtonConfiguration = {
      type: 'standard',
      theme: isDark ? 'filled_black' : 'outline',
      size: 'large',
      text: creating ? 'signup_with' : 'continue_with',
      shape: 'pill',
      logo_alignment: 'left',
      width,
      locale: language === 'vi' ? 'vi' : 'en',
    };

    gsi.initialize({
      client_id: googleClientId,
      callback: handleGoogleResponse,
      ux_mode: 'popup',
      auto_select: false,
      context: creating ? 'signup' : 'signin',
    });

    container.replaceChildren();
    gsi.renderButton(container, buttonConfig);
    lastWidthRef.current = width;

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const nextWidth = measureGoogleButtonWidth(container);
      if (nextWidth === lastWidthRef.current) return;
      lastWidthRef.current = nextWidth;
      container.replaceChildren();
      gsi.renderButton(container, { ...buttonConfig, width: nextWidth });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [
    email,
    googleClientId,
    googleFailed,
    gsiReady,
    creating,
    isDark,
    language,
    handleGoogleResponse,
  ]);

  // First-time accounts without completed mandatory onboarding land on /welcome first; onboarded accounts go straight to learning.
  if (email) {
    if (!checked || syncing) {
      return (
        <p role="status" className="signin-wait">
          {bi('Đang mở…', 'Opening…')}
        </p>
      );
    }
    const accountOnboarded = hasCompletedMandatoryOnboarding(settings, email);
    const target = isAdmin
      ? '/admin'
      : !accountOnboarded
        ? '/welcome'
        : next.startsWith('/admin')
          ? '/'
          : next;
    return <Navigate to={target} replace />;
  }

  const messages: Record<AuthErrorKind, string> = {
    invalid: bi(
      'Email hoặc mật khẩu không đúng. Kiểm tra lại, hoặc tạo tài khoản nếu bạn chưa có.',
      'Incorrect email or password. Check them, or create an account if you have none.',
    ),
    locked: bi(
      'Tài khoản tạm khoá do nhập sai nhiều lần. Hãy thử lại sau vài phút.',
      'Too many failed attempts. Try again in a few minutes.',
    ),
    exists: bi(
      'Email này đã có tài khoản. Hãy chuyển sang Đăng nhập.',
      'This email already has an account. Switch to Sign in.',
    ),
    password: bi(
      'Mật khẩu chưa đủ các điều kiện bên dưới.',
      'The password does not meet the rules below.',
    ),
    email: bi('Email không hợp lệ.', 'Enter a valid email address.'),
    network: bi(
      'Không kết nối được máy chủ EnglishUp. Bài học trên thiết bị này vẫn dùng được; hãy thử lại khi có mạng.',
      'Cannot reach the EnglishUp server. Lessons on this device still work; try again when you are online.',
    ),
  };
  const googleMessages: Partial<Record<AuthErrorKind, string>> = {
    locked: bi(
      'Tài khoản này đang bị khoá. Hãy liên hệ quản trị viên.',
      'This account is locked. Please contact the administrator.',
    ),
    invalid: bi(
      'Không đăng nhập được bằng Google. Hãy thử lại.',
      'Google sign-in did not work. Please try again.',
    ),
    network: messages.network,
  };
  const errorText = error
    ? error.source === 'google'
      ? (googleMessages[error.kind] ?? messages[error.kind])
      : messages[error.kind]
    : '';
  const stops = [
    {
      icon: 'sync' as const,
      text: bi('Đồng bộ tiến độ đa thiết bị', 'Sync progress across devices'),
    },
    {
      icon: 'achievements' as const,
      text: bi('Tích điểm, huy hiệu & bảng xếp hạng', 'Earn points, badges & leaderboard'),
    },
    {
      icon: 'assistant' as const,
      text: bi('Mở đủ 6 kỹ năng & hỏi AI Tom', 'Unlock all 6 skills & ask AI Tom'),
    },
  ];

  return (
    <div className="signin">
      <div className="signin-shell">
        <section className="signin-sign" aria-labelledby="signin-title">
          <div className="signin-cover-fx" aria-hidden="true">
            <span className="signin-cover-glow g1" />
            <span className="signin-cover-glow g2" />
            <span className="signin-cover-grid" />
            <svg className="signin-cover-arc" viewBox="0 0 420 120" preserveAspectRatio="none">
              <path
                className="signin-arc-path"
                d="M12 96 C 110 20, 240 110, 408 26"
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="2.5"
                strokeDasharray="8 7"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <Link className="signin-brand" to="/welcome">
            <span className="brand-mark" aria-hidden="true">
              e<span>↗</span>
            </span>
            EnglishUp
          </Link>

          <div className="signin-sign-inner">
            <h1 id="signin-title">
              {bi('Mang tiến độ học theo bạn', 'Take your progress with you')}
            </h1>

            {/* Compact interactive Tutor Tom greeting */}
            <div className="signin-mascot-card">
              <div className="signin-mascot-avatar">
                <TutorAvatar size={52} busy={creating} interactive />
              </div>
              <strong>
                {creating
                  ? bi(
                      'Tom sẽ tạo lộ trình riêng cho bạn!',
                      'Tom will tailor your personal roadmap!',
                    )
                  : bi('Trợ giảng Tom sẵn sàng đồng hành', 'Tutor Tom is ready to help')}
              </strong>
            </div>

            <ol className="signin-stops">
              {stops.map((stop) => (
                <li key={stop.icon}>
                  <span className="signin-stop-tile" aria-hidden="true">
                    <SkillIcon skill={stop.icon} />
                  </span>
                  <span>{stop.text}</span>
                </li>
              ))}
            </ol>
          </div>

          <span className="signin-corner-spacer" aria-hidden="true" />
        </section>

        <section className="signin-panel">
          <div className="signin-panel-top">
            <div className="signin-quick-controls">
              <button
                type="button"
                className="topbar-chip"
                aria-label={bi('Chuyển ngôn ngữ giao diện', 'Switch interface language')}
                onClick={() => void update({ language: settings.language === 'vi' ? 'en' : 'vi' })}
              >
                <SkillIcon skill="globe" size={14} />
                {settings.language.toUpperCase()}
              </button>
              <button
                type="button"
                className="topbar-icon"
                aria-label={
                  settings.theme === 'dark'
                    ? bi('Chuyển sang giao diện sáng', 'Switch to light theme')
                    : bi('Chuyển sang giao diện tối', 'Switch to dark theme')
                }
                onClick={() => void update({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              >
                <SkillIcon skill={settings.theme === 'dark' ? 'sun' : 'moon'} size={16} />
              </button>
            </div>
          </div>

          <div className="signin-panel-inner">
            <div className="tabs" aria-label={bi('Chọn cách vào', 'Choose how to continue')}>
              {(['login', 'register'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => {
                    setMode(value);
                    setError(null);
                  }}
                >
                  {value === 'login'
                    ? bi('Đăng nhập', 'Sign in')
                    : bi('Tạo tài khoản', 'Create account')}
                </button>
              ))}
            </div>

            <h2 className="signin-heading">
              {creating
                ? bi('Bắt đầu lưu tiến độ', 'Start saving your progress')
                : bi('Chào mừng bạn quay lại', 'Welcome back')}
            </h2>

            <form
              className="signin-form"
              onSubmit={(event) => {
                event.preventDefault();
                const cleanEmail = form.email.trim();
                void completeSignIn(
                  () => (creating ? register : login)(cleanEmail, form.password, remember),
                  'email',
                );
              }}
            >
              <label>
                Email
                <input
                  ref={emailInputRef}
                  type="email"
                  name="email"
                  required
                  placeholder="tenban@gmail.com"
                  autoComplete="email"
                  autoFocus
                  value={form.email}
                  onChange={(e) => {
                    setGmailHint(false);
                    setForm({ ...form, email: e.target.value });
                  }}
                />
              </label>
              <label htmlFor="signin-password">{bi('Mật khẩu', 'Password')}</label>
              <div className="signin-password">
                <input
                  ref={passwordInputRef}
                  id="signin-password"
                  name="password"
                  type={reveal ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  minLength={creating ? 8 : undefined}
                  autoComplete={creating ? 'new-password' : 'current-password'}
                  aria-describedby={creating ? 'password-rules' : undefined}
                  value={form.password}
                  onChange={(e) => {
                    setGmailHint(false);
                    setForm({ ...form, password: e.target.value });
                  }}
                />
                <button
                  type="button"
                  aria-pressed={reveal}
                  aria-label={bi('Hiện mật khẩu', 'Show password')}
                  onClick={() => setReveal((shown) => !shown)}
                >
                  <SkillIcon skill={reveal ? 'eyeOff' : 'eye'} />
                </button>
              </div>
              {creating && <PasswordRules id="password-rules" password={form.password} />}
              <label className="signin-remember">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => {
                    rememberRef.current = e.target.checked;
                    setRemember(e.target.checked);
                  }}
                />
                <span>{bi('Ghi nhớ mật khẩu', 'Remember password')}</span>
              </label>
              {error?.source === 'email' && <Notice error>{errorText}</Notice>}
              <button className="primary" disabled={busy}>
                {busy
                  ? bi('Đang gửi…', 'Sending…')
                  : creating
                    ? bi('Tạo tài khoản', 'Create account')
                    : bi('Đăng nhập', 'Sign in')}
              </button>
            </form>

            <div className="signin-google" data-busy={busy ? 'true' : undefined}>
              <div className="signin-divider">
                <span>{bi('hoặc', 'or')}</span>
              </div>
              <div
                ref={googleButtonRef}
                className="signin-google-btn"
                aria-busy={busy || undefined}
                hidden={!useGsiButton}
              />
              {!useGsiButton && (
                <button
                  type="button"
                  className="signin-gmail-fallback"
                  disabled={busy}
                  onClick={() => {
                    const cleanEmail = form.email.trim().toLowerCase();
                    if (cleanEmail.endsWith('@gmail.com') && form.password) {
                      setGmailHint(false);
                      void completeSignIn(async () => {
                        if (creating) {
                          await register(cleanEmail, form.password, remember);
                          return;
                        }
                        try {
                          await login(cleanEmail, form.password, remember);
                        } catch (err) {
                          if (
                            err instanceof AuthError &&
                            err.kind === 'invalid' &&
                            passwordRules.every((r) => r.test(form.password))
                          ) {
                            await register(cleanEmail, form.password, remember);
                            return;
                          }
                          throw err;
                        }
                      }, 'email');
                      return;
                    }
                    setGmailHint(true);
                    if (!cleanEmail.endsWith('@gmail.com')) {
                      emailInputRef.current?.focus();
                    } else {
                      passwordInputRef.current?.focus();
                    }
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>
                    {creating
                      ? bi('Đăng ký bằng tài khoản Gmail', 'Sign up with Gmail')
                      : bi('Tiếp tục với tài khoản Gmail', 'Continue with Gmail')}
                  </span>
                </button>
              )}
              {gmailHint && (
                <Notice>
                  {bi(
                    'Nhập địa chỉ @gmail.com và mật khẩu ở trên rồi bấm lại nút này để đăng nhập hoặc đăng ký tài khoản Học viên.',
                    'Enter your @gmail.com address and password above, then click this button to sign in or register as a learner.',
                  )}
                </Notice>
              )}
              {error?.source === 'google' && <Notice error>{errorText}</Notice>}
            </div>

            <div className="signin-panel-foot">
              <Link className="signin-back" to="/welcome">
                {bi('Học tiếp không cần tài khoản', 'Keep practising without an account')}
                <SkillIcon skill="arrow" size={18} />
              </Link>
            </div>
          </div>

          <span className="signin-corner-spacer" aria-hidden="true" />
        </section>
      </div>
    </div>
  );
}
