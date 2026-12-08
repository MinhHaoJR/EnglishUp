import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { useApp } from '../app/store';
import { exams } from '../features/vstep/exams';
import MockTest from '../features/vstep/MockTest';
import { useAuth } from '../services/auth';
import { db, defaults, resetData } from '../services/storage';
import { SECTION_MINUTES } from '../services/vstep';

beforeEach(async () => {
  await resetData();
  const viSettings = { ...defaults, language: 'vi' as const };
  await db.settings.put(viSettings);
  useApp.setState({ settings: viSettings, ready: true, error: '' });
  useAuth.setState({ email: null });
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('MockTest displays VSTEP 4-skill timings/scoring, runs full-screen 4-part exam with Nộp bài, then shows Kết thúc bài thi and exits to scoring screen', async () => {
  const user = userEvent.setup();
  const reqFs = vi.fn(() => Promise.resolve());
  const exitFs = vi.fn(() => Promise.resolve());
  Object.defineProperty(document.documentElement, 'requestFullscreen', {
    configurable: true,
    value: reqFs,
  });

  render(
    <MemoryRouter>
      <MockTest />
    </MemoryRouter>,
  );

  // Hub shows all 4 skills with official VSTEP durations & scoring rules.
  expect(screen.getByRole('heading', { name: 'Thi thử VSTEP' })).toBeInTheDocument();
  expect(screen.getByText('40 phút')).toBeInTheDocument();
  expect(screen.getAllByText('60 phút')).toHaveLength(2);
  expect(screen.getByText('12 phút')).toBeInTheDocument();
  expect(screen.getByText(/Bậc 3 \(B1\)/)).toBeInTheDocument();

  const startBtn = screen.getByRole('button', { name: 'Bắt đầu thi' });
  await user.click(startBtn);
  expect(reqFs).toHaveBeenCalledTimes(1);

  // Full-screen ExamRoom starts immediately on Section 1: Listening (40:00).
  const examDialog = screen.getByRole('dialog', { name: 'Thi thử VSTEP' });
  expect(examDialog).toHaveClass('study-focus');
  expect(within(examDialog).getByRole('progressbar', { name: /Nghe/ })).toHaveAttribute(
    'aria-valuetext',
    expect.stringMatching(/Còn 40:00|Còn 39:5/),
  );

  // Pick correct answer for Q1 in Listening and submit Listening -> moves straight to Reading (60:00).
  const firstListeningQ = exams[0].listening[0].questions[0];
  await user.click(
    within(examDialog).getByRole('radio', { name: new RegExp(firstListeningQ.answers[0]) }),
  );
  await user.click(within(examDialog).getByRole('button', { name: /Nộp/ }));
  await user.click(within(examDialog).getByRole('button', { name: 'Xác nhận nộp' }));

  // Section 2: Reading (60:00).
  expect(within(examDialog).getByRole('progressbar', { name: /Đọc/ })).toHaveAttribute(
    'aria-valuetext',
    expect.stringMatching(/Còn 60:00|Còn 59:5/),
  );
  const firstReadingQ = exams[0].reading[0].questions[0];
  await user.click(
    within(examDialog).getByRole('radio', { name: new RegExp(firstReadingQ.answers[0]) }),
  );
  await user.click(within(examDialog).getByRole('button', { name: /Nộp/ }));
  await user.click(within(examDialog).getByRole('button', { name: 'Xác nhận nộp' }));

  // Section 3: Writing (60:00).
  expect(within(examDialog).getByRole('progressbar', { name: /Viết/ })).toHaveAttribute(
    'aria-valuetext',
    expect.stringMatching(/Còn 60:00|Còn 59:5/),
  );
  await user.type(
    within(examDialog).getByLabelText('Bài làm 1'),
    'Dear Mark, I am writing to share ideas for our Friday club meetings because students enjoy active discussions.',
  );
  await user.click(within(examDialog).getByRole('button', { name: /Nộp/ }));
  await user.click(within(examDialog).getByRole('button', { name: 'Xác nhận nộp' }));

  // Section 4: Speaking (12:00 fallback text mode in headless jsdom without SpeechRecognition).
  expect(within(examDialog).getByRole('progressbar', { name: /Nói/ })).toHaveAttribute(
    'aria-valuetext',
    expect.stringMatching(/Còn 12:00|Còn 11:5/),
  );
  await user.type(
    within(examDialog).getByLabelText('Câu trả lời phần Nói của bạn'),
    'I usually spend my free time reading English articles and playing badminton because it relaxes me.',
  );
  await user.click(within(examDialog).getByRole('button', { name: /Nộp/ }));
  await user.click(within(examDialog).getByRole('button', { name: 'Xác nhận nộp' }));

  // After all 4 sections submitted, shows "Kết thúc bài thi" inside the full-screen exam room.
  expect(
    within(examDialog).getByRole('heading', { name: 'Đã hoàn thành bài thi thử VSTEP' }),
  ).toBeInTheDocument();
  const finishBtn = within(examDialog).getByRole('button', { name: 'Kết thúc bài thi' });

  // Simulate active fullscreen on exit.
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    value: document.documentElement,
  });
  Object.defineProperty(document, 'exitFullscreen', {
    configurable: true,
    value: exitFs,
  });

  await user.click(finishBtn);

  // Exits full-screen dialog cleanly into the VSTEP score report screen.
  expect(exitFs).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog', { name: 'Thi thử VSTEP' })).toBeNull();
  expect(screen.getByRole('heading', { name: 'Màn hình tính điểm VSTEP' })).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: /Điểm thi thử: .*\/10/ })).toBeInTheDocument();
  expect(screen.getAllByText('1/35 câu đúng').length).toBeGreaterThanOrEqual(1);
  expect(screen.getAllByText('1/40 câu đúng').length).toBeGreaterThanOrEqual(1);

  // Persists attempts across skills in Dexie.
  await waitFor(async () => {
    const attempts = await db.attempts.toArray();
    expect(attempts.map((a) => a.skill).sort()).toEqual([
      'listening',
      'reading',
      'speaking',
      'writing',
    ]);
  });
});

test('Listening section auto-submits when its 40-minute VSTEP clock runs out and moves to Reading', async () => {
  vi.useFakeTimers();
  render(
    <MemoryRouter>
      <MockTest />
    </MemoryRouter>,
  );

  await act(async () => {
    screen.getByRole('button', { name: 'Bắt đầu thi' }).click();
  });

  const examDialog = screen.getByRole('dialog', { name: 'Thi thử VSTEP' });
  expect(within(examDialog).getByRole('progressbar', { name: /Nghe/ })).toBeInTheDocument();

  // Advance clock past Listening's 40 minutes.
  await act(async () => {
    vi.advanceTimersByTime(SECTION_MINUTES.listening * 60_000 + 500);
  });

  expect(within(examDialog).getByRole('progressbar', { name: /Đọc/ })).toBeInTheDocument();
  expect(within(examDialog).getByRole('status')).toHaveTextContent(/Hết giờ phần Nghe/);
});
