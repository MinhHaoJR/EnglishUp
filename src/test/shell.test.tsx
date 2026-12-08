import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Layout, shouldPreloadRoutes } from '../app/App';
import { useApp } from '../app/store';
import { seedRows } from '../data/seed';
import { useContent } from '../services/content';
import { db, defaults, resetData } from '../services/storage';
import { useAuth } from '../services/auth';

beforeEach(async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  await resetData();
  const onboarded = {
    ...defaults,
    language: 'vi' as const,
    onboarding: {
      purpose: 'communication' as const,
      selfLevel: 'intermediate' as const,
      dailyMinutes: 30,
      completedAt: 1,
      version: 2,
    },
    placement: { level: 'B1' as const, score: 65, at: 1 },
  };
  await db.settings.put(onboarded);
  await db.lessons.put({ id: 'library', rows: seedRows.slice(0, 1), saved: Date.now() });
  useContent.setState({ status: 'live' });
  useAuth.setState({ email: null });
  useApp.setState({
    settings: onboarded,
    ready: false,
    error: '',
  });
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/content')) {
        return Promise.resolve(
          new Response(JSON.stringify(seedRows), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 401 }));
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.classList.remove('dark');
});

function renderShell(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<h1>Nội dung tổng quan</h1>} />
          <Route path="vocabulary" element={<h1>Trang từ vựng</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

test('renders grouped sidebar navigation, pinned account card, and quick theme/language switchers', async () => {
  renderShell('/');

  const themeBtn = await screen.findByRole('button', { name: 'Chuyển sang giao diện tối' });
  const sidebar = document.getElementById('app-sidebar')!;
  expect(sidebar.querySelector('.sidebar-brand .brand-mark')).not.toBeNull();
  expect(within(sidebar).getByRole('link', { name: 'Tổng quan' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(within(sidebar).getByText('Học tập')).toBeInTheDocument();
  const studyLinks = within(within(sidebar).getByText('Học tập').closest('.nav-group')!).getAllByRole(
    'link',
  );
  expect(studyLinks.map((a) => a.textContent?.trim())).toEqual([
    'Tổng quan',
    'Lộ trình học',
    'Thi thử',
  ]);
  expect(studyLinks[2]).toHaveAttribute('href', '/vstep');
  expect(within(sidebar).getByText('6 Kỹ năng')).toBeInTheDocument();
  expect(within(sidebar).getByText('Công cụ & Tiến độ')).toBeInTheDocument();

  expect(within(sidebar).getByRole('link', { name: /Đăng nhập/ })).toHaveAttribute(
    'href',
    '/login?next=/',
  );

  // Topbar streak sits first inside topbar-right, right before language and theme toggles.
  const topbarRight = document.querySelector('.topbar-right')! as HTMLElement;
  const streakBtn = within(topbarRight).getByRole('button', { name: /Chuỗi 0 ngày liên tiếp/ });
  expect(topbarRight.firstElementChild).toBe(streakBtn.closest('.topbar-streak-wrap'));
  expect(streakBtn).toHaveAttribute('aria-expanded', 'false');

  await userEvent.click(streakBtn);
  expect(streakBtn).toHaveAttribute('aria-expanded', 'true');
  const pop = screen.getByRole('dialog', { name: 'Chi tiết chuỗi học tập' });
  expect(within(pop).getByText('Nhiệm vụ giữ streak hôm nay')).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(streakBtn).toHaveAttribute('aria-expanded', 'false');

  // Quick theme switch toggles dark mode on the document root.
  await userEvent.click(themeBtn);
  await waitFor(() => expect(useApp.getState().settings.theme).toBe('dark'));
  expect(document.documentElement).toHaveClass('dark');

  // Quick language switch toggles between Vietnamese and English UI labels.
  const langBtn = screen.getByRole('button', { name: 'Chuyển ngôn ngữ giao diện' });
  await userEvent.click(langBtn);
  await waitFor(() => expect(useApp.getState().settings.language).toBe('en'));
  expect(within(sidebar).getByText('Study')).toBeInTheDocument();
  expect(within(sidebar).getByRole('link', { name: 'Mock test' })).toBeInTheDocument();
  expect(within(sidebar).getByText('Skills')).toBeInTheDocument();
});

test('opens and closes the mobile navigation drawer with button and Escape', async () => {
  renderShell('/');

  const menuBtn = await screen.findByRole('button', { name: 'Mở menu điều hướng' });
  const sidebar = document.getElementById('app-sidebar')!;
  expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
  expect(sidebar).not.toHaveClass('open');

  await userEvent.click(menuBtn);
  expect(menuBtn).toHaveAttribute('aria-expanded', 'true');
  expect(sidebar).toHaveClass('open');

  await userEvent.keyboard('{Escape}');
  expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
  expect(sidebar).not.toHaveClass('open');
});

test('folds the sidebar away for full-width study and remembers the choice', async () => {
  localStorage.removeItem('englishup.navHidden');
  const { unmount } = renderShell('/');

  const hideBtn = await screen.findByRole('button', { name: 'Ẩn thanh bên' });
  const sidebar = document.getElementById('app-sidebar')!;
  expect(hideBtn).toHaveAttribute('aria-expanded', 'true');
  expect(sidebar).not.toHaveClass('folded');

  await userEvent.click(hideBtn);
  expect(sidebar).toHaveClass('folded');
  expect(document.querySelector('.workspace')).toHaveClass('nav-folded');
  expect(localStorage.getItem('englishup.navHidden')).toBe('1');

  // A new visit opens with the sidebar still folded, and the same button brings it back.
  unmount();
  renderShell('/');
  const showBtn = await screen.findByRole('button', { name: 'Hiện thanh bên' });
  expect(showBtn).toHaveAttribute('aria-expanded', 'false');
  expect(document.getElementById('app-sidebar')).toHaveClass('folded');
  await userEvent.click(showBtn);
  expect(document.getElementById('app-sidebar')).not.toHaveClass('folded');
  expect(localStorage.getItem('englishup.navHidden')).toBe('0');
});

test('respects navigator.connection.saveData and slow networks when deciding whether to preload routes', () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'connection');
  try {
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true, effectiveType: '4g' },
    });
    expect(shouldPreloadRoutes()).toBe(false);

    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: false, effectiveType: '2g' },
    });
    expect(shouldPreloadRoutes()).toBe(false);

    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: false, effectiveType: 'slow-2g' },
    });
    expect(shouldPreloadRoutes()).toBe(false);

    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: false, effectiveType: '4g' },
    });
    expect(shouldPreloadRoutes()).toBe(true);
  } finally {
    if (original) Object.defineProperty(navigator, 'connection', original);
    else delete (navigator as unknown as { connection?: unknown }).connection;
  }
});
