import { RuleBasedProvider, countWords, gradeWriting } from './feedback';
import { useAuth } from './auth';
const provider = new RuleBasedProvider();
test('flags Vietnamese learner errors, spacing and capitalization', async () => {
  const report = await provider.evaluate(
    "i am agree. he don't discuss about this. It is more better  now",
    { minWords: 30, maxWords: 60 },
    'vi',
  );
  expect(report.notes.some((x) => x.includes('I agree'))).toBe(true);
  expect(report.notes.some((x) => x.includes('doesn’t'))).toBe(true);
  expect(report.notes.some((x) => x.includes('“Better”'))).toBe(true);
  expect(report.scores.grammar).toBeLessThan(50);
  expect(report.scores.task).toBeLessThan(100);
});
test('checks repetition, linking and sentence variety without external calls', async () => {
  const report = await provider.evaluate(
    'Gardens help people. Gardens give food. Gardens bring friends.',
    { minWords: 5, maxWords: 30 },
    'en',
  );
  expect(report.notes.some((x) => x.includes('gardens'))).toBe(true);
  expect(report.notes.some((x) => x.includes('linking'))).toBe(true);
  expect(report.notes.some((x) => x.includes('lengths'))).toBe(true);
  expect(report.scores.task).toBe(100);
  expect(countWords("I've made progress.")).toBe(3);
});
test('empty writing never receives a positive score', async () => {
  expect((await provider.evaluate('', { minWords: 60, maxWords: 100 }, 'en')).score).toBe(0);
});
test('a very short text cannot score high and every criterion has a comment', async () => {
  const report = await provider.evaluate('My name is An', { minWords: 30, maxWords: 60 }, 'vi');
  expect(report.scores.task).toBe(13);
  expect(report.scores.vocabulary).toBeLessThan(40);
  expect(report.score).toBeLessThan(40);
  expect(report.criteria.map((c) => c.key)).toEqual(['task', 'coherence', 'vocabulary', 'grammar']);
  for (const c of report.criteria) expect(c.comment).not.toBe('');
  expect(report.improvements.join(' ')).toContain('26 từ');
});
test('rule errors quote the learner text', async () => {
  const report = await provider.evaluate(
    'i am agree with you.',
    { minWords: 3, maxWords: 30 },
    'en',
  );
  expect(report.errors.map((e) => e.original)).toEqual(['i am agree', 'i']);
  expect(report.errors[1].correction).toBe('I');
});

describe('gradeWriting', () => {
  const prompt = { id: 'w1', minWords: 3, maxWords: 30 };
  const text = 'Dear Mai, I am agree with your plan.';
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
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
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    useAuth.setState({ email: null });
  });

  test('uses the AI marking when signed in', async () => {
    fetchMock.mockResolvedValue(
      json({
        score: 72,
        cefr: 'A2',
        summary: 'Good start.',
        criteria: [
          { key: 'task', score: 80, comment: 'All points covered.' },
          { key: 'coherence', score: 70, comment: 'Few linking words.' },
          { key: 'vocabulary', score: 68, comment: 'Simple words.' },
          { key: 'grammar', score: 70, comment: 'One error.' },
        ],
        errors: [
          {
            original: 'I am agree',
            correction: 'I agree',
            explanation: 'Agree is a verb.',
            type: 'grammar',
          },
        ],
        strengths: ['Friendly tone.'],
        improvements: ['Add a time.'],
        rewrite: 'Dear Mai, I agree with your plan.',
        gradesLeft: 14,
      }),
    );
    const report = await gradeWriting(text, prompt, 'en');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/writing/feedback',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(report.source).toBe('ai');
    expect(report.score).toBe(72);
    expect(report.scores.vocabulary).toBe(68);
    expect(report.notes).toContain('“I am agree” → “I agree”: Agree is a verb.');
    expect(report.notes).toContain('Task achievement (80): All points covered.');
  });

  test('falls back to the rules and says why', async () => {
    fetchMock.mockResolvedValue(json({}, 429));
    expect(await gradeWriting(text, prompt, 'en')).toMatchObject({
      source: 'rules',
      fallback: 'limit',
    });
    fetchMock.mockResolvedValue(json({}, 503));
    expect(await gradeWriting(text, prompt, 'en')).toMatchObject({ fallback: 'unavailable' });
    fetchMock.mockRejectedValue(new TypeError('offline'));
    expect(await gradeWriting(text, prompt, 'en')).toMatchObject({ fallback: 'unavailable' });
    useAuth.setState({ email: null });
    fetchMock.mockClear();
    expect(await gradeWriting(text, prompt, 'en')).toMatchObject({ fallback: 'signin' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
