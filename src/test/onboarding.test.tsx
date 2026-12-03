import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from '../app/store';
import { roadmaps } from '../data/content';
import Onboarding from '../features/onboarding/Onboarding';
import { recommendOnboardingRoadmap, type PlacementResult } from '../services/placement';
import { useAuth } from '../services/auth';
import { db, defaults, resetData } from '../services/storage';

function LocationProbe() {
  const { pathname } = useLocation();
  return <div data-testid="where">{pathname}</div>;
}

beforeEach(async () => {
  await resetData();
  await db.settings.put({ ...defaults, language: 'vi', theme: 'light' });
  useApp.setState({
    settings: { ...defaults, language: 'vi', theme: 'light' },
    ready: true,
    error: '',
  });
});

function showOnboarding(entry = '/onboarding') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <LocationProbe />
      <Routes>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/" element={<h1>Góc học tập</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

test('mandatory onboarding sequence requires survey choices and MCQs before moving into the learning workspace', async () => {
  showOnboarding();

  // Step 1/3: Goal question renders Duolingo-style mascot + speech bubble and cannot be skipped.
  expect(document.querySelector('svg.tutor-avatar')).not.toBeNull();
  expect(document.querySelector('.duo-bubble')).not.toBeNull();
  expect(screen.getByRole('heading', { name: 'Bạn học tiếng Anh để làm gì?' })).toBeInTheDocument();
  const nextBtn1 = screen.getByRole('button', { name: 'Tiếp tục' });
  expect(nextBtn1).toBeDisabled();
  await userEvent.click(screen.getByRole('radio', { name: /Công việc & sự nghiệp/ }));
  expect(nextBtn1).toBeEnabled();
  await userEvent.click(nextBtn1);

  // Step 2/3: Back arrow returns to Step 1 preserving choice; then proceed with Basic tier.
  expect(
    screen.getByRole('heading', { name: 'Trình độ hiện tại của bạn ở mức nào?' }),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
  expect(screen.getByRole('radio', { name: /Công việc & sự nghiệp/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
  expect(screen.getByRole('radio', { name: /Mới bắt đầu hoàn toàn/ })).toBeInTheDocument();
  const basicChoice = screen.getByRole('radio', { name: /Biết tiếng Anh cơ bản/ });
  const nextBtn2 = screen.getByRole('button', { name: 'Tiếp tục' });
  expect(nextBtn2).toBeDisabled();
  await userEvent.click(basicChoice);
  await userEvent.click(nextBtn2);

  // Step 3/3: Daily commitment hours per day.
  expect(
    screen.getByRole('heading', { name: 'Bạn có thể học bao nhiêu tiếng một ngày?' }),
  ).toBeInTheDocument();
  const startQuizBtn = screen.getByRole('button', { name: 'Làm câu hỏi đánh giá bắt buộc' });
  expect(startQuizBtn).toBeDisabled();
  await userEvent.click(screen.getByRole('radio', { name: /1 tiếng \/ ngày/ }));
  await userEvent.click(startQuizBtn);

  // Phase 2/2: 7 mandatory adaptive multiple-choice questions with NO skip button.
  expect(screen.queryByRole('button', { name: /Bỏ qua/ })).toBeNull();
  for (let i = 0; i < 7; i++) {
    expect(screen.getByText(`Câu ${i + 1}/7`)).toBeInTheDocument();
    const choices = screen
      .getAllByRole('button')
      .filter((btn) => /^[ABCD]/.test(btn.textContent ?? ''));
    await userEvent.click(choices[0]);
  }

  // The result waits on screen, already saved, until the learner starts the path.
  const heading = await screen.findByRole('heading', { name: /^Trình độ của bạn: / });
  const start = screen.getByRole('button', { name: 'Bắt đầu lộ trình' });
  await waitFor(() => expect(start).toBeEnabled());
  expect(heading).toHaveFocus();
  expect(screen.getByTestId('where')).toHaveTextContent('/onboarding');

  const saved = useApp.getState().settings;
  expect(saved.dailyGoal).toBe(60);
  expect(saved.onboarding).toMatchObject({
    purpose: 'work',
    selfLevel: 'basic',
    dailyMinutes: 60,
    version: 2,
  });
  expect(saved.placement).toBeDefined();
  expect(saved.roadmap?.id).toBeDefined();
  expect((await db.attempts.toArray()).map((a) => a.skill)).toEqual(['grammar']);

  // It shows the level found, where it sits from A1 to C2, and the path that level chose.
  const level = saved.placement!.level;
  expect(heading).toHaveTextContent(`Trình độ của bạn: ${level ?? 'Dưới A1'}`);
  expect(screen.getByText(/^Đúng [0-7]\/7 câu$/)).toBeInTheDocument();
  const ladder = screen.getByRole('list', { name: 'Các trình độ từ A1 đến C2' });
  expect(within(ladder).getAllByRole('listitem')).toHaveLength(6);
  if (level) expect(ladder.querySelector('[aria-current="step"]')).toHaveTextContent(level);
  const path = roadmaps.find((r) => r.id === saved.roadmap?.id)!;
  expect(screen.getByText(path.title.vi)).toBeInTheDocument();

  await userEvent.click(start);
  await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/));
  expect(await screen.findByRole('heading', { name: 'Góc học tập' })).toBeInTheDocument();
});

test('recommendOnboardingRoadmap adjusts starter roadmap using self-rating and score', () => {
  const mk = (level: PlacementResult['level'], score: number): PlacementResult => ({
    level,
    score,
    correct: Math.round((score / 100) * 7),
    total: 7,
    perLevel: [],
  });

  expect(recommendOnboardingRoadmap(mk(null, 20), 'beginner')).toEqual({
    level: null,
    roadmapId: 'rm-a1-a2',
  });
  expect(recommendOnboardingRoadmap(mk('A2', 68), 'advanced')).toEqual({
    level: 'B1',
    roadmapId: 'rm-b1-b2',
  });
  expect(recommendOnboardingRoadmap(mk('B1', 75), 'advanced')).toEqual({
    level: 'B2',
    roadmapId: 'rm-b2-c1',
  });
});

test('signed-in account completing onboarding stamps accountEmail and syncs before entering workspace', async () => {
  localStorage.setItem(
    'englishup.session',
    JSON.stringify({
      email: 'newuser@example.test',
      accessToken: 'tok',
      refreshToken: 'ref',
      expiresAt: Date.now() + 3600_000,
    }),
  );
  useAuth.setState({ email: 'newuser@example.test' });
  const fetchMock = vi.fn((url: string) => {
    if (url === '/api/sync') {
      return Promise.resolve(
        new Response(JSON.stringify({ serverTime: 100, attempts: [], records: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }
    if (url === '/api/points') {
      return Promise.resolve(
        new Response(JSON.stringify({ total: 0, streak: 0, badges: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }
    return Promise.resolve(new Response('{}', { status: 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  try {
    showOnboarding();
    await userEvent.click(screen.getByRole('radio', { name: /Học tập & chứng chỉ/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    await userEvent.click(screen.getByRole('radio', { name: /Mới bắt đầu hoàn toàn/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    await userEvent.click(screen.getByRole('radio', { name: /30 phút \/ ngày/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Làm câu hỏi đánh giá bắt buộc' }));
    for (let i = 0; i < 7; i++) {
      const choices = screen
        .getAllByRole('button')
        .filter((btn) => /^[ABCD]/.test(btn.textContent ?? ''));
      await userEvent.click(choices[0]);
    }
    const start = await screen.findByRole('button', { name: 'Bắt đầu lộ trình' });
    await waitFor(() => expect(start).toBeEnabled());
    await userEvent.click(start);
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/));
    expect(useApp.getState().settings.accountEmail).toBe('newuser@example.test');
    // The account copy is sent in the background once the result is saved.
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => url === '/api/sync')).toBe(true),
    );
  } finally {
    vi.unstubAllGlobals();
    useAuth.setState({ email: null });
  }
});
