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
const cellValue = (index: number) =>
  document.querySelectorAll('.dash-cell')[index]?.querySelector('.dash-sr')?.textContent;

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

test('a guest sees the flame kept for today and tasks they can do without an account', async () => {
  await db.attempts.bulkAdd([
    attempt('today', 'vocabulary', 90, 360),
    attempt('yesterday', 'reading', 70, 300, 1),
    attempt('before', 'listening', 60, 300, 2),
  ]);
  show();
  expect(await screen.findByText('Flame kept for today')).toBeInTheDocument();
  expect(document.querySelector('.dash-streak-count .dash-sr')).toHaveTextContent('3');
  expect(document.querySelector('.dash-flame')).toHaveAttribute('data-state', 'lit');
  expect(screen.getByText(/Best 3 days/)).toHaveTextContent('Best 3 days · 4 to the 7-day mark');

  const tasks = within(screen.getByRole('region', { name: /Today.s tasks/ }));
  expect(tasks.getByText('2 of 3 done')).toBeInTheDocument();
  expect(tasks.getByRole('link', { name: /Vocabulary.*Done/ })).toHaveAttribute(
    'href',
    '/vocabulary',
  );
  expect(
    tasks.getByRole('link', { name: /Score 80% or more.*Best today 90%.*Done/ }),
  ).toBeInTheDocument();
  expect(
    tasks.getByRole('link', { name: /Study for 10 minutes.*6 of 10.*Up next/ }),
  ).toBeInTheDocument();
  expect(tasks.getByText(/Guests can practise vocabulary/)).toBeInTheDocument();

  const league = within(screen.getByRole('region', { name: 'Leaderboard' }));
  expect(league.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?next=/');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('a streak with no lesson yet today is kept until midnight', async () => {
  await db.attempts.bulkAdd([
    attempt('a', 'vocabulary', 80, 300, 1),
    attempt('b', 'vocabulary', 80, 300, 2),
  ]);
  show();
  expect(
    await screen.findByText('Do one lesson before midnight to keep your 2-day streak'),
  ).toBeInTheDocument();
  expect(document.querySelector('.dash-flame')).toHaveAttribute('data-state', 'ember');
  expect(screen.getByRole('link', { name: /Continue: Vocabulary/ })).toHaveAttribute(
    'href',
    '/vocabulary',
  );
});

test('finishing every task celebrates once per day in this tab', async () => {
  await db.attempts.add(attempt('done', 'vocabulary', 95, 700));
  const view = show();
  expect(
    await screen.findByText('All 3 tasks done. See you tomorrow to keep the flame going!'),
  ).toBeInTheDocument();
  expect(document.querySelector('.dash-confetti')).not.toBeNull();
  expect(screen.getByText('All of today’s tasks done')).toBeInTheDocument();
  view.unmount();

  show();
  expect(
    await screen.findByText('All 3 tasks done. See you tomorrow to keep the flame going!'),
  ).toBeInTheDocument();
  expect(document.querySelector('.dash-confetti')).toBeNull();
});

test('a signed-in learner sees points, weekly rank and their row below the top five', async () => {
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
  // The top five, then the learner's own row; the "···" between them is decoration.
  await waitFor(() => expect(league.getAllByRole('listitem')).toHaveLength(6));
  expect(league.queryByText('Khoa')).toBeNull();
  const mine = league.getByText('Minh').closest('li')!;
  expect(mine).toHaveClass('is-me');
  expect(within(mine).getByText('You')).toBeInTheDocument();
  expect(within(mine).getByText('7')).toBeInTheDocument();

  expect(cellValue(3)).toBe('12');
  expect(cellValue(4)).toBe('7');
  expect(screen.getByText('420 points in total')).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/, Minh$/);
  expect(fetchMock).toHaveBeenCalledWith('/api/leaderboard?period=week', expect.anything());

  await userEvent.click(league.getByRole('button', { name: 'All time' }));
  await waitFor(() => expect(league.getAllByRole('listitem')).toHaveLength(2));
  expect(league.getByRole('button', { name: 'All time' })).toHaveAttribute('aria-pressed', 'true');
  expect(within(league.getByText('Minh').closest('li')!).getByText('2')).toBeInTheDocument();
  // The weekly rank on the board does not change with the period shown in the league.
  expect(cellValue(4)).toBe('7');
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
  expect(screen.getByText('You are hidden from the board')).toBeInTheDocument();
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
