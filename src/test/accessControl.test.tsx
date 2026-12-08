import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Layout } from '../app/App';
import { useApp } from '../app/store';
import { useAuth } from '../services/auth';
import { useAdmin } from '../services/admin';
import { seedRows } from '../data/seed';
import { useContent } from '../services/content';
import { db, defaults, resetData } from '../services/storage';
import Dashboard from '../features/dashboard/Dashboard';
import { finishing, journeyFor } from './journey';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const guestOnboarded = {
  ...defaults,
  language: 'vi' as const,
  onboarding: {
    purpose: 'work' as const,
    selfLevel: 'basic' as const,
    dailyMinutes: 60,
    completedAt: 1,
    version: 2,
  },
  placement: { level: 'B1' as const, score: 55, at: 1 },
  roadmap: { id: 'rm-b1-b2', done: {} },
};

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  useAuth.setState({ email: null });
  useAdmin.setState({ isAdmin: false, checkedFor: null });
  await resetData();
  await db.lessons.put({ id: 'library', rows: seedRows, saved: Date.now() });
  useContent.setState({ status: 'live' });
  await db.settings.put(guestOnboarded);
  useApp.setState({ settings: guestOnboarded, ready: true, error: '' });
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url === '/api/content') return Promise.resolve(json(seedRows, 200));
      return Promise.resolve(json({}, 200));
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  useAuth.setState({ email: null });
  useAdmin.setState({ isAdmin: false, checkedFor: null });
});

function renderShell(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/vocabulary" element={<h1>Từ vựng mở miễn phí</h1>} />
          <Route path="/listening" element={<h1>Trang Luyện nghe</h1>} />
          <Route path="/grammar" element={<h1>Trang Ngữ pháp</h1>} />
          <Route path="/assistant" element={<h1>Trang Trợ giảng Tom</h1>} />
          <Route path="/game" element={<h1>Trang Đua 60s</h1>} />
        </Route>
        <Route path="/welcome" element={<p>Welcome gate</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

test('unauthenticated guest can access Vocabulary but is gated on other skills', async () => {
  const vocabView = renderShell('/vocabulary');
  expect(
    await vocabView.findByRole('heading', { name: 'Từ vựng mở miễn phí' }),
  ).toBeInTheDocument();
  expect(vocabView.queryByRole('heading', { name: 'Đăng nhập để mở khoá kỹ năng này' })).toBeNull();
  expect(document.querySelector('.chat-widget')).toBeNull();
  vocabView.unmount();

  for (const lockedPath of ['/listening', '/grammar', '/assistant', '/game']) {
    const view = renderShell(lockedPath);
    expect(
      await view.findByRole('heading', { name: 'Đăng nhập để mở khoá kỹ năng này' }),
    ).toBeInTheDocument();
    expect(view.getByRole('link', { name: /Đăng nhập \/ Đăng ký/ })).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent(lockedPath)}`,
    );
    expect(view.getByRole('link', { name: /Học Từ vựng \(Miễn phí\)/ })).toHaveAttribute(
      'href',
      '/vocabulary',
    );
    view.unmount();
  }
});

test('signed-in onboarded learner unlocks Listening and other skills inside Layout', async () => {
  const signedSettings = { ...guestOnboarded, accountEmail: 'learner@example.test', updated: 5 };
  await db.settings.put(signedSettings);
  useApp.setState({ settings: signedSettings, ready: true });
  localStorage.setItem(
    'englishup.session',
    JSON.stringify({
      email: 'learner@example.test',
      accessToken: 'tok',
      refreshToken: 'ref',
      expiresAt: Date.now() + 3600_000,
    }),
  );
  useAuth.setState({ email: 'learner@example.test' });
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url === '/api/content') return Promise.resolve(json(seedRows, 200));
      if (url === '/api/manage/info')
        return Promise.resolve(json({ email: 'learner@example.test' }));
      if (url === '/api/sync')
        return Promise.resolve(json({ serverTime: 100, attempts: [], records: [] }));
      if (url === '/api/points') return Promise.resolve(json({ total: 0, streak: 0, badges: [] }));
      if (url === '/api/me')
        return Promise.resolve(json({ email: 'learner@example.test', isAdmin: false }));
      return Promise.resolve(json({}, 200));
    }),
  );

  renderShell('/listening');
  expect(await screen.findByRole('heading', { name: 'Trang Luyện nghe' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Đăng nhập để mở khoá kỹ năng này' })).toBeNull();
});

test('Dashboard shows onboarding profile tags and asks guests to sign in after Day 1 of their path', async () => {
  const view = render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>,
  );
  const pathCard = await screen.findByRole('region', { name: /Lộ trình của bạn: B1 → B2/ });
  expect(within(pathCard).getByText('Công việc & sự nghiệp')).toBeInTheDocument();
  expect(within(pathCard).getByText('Nền tảng cơ bản')).toBeInTheDocument();
  expect(within(pathCard).getByText('60 phút/ngày')).toBeInTheDocument();
  expect(within(pathCard).getByRole('link', { name: /Học thử Ngày 1/ })).toHaveAttribute(
    'href',
    '/roadmap?path=rm-b1-b2&node=d1',
  );
  const league = within(screen.getByRole('region', { name: 'Bảng xếp hạng' }));
  expect(league.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login?next=/');
  view.unmount();

  // A guest who finished Day 1 on this device is asked to sign in before Day 2.
  await db.attempts.bulkAdd(finishing(journeyFor('rm-b1-b2').nodes.slice(0, 1)));
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>,
  );
  const lockedCard = await screen.findByRole('region', { name: /Lộ trình của bạn: B1 → B2/ });
  expect(
    await within(lockedCard).findByRole('link', { name: 'Đăng nhập để học tiếp' }),
  ).toHaveAttribute('href', '/login?next=/roadmap');
});
