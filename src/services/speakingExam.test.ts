import { AuthError } from './auth';
import {
  bandScore,
  ExamError,
  errorKind,
  finishExam,
  reportText,
  sendAnswer,
  startExam,
  type ExamReport,
} from './speakingExam';

const authFetch = vi.hoisted(() => vi.fn());
vi.mock('./auth', async (original) => ({
  ...(await original<typeof import('./auth')>()),
  authFetch,
}));
afterEach(() => authFetch.mockReset());

const report: ExamReport = {
  overall: 6.5,
  criteria: [
    { key: 'fluency', band: 6, comment: 'Khá liền mạch.' },
    { key: 'lexical', band: 7, comment: 'Từ vựng tốt.' },
    { key: 'grammar', band: 6, comment: 'Sai thì.' },
    { key: 'pronunciation', band: 7, comment: 'Rõ.' },
  ],
  summary: 'Tốt.',
  strengths: [],
  pronunciation: 'Luyện âm th.',
  sounds: [],
  answers: [{ turn: 2, comment: 'Thêm ví dụ.', better: 'I like it because it is calm.' }],
  skills: [{ key: 'extend', why: 'Câu trả lời ngắn.' }],
  stats: { speakingSeconds: 40, words: 80, wordsPerMinute: 120, fillers: 1, longPauses: 0 },
};

test('starts, sends each answer as WAV and asks for the marking, as the signed-in learner', async () => {
  authFetch
    .mockResolvedValueOnce(
      Response.json({
        id: 'exam-1',
        mode: 'full',
        prompt: {
          part: 1,
          text: 'Hello. Where is your hometown?',
          question: 'Where is your hometown?',
          answerSeconds: 45,
        },
        questions: 10,
        examsLeft: 2,
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        transcript: 'Hanoi.',
        seconds: 3.2,
        closing: 'Thank you.',
        answered: 10,
        questions: 10,
      }),
    )
    .mockResolvedValueOnce(Response.json(report));

  const started = await startExam('full', 'vi');
  expect(started.prompt.prepSeconds).toBe(0);
  expect(authFetch).toHaveBeenLastCalledWith(
    '/api/speaking/exam',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ mode: 'full', language: 'vi' }),
    }),
  );

  const wav = new Blob(['RIFF'], { type: 'audio/wav' });
  const heard = await sendAnswer('exam-1', wav);
  expect(heard.next).toBeUndefined();
  expect(heard.closing).toBe('Thank you.');
  const [path, init] = authFetch.mock.calls[1];
  expect(path).toBe('/api/speaking/exam/exam-1/answer');
  expect(init.body).toBe(wav);
  expect(init.headers).toEqual({ 'Content-Type': 'audio/wav' });

  const marked = await finishExam('exam-1', 88);
  expect(marked.stats.facePresence).toBeUndefined();
  expect(authFetch.mock.calls[2][1].body).toBe(JSON.stringify({ facePresence: 88 }));
});

test('each refusal becomes a reason the room can explain', async () => {
  expect([401, 429, 404, 422, 409, 400, 413, 503, 502].map(errorKind)).toEqual([
    'signin',
    'limit',
    'expired',
    'short',
    'busy',
    'invalid',
    'invalid',
    'unavailable',
    'unavailable',
  ]);
  authFetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
  await expect(startExam('short', 'en')).rejects.toEqual(new ExamError('limit'));
  authFetch.mockRejectedValueOnce(new AuthError('network'));
  await expect(startExam('short', 'en')).rejects.toMatchObject({ kind: 'network' });
  authFetch.mockRejectedValueOnce(new AuthError('invalid'));
  await expect(startExam('short', 'en')).rejects.toMatchObject({ kind: 'signin' });
  // A reply that is not the expected shape is refused rather than shown half-read.
  authFetch.mockResolvedValueOnce(Response.json({ id: 'x' }));
  await expect(startExam('short', 'en')).rejects.toMatchObject({ kind: 'invalid' });
});

test('the saved report numbers only the answers the examiner heard, as the server does', () => {
  const bi = (_vi: string, en: string) => en;
  const text = reportText(
    report,
    [
      { who: 'examiner', part: 1, text: 'Where is your hometown?' },
      { who: 'learner', part: 1, text: '' },
      { who: 'examiner', part: 1, text: 'Sorry, I didn’t catch that.' },
      { who: 'learner', part: 1, text: 'Hanoi.' },
      { who: 'examiner', part: 1, text: 'What do you like about it?' },
      { who: 'learner', part: 1, text: 'It is calm.' },
    ],
    'short',
    bi,
    new Date(2026, 11, 1),
  );
  expect(text).toContain('Estimated band: 6.5');
  expect(text).toContain('You: (no answer heard)');
  expect(text).toContain('You [1]: Hanoi.');
  expect(text).toContain(
    'You [2]: It is calm.\n  → Thêm ví dụ.\n  Better: I like it because it is calm.',
  );
  expect(text).toContain('- Extending answers with reasons and examples: Câu trả lời ngắn.');
});

test('a band becomes a percentage for the shared attempt log', () => {
  expect([0, 4.5, 6.5, 9, 12].map(bandScore)).toEqual([0, 50, 72, 100, 100]);
});
