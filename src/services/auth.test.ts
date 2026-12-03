import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement as h } from 'react';
import type { Mock } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useApp } from '../app/store';
import Account from '../features/account/Account';
import SignIn from '../features/account/SignIn';
import { defaults, resetData } from './storage';
import {
  AuthError,
  authFetch,
  fetchProviders,
  getRememberedLogin,
  googleTokenEmail,
  login,
  loginWithGoogle,
  logout,
  register,
  restoreSession,
  useAuth,
} from './auth';

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const tokens = (accessToken = 'access-1', expiresIn = 3600) => ({
  tokenType: 'Bearer',
  accessToken,
  refreshToken: `refresh-${accessToken}`,
  expiresIn,
});
const kind = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (e: unknown) => (e instanceof AuthError ? e.kind : 'other'),
  );

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn>;
// The sign-in page asks which providers exist as it opens; that call gets its own mock so it never takes a reply
// a test queued for /api/login or /api/register.
let providersMock: Mock<FetchFn>;
beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  logout();
  await resetData();
  useApp.setState({ settings: { ...defaults, language: 'vi' }, ready: true, error: '' });
  fetchMock = vi.fn();
  providersMock = vi.fn<FetchFn>(() => Promise.resolve(json(200, { google: null })));
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    String(input) === '/api/auth/providers'
      ? providersMock(input, init)
      : (fetchMock as unknown as FetchFn)(input, init),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('auth service', () => {
  it('stores the session outside Dexie and sends the bearer token', async () => {
    fetchMock.mockResolvedValueOnce(json(200, tokens())).mockResolvedValueOnce(json(200, {}));
    await login(' learner@example.test ', 'Learn#2026');
    expect(useAuth.getState().email).toBe('learner@example.test');
    expect(localStorage.getItem('englishup.session')).toContain('access-1');
    await authFetch('/api/manage/info');
    const headers = fetchMock.mock.calls[1][1].headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer access-1');
  });

  it('maps login and registration failures', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { detail: 'Failed' }));
    expect(await kind(login('a@example.test', 'x'))).toBe('invalid');
    fetchMock.mockResolvedValueOnce(json(401, { detail: 'LockedOut' }));
    expect(await kind(login('a@example.test', 'x'))).toBe('locked');
    fetchMock.mockResolvedValueOnce(json(400, { errors: { DuplicateUserName: ['taken'] } }));
    expect(await kind(register('a@example.test', 'Learn#2026'))).toBe('exists');
    fetchMock.mockResolvedValueOnce(json(400, { errors: { PasswordRequiresUpper: ['x'] } }));
    expect(await kind(register('a@example.test', 'learn#2026'))).toBe('password');
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    expect(await kind(login('a@example.test', 'x'))).toBe('network');
    expect(useAuth.getState().email).toBeNull();
  });

  it('registers and signs in with the same credentials', async () => {
    fetchMock.mockResolvedValueOnce(json(200)).mockResolvedValueOnce(json(200, tokens()));
    await register('new@example.test', 'Learn#2026');
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual(['/api/register', '/api/login']);
    expect(useAuth.getState().email).toBe('new@example.test');
  });

  it('refreshes an expiring token before calling the API', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, tokens('old', 10)))
      .mockResolvedValueOnce(json(200, tokens('new')))
      .mockResolvedValueOnce(json(200, {}));
    await login('a@example.test', 'Learn#2026');
    await authFetch('/api/manage/info');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/refresh');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ refreshToken: 'refresh-old' });
    expect((fetchMock.mock.calls[2][1].headers as Headers).get('Authorization')).toBe('Bearer new');
  });

  it('signs out when the server rejects the session, but keeps it while offline', async () => {
    fetchMock.mockResolvedValueOnce(json(200, tokens()));
    await login('a@example.test', 'Learn#2026');
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await restoreSession();
    expect(useAuth.getState().email).toBe('a@example.test');
    fetchMock.mockResolvedValueOnce(json(401));
    await restoreSession();
    expect(useAuth.getState().email).toBeNull();
    expect(localStorage.getItem('englishup.session')).toBeNull();
  });

  it('persists remembered sessions in localStorage and unremembered ones in sessionStorage', async () => {
    fetchMock.mockResolvedValueOnce(json(200, tokens('sess-1')));
    await login('guestish@example.test', 'Learn#2026', false);
    expect(sessionStorage.getItem('englishup.session')).toContain('sess-1');
    expect(localStorage.getItem('englishup.session')).toBeNull();
    expect(getRememberedLogin()).toEqual({ remember: false, email: '' });

    fetchMock.mockResolvedValueOnce(json(200, tokens('local-2')));
    await login('remembered@example.test', 'Learn#2026', true);
    expect(localStorage.getItem('englishup.session')).toContain('local-2');
    expect(sessionStorage.getItem('englishup.session')).toBeNull();
    expect(getRememberedLogin()).toEqual({ remember: true, email: 'remembered@example.test' });
  });
});

// The sign-in entrance and the account page it returns to.
const showAt = (path: string) =>
  render(
    h(
      MemoryRouter,
      { initialEntries: [path] },
      h(
        Routes,
        null,
        h(Route, { path: '/login', element: h(SignIn) }),
        h(Route, { path: '/account', element: h(Account) }),
      ),
    ),
  );

describe('account page', () => {
  it('signs in, shows the account and signs out', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(json(401, { detail: 'Failed' }));
    showAt('/account');
    await user.type(screen.getByLabelText('Email'), 'learner@example.test');
    await user.type(screen.getByLabelText('Mật khẩu'), 'Wrong#2026');
    // [0] is the mode tab; [1] submits the form.
    await user.click(screen.getAllByRole('button', { name: 'Đăng nhập' })[1]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Email hoặc mật khẩu không đúng.');

    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/login') return Promise.resolve(json(200, tokens()));
      if (url === '/api/sync')
        return Promise.resolve(
          json(200, {
            serverTime: 100,
            attempts: [],
            records: [
              {
                store: 'settings',
                id: 'main',
                version: 10,
                data: {
                  ...defaults,
                  accountEmail: 'learner@example.test',
                  onboarding: {
                    purpose: 'work',
                    selfLevel: 'intermediate',
                    dailyMinutes: 60,
                    completedAt: 1,
                    version: 2,
                  },
                  placement: { level: 'B1', score: 60, at: 1 },
                  updated: 10,
                },
              },
            ],
          }),
        );
      if (url === '/api/points')
        return Promise.resolve(json(200, { total: 0, streak: 0, badges: [] }));
      if (url === '/api/me')
        return Promise.resolve(json(200, { email: 'learner@example.test', isAdmin: false }));
      return Promise.resolve(json(200, {}));
    });
    await user.click(screen.getAllByRole('button', { name: 'Đăng nhập' })[1]);
    expect(await screen.findByText('learner@example.test')).toBeInTheDocument();
    // Signing out sends anything unsynced first, then clears the device and shows the sign-in form again.
    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    await waitFor(() => expect(useAuth.getState().email).toBeNull());
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/sync', expect.anything());
  });

  it('explains a rejected password when creating an account', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(json(400, { errors: { PasswordRequiresDigit: ['x'] } }));
    showAt('/login');
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản', pressed: false }));
    await user.type(screen.getByLabelText('Email'), 'learner@example.test');
    await user.type(screen.getByLabelText('Mật khẩu'), 'NoDigits#Here');
    await user.click(screen.getAllByRole('button', { name: 'Tạo tài khoản' })[1]);
    expect(await screen.findByRole('alert')).toHaveTextContent('chưa đủ các điều kiện');
    expect(useAuth.getState().email).toBeNull();
  });
});

// A Google ID token as the page receives it; only its payload matters here (the server verifies the signature).
const googleToken = (payload: object) =>
  `header.${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')}.signature`;

test('the Google button appears only when the server has a client id', async () => {
  providersMock.mockResolvedValueOnce(
    json(200, { google: { clientId: 'abc.apps.googleusercontent.com' } }),
  );
  expect(await fetchProviders()).toEqual({ googleClientId: 'abc.apps.googleusercontent.com' });
  providersMock.mockResolvedValueOnce(json(200, { google: null }));
  expect(await fetchProviders()).toEqual({ googleClientId: null });
  providersMock.mockRejectedValueOnce(new TypeError('offline'));
  expect(await fetchProviders()).toEqual({ googleClientId: null });
});

test('signing in with Google stores the session under the token email; refusals map to clear errors', async () => {
  const credential = googleToken({ email: 'lan.nguyễn@example.test', sub: '42' });
  expect(googleTokenEmail(credential)).toBe('lan.nguyễn@example.test');
  expect(googleTokenEmail('not-a-token')).toBe('');

  fetchMock.mockResolvedValueOnce(json(200, tokens('g-1')));
  await loginWithGoogle(credential);
  expect(fetchMock).toHaveBeenLastCalledWith(
    '/api/auth/google',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ credential }) }),
  );
  expect(useAuth.getState().email).toBe('lan.nguyễn@example.test');

  fetchMock.mockResolvedValueOnce(json(403, { detail: 'LockedOut' }));
  expect(await kind(loginWithGoogle(credential))).toBe('locked');
  fetchMock.mockResolvedValueOnce(json(401, { title: 'Unauthorized' }));
  expect(await kind(loginWithGoogle(credential))).toBe('invalid');
  fetchMock.mockResolvedValueOnce(json(404));
  expect(await kind(loginWithGoogle(credential))).toBe('network');
});
