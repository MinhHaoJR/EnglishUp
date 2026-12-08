import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CURRENT_ONBOARDING_VERSION, gateTarget } from '../app/gate';
import { useApp } from '../app/store';
import { useAuth } from '../services/auth';
import SignIn from '../features/account/SignIn';
import Welcome from '../features/welcome/Welcome';
import { clearOwnedSettingsOnSignOut, db, defaults, resetData } from '../services/storage';

beforeEach(async () => {
  await resetData();
  await db.settings.put({ ...defaults, language: 'vi', theme: 'light' });
  useApp.setState({
    settings: { ...defaults, language: 'vi', theme: 'light' },
    ready: true,
    error: '',
  });
});

afterEach(() => {
  useAuth.setState({ email: null });
  document.documentElement.classList.remove('dark');
});

function renderWelcome() {
  return render(
    <MemoryRouter initialEntries={['/welcome']}>
      <Routes>
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/" element={<p>Workspace</p>} />
        <Route path="/onboarding" element={<p>Onboarding</p>} />
        <Route path="/login" element={<p>Login</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

test('gate routes first-time visitors to /welcome and allows onboarding flow before entering app', () => {
  expect(gateTarget(defaults, '/')).toBe('/welcome');
  expect(gateTarget(defaults, '/vocabulary')).toBe('/welcome');
  expect(gateTarget(defaults, '/welcome')).toBeNull();
  expect(gateTarget(defaults, '/onboarding')).toBeNull();
});

test('minimal landing page shows hero, Tom mascot, 3 highlights, and routes guests to /onboarding', () => {
  renderWelcome();

  expect(
    screen.getByRole('heading', {
      name: 'Học tiếng Anh theo lộ trình từ A1 đến C2',
      level: 1,
    }),
  ).toBeInTheDocument();

  expect(screen.getByText('Trợ giảng Tom sẵn sàng đồng hành')).toBeInTheDocument();
  expect(document.querySelector('svg.tutor-avatar')).not.toBeNull();
  expect(screen.getByText('Làm 7 câu đầu vào để mở lộ trình phù hợp với bạn.')).toBeInTheDocument();

  expect(screen.getByText('7 câu đầu vào')).toBeInTheDocument();
  expect(screen.getByText('3.828 mục từ vựng')).toBeInTheDocument();
  expect(screen.getByText('Đồng bộ đa thiết bị')).toBeInTheDocument();

  const startLinks = screen.getAllByRole('link', { name: 'Bắt đầu học ngay' });
  expect(startLinks).toHaveLength(1);
  expect(startLinks[0]).toHaveAttribute('href', '/onboarding');

  expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login?next=/');

  // Detailed project introduction sits below the full-screen cover hero.
  expect(document.querySelector('.lp-cover')).not.toBeNull();
  expect(document.getElementById('project-curriculum')).not.toBeNull();
  expect(document.getElementById('project-ecosystem')).not.toBeNull();
  expect(screen.getByText('Phòng thi nói VSTEP')).toBeInTheDocument();
  expect(screen.getByText('Đấu trường 60s & Nhật · Trung')).toBeInTheDocument();
  expect(document.getElementById('project-architecture')).not.toBeNull();
  expect(screen.getByRole('link', { name: 'Gửi email hỗ trợ' })).toHaveAttribute(
    'href',
    'mailto:support@englishup.example',
  );
  expect(screen.getByRole('link', { name: 'Liên hệ qua Facebook' })).toHaveAttribute(
    'href',
    'https://www.facebook.com/',
  );
  expect(screen.getByRole('link', { name: 'Làm 7 câu đầu vào' })).toHaveAttribute(
    'href',
    '/onboarding',
  );
  expect(screen.queryByRole('link', { name: 'Vào góc học tập' })).toBeNull();
});

test('signed-in onboarded learner sees Start learning pointing to /, "Đã đăng nhập" status, and can sign out', async () => {
  const onboarded = {
    ...defaults,
    language: 'vi' as const,
    theme: 'light' as const,
    accountEmail: 'done@example.test',
    placement: { level: 'B1' as const, score: 60, at: 1 },
    onboarding: {
      purpose: 'work' as const,
      selfLevel: 'intermediate' as const,
      dailyMinutes: 20,
      completedAt: 1,
      version: CURRENT_ONBOARDING_VERSION,
    },
  };
  await db.settings.put(onboarded);
  useApp.setState({ settings: onboarded, ready: true });
  useAuth.setState({ email: 'done@example.test' });

  renderWelcome();

  expect(screen.getByRole('link', { name: 'Bắt đầu học ngay' })).toHaveAttribute('href', '/');
  expect(screen.getByRole('link', { name: 'Vào góc học tập' })).toHaveAttribute('href', '/');
  expect(screen.getByRole('status')).toHaveTextContent('Đã đăng nhập');
  expect(screen.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();

  const signOutBtn = screen.getByRole('button', { name: 'Đăng xuất' });
  await userEvent.click(signOutBtn);

  await waitFor(() => expect(useAuth.getState().email).toBeNull());
  await waitFor(() => expect(useApp.getState().settings.placement).toBeUndefined());
  expect((await db.settings.get('main'))?.placement).toBeUndefined();
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login?next=/');
  expect(screen.getByRole('link', { name: 'Bắt đầu học ngay' })).toHaveAttribute(
    'href',
    '/onboarding',
  );
});

test('landing header toggles interface language and dark theme', async () => {
  renderWelcome();

  await userEvent.click(screen.getByRole('button', { name: 'Chuyển ngôn ngữ giao diện' }));
  await waitFor(() => expect(useApp.getState().settings.language).toBe('en'));
  expect(
    screen.getByRole('heading', {
      name: 'Learn English on an A1 to C2 route',
      level: 1,
    }),
  ).toBeInTheDocument();
  expect(screen.getByText('Tutor Tom is ready to help')).toBeInTheDocument();
  expect(
    screen.getByText('Complete 7 placement items to unlock your personal learning path.'),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Start learning' })).toHaveAttribute(
    'href',
    '/onboarding',
  );
  expect(screen.getByText('7 placement items')).toBeInTheDocument();
  expect(screen.getByText('3,828 vocabulary items')).toBeInTheDocument();
  expect(screen.getByText('Multi-device sync')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
  await waitFor(() => expect(useApp.getState().settings.theme).toBe('dark'));
  expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument();
});

test('sign-in page removes separate overview link and sends guest continue to /welcome', () => {
  render(
    <MemoryRouter initialEntries={['/login?next=/']}>
      <Routes>
        <Route path="/login" element={<SignIn />} />
        <Route path="/welcome" element={<p>Landing</p>} />
      </Routes>
    </MemoryRouter>,
  );

  expect(screen.queryByRole('link', { name: /Xem trang giới thiệu/i })).toBeNull();
  expect(screen.getByRole('link', { name: /Học tiếp không cần tài khoản/ })).toHaveAttribute(
    'href',
    '/welcome',
  );
});

test('guests and newly signed-in un-onboarded accounts always route Start learning to /onboarding even with stale local state', async () => {
  const stale = {
    ...defaults,
    language: 'vi' as const,
    placement: { level: 'B1' as const, score: 50, at: 1 },
    onboarding: {
      purpose: 'work' as const,
      selfLevel: 'basic' as const,
      dailyMinutes: 60,
      completedAt: 1,
    },
  };
  await db.settings.put(stale);
  useApp.setState({ settings: stale, ready: true });

  expect(gateTarget(stale, '/')).toBe('/welcome');

  useAuth.setState({ email: 'firsttime@example.test' });
  renderWelcome();
  expect(screen.getByRole('status')).toHaveTextContent('Hoàn tất thiết lập');
  expect(screen.queryByText(/firsttime@example\.test/)).toBeNull();
  expect(screen.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();
  const startLinks = screen.getAllByRole('link', { name: 'Bắt đầu học ngay' });
  expect(startLinks).toHaveLength(1);
  expect(startLinks[0]).toHaveAttribute('href', '/onboarding');

  await clearOwnedSettingsOnSignOut();
  expect((await db.settings.get('main'))?.placement).toBeUndefined();
});
