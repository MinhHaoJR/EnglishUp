import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from '../app/store';
import { useAuth } from '../services/auth';
import { defaults, resetData } from '../services/storage';
import { seedRows } from '../data/seed';
import { parseRow } from '../services/content';
import { quizzes, roadmaps } from '../data/content';
import {
  buildPlacement,
  roadmapFor,
  scorePlacement,
  type PlacementQuestion,
} from '../services/placement';
import Placement from '../features/roadmap/Placement';
import Roadmap from '../features/roadmap/Roadmap';
import Dashboard from '../features/dashboard/Dashboard';
import { gateTarget } from '../app/gate';

beforeEach(async () => {
  useAuth.setState({ email: null });
  await resetData();
  useApp.setState({
    settings: { ...defaults, language: 'vi' },
    level: 'all',
    topic: 'all',
    ready: true,
  });
});
afterEach(() => {
  useAuth.setState({ email: null });
});

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname + location.search}</p>;
}
const show = (element: React.ReactNode, path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="*" element={element} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );

test('every seed item, including the grammar questions and learning paths, is valid for the app', () => {
  expect(seedRows.filter((row) => parseRow(row) === null).map((row) => row.id)).toEqual([]);
  expect(quizzes).toHaveLength(133);
  expect(roadmaps.map((r) => `${r.from}-${r.to}`)).toEqual([
    'A1-A2',
    'A2-B1',
    'B1-B2',
    'B2-C1',
    'C1-C2',
  ]);
  for (const level of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
    expect(quizzes.filter((q) => q.level === level).length).toBeGreaterThanOrEqual(15);
  // Each blank has exactly one right answer among four different options.
  for (const q of quizzes) expect(q.options.filter((o) => o === q.answer)).toHaveLength(1);
});

test('the level test has five questions per level, easiest first, each with its answer among the options', () => {
  const questions = buildPlacement(() => 0.5);
  expect(questions).toHaveLength(30);
  expect(questions.map((q) => q.level)).toEqual(
    ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].flatMap((l) => Array(5).fill(l)),
  );
  expect(questions.filter((q) => q.kind === 'grammar')).toHaveLength(18);
  for (const q of questions) {
    expect(q.options).toHaveLength(4);
    expect(q.answer).toBeGreaterThanOrEqual(0);
  }
});

test('the estimated level is the highest one passed with every level below it', () => {
  const questions = buildPlacement();
  const answerUpTo = (
    levels: string[],
    extra: (q: PlacementQuestion, i: number) => boolean = () => false,
  ) => questions.map((q, i) => (levels.includes(q.level) || extra(q, i) ? q.answer : -1));

  const b1 = scorePlacement(questions, answerUpTo(['A1', 'A2', 'B1']));
  expect(b1).toMatchObject({ level: 'B1', correct: 15, score: 50 });
  expect(b1.perLevel.map((l) => l.passed)).toEqual([true, true, true, false, false, false]);

  // Lucky answers above a failed level do not raise the estimate.
  const lucky = scorePlacement(
    questions,
    answerUpTo(['A1', 'A2'], (q) => q.level === 'C1'),
  );
  expect(lucky.level).toBe('A2');

  // Three of five is enough for a level.
  const three = scorePlacement(
    questions,
    answerUpTo([], (q, i) => q.level === 'A1' && i < 3),
  );
  expect(three.level).toBe('A1');
  expect(scorePlacement(questions, Array(30).fill(-1))).toMatchObject({ level: null, score: 0 });
  expect(
    scorePlacement(
      questions,
      questions.map((q) => q.answer),
    ),
  ).toMatchObject({ level: 'C2', score: 100 });

  expect(roadmapFor(null)).toBe('rm-a1-a2');
  expect(roadmapFor('B1')).toBe('rm-b1-b2');
  expect(roadmapFor('C2')).toBe('rm-c1-c2');
});

test('a signed-in learner follows the suggested path, tracks ticked tasks and opens practice at the level', async () => {
  useAuth.setState({ email: 'learner@example.test' });
  useApp.setState({
    settings: {
      ...defaults,
      language: 'vi',
      accountEmail: 'learner@example.test',
      placement: { level: 'B1', score: 55, at: Date.now() },
    },
  });
  show(<Roadmap />, '/roadmap');
  expect(
    screen.getByRole('heading', { name: 'Từ B1 lên B2: diễn đạt ý kiến rõ ràng' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /B1\s*B2\s*Gợi ý cho bạn/ })).toHaveAttribute(
    'aria-current',
    'step',
  );

  const stage = screen.getByRole('region', { name: /Chặng 1/ });
  const boxes = within(stage).getAllByRole('checkbox');
  await userEvent.click(boxes[0]);
  await waitFor(() =>
    expect(useApp.getState().settings.roadmap).toEqual({
      id: 'rm-b1-b2',
      done: { 'rm-b1-b2': ['s1t1'] },
    }),
  );
  expect(screen.getByText('1/12 nhiệm vụ xong')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /B1\s*B2\s*Đang theo/ })).toBeInTheDocument();

  // A grammar race task opens the race at its level and grammar point, and sets the shared level filter.
  const stage2 = screen.getByRole('region', { name: /Chặng 2/ });
  const race = within(stage2)
    .getByText(/dạng Câu điều kiện/)
    .closest('li')!;
  await userEvent.click(within(race).getByRole('button', { name: /Mở bài luyện/ }));
  expect(screen.getByTestId('where')).toHaveTextContent(
    '/game?mode=grammar&level=B1&category=conditional',
  );
  expect(useApp.getState().level).toBe('B1');
});

test('unauthenticated guests can only try the first lesson in a roadmap and must sign in for later tasks', async () => {
  useAuth.setState({ email: null });
  useApp.setState({
    settings: {
      ...defaults,
      language: 'vi',
      placement: { level: 'B1', score: 55, at: Date.now() },
      roadmap: { id: 'rm-b1-b2', done: {} },
    },
  });
  const firstView = show(<Roadmap />, '/roadmap');
  expect(screen.getByText(/Chế độ chưa đăng nhập/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Đăng nhập ngay' })).toHaveAttribute(
    'href',
    '/login?next=/roadmap',
  );

  const stage1 = screen.getByRole('region', { name: /Chặng 1/ });
  const stage1Boxes = within(stage1).getAllByRole('checkbox');
  expect(stage1Boxes[0]).toBeEnabled();
  expect(stage1Boxes[1]).toBeDisabled();

  // Later stage tasks require signing in instead of opening directly.
  const stage2 = screen.getByRole('region', { name: /Chặng 2/ });
  const lockBtn = within(stage2).getAllByRole('button', { name: 'Đăng nhập để học' })[0];
  await userEvent.click(lockBtn);
  expect(screen.getByTestId('where')).toHaveTextContent('/login?next=/roadmap');
  firstView.unmount();

  // Re-open roadmap and confirm the first lesson trial button works without an account.
  const rm = roadmaps.find((r) => r.id === 'rm-b1-b2')!;
  show(<Roadmap />, '/roadmap');
  await userEvent.click(screen.getAllByRole('button', { name: 'Học thử bài 1' })[0]);
  expect(screen.getByTestId('where')).toHaveTextContent('/vocabulary');
  expect(useApp.getState().level).toBe(rm.stages[0].tasks[0].level);
});

test('until a learner completes onboarding, workspace routes open the landing page', () => {
  const before = { placement: undefined };
  for (const path of ['/', '/vocabulary', '/roadmap', '/settings', '/account'])
    expect(gateTarget(before, path)).toBe('/welcome');
  for (const path of ['/welcome', '/onboarding', '/placement', '/login', '/admin'])
    expect(gateTarget(before, path)).toBeNull();
  const legacyOnly = { placement: { level: 'A2' as const, score: 30, at: 1 } };
  expect(gateTarget(legacyOnly, '/vocabulary')).toBe('/welcome');
  const after = {
    placement: { level: 'A2' as const, score: 30, at: 1 },
    onboarding: {
      purpose: 'communication' as const,
      selfLevel: 'basic' as const,
      dailyMinutes: 30,
      completedAt: 1,
      version: 2,
    },
  };
  expect(gateTarget(after, '/vocabulary')).toBeNull();
});

test('a first-time learner starts the onboarding questions, and a result synced from another device opens the app', async () => {
  useAuth.setState({ email: 'learner@example.test' });
  show(<Placement />, '/onboarding');
  expect(screen.getByRole('heading', { name: 'Bạn học tiếng Anh để làm gì?' })).toBeInTheDocument();
  useApp.setState({
    settings: {
      ...useApp.getState().settings,
      accountEmail: 'learner@example.test',
      onboarding: {
        purpose: 'work',
        selfLevel: 'intermediate',
        dailyMinutes: 60,
        completedAt: 1,
        version: 2,
      },
      placement: { level: 'B1', score: 50, at: 1 },
    },
  });
  await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/));
});

test('the overview shows the path the level test chose and opens its next task at the right level', async () => {
  useAuth.setState({ email: 'learner@example.test' });
  useApp.setState({
    settings: {
      ...defaults,
      language: 'vi',
      accountEmail: 'learner@example.test',
      placement: { level: 'B1', score: 55, at: Date.now() },
      roadmap: { id: 'rm-b1-b2', done: {} },
    },
  });
  show(<Dashboard />, '/');
  const card = await screen.findByRole('region', { name: /Lộ trình của bạn: B1 → B2/ });
  expect(within(card).getByText('B1')).toBeInTheDocument();
  const path = roadmaps.find((r) => r.id === 'rm-b1-b2')!;
  const first = path.stages[0].tasks[0];
  expect(within(card).getByText(first.vi)).toBeInTheDocument();
  await userEvent.click(within(card).getByRole('button', { name: /Làm ngay/ }));
  expect(useApp.getState().level).toBe(first.level);
  expect(screen.getByTestId('where')).not.toHaveTextContent(/^\/$/);
});

test('a result from before paths were chosen still shows the suggested path', async () => {
  useApp.setState({
    settings: { ...defaults, language: 'vi', placement: { level: null, score: 0, at: 1 } },
  });
  show(<Dashboard />, '/');
  expect(
    await screen.findByRole('region', { name: /Lộ trình của bạn: A1 → A2/ }),
  ).toBeInTheDocument();
});
