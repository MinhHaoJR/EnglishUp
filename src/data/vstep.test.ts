import examData from './vstep.json';
import { evidenceLine, VSTEP_LISTENING_PARTS, vstepExamSchema } from './schema';

const exams = vstepExamSchema.array().parse(examData);
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

test('every VSTEP test has the official parts: 35 listening and 40 reading questions, two writing tasks, three speaking parts', () => {
  expect(exams.length).toBeGreaterThanOrEqual(1);
  expect(new Set(exams.map((e) => e.id)).size).toBe(exams.length);
  for (const exam of exams) {
    const parts = VSTEP_LISTENING_PARTS.map(({ part }) =>
      exam.listening.filter((r) => r.part === part).flatMap((r) => r.questions),
    );
    expect(parts.map((p) => p.length)).toEqual([8, 12, 15]);
    expect(exam.reading.flatMap((p) => p.questions)).toHaveLength(40);
    for (const passage of exam.reading) {
      expect(words(passage.text), passage.id).toBeGreaterThanOrEqual(400);
      expect(words(passage.text), passage.id).toBeLessThanOrEqual(560);
    }
    expect(exam.writing.task1.minWords).toBe(120);
    expect(exam.writing.task2.minWords).toBe(250);
    expect(exam.speaking.part1.flatMap((t) => t.questions)).toHaveLength(6);
    expect(exam.speaking.part2.options).toHaveLength(3);
  }
});

test('each VSTEP answer can be shown in the transcript or passage, and the right option moves around', () => {
  for (const exam of exams) {
    for (const recording of exam.listening) {
      expect(recording.speakers.map((s) => s.name)).toEqual([
        ...new Set(recording.lines.map((l) => l.speaker)),
      ]);
      for (const q of recording.questions)
        expect(evidenceLine(recording.lines, q.evidence), q.id).toBeGreaterThanOrEqual(0);
    }
    for (const passage of exam.reading)
      for (const q of passage.questions) expect(passage.text, q.id).toContain(q.evidence);
    const questions = [...exam.listening, ...exam.reading].flatMap((x) => x.questions);
    for (const q of questions) expect(new Set(q.options).size, q.id).toBe(4);
    const positions = questions.map((q) => q.options!.indexOf(q.answers[0]));
    for (const at of [0, 1, 2, 3])
      expect(positions.filter((p) => p === at).length).toBeGreaterThan(questions.length / 8);
  }
  // Both voices are heard: women and men are cast across the recordings.
  const genders = exams.flatMap((e) => e.listening.flatMap((r) => r.speakers.map((s) => s.gender)));
  expect(new Set(genders)).toEqual(new Set(['female', 'male']));
});

test('the schema refuses a VSTEP test with a missing part, a wrong count or a second right answer', () => {
  const exam = exams[0];
  const issues = (change: Partial<typeof exam>) =>
    (vstepExamSchema.safeParse({ ...exam, ...change }).error?.issues ?? []).map((i) => i.message);
  expect(issues({})).toEqual([]);
  expect(issues({ listening: exam.listening.slice(1) }).join(' ')).toMatch(/part 1/i);
  expect(issues({ reading: exam.reading.slice(1) })).not.toEqual([]);
  const [first, ...rest] = exam.reading;
  const twoRight = { ...first.questions[0], answers: first.questions[0].options!.slice(0, 2) };
  expect(
    issues({
      reading: [{ ...first, questions: [twoRight, ...first.questions.slice(1)] }, ...rest],
    }),
  ).toContain('A VSTEP question has four options and one right answer');
});
