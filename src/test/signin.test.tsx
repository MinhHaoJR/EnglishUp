import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SignIn, { safeNext } from '../features/account/SignIn';
import Account from '../features/account/Account';
import { useAuth } from '../services/auth';
import { useAdmin } from '../services/admin';
import { useApp } from '../app/store';
import { db, defaults, resetData } from '../services/storage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const googleToken = (payload: object) =>
  `header.${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')}.signature`;

const onboardedSettings = (email: string) => ({
  ...defaults,
  accountEmail: email,
  onboarding: {
    purpose: 'work' as const,
    selfLevel: 'intermediate' as const,
    dailyMinutes: 60,
    completedAt: 1,
    version: 2,
  },
  placement: { level: 'B1' as const, score: 60, at: 1 },
  roadmap: { id: 'rm-b1-b2', done: {} },
  updated: 10,
});

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(async () => {
  await resetData();
  useApp.setState({ settings: { ...defaults, language: 'vi' }, ready: true, error: '' });
  fetchMock = vi.fn(() => Promise.resolve(json({}, 500)));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete window.google;
  document.head
    .querySelectorAll('script[src="https://accounts.google.com/gsi/client"]')
    .forEach((el) => el.remove());
  localStorage.clear();
  sessionStorage.clear();
  useAuth.setState({ email: null });
  useAdmin.setState({ isAdmin: false, checkedFor: null });
});

const show = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<SignIn />} />
        <Route path="/account" element={<Account />} />
        <Route path="/welcome" element={<p>Landing page</p>} />
        <Route path="/game" element={<p>Game page</p>} />
        <Route path="/admin" element={<p>Admin page</p>} />
        <Route path="/" element={<p>Home page</p>} />
      </Routes>
    </MemoryRouter>,
  );
const submit = () => screen.getAllByRole('button', { name: /^(Đăng nhập|Tạo tài khoản)$/ }).at(-1)!;

test('only same-site paths are followed after signing in', () => {
  expect(safeNext('/game')).toBe('/game');
  expect(safeNext(null)).toBe('/');
  expect(safeNext('//evil.example')).toBe('/');
  expect(safeNext('https://evil.example')).toBe('/');
  expect(safeNext('/login?next=/game')).toBe('/');
});

test('signing in an onboarded account returns the learner to the page that sent them', async () => {
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/login')
      return Promise.resolve(json({ accessToken: 'a', refreshToken: 'r', expiresIn: 3600 }));
    if (path === '/api/sync')
      return Promise.resolve(
        json({
          serverTime: 100,
          attempts: [],
          records: [
            {
              store: 'settings',
              id: 'main',
              version: 10,
              data: onboardedSettings('learner@example.test'),
            },
          ],
        }),
      );
    if (path === '/api/points') return Promise.resolve(json({ total: 0, streak: 0, badges: [] }));
    if (path === '/api/me')
      return Promise.resolve(json({ email: 'learner@example.test', isAdmin: false }));
    return Promise.resolve(json({}, 500));
  });
  show('/login?next=/game');
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), ' learner@example.test ');
  await userEvent.type(screen.getByLabelText('Mật khẩu'), 'Learn#2026');
  await userEvent.click(submit());
  expect(await screen.findByText('Game page')).toBeInTheDocument();
  expect(useAuth.getState().email).toBe('learner@example.test');
});

/** A guest who already took the level test and practised once on this device. */
async function guestWithLevelTest() {
  const guestSettings = {
    ...onboardedSettings(''),
    accountEmail: undefined,
    placement: { level: 'A2' as const, score: 40, at: 1 },
    roadmap: { id: 'rm-a2-b1', done: {} },
    updated: 5,
  };
  await db.settings.put(guestSettings);
  await db.attempts.add({
    id: 'guest-practice',
    skill: 'reading',
    score: 80,
    duration: 60,
    timestamp: 1000,
    label: 'Passage 1',
  });
  useApp.setState({ settings: guestSettings, ready: true });
}

const newAccountServer = (email: string) => (path: string) => {
  if (path === '/api/register') return Promise.resolve(json({}, 200));
  if (path === '/api/login')
    return Promise.resolve(json({ accessToken: 'a', refreshToken: 'r', expiresIn: 3600 }));
  if (path === '/api/sync')
    return Promise.resolve(json({ serverTime: 100, attempts: [], records: [] }));
  if (path === '/api/points') return Promise.resolve(json({ total: 0, streak: 0, badges: [] }));
  if (path === '/api/me') return Promise.resolve(json({ email, isAdmin: false }));
  return Promise.resolve(json({}, 500));
};

const sentToSync = () => {
  const call = fetchMock.mock.calls.find(([path]) => path === '/api/sync') as
    [string, RequestInit] | undefined;
  return JSON.parse(String(call?.[1].body)) as {
    attempts: { id: string }[];
    records: { store: string; data: { accountEmail?: string } }[];
  };
};

test('a guest who creates an account brings their level test and practice into it', async () => {
  await guestWithLevelTest();
  fetchMock.mockImplementation(newAccountServer('brandnew@example.test'));

  show('/login?next=/game');
  await userEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản', pressed: false }));
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'brandnew@example.test');
  await userEvent.type(screen.getByLabelText('Mật khẩu'), 'Learn#2026');
  await userEvent.click(submit());

  // The level test the guest finished counts for the new account, so the learner goes on where they were heading.
  expect(await screen.findByText('Game page')).toBeInTheDocument();
  expect(useApp.getState().settings).toMatchObject({
    accountEmail: 'brandnew@example.test',
    placement: { level: 'A2' },
    roadmap: { id: 'rm-a2-b1' },
  });
  const sent = sentToSync();
  expect(sent.attempts.map((a) => a.id)).toEqual(['guest-practice']);
  expect(sent.records.find((r) => r.store === 'settings')?.data.accountEmail).toBe(
    'brandnew@example.test',
  );
});

test("a guest signing in to an existing account gets that account's own data, never the guest's", async () => {
  await guestWithLevelTest();
  fetchMock.mockImplementation(newAccountServer('existing@example.test'));

  show('/login?next=/game');
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'existing@example.test');
  await userEvent.type(screen.getByLabelText('Mật khẩu'), 'Learn#2026');
  await userEvent.click(submit());

  // The account has no level test of its own yet, so it takes one before learning.
  expect(await screen.findByText('Landing page')).toBeInTheDocument();
  expect(useApp.getState().settings.placement).toBeUndefined();
  expect(await db.attempts.count()).toBe(0);
  expect(sentToSync().attempts).toEqual([]);
});

test('returning account with only legacy placement (no mandatory v2 onboarding) still lands on /welcome first', async () => {
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/login')
      return Promise.resolve(json({ accessToken: 'a', refreshToken: 'r', expiresIn: 3600 }));
    if (path === '/api/sync')
      return Promise.resolve(
        json({
          serverTime: 100,
          attempts: [],
          records: [
            {
              store: 'settings',
              id: 'main',
              version: 5,
              data: {
                ...defaults,
                placement: { level: 'B1', score: 60, at: 1 },
                updated: 5,
              },
            },
          ],
        }),
      );
    if (path === '/api/points') return Promise.resolve(json({ total: 0, streak: 0, badges: [] }));
    if (path === '/api/me')
      return Promise.resolve(json({ email: 'legacy@example.test', isAdmin: false }));
    return Promise.resolve(json({}, 500));
  });

  show('/login?next=/');
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'legacy@example.test');
  await userEvent.type(screen.getByLabelText('Mật khẩu'), 'Learn#2026');
  await userEvent.click(submit());
  expect(await screen.findByText('Landing page')).toBeInTheDocument();
});

test('remember password checkbox toggles persistent email/localStorage vs sessionStorage', async () => {
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/login')
      return Promise.resolve(json({ accessToken: 'tok', refreshToken: 'ref', expiresIn: 3600 }));
    if (path === '/api/sync')
      return Promise.resolve(json({ serverTime: 100, attempts: [], records: [] }));
    if (path === '/api/points') return Promise.resolve(json({ total: 0, streak: 0, badges: [] }));
    if (path === '/api/me')
      return Promise.resolve(json({ email: 'temp@example.test', isAdmin: false }));
    return Promise.resolve(json({}, 500));
  });

  show('/login');
  const rememberBox = screen.getByRole('checkbox', { name: 'Ghi nhớ mật khẩu' });
  expect(rememberBox).toBeChecked();
  await userEvent.click(rememberBox);
  expect(rememberBox).not.toBeChecked();
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'temp@example.test');
  await userEvent.type(screen.getByLabelText('Mật khẩu'), 'Learn#2026');
  await userEvent.click(submit());

  expect(await screen.findByText('Landing page')).toBeInTheDocument();
  expect(sessionStorage.getItem('englishup.session')).toContain('tok');
  expect(localStorage.getItem('englishup.session')).toBeNull();
  expect(localStorage.getItem('englishup.remember')).toBe('0');
  expect(localStorage.getItem('englishup.rememberEmail')).toBeNull();
});

test('a wrong password explains what to do and keeps the form', async () => {
  fetchMock.mockImplementation(() => Promise.resolve(json({}, 401)));
  show('/login');
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'learner@example.test');
  await userEvent.type(screen.getByLabelText('Mật khẩu'), 'nope');
  await userEvent.click(submit());
  expect(await screen.findByText(/Email hoặc mật khẩu không đúng/)).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Chào mừng bạn quay lại' })).toBeInTheDocument();
});

test('creating an account shows which password rules are met, and the password can be shown', async () => {
  show('/login');
  await userEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản', pressed: false }));
  const password = screen.getByLabelText('Mật khẩu');
  await userEvent.type(password, 'Learn2026');
  expect(screen.getByText('Ít nhất 8 ký tự').closest('li')).toHaveClass('met');
  expect(screen.getByText('Một chữ hoa').closest('li')).toHaveClass('met');
  expect(screen.getByText('Một ký tự đặc biệt').closest('li')).not.toHaveClass('met');
  expect(password).toHaveAttribute('autocomplete', 'new-password');

  await userEvent.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }));
  expect(password).toHaveAttribute('type', 'text');
});

test('the account page sends signed-out learners to the sign-in page', () => {
  show('/account');
  expect(screen.getByRole('heading', { name: 'Mang tiến độ học theo bạn' })).toBeInTheDocument();
});

test('signed-in onboarded learners skip the sign-in page', async () => {
  useApp.setState({ settings: onboardedSettings('learner@example.test'), ready: true });
  useAuth.setState({ email: 'learner@example.test' });
  show('/login?next=/game');
  expect(await screen.findByText('Game page')).toBeInTheDocument();
});

test('an admin account goes to the admin page, a learner never does', async () => {
  fetchMock.mockImplementation((path: string) =>
    Promise.resolve(
      path === '/api/login'
        ? json({ accessToken: 'a', refreshToken: 'r', expiresIn: 3600 })
        : path === '/api/me'
          ? json({ email: 'boss@example.test', isAdmin: true })
          : json({}, 500),
    ),
  );
  show('/login?next=/game');
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'boss@example.test');
  await userEvent.type(screen.getByLabelText('Mật khẩu'), 'Learn#2026');
  await userEvent.click(submit());
  expect(await screen.findByText('Admin page')).toBeInTheDocument();
});

test('a learner sent from the admin page lands on the learning app', async () => {
  useApp.setState({ settings: onboardedSettings('learner@example.test'), ready: true });
  useAuth.setState({ email: 'learner@example.test' });
  show('/login?next=/admin');
  expect(await screen.findByText('Home page')).toBeInTheDocument();
});

test('sign-in portal omits outer page backdrop and renders card controls and language/theme toggles', async () => {
  show('/login');
  expect(document.querySelector('.signin-bg-art')).toBeNull();
  expect(document.querySelector('.signin-shell')).not.toBeNull();
  expect(document.querySelector('.signin-mascot-card svg.tutor-avatar')).not.toBeNull();
  expect(document.querySelector('.signin-form label.signin-remember')).not.toBeNull();

  await userEvent.click(screen.getByRole('button', { name: 'Chuyển ngôn ngữ giao diện' }));
  expect(useApp.getState().settings.language).toBe('en');
  expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
  expect(useApp.getState().settings.theme).toBe('dark');
});

const GSI_SRC = 'https://accounts.google.com/gsi/client';

function stubGoogleScript(options?: { fail?: boolean }) {
  const initialize = vi.fn();
  const renderButton = vi.fn();
  const appended: HTMLScriptElement[] = [];
  const originalAppendChild = document.head.appendChild.bind(document.head);

  vi.spyOn(document.head, 'appendChild').mockImplementation(<T extends Node>(node: T): T => {
    if (node instanceof HTMLScriptElement && node.src === GSI_SRC) {
      appended.push(node);
      if (options?.fail) {
        node.onerror?.(new Event('error'));
      } else {
        window.google = { accounts: { id: { initialize, renderButton } } };
        node.onload?.(new Event('load'));
      }
      return node;
    }
    return originalAppendChild(node);
  });

  return { initialize, renderButton, appended };
}

test('shows built-in Gmail sign-in/sign-up button when /api/auth/providers returns { google: null } and sends a new Gmail account to its own level test', async () => {
  const { appended } = stubGoogleScript();
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/auth/providers') return Promise.resolve(json({ google: null }));
    if (path === '/api/register') return Promise.resolve(json({}, 200));
    if (path === '/api/login')
      return Promise.resolve(json({ accessToken: 'a', refreshToken: 'r', expiresIn: 3600 }));
    if (path === '/api/sync')
      return Promise.resolve(json({ serverTime: 100, attempts: [], records: [] }));
    if (path === '/api/points') return Promise.resolve(json({ total: 0, streak: 0, badges: [] }));
    if (path === '/api/me')
      return Promise.resolve(json({ email: 'newlearner@gmail.com', isAdmin: false }));
    return Promise.resolve(json({}, 500));
  });

  show('/login');
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/auth/providers'));
  expect(document.querySelector('.signin-google')).not.toBeNull();
  expect(screen.getByText('hoặc')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Tiếp tục với tài khoản Gmail' })).toBeInTheDocument();
  expect(appended).toHaveLength(0);

  await userEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản', pressed: false }));
  const gmailBtn = screen.getByRole('button', { name: 'Đăng ký bằng tài khoản Gmail' });
  expect(gmailBtn).toBeInTheDocument();

  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'newlearner@gmail.com');
  await userEvent.type(screen.getByLabelText('Mật khẩu'), 'Learn#2026');
  await userEvent.click(gmailBtn);

  // Like every account, a Gmail one is placed by its own level test rather than handed a default level.
  expect(await screen.findByText('Landing page')).toBeInTheDocument();
  expect(useAuth.getState().email).toBe('newlearner@gmail.com');
  expect(useApp.getState().settings.placement).toBeUndefined();
  expect(useAdmin.getState().isAdmin).toBe(false);
});

test('with a client id, initialize and renderButton are called with that client_id and the right text for sign in vs create account', async () => {
  const { initialize, renderButton, appended } = stubGoogleScript();
  fetchMock.mockImplementation((path: string) =>
    path === '/api/auth/providers'
      ? Promise.resolve(json({ google: { clientId: 'client-123.apps.googleusercontent.com' } }))
      : Promise.resolve(json({}, 500)),
  );

  show('/login');
  await waitFor(() => expect(renderButton).toHaveBeenCalledTimes(1));

  expect(appended).toHaveLength(1);
  expect(appended[0].async).toBe(true);
  expect(appended[0].defer).toBe(true);
  expect(screen.getByText('hoặc')).toBeInTheDocument();

  expect(initialize).toHaveBeenLastCalledWith(
    expect.objectContaining({
      client_id: 'client-123.apps.googleusercontent.com',
      ux_mode: 'popup',
      auto_select: false,
      context: 'signin',
    }),
  );
  expect(renderButton).toHaveBeenLastCalledWith(
    expect.any(HTMLElement),
    expect.objectContaining({
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'pill',
      logo_alignment: 'left',
      locale: 'vi',
    }),
  );
  const firstWidth = renderButton.mock.calls[0][1].width;
  expect(firstWidth).toBeGreaterThan(0);
  expect(firstWidth).toBeLessThanOrEqual(400);

  await userEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản', pressed: false }));
  await waitFor(() => expect(renderButton).toHaveBeenCalledTimes(2));
  expect(initialize).toHaveBeenLastCalledWith(expect.objectContaining({ context: 'signup' }));
  expect(renderButton).toHaveBeenLastCalledWith(
    expect.any(HTMLElement),
    expect.objectContaining({ text: 'signup_with' }),
  );

  await userEvent.click(screen.getByRole('button', { name: 'Chuyển sang giao diện tối' }));
  await waitFor(() =>
    expect(renderButton).toHaveBeenLastCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ theme: 'filled_black' }),
    ),
  );

  await userEvent.click(screen.getByRole('button', { name: 'Chuyển ngôn ngữ giao diện' }));
  await waitFor(() =>
    expect(renderButton).toHaveBeenLastCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ locale: 'en' }),
    ),
  );
  expect(screen.getByText('or')).toBeInTheDocument();
  expect(appended).toHaveLength(1);
});

test('invoking the initialize callback with a credential posts to /api/auth/google, then the page proceeds like a normal sign-in', async () => {
  const initialize = vi.fn();
  const renderButton = vi.fn();
  window.google = { accounts: { id: { initialize, renderButton } } };

  const credential = googleToken({ email: 'google.learner@example.test', sub: '42' });
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/auth/providers')
      return Promise.resolve(
        json({ google: { clientId: 'client-123.apps.googleusercontent.com' } }),
      );
    if (path === '/api/auth/google')
      return Promise.resolve(
        json({ accessToken: 'g-tok', refreshToken: 'g-ref', expiresIn: 3600 }),
      );
    if (path === '/api/sync')
      return Promise.resolve(
        json({
          serverTime: 100,
          attempts: [],
          records: [
            {
              store: 'settings',
              id: 'main',
              version: 10,
              data: onboardedSettings('google.learner@example.test'),
            },
          ],
        }),
      );
    if (path === '/api/points') return Promise.resolve(json({ total: 0, streak: 0, badges: [] }));
    if (path === '/api/me')
      return Promise.resolve(json({ email: 'google.learner@example.test', isAdmin: false }));
    return Promise.resolve(json({}, 500));
  });

  show('/login?next=/game');
  await waitFor(() => expect(initialize).toHaveBeenCalled());

  await userEvent.click(screen.getByRole('checkbox', { name: 'Ghi nhớ mật khẩu' }));
  const callback = initialize.mock.calls.at(-1)![0].callback;
  act(() => {
    callback({ credential });
  });

  expect(await screen.findByText('Game page')).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/auth/google',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ credential }),
    }),
  );
  expect(useAuth.getState().email).toBe('google.learner@example.test');
  expect(sessionStorage.getItem('englishup.session')).toContain('g-tok');
  expect(localStorage.getItem('englishup.session')).toBeNull();
});

test('a 403 LockedOut reply shows the locked Google message', async () => {
  const initialize = vi.fn();
  const renderButton = vi.fn();
  window.google = { accounts: { id: { initialize, renderButton } } };

  const credential = googleToken({ email: 'locked@example.test', sub: '77' });
  fetchMock.mockImplementation((path: string) => {
    if (path === '/api/auth/providers')
      return Promise.resolve(
        json({ google: { clientId: 'client-123.apps.googleusercontent.com' } }),
      );
    if (path === '/api/auth/google') return Promise.resolve(json({ detail: 'LockedOut' }, 403));
    return Promise.resolve(json({}, 500));
  });

  show('/login');
  await waitFor(() => expect(initialize).toHaveBeenCalled());

  const callback = initialize.mock.calls.at(-1)![0].callback;
  act(() => {
    callback({ credential });
  });

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Tài khoản này đang bị khoá. Hãy liên hệ quản trị viên.',
  );
  expect(useAuth.getState().email).toBeNull();
});

test('keeps built-in Gmail fallback button when the GSI script fails to load', async () => {
  stubGoogleScript({ fail: true });
  fetchMock.mockImplementation((path: string) =>
    path === '/api/auth/providers'
      ? Promise.resolve(json({ google: { clientId: 'client-123.apps.googleusercontent.com' } }))
      : Promise.resolve(json({}, 500)),
  );

  show('/login');
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/auth/providers'));
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Tiếp tục với tài khoản Gmail' }),
    ).toBeInTheDocument(),
  );
});
