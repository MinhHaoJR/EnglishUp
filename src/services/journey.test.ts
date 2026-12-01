import {
  listenings,
  readings,
  roadmaps,
  speakingPrompts,
  tenses,
  vocabulary,
  writingPrompts,
} from '../data/content';
import {
  buildJourney,
  DAYS_PER_WEEK,
  FINAL_GATE_QUESTIONS,
  GATE_PASS,
  GATE_QUESTIONS,
  gateQuiz,
  journeyProgress,
  stageWeeks,
  type DayNode,
  type GateNode,
  type LessonActivity,
  type WordsActivity,
} from './journey';
import type { Attempt } from './storage';
import { studyGroups } from './vocabularyStudy';

const library = {
  words: vocabulary,
  readings,
  listenings,
  speaking: speakingPrompts,
  writing: writingPrompts,
  tenses,
};
const journeyOf = (id: string) =>
  buildJourney(
    roadmaps.find((r) => r.id === id)!,
    library,
  );
const days = (j: ReturnType<typeof journeyOf>) =>
  j.nodes.filter((n): n is DayNode => n.type === 'day');
const gates = (j: ReturnType<typeof journeyOf>) =>
  j.nodes.filter((n): n is GateNode => n.type === 'gate');
const wordsOf = (day: DayNode) =>
  day.activities.find((a): a is WordsActivity => a.kind === 'words')!;
const lessonOf = (day: DayNode) =>
  day.activities.find((a): a is LessonActivity => a.kind !== 'words')!;

let next = 0;
const attempt = (skill: Attempt['skill'], label: string, score = 90): Attempt => ({
  id: String(next++),
  skill,
  score,
  duration: 30,
  timestamp: Date.now(),
  label,
});
/** Every attempt a learner would save to finish a day. */
function finish(day: DayNode): Attempt[] {
  return day.activities.flatMap((a) =>
    a.kind === 'words'
      ? a.words.map((w) => attempt('vocabulary', w.word))
      : [
          attempt(
            a.kind === 'tense' ? 'grammar' : a.kind,
            a.kind === 'speaking' ? `${a.label} (self-assessed)` : a.label,
          ),
        ],
  );
}

test('weeks spread over the stages with the extra weeks first', () => {
  expect(stageWeeks(8, 4)).toEqual([2, 2, 2, 2]);
  expect(stageWeeks(10, 4)).toEqual([3, 3, 2, 2]);
  expect(stageWeeks(16, 4)).toEqual([4, 4, 4, 4]);
});

test.each(roadmaps.map((r) => r.id))(
  '%s has five study days a week, each with words and one real lesson, and a gate after every week',
  (id) => {
    const journey = journeyOf(id);
    const path = journey.path;
    expect(journey.days).toBe(path.weeks * DAYS_PER_WEEK);
    expect(journey.gates).toBe(path.weeks);
    // Day, day, day, day, day, gate — week after week.
    expect(journey.nodes.map((n) => n.type).join(',')).toBe(
      Array(path.weeks).fill('day,day,day,day,day,gate').join(','),
    );
    expect(
      gates(journey)
        .filter((g) => g.final)
        .map((g) => g.week),
    ).toEqual([path.weeks]);
    for (const day of days(journey)) {
      const words = wordsOf(day);
      expect(words.words.length).toBeGreaterThanOrEqual(10);
      expect([path.from, path.to]).toContain(words.level);
      expect(lessonOf(day).title.length).toBeGreaterThan(0);
    }
    // The first half of the path studies words of the starting level.
    expect(wordsOf(days(journey)[0]).level).toBe(path.from);
    for (const gate of gates(journey)) {
      expect(gate.questions).toBe(gate.final ? FINAL_GATE_QUESTIONS : GATE_QUESTIONS);
      expect(new Set(gate.words.map((w) => w.meaning)).size).toBeGreaterThanOrEqual(gate.questions);
    }
  },
);

test('a path plans each vocabulary group and lesson once while the library has new ones', () => {
  const journey = journeyOf('rm-a1-a2');
  const groupIds = days(journey).map((d) => wordsOf(d).groupId);
  expect(new Set(groupIds).size).toBe(groupIds.length);
  const lessons = days(journey).map((d) => `${lessonOf(d).kind}:${lessonOf(d).lessonId}`);
  expect(new Set(lessons).size).toBe(lessons.length);
  // Stage 2 is about tenses, so its days study the tenses of the level before falling back to readings.
  const stage2 = days(journey).filter((d) => d.stage === 1);
  expect(lessonOf(stage2[0]).kind).toBe('tense');
  expect(lessonOf(stage2[0]).label).toMatch(/^Các thì \/ Tenses · /);
});

test('each vocabulary group is the same group the vocabulary page shows for its level and topic', () => {
  for (const day of days(journeyOf('rm-b1-b2')).slice(0, 12)) {
    const words = wordsOf(day);
    const scope = vocabulary.filter((w) => w.level === words.level && w.topic === words.topic);
    const group = studyGroups(scope).find((g) => g.id === words.groupId)!;
    expect(group.number).toBe(words.group);
    expect(group.words.map((w) => w.id)).toEqual(words.words.map((w) => w.id));
  }
});

test('progress follows the attempt log one day and gate at a time', () => {
  const journey = journeyOf('rm-a1-a2');
  const [d1, d2] = days(journey);
  const gate1 = gates(journey)[0];

  let progress = journeyProgress(journey, []);
  expect(progress.current?.id).toBe('d1');
  expect(progress.state(d1)).toBe('current');
  expect(progress.state(d2)).toBe('locked');
  expect(progress.daysDone).toBe(0);

  // Half of the words is not enough to finish the day.
  const half = wordsOf(d1)
    .words.slice(0, 5)
    .map((w) => attempt('vocabulary', w.word));
  progress = journeyProgress(journey, half);
  expect(progress.wordsDone(wordsOf(d1))).toBe(5);
  expect(progress.activityDone(wordsOf(d1))).toBe(false);
  expect(progress.current?.id).toBe('d1');

  const week1 = days(journey).slice(0, 5).flatMap(finish);
  progress = journeyProgress(journey, week1);
  expect(progress.current?.id).toBe(gate1.id);
  expect(progress.daysDone).toBe(5);
  expect(progress.state(d1)).toBe('done');

  // A failed gate keeps it closed; passing it opens the next week.
  progress = journeyProgress(journey, [
    ...week1,
    attempt('vocabulary', gate1.label, GATE_PASS - 10),
  ]);
  expect(progress.current?.id).toBe(gate1.id);
  expect(progress.best(gate1)).toBe(GATE_PASS - 10);
  progress = journeyProgress(journey, [
    ...week1,
    attempt('vocabulary', gate1.label, GATE_PASS - 10),
    attempt('vocabulary', gate1.label, GATE_PASS),
  ]);
  expect(progress.current?.id).toBe('d6');
  expect(progress.gatesPassed).toBe(1);
  expect(progress.best(gate1)).toBe(GATE_PASS);
});

test('a lesson done before its day still counts, and other languages do not', () => {
  const journey = journeyOf('rm-a1-a2');
  const d1 = days(journey)[0];
  const lesson = lessonOf(d1);
  const done = journeyProgress(journey, [
    attempt(lesson.kind === 'tense' ? 'grammar' : lesson.kind, lesson.label),
  ]);
  expect(done.activityDone(lesson)).toBe(true);
  const japanese = {
    ...attempt(lesson.kind === 'tense' ? 'grammar' : lesson.kind, lesson.label),
    learningLanguage: 'ja' as const,
  };
  expect(journeyProgress(journey, [japanese]).activityDone(lesson)).toBe(false);
});

test('a gate asks for the meaning of its words among four different options', () => {
  const gate = gates(journeyOf('rm-a2-b1'))[0];
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const quiz = gateQuiz(gate, random);
  expect(quiz).toHaveLength(GATE_QUESTIONS);
  expect(new Set(quiz.map((q) => q.word.id)).size).toBe(GATE_QUESTIONS);
  for (const q of quiz) {
    expect(q.options).toHaveLength(4);
    expect(new Set(q.options).size).toBe(4);
    expect(q.options[q.answer]).toBe(q.word.meaning);
    expect(gate.words.map((w) => w.id)).toContain(q.word.id);
  }
});
