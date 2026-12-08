import type { SpokenAnswer } from '../../services/vstep';
import type { TranscriberError } from '../../services/transcriber';
import { exams } from './exams';
import { createSpeakingRun, speakingTurns } from './speakingRun';

const exam = exams[0];

/** A run on a clock the test moves; the examiner finishes when told, the recognizer hears what the test says. */
function setup() {
  let time = 1_000_000;
  let said: (() => void) | null = null;
  const lines: string[] = [];
  let heard = '';
  let report: ((text: string) => void) | null = null;
  let fail: ((error: TranscriberError) => void) | null = null;
  const listening = { on: false, starts: 0 };
  let finished: SpokenAnswer[] | null = null;
  const run = createSpeakingRun({
    exam,
    now: () => time,
    ask: (line, done) => {
      lines.push(line);
      said = done;
      return { stop: () => (said = null) };
    },
    makeTranscriber: ({ onText, onError }) => {
      report = onText;
      fail = onError;
      return {
        start: () => {
          listening.on = true;
          listening.starts++;
          heard = '';
        },
        stop: () => {
          listening.on = false;
          return Promise.resolve(heard);
        },
        dispose: () => {
          listening.on = false;
        },
      };
    },
    onChange: () => undefined,
    onDone: (answers) => (finished = answers),
  });
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  return {
    run,
    lines,
    listening,
    get finished() {
      return finished;
    },
    /** The examiner has finished the line. */
    said: () => said?.(),
    /** The recognizer writes down what the learner said. */
    hear: (text: string) => {
      heard = text;
      report?.(text);
    },
    fail: (error: TranscriberError) => fail?.(error),
    pass: async (ms: number) => {
      time += ms;
      run.tick();
      await flush();
    },
    flush,
  };
}

test('the turns follow the official parts: six questions, a solution, a talk with three follow-ups', () => {
  const turns = speakingTurns(exam);
  expect(turns.map((part) => part.length)).toEqual([6, 1, 4]);
  expect(turns[0].map((t) => t.question)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(turns[0][0].line).toMatch(/^Let's talk about your free time\./);
  expect(turns[0][1].line).toBe(exam.speaking.part1[0].questions[1]);
  expect(turns[1][0].line).toContain(exam.speaking.part2.options[2]);
  expect(turns[2][0]).toMatchObject({ prepare: true, limit: 120 });
  expect(turns[2].slice(1).map((t) => t.line)).toEqual(exam.speaking.part3.followUps);
});

test('each answer is written down after the examiner asks, and the next question follows', async () => {
  const t = setup();
  t.run.start();
  expect(t.run.state).toMatchObject({ part: 0, turn: 0, phase: 'asking' });
  expect(t.listening.on).toBe(false);
  t.said();
  expect(t.run.state.phase).toBe('answering');
  expect(t.listening.on).toBe(true);
  t.hear('I usually read books');
  await t.pass(12_000);
  t.run.next();
  await t.flush();
  expect(t.run.state).toMatchObject({ part: 0, turn: 1, phase: 'asking' });
  expect(t.lines[1]).toBe(exam.speaking.part1[0].questions[1]);
  // Answering at once skips the rest of the examiner's line.
  t.run.next();
  expect(t.run.state.phase).toBe('answering');
  await t.pass(3_000);
  t.run.next();
  await t.flush();
  t.run.dispose();
  expect(t.listening.on).toBe(false);
});

test('a part ends when its time is up, mid-answer, and the preparation and the Part 3 talk are timed', async () => {
  const t = setup();
  t.run.start();
  t.said();
  t.hear('Reading and swimming');
  // Part 1 has three minutes; the first answer is cut off when they are up.
  await t.pass(180_000);
  expect(t.run.state).toMatchObject({ part: 1, turn: 0, phase: 'asking' });
  t.said();
  expect(t.run.state.phase).toBe('preparing');
  await t.pass(59_000);
  expect(t.run.state.phase).toBe('preparing');
  await t.pass(1_000);
  expect(t.run.state.phase).toBe('answering');
  t.hear('Camping is the best choice because it is cheap');
  await t.pass(100_000);
  t.run.next();
  await t.flush();
  expect(t.run.state).toMatchObject({ part: 2, turn: 0, phase: 'asking' });
  t.said();
  t.run.next(); // ready before the minute is over
  expect(t.run.state.phase).toBe('answering');
  // The talk stops by itself after two minutes, and the follow-up questions begin.
  await t.pass(120_000);
  expect(t.run.state).toMatchObject({ part: 2, turn: 1, phase: 'asking' });
  t.said();
  await t.pass(10_000);
  t.run.next();
  await t.flush();
  // The rest of the part runs out while a follow-up is being asked: the test is over.
  await t.pass(300_000);
  const answers = t.finished!;
  expect(answers.map((a) => [a.part, a.question])).toEqual([
    [1, 0],
    [2, 0],
    [3, 0],
    [3, 1],
  ]);
  expect(answers[0]).toMatchObject({ text: 'Reading and swimming', seconds: 180 });
  expect(answers[2].seconds).toBe(120);
  expect(t.run.state.phase).toBe('done');
});

test('a failed recognizer can listen again', async () => {
  const t = setup();
  t.run.start();
  t.said();
  t.fail('denied');
  expect(t.run.state.error).toBe('denied');
  t.run.retry();
  expect(t.run.state.error).toBeNull();
  expect(t.listening.starts).toBe(2);
  t.run.dispose();
});

test('submit ends speaking early and preserves the spoken answer in progress', async () => {
  const t = setup();
  t.run.start();
  t.said();
  t.hear('In my free time I love cycling in the park');
  await t.pass(5_000);
  t.run.submit();
  await t.flush();
  expect(t.run.state.phase).toBe('done');
  expect(t.finished).toEqual([
    {
      part: 1,
      question: 0,
      text: 'In my free time I love cycling in the park',
      seconds: 5,
    },
  ]);
  t.run.dispose();
});
