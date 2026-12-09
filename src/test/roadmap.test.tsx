import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from '../app/store';
import { useAuth } from '../services/auth';
import { db, defaults, resetData } from '../services/storage';
import { seedRows } from '../data/seed';
import { parseRow } from '../services/content';
import { quizzes, readings, roadmaps } from '../data/content';
import {
  LEVELS,
  nextPlacementQuestion,
  PLACEMENT_QUESTIONS,
  recommendOnboardingRoadmap,
  roadmapFor,
  scorePlacement,
  type PlacementQuestion,
} from '../services/placement';
import Placement from '../features/roadmap/Placement';
import Roadmap from '../features/roadmap/Roadmap';
import Dashboard from '../features/dashboard/Dashboard';
import Reading from '../features/reading/Reading';
import {
  gateQuiz,
  type DayNode,
  type GateNode,
  type LessonActivity,
  type WordsActivity,
} from '../services/journey';
import { studyScope } from '../services/vocabularyStudy';
import { finishing, journeyFor, seeded } from './journey';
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

test('the level check asks seven questions from the self-rated level, a level up after a right answer and down after a wrong one', () => {
  // A learner who answers right up to `top` and wrong above it (null: wrong everywhere).
  const take = (
    selfLevel: Parameters<typeof nextPlacementQuestion>[2],
    top: PlacementQuestion['level'] | null,
  ) => {
    const asked: PlacementQuestion[] = [];
    const answers: number[] = [];
    while (asked.length < PLACEMENT_QUESTIONS) {
      const q = nextPlacementQuestion(asked, answers, selfLevel, () => 0.5);
      const knows = top !== null && LEVELS.indexOf(q.level) <= LEVELS.indexOf(top);
      asked.push(q);
      answers.push(knows ? q.answer : (q.answer + 1) % q.options.length);
    }
    const result = scorePlacement(asked, answers);
    return {
      asked,
      levels: asked.map((q) => q.level),
      result,
      path: recommendOnboardingRoadmap(result, selfLevel),
    };
  };

  const b1 = take('intermediate', 'B1');
  expect(b1.levels).toEqual(['B1', 'B2', 'B1', 'B2', 'B1', 'B2', 'B1']);
  expect(b1.asked.map((q) => q.kind)).toEqual([
    'grammar',
    'word',
    'grammar',
    'word',
    'grammar',
    'word',
    'grammar',
  ]);
  expect(new Set(b1.asked.map((q) => q.id)).size).toBe(7);
  for (const q of b1.asked) {
    expect(q.options).toHaveLength(4);
    expect(q.answer).toBeGreaterThanOrEqual(0);
  }
  expect(b1.result).toMatchObject({ level: 'B1', correct: 4, total: 7, score: 57 });
  expect(b1.path.roadmapId).toBe('rm-b1-b2');

  // A strong learner who rated themselves a beginner still climbs from A1 to C1 in seven questions.
  const c1 = take('beginner', 'C1');
  expect(c1.levels).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'C1']);
  expect(c1.path).toEqual({ level: 'C1', roadmapId: 'rm-c1-c2' });

  // An overconfident learner who knows none of it drops to A1 and ends below it.
  const none = take('advanced', null);
  expect(none.levels).toEqual(['B2', 'B1', 'A2', 'A1', 'A1', 'A1', 'A1']);
  expect(none.path).toEqual({ level: null, roadmapId: 'rm-a1-a2' });

  expect(nextPlacementQuestion([], [], 'basic', () => 0.5).level).toBe('A2');
});

test('the estimated level is the highest one passed with every level below it', () => {
  // Five questions per level, easiest first, the right option first.
  const questions = LEVELS.flatMap((level) =>
    Array.from({ length: 5 }, (_, i): PlacementQuestion => ({
      id: `${level}-${i}`,
      level,
      kind: 'grammar',
      prompt: '___',
      options: ['a', 'b', 'c', 'd'],
      answer: 0,
    })),
  );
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

test('a signed-in learner sees the suggested world, the day up next and opens its lesson at its level', async () => {
  useAuth.setState({ email: 'learner@example.test' });
  useApp.setState({
    settings: {
      ...defaults,
      language: 'vi',
      accountEmail: 'learner@example.test',
      placement: { level: 'B1', score: 55, at: Date.now() },
    },
  });
  const journey = journeyFor('rm-b1-b2');
  const day1 = journey.nodes[0] as DayNode;
  const lesson = day1.activities.find((a): a is LessonActivity => a.kind !== 'words')!;
  show(<Roadmap />, '/roadmap');
  expect(
    screen.getByRole('heading', { name: 'Từ B1 lên B2: diễn đạt ý kiến rõ ràng' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Phố cảng.*Gợi ý cho bạn/ })).toHaveAttribute(
    'aria-current',
    'step',
  );
  // Five study days a week and a gate after each week: 60 days and 12 gates for twelve weeks.
  expect(screen.getAllByRole('button', { name: /^Ngày \d+, / })).toHaveLength(60);
  expect(screen.getAllByRole('button', { name: /^Cửa ải/ })).toHaveLength(12);
  expect(await screen.findByRole('button', { name: 'Ngày 1, đang học' })).toHaveAttribute(
    'aria-current',
    'step',
  );
  expect(screen.getByRole('button', { name: 'Ngày 2, chưa mở' })).toBeInTheDocument();

  const panel = screen.getByRole('region', { name: /^Ngày 1/ });
  expect(
    within(panel).getByText(
      (_, el) => el?.tagName === 'STRONG' && el.textContent === `Đọc: ${lesson.title}`,
    ),
  ).toBeInTheDocument();
  await userEvent.click(within(panel).getByRole('button', { name: 'Mở bài' }));
  expect(screen.getByTestId('where')).toHaveTextContent(
    lesson.kind === 'tense'
      ? `/grammar?part=tenses&tense=${lesson.lessonId}`
      : `/${lesson.kind}?lesson=${lesson.lessonId}`,
  );
  expect(useApp.getState().level).toBe(lesson.level);

  await userEvent.click(screen.getByRole('button', { name: 'Theo lộ trình này' }));
  await waitFor(() => expect(useApp.getState().settings.roadmap?.id).toBe('rm-b1-b2'));
});

test("a day's words open the same vocabulary group on the vocabulary page", async () => {
  useAuth.setState({ email: 'learner@example.test' });
  useApp.setState({
    settings: {
      ...defaults,
      language: 'vi',
      accountEmail: 'learner@example.test',
      placement: { level: 'A2', score: 40, at: Date.now() },
      roadmap: { id: 'rm-a2-b1', done: {} },
    },
  });
  const words = (journeyFor('rm-a2-b1').nodes[0] as DayNode).activities[0] as WordsActivity;
  show(<Roadmap />, '/roadmap');
  const panel = await screen.findByRole('region', { name: /^Ngày 1/ });
  await userEvent.click(within(panel).getByRole('button', { name: 'Học từ' }));
  await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/vocabulary$/));
  expect(useApp.getState()).toMatchObject({ level: words.level, topic: words.topic });
  expect(await db.vocabularyStudy.get(studyScope(words.level, words.topic))).toMatchObject({
    selectedGroupId: words.groupId,
  });
});

test('finished days lead to the week gate, and passing it opens the next week', async () => {
  useAuth.setState({ email: 'learner@example.test' });
  useApp.setState({
    settings: {
      ...defaults,
      language: 'vi',
      accountEmail: 'learner@example.test',
      placement: { level: 'A1', score: 20, at: Date.now() },
      roadmap: { id: 'rm-a1-a2', done: {} },
    },
  });
  const journey = journeyFor('rm-a1-a2');
  const gate = journey.nodes[5] as GateNode;
  await db.attempts.bulkAdd(finishing(journey.nodes.slice(0, 5)));
  show(<Roadmap />, '/roadmap');
  expect(await screen.findByRole('button', { name: 'Cửa ải 1, đang chờ bạn' })).toHaveAttribute(
    'aria-current',
    'step',
  );
  expect(screen.getByRole('button', { name: 'Ngày 5, đã xong' })).toBeInTheDocument();

  // The gate draws its questions with Math.random; the same seed lets the test know the answers.
  const questions = gateQuiz(gate, seeded(7));
  vi.spyOn(Math, 'random').mockImplementation(seeded(7));
  await userEvent.click(screen.getByRole('button', { name: 'Vào cửa ải 1' }));
  const panel = screen.getByRole('region', { name: /^Cửa ải 1/ });
  await userEvent.click(within(panel).getByRole('button', { name: 'Vào cửa ải' }));
  for (const [i, question] of questions.entries()) {
    expect(within(panel).getByText(question.word.word)).toBeInTheDocument();
    await userEvent.click(
      within(panel).getByRole('button', { name: question.options[question.answer] }),
    );
    await userEvent.click(
      within(panel).getByRole('button', {
        name: i + 1 < questions.length ? 'Câu tiếp' : 'Xem kết quả',
      }),
    );
  }
  vi.restoreAllMocks();
  expect(await within(panel).findByText('Qua cửa ải! Tuần 2 đã mở.')).toBeInTheDocument();
  const saved = await db.attempts.filter((a) => a.label === gate.label).toArray();
  expect(saved).toMatchObject([{ skill: 'vocabulary', score: 100 }]);
  expect(await screen.findByRole('button', { name: 'Ngày 6, đang học' })).toHaveAttribute(
    'aria-current',
    'step',
  );
});

test('guests try Day 1 and are asked to sign in for its lesson and for the days after it', async () => {
  useAuth.setState({ email: null });
  useApp.setState({
    settings: {
      ...defaults,
      language: 'vi',
      placement: { level: 'B1', score: 55, at: Date.now() },
      roadmap: { id: 'rm-b1-b2', done: {} },
    },
  });
  show(<Roadmap />, '/roadmap');
  expect(screen.getByText(/Chế độ chưa đăng nhập/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Đăng nhập ngay' })).toHaveAttribute(
    'href',
    '/login?next=/roadmap',
  );

  // Day 1: the words open for a guest; the lesson page needs an account.
  const day1 = await screen.findByRole('region', { name: /^Ngày 1/ });
  expect(within(day1).getByRole('button', { name: 'Học từ' })).toBeEnabled();
  expect(within(day1).getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
    'href',
    '/login?next=/roadmap',
  );

  await userEvent.click(screen.getByRole('button', { name: 'Ngày 2, cần đăng nhập' }));
  const day2 = screen.getByRole('region', { name: /^Ngày 2/ });
  expect(within(day2).queryByRole('button', { name: 'Học từ' })).toBeNull();
  expect(within(day2).getByText(/Khách học thử được Ngày 1/)).toBeInTheDocument();
});

test('a lesson link from the map opens that lesson directly', async () => {
  useAuth.setState({ email: 'learner@example.test' });
  const lesson = readings[7];
  show(<Reading />, `/reading?lesson=${lesson.id}`);
  expect(await screen.findByRole('heading', { name: lesson.title })).toBeInTheDocument();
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

test('the overview shows the path the level test chose and opens its next day on the map', async () => {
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
  // A1 to C2 with the tested level marked, A1–A2 reached and B2 as the goal.
  const ladder = within(card).getByRole('list', { name: 'Các trình độ từ A1 đến C2' });
  expect(within(ladder).getAllByRole('listitem')).toHaveLength(6);
  expect(ladder.querySelector('[aria-current="step"]')).toHaveTextContent('B1Trung cấpBạn ở đây');
  expect(within(ladder).getAllByText('Đã đạt')).toHaveLength(2);
  expect(within(ladder).getByText('Mục tiêu').closest('li')).toHaveTextContent(/^B2/);
  expect(within(card).getByText('55/100 điểm', { exact: false })).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: /Bắt đầu lộ trình/ })).toHaveAttribute(
    'href',
    '/roadmap?path=rm-b1-b2',
  );
  expect(within(card).getByText('0/60 ngày · 0/12 cửa ải')).toBeInTheDocument();
  expect(within(card).getByText('Phố cảng · Ngày 1')).toBeInTheDocument();
  await userEvent.click(within(card).getByRole('link', { name: /Học Ngày 1/ }));
  expect(screen.getByTestId('where')).toHaveTextContent('/roadmap?path=rm-b1-b2&node=d1');
});

test('a result from before paths were chosen still shows the suggested path', async () => {
  useApp.setState({
    settings: { ...defaults, language: 'vi', placement: { level: null, score: 0, at: 1 } },
  });
  show(<Dashboard />, '/');
  const card = await screen.findByRole('region', { name: /Lộ trình của bạn: A1 → A2/ });
  // Below A1 nothing is reached yet: the path starts at A1 and aims at A2.
  const ladder = within(card).getByRole('list', { name: 'Các trình độ từ A1 đến C2' });
  expect(ladder.querySelector('[aria-current]')).toBeNull();
  expect(within(ladder).getByText('Xuất phát').closest('li')).toHaveTextContent(/^A1/);
  expect(within(ladder).getByText('Mục tiêu').closest('li')).toHaveTextContent(/^A2/);
  expect(within(card).getByText('Dưới A1')).toBeInTheDocument();
});

test('the overview button opens the map on the path the level test chose', async () => {
  useApp.setState({
    settings: {
      ...defaults,
      language: 'vi',
      placement: { level: 'A2', score: 71, at: 1 },
      roadmap: { id: 'rm-a2-b1', done: {} },
    },
  });
  show(<Dashboard />, '/');
  const card = await screen.findByRole('region', { name: /Lộ trình của bạn: A2 → B1/ });
  await userEvent.click(within(card).getByRole('link', { name: /Bắt đầu lộ trình/ }));
  expect(screen.getByTestId('where')).toHaveTextContent(/^\/roadmap\?path=rm-a2-b1$/);
});

test('roadmap hero displays scenic artwork, A1-C2 level spectrum, illustrated stages, and motto footer', async () => {
  useAuth.setState({ email: 'learner@example.test' });
  useApp.setState({
    settings: {
      ...defaults,
      language: 'vi',
      accountEmail: 'learner@example.test',
      placement: { level: 'A1', score: 34, at: Date.now() },
      roadmap: { id: 'rm-a1-a2', done: {} },
    },
  });
  const { container } = show(<Roadmap />, '/roadmap');
  const heading = await screen.findByRole('heading', {
    name: roadmaps[0].title.vi,
  });
  const hero = heading.closest('section');
  expect(hero).not.toBeNull();
  expect(hero!.querySelector('img.rm-hero-backdrop')).toHaveAttribute(
    'src',
    '/art/overview-sky.jpg',
  );
  const ladder = within(hero!).getByRole('list', { name: 'Các trình độ từ A1 đến C2' });
  expect(within(ladder).getAllByRole('listitem')).toHaveLength(6);
  expect(ladder.querySelector('[aria-current="step"]')).toHaveTextContent('A1Mới bắt đầuBạn ở đây');

  const stageNav = screen.getByRole('navigation', { name: 'Chuyển nhanh theo chặng' });
  const stageButtons = within(stageNav).getAllByRole('button');
  expect(stageButtons).toHaveLength(4);
  for (const btn of stageButtons) {
    expect(btn.querySelector('.rm-stage-art svg')).not.toBeNull();
  }
  expect(container.querySelectorAll('.rm-stage-zone')).toHaveLength(4);
  expect(container.querySelectorAll('.rm-sign-art svg')).toHaveLength(4);
  expect(container.querySelector('.rm-node[data-node="d2"] .rm-node-face')).toHaveTextContent('2');
  expect(container.querySelector('.rm-node[data-node="d2"] .rm-node-lock')).not.toBeNull();
  expect(container.querySelector('.rm-motto')).toHaveTextContent('Học hôm nay – Vững tương lai!');
});
