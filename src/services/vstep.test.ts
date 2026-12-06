import exams from '../data/vstep.json';
import { vstepExamSchema } from '../data/schema';
import { useAuth } from './auth';
import {
  countCorrect,
  estimateSpeaking,
  estimateWriting,
  gradeProductive,
  objectiveScore,
  overallScore,
  roundHalf,
  SECTION_MINUTES,
  SPEAKING_PARTS,
  speakingScore,
  vstepLevel,
  writingScore,
} from './vstep';

const exam = vstepExamSchema.parse(exams[0]);

test('rounds to the nearest half point, a quarter going up', () => {
  expect([6.24, 6.25, 6.74, 6.75, 3.75, 5.74, 5.75, 8.25].map(roundHalf)).toEqual([
    6, 6.5, 6.5, 7, 4, 5.5, 6, 8.5,
  ]);
  expect([0, 10, -1, 10.4].map(roundHalf)).toEqual([0, 10, 0, 10]);
});

test('listening and reading are the share of right answers out of 10', () => {
  expect(objectiveScore(35, 35)).toBe(10);
  expect(objectiveScore(0, 35)).toBe(0);
  expect(objectiveScore(14, 35)).toBe(4); // exactly 4.0
  expect(objectiveScore(20, 35)).toBe(5.5); // 5.71
  expect(objectiveScore(22, 35)).toBe(6.5); // 6.29
  expect(objectiveScore(30, 40)).toBe(7.5);
  expect(objectiveScore(33, 40)).toBe(8.5); // 8.25, a quarter goes up
  expect(objectiveScore(3, 0)).toBe(0);
  const first = exam.reading[0].questions;
  const answers = { [first[0].id]: first[0].answers[0], [first[1].id]: 'not an option' };
  expect(countCorrect(first, answers)).toBe(1);
});

test('writing counts Task 2 twice; speaking averages its five criteria', () => {
  expect(writingScore(6, 7)).toBe(6.5); // 6.67
  expect(writingScore(5, 5.5)).toBe(5.5); // 5.33
  expect(writingScore(8, 5)).toBe(6); // Task 2 weighs more
  expect(writingScore(5, 8)).toBe(7);
  const criteria = [6, 6, 5, 7, 6.5].map((score) => ({ score }));
  expect(speakingScore(criteria)).toBe(6); // 6.1
});

test('the overall mark averages the four skills and maps to a VSTEP level', () => {
  expect(overallScore({ listening: 6.5, reading: 7, writing: 5.5, speaking: 6 })).toBe(6.5); // 6.25
  expect(overallScore({ listening: 5.5, reading: 5.5, writing: 6, speaking: 5.5 })).toBe(5.5); // 5.625
  expect(overallScore({ listening: 3.5, reading: 4, writing: 4, speaking: 3.5 })).toBe(4); // 3.75
  expect([0, 3.5, 4, 5.5, 6, 8, 8.5, 10].map(vstepLevel)).toEqual([
    null,
    null,
    'B1',
    'B1',
    'B2',
    'B2',
    'C1',
    'C1',
  ]);
});

test('each skill has the official time, and the speaking parts fill its 12 minutes', () => {
  expect(SECTION_MINUTES).toEqual({ listening: 40, reading: 60, writing: 60, speaking: 12 });
  expect(SPEAKING_PARTS.reduce((sum, p) => sum + p.seconds, 0)).toBe(12 * 60);
  expect(SPEAKING_PARTS.map((p) => p.prep)).toEqual([0, 60, 60]);
});

test('the offline estimates give nothing for nothing and stay modest', async () => {
  const empty = await estimateWriting('  ', 120, 'vi');
  expect(empty.criteria.map((c) => c.score)).toEqual([0, 0, 0, 0]);
  const essay = await estimateWriting(
    'Dear Mark, thanks for your email. Our club meets every Friday evening, and we usually play games, ' +
      'watch short films and talk about them. However, my favourite activity so far was a debate about ' +
      'online learning, because everyone had strong opinions. For your club, I suggest choosing a fixed ' +
      'time and a friendly place. In addition, small prizes can keep people coming back. Best wishes.',
    120,
    'en',
  );
  expect(essay.criteria.map((c) => c.key)).toEqual([
    'task',
    'organisation',
    'vocabulary',
    'grammar',
  ]);
  for (const c of essay.criteria) {
    expect(c.score).toBeGreaterThan(0);
    expect(c.score).toBeLessThanOrEqual(8);
  }
  // Below the minimum length, the task criterion falls.
  expect(essay.criteria[0].score).toBeLessThan(8);

  expect(estimateSpeaking([], 'vi').criteria.every((c) => c.score === 0)).toBe(true);
  const short = estimateSpeaking(
    [{ part: 1, question: 0, text: 'I like music', seconds: 30 }],
    'en',
  );
  const sentence =
    'I usually play badminton with my friends because it keeps me healthy, and although I am busy, ' +
    'I always find time for it when the weather is nice, which makes my week much better. ';
  const long = estimateSpeaking(
    Array.from({ length: 10 }, (_, i) => ({
      part: 1 as const,
      question: i,
      text: `${sentence}For example, last Sunday we played for two hours in a park near the river number ${i}.`,
      seconds: 25,
    })),
    'en',
  );
  const total = (part: { criteria: { score: number }[] }) =>
    part.criteria.reduce((sum, c) => sum + c.score, 0);
  expect(total(long)).toBeGreaterThan(total(short));
  expect(long.criteria.every((c) => c.score <= 8)).toBe(true);
  expect(long.criteria.map((c) => c.key)).toEqual([
    'grammar',
    'vocabulary',
    'pronunciation',
    'fluency',
    'discourse',
  ]);
});

describe('gradeProductive', () => {
  const answers = {
    task1: 'Dear Mark, our club meets on Fridays.',
    task2: '',
    speaking: [{ part: 1 as const, question: 0, text: 'I read books', seconds: 20 }],
  };
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const part = (key: string, score: number) => ({
    criteria: [{ key, score, comment: 'ok' }],
    summary: 'fine',
  });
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

  test('sends both tasks and the transcripts, and keeps the AI marks', async () => {
    fetchMock.mockResolvedValue(
      json({
        task1: part('task', 6.5),
        task2: part('task', 0),
        speaking: part('fluency', 5),
        gradesLeft: 2,
      }),
    );
    const grade = await gradeProductive(exam, answers, 'vi');
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/vstep/grade');
    expect(JSON.parse(init.body as string)).toEqual({
      examId: 'vstep-1',
      language: 'vi',
      ...answers,
    });
    expect(grade.source).toBe('ai');
    expect(grade.task1.criteria[0].score).toBe(6.5);
    expect(grade.speaking?.criteria[0].key).toBe('fluency');
    expect(grade.gradesLeft).toBe(2);
  });

  test('falls back to the offline estimate and says why', async () => {
    fetchMock.mockResolvedValue(json({ title: 'used up' }, 429));
    expect((await gradeProductive(exam, answers, 'vi')).fallback).toBe('limit');
    fetchMock.mockRejectedValue(new TypeError('offline'));
    const offline = await gradeProductive(exam, { ...answers, speaking: null }, 'en');
    expect(offline.source).toBe('rules');
    expect(offline.fallback).toBe('unavailable');
    expect(offline.speaking).toBeNull();
    expect(offline.task2.criteria.every((c) => c.score === 0)).toBe(true);
    useAuth.setState({ email: null });
    expect((await gradeProductive(exam, answers, 'vi')).fallback).toBe('signin');
  });
});
