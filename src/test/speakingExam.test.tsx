import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useApp } from '../app/store';
import ExamRoom from '../features/speaking/exam/ExamRoom';
import { useAuth } from '../services/auth';
import type { SilenceState } from '../services/examAudio';
import { ExamError, type ExamReport } from '../services/speakingExam';
import { db, defaults, resetData } from '../services/storage';

const exam = vi.hoisted(() => ({
  startExam: vi.fn(),
  sendAnswer: vi.fn(),
  finishExam: vi.fn(),
  examStatus: vi.fn(),
}));
vi.mock('../services/speakingExam', async (original) => ({
  ...(await original<typeof import('../services/speakingExam')>()),
  ...exam,
}));

const voice = vi.hoisted(() => ({
  spoken: [] as string[],
  examinerVoices: vi.fn(async () => ({ server: false, options: [] })),
  speakExaminer: vi.fn(),
  stopExaminer: vi.fn(),
}));
vi.mock('../services/examinerVoice', () => voice);

const audio = vi.hoisted(() => ({
  onLevel: [] as ((level: number, state: SilenceState, quiet: number) => void)[],
  recordAnswer: vi.fn(),
}));
vi.mock('../services/examAudio', async (original) => ({
  ...(await original<typeof import('../services/examAudio')>()),
  recordAnswer: audio.recordAnswer,
}));

vi.mock('../services/faceWatch', async (original) => ({
  ...(await original<typeof import('../services/faceWatch')>()),
  startFaceWatch: vi.fn(async (_video, _tally, _counting, onState: (state: string) => void) => {
    onState('present');
    return { stop: vi.fn() };
  }),
}));

const report: ExamReport = {
  overall: 6.5,
  criteria: [
    { key: 'fluency', band: 6, comment: 'You kept going without long pauses.' },
    { key: 'lexical', band: 7, comment: 'Good range for familiar topics.' },
    { key: 'grammar', band: 6, comment: 'Some tense mistakes: "I am live".' },
    { key: 'pronunciation', band: 7, comment: 'Clear overall.' },
  ],
  summary: 'A solid Part 1.',
  strengths: ['Relevant answers.'],
  pronunciation: 'Practise the th sound.',
  sounds: [{ word: 'think', heard: 'tink', kind: 'th', count: 2 }],
  answers: [{ turn: 2, comment: 'Give a reason.', better: 'It is calm, so I can study well.' }],
  skills: [{ key: 'extend', why: 'Your answers were short.' }],
  stats: { speakingSeconds: 10, words: 12, wordsPerMinute: 72, fillers: 0, longPauses: 0 },
};

const firstPrompt = {
  part: 1,
  text: 'Hello. Let’s talk about your hometown. Where is your hometown?',
  question: 'Where is your hometown?',
  answerSeconds: 45,
  prepSeconds: 0,
};
const secondPrompt = {
  part: 1,
  text: 'All right. What do you like most about living there?',
  question: 'What do you like most about living there?',
  answerSeconds: 45,
  prepSeconds: 0,
};

beforeEach(async () => {
  // Call histories and queued replies must not carry over from the previous test.
  vi.clearAllMocks();
  Object.values(exam).forEach((mock) => mock.mockReset());
  await resetData();
  useApp.setState({ settings: { ...defaults, language: 'en' }, ready: true });
  useAuth.setState({ email: 'learner@example.test' });
  voice.spoken.length = 0;
  voice.speakExaminer.mockImplementation((text: string, options: { onEnd: () => void }) => {
    voice.spoken.push(text);
    setTimeout(options.onEnd, 0);
    return { stop: vi.fn() };
  });
  audio.onLevel.length = 0;
  audio.recordAnswer.mockImplementation(
    (
      _stream: MediaStream,
      options: { onLevel: (l: number, s: SilenceState, q: number) => void },
    ) => {
      audio.onLevel.push(options.onLevel);
      return {
        stop: vi.fn(async () => ({ wav: new Blob(['wav'], { type: 'audio/wav' }), seconds: 3 })),
        cancel: vi.fn(),
      };
    },
  );
  exam.examStatus.mockResolvedValue({ examsLeft: 3, examsPerDay: 3 });
  const track = (kind: string) => ({ kind, stop: vi.fn() });
  const stream = {
    getTracks: () => [track('audio'), track('video')],
    getAudioTracks: () => [track('audio')],
    getVideoTracks: () => [track('video')],
  };
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => stream) },
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  useAuth.setState({ email: null });
});

function openRoom() {
  render(
    <MemoryRouter>
      <ExamRoom />
    </MemoryRouter>,
  );
}

async function startShortTest() {
  openRoom();
  expect(await screen.findByText('3 tests left today.')).toBeInTheDocument();
  const start = screen.getByRole('button', { name: 'Start the test' });
  // Without a microphone there is no test.
  expect(start).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Turn on camera and microphone' }));
  expect(await screen.findByText('Microphone: on')).toBeInTheDocument();
  expect(await screen.findByText('Face in view')).toBeInTheDocument();
  fireEvent.click(start);
}

test('a learner answers aloud, sees the conversation written down, then gets the marked result', async () => {
  exam.startExam.mockResolvedValue({
    id: 'exam-1',
    mode: 'short',
    prompt: firstPrompt,
    questions: 5,
    examsLeft: 2,
  });
  exam.sendAnswer
    .mockResolvedValueOnce({
      transcript: 'I live in Hanoi.',
      seconds: 4,
      next: secondPrompt,
      answered: 1,
      questions: 5,
    })
    .mockResolvedValueOnce({
      transcript: 'It is calm and the food is cheap.',
      seconds: 6,
      closing: 'Thank you. That is the end of the speaking test.',
      answered: 5,
      questions: 5,
    });
  exam.finishExam.mockResolvedValue(report);

  await startShortTest();
  expect(exam.startExam).toHaveBeenCalledWith('short', 'en');
  // The examiner reads the question, then the microphone opens for the answer.
  const finished = await screen.findByRole('button', { name: "I've finished" });
  expect(voice.spoken[0]).toBe(firstPrompt.text);
  expect(screen.getByText('Where is your hometown?')).toBeInTheDocument();
  const script = screen.getByRole('region', { name: 'Conversation' });
  expect(within(script).getByText(firstPrompt.text)).toBeInTheDocument();

  fireEvent.click(finished);
  expect(await within(script).findByText('I live in Hanoi.')).toBeInTheDocument();
  expect(exam.sendAnswer).toHaveBeenCalledWith('exam-1', expect.any(Blob));
  expect(await screen.findByText('What do you like most about living there?')).toBeInTheDocument();

  // Four quiet seconds after speaking send the second answer by themselves.
  await waitFor(() => expect(audio.onLevel).toHaveLength(2));
  audio.onLevel[1](0.001, 'done', 4000);

  const result = await screen.findByRole('heading', { name: 'Your speaking result' });
  await waitFor(() => expect(result).toHaveFocus());
  expect(voice.spoken).toContain('Thank you. That is the end of the speaking test.');
  expect(exam.finishExam).toHaveBeenCalledWith('exam-1', null);
  expect(screen.getByText('6.5')).toBeInTheDocument();
  expect(screen.getByText('Practise the th sound.')).toBeInTheDocument();
  expect(screen.getByText('“tink”')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Practise/ })).toHaveAttribute('href', '/speaking');
  // The answer the examiner commented on carries the comment and a better version.
  expect(within(script).getByText('Give a reason.')).toBeInTheDocument();
  expect(within(script).getByText('It is calm, so I can study well.')).toBeInTheDocument();

  await waitFor(async () => expect(await db.attempts.count()).toBe(1));
  const [attempt] = await db.attempts.toArray();
  expect(attempt).toMatchObject({ skill: 'speaking', score: 72 });
  expect(attempt.label).toContain('band 6.5');
});

test('an answer the AI could not hear can be sent again, and ending early with one answer explains why', async () => {
  exam.startExam.mockResolvedValue({
    id: 'exam-2',
    mode: 'short',
    prompt: firstPrompt,
    questions: 5,
    examsLeft: 2,
  });
  exam.sendAnswer.mockRejectedValueOnce(new ExamError('unavailable')).mockResolvedValueOnce({
    transcript: 'Da Nang.',
    seconds: 2,
    next: secondPrompt,
    answered: 1,
    questions: 5,
  });

  await startShortTest();
  fireEvent.click(await screen.findByRole('button', { name: "I've finished" }));
  expect(await screen.findByText(/The AI examiner is busy/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Da Nang.')).toBeInTheDocument();
  // The same recording went twice: nothing was recorded again.
  expect(exam.sendAnswer.mock.calls[1][1]).toBe(exam.sendAnswer.mock.calls[0][1]);

  fireEvent.click(await screen.findByRole('button', { name: 'End the test' }));
  expect(screen.getByText(/At least 2 answers are needed/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'End' }));
  expect(await screen.findByRole('heading', { name: 'Get the room ready' })).toBeInTheDocument();
  expect(screen.getByText('At least 2 answers are needed for a result.')).toBeInTheDocument();
  expect(exam.finishExam).not.toHaveBeenCalled();
});

test('a learner who is not signed in is asked to sign in first', () => {
  useAuth.setState({ email: null });
  openRoom();
  expect(screen.getByRole('link', { name: 'Sign in to take the test' })).toHaveAttribute(
    'href',
    '/login',
  );
  expect(exam.examStatus).not.toHaveBeenCalled();
});
