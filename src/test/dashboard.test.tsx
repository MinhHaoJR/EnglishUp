import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { useApp } from '../app/store';
import Dashboard from '../features/dashboard/Dashboard';
import { useAuth } from '../services/auth';
import { db, defaults, resetData, type Attempt } from '../services/storage';
import { useSync } from '../services/sync';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
/** An attempt `days` calendar days ago, at noon so it never slips into the next or previous day. */
const attempt = (id: string, skill: Attempt['skill'], score: number, seconds: number, days = 0) => {
  const d = new Date();
  const time =
    days === 0 ? Date.now() : +new Date(d.getFullYear(), d.getMonth(), d.getDate() - days, 12);
  return { id, skill, score, duration: seconds, timestamp: time, label: id };
};
const board = (
  period: string,
  entries: { name: string; points: number; me?: boolean }[],
  shown = true,
) => ({
  period,
  entries: entries.map((e, i) => ({
    rank: i + 1,
    displayName: e.name,
    points: e.points,
    isMe: Boolean(e.me),
  })),
  myPoints: entries.find((e) => e.me)?.points ?? 30,
  myRowShown: shown,
});
const show = () => render(<MemoryRouter>{<Dashboard />}</MemoryRouter>);

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(async () => {
  await resetData();
  useApp.setState({
    settings: { ...defaults, language: 'en', dailyGoal: 10 },
    level: 'all',
    topic: 'all',
    ready: true,
  });
  useAuth.setState({ email: null });
  useSync.setState({ points: null, lastSynced: null });
  sessionStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  useAuth.setState({ email: null });
});

function signIn() {
  localStorage.setItem(
    'englishup.session',
    JSON.stringify({
      email: 'learner@example.test',
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 3_600_000,
    }),
  );
  useAuth.setState({ email: 'learner@example.test' });
}

test('overview prioritizes the roadmap hero, detailed daily tasks and secondary panels without skills or recent sections', async () => {
  await db.attempts.bulkAdd([
    attempt('today', 'vocabulary', 90, 360),
    attempt('yesterday', 'vocabulary', 85, 600, 1),
    attempt('before', 'vocabulary', 80, 600, 2),
  ]);
  show();

  // Learning path hero sits primary even before placement, and the old giant board & removed sections are gone.
  const path = await screen.findByRole('region', { name: /Your learning path/ });
  expect(path).toBeInTheDocument();
  expect(within(path).getByRole('link', { name: /Explore the path/ })).toHaveAttribute(
    'href',
    '/roadmap',
  );
  expect(document.querySelector('.dash-board')).toBeNull();
  expect(document.querySelector('.dash-skills')).toBeNull();
  expect(document.querySelector('.dash-recent')).toBeNull();

  // Detailed tasks show streak-keeper requirement, granular breakdown, and next actions.
  const tasks = within(screen.getByRole('region', { name: /Today.s tasks/ }));
  expect(await tasks.findByText('2 of 3 done')).toBeInTheDocument();
  expect(tasks.getByText(/Finish all 3 daily tasks to keep your 2-day streak/)).toBeInTheDocument();
  expect(
    tasks.getByRole('link', { name: /Vocabulary.*Today: 1 session · best 90%/ }),
  ).toHaveAttribute('href', '/vocabulary');
  expect(
    tasks.getByRole('link', { name: /Score 80% or more.*1 lesson at ≥80% today.*Done/ }),
  ).toBeInTheDocument();
  expect(
    tasks.getByRole('link', { name: /Study for 10 minutes.*6 of 10 minutes done.*Up next/ }),
  ).toBeInTheDocument();
  expect(tasks.getByText(/Guests can practise vocabulary/)).toBeInTheDocument();

  // Secondary panels: This week & Leaderboard.
  expect(screen.getByRole('region', { name: 'This week' })).toBeInTheDocument();
  const league = within(screen.getByRole('region', { name: 'Leaderboard' }));
  expect(league.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?next=/');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('finishing every task keeps the streak and celebrates once per day in this tab', async () => {
  await db.attempts.bulkAdd([
    attempt('done', 'vocabulary', 95, 700),
    attempt('yesterday', 'vocabulary', 85, 600, 1),
  ]);
  const view = show();
  expect(
    await screen.findByText('All 3 tasks done. Your streak is kept for today — see you tomorrow!'),
  ).toBeInTheDocument();
  expect(screen.getByText(/your 2-day streak is kept/)).toBeInTheDocument();
  expect(document.querySelector('.dash-confetti')).not.toBeNull();
  expect(screen.getByText('All of today’s tasks done')).toBeInTheDocument();
  view.unmount();

  show();
  expect(
    await screen.findByText('All 3 tasks done. Your streak is kept for today — see you tomorrow!'),
  ).toBeInTheDocument();
  expect(document.querySelector('.dash-confetti')).toBeNull();
});

test('a signed-in learner sees today points in the header and leaderboard details', async () => {
  signIn();
  useSync.setState({ points: { total: 420, today: 12, dailyCap: 300 } });
  const week = board('week', [
    { name: 'Lan', points: 240 },
    { name: 'Bao', points: 200 },
    { name: 'Ha', points: 180 },
    { name: 'Huy', points: 150 },
    { name: 'Mai', points: 120 },
    { name: 'Khoa', points: 90 },
    { name: 'Minh', points: 60, me: true },
  ]);
  const all = board('all', [
    { name: 'Lan', points: 900 },
    { name: 'Minh', points: 420, me: true },
  ]);
  fetchMock.mockImplementation((path: string) =>
    Promise.resolve(json(path.includes('period=all') ? all : week)),
  );
  show();

  const league = within(await screen.findByRole('region', { name: 'Leaderboard' }));
  await waitFor(() => expect(league.getAllByRole('listitem')).toHaveLength(6));
  expect(league.queryByText('Khoa')).toBeNull();
  const mine = league.getByText('Minh').closest('li')!;
  expect(mine).toHaveClass('is-me');
  expect(within(mine).getByText('You')).toBeInTheDocument();
  expect(within(mine).getByText('7')).toBeInTheDocument();

  expect(screen.getByText('+12')).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/, Minh$/);
  expect(fetchMock).toHaveBeenCalledWith('/api/leaderboard?period=week', expect.anything());

  await userEvent.click(league.getByRole('button', { name: 'All time' }));
  await waitFor(() => expect(league.getAllByRole('listitem')).toHaveLength(2));
  expect(league.getByRole('button', { name: 'All time' })).toHaveAttribute('aria-pressed', 'true');
  expect(within(league.getByText('Minh').closest('li')!).getByText('2')).toBeInTheDocument();
});

test('the league explains a failed load and loads again on request', async () => {
  signIn();
  fetchMock.mockResolvedValueOnce(json({}, 500));
  show();
  const league = within(await screen.findByRole('region', { name: 'Leaderboard' }));
  expect(await league.findByRole('alert')).toHaveTextContent(
    'The leaderboard did not load. Check your connection and try again.',
  );
  fetchMock.mockResolvedValue(json(board('week', [{ name: 'Lan', points: 40 }])));
  await userEvent.click(league.getByRole('button', { name: 'Try again' }));
  expect(await league.findByText('Lan')).toBeInTheDocument();
  expect(league.queryByRole('alert')).toBeNull();
});

test('a hidden learner is told how to appear on the board', async () => {
  signIn();
  fetchMock.mockResolvedValue(json(board('week', [{ name: 'Lan', points: 40 }], false)));
  show();
  const league = within(await screen.findByRole('region', { name: 'Leaderboard' }));
  expect(
    await league.findByText(/You have 30 points but are hidden from the board/),
  ).toBeInTheDocument();
  expect(league.getByRole('link', { name: 'Show me' })).toHaveAttribute('href', '/account');
});

test('the week runs Monday to Sunday against the daily goal', async () => {
  await db.attempts.add(attempt('now', 'vocabulary', 80, 900));
  show();
  const week = within(await screen.findByRole('region', { name: 'This week' }));
  const chart = week.getByRole('img');
  await waitFor(() => expect(chart.getAttribute('aria-label')).toMatch(/15 min \(goal reached\)/));
  expect(chart.getAttribute('aria-label')!.split(', ')).toHaveLength(7);
  expect(week.getByText('Goal 10 min')).toBeInTheDocument();
  expect(within(week.getByText('Days at goal').closest('div')!).getByText('1')).toBeInTheDocument();
});

test('a placed learner sees their world-themed multi-stage expedition across Overview', async () => {
  useApp.setState({
    settings: {
      ...defaults,
      language: 'en',
      dailyGoal: 15,
      placement: { level: 'B1', score: 68, at: 1 },
      roadmap: { id: 'rm-b1-b2', done: {} },
    },
    ready: true,
  });
  show();

  const path = await screen.findByRole('region', { name: /Your path: B1 → B2/ });
  expect(path).toHaveAttribute('data-world', 'harbor');
  const legsList = within(path).getByRole('list', { name: 'Journey stages' });
  const legs = within(legsList).getAllByRole('listitem');
  expect(legs.length).toBeGreaterThanOrEqual(3);
  expect(legs[0]).toHaveAttribute('data-leg', '0');
  expect(legs[0]).toHaveAttribute('data-stage-state', 'current');
  expect(legs[1]).toHaveAttribute('data-leg', '1');
  expect(path.querySelector('.dash-path-backdrop')).toHaveAttribute('src', '/art/overview-sky.jpg');
  expect(path.querySelectorAll('.dash-leg-art svg').length).toBe(legs.length);
  expect(path.querySelector('.dash-path-motto')).toHaveTextContent(/Learn today.*Shape tomorrow!/);
});
