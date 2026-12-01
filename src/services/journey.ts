import type {
  Level,
  ListeningLesson,
  ReadingLesson,
  Roadmap,
  RoadmapSkill,
  SpeakingPrompt,
  Tense,
  Word,
  WritingPrompt,
} from '../data/schema';
import type { Attempt } from './storage';
import { STUDY_GROUP_SIZE } from './vocabularyStudy';

/**
 * A learning path laid out as a game map: five study days a week, each with one vocabulary group and one
 * real lesson from the library, and a gate at the end of every week that asks about that week's words.
 * Progress is read from the attempt log, so it follows the learner across devices without new storage.
 */
export const DAYS_PER_WEEK = 5;
/** A gate opens the next week at this score or better. */
export const GATE_PASS = 70;
export const GATE_QUESTIONS = 10;
export const FINAL_GATE_QUESTIONS = 15;
/** A vocabulary group smaller than this is left out of the plan; it is still in the library. */
const MIN_GROUP = 10;

export type LessonKind = 'reading' | 'listening' | 'speaking' | 'writing' | 'tense';
export type WordsActivity = {
  kind: 'words';
  id: string;
  level: Level;
  topic: string;
  /** The group's number and id on the vocabulary page for this level and topic. */
  group: number;
  groupId: string;
  words: Word[];
};
export type LessonActivity = {
  kind: LessonKind;
  id: string;
  level: Level;
  lessonId: string;
  title: string;
  /** The label its practice page saves on the attempt log; speaking adds " (…)" after it. */
  label: string;
};
export type Activity = WordsActivity | LessonActivity;
export type DayNode = {
  type: 'day';
  id: string;
  number: number;
  week: number;
  stage: number;
  activities: Activity[];
};
export type GateNode = {
  type: 'gate';
  id: string;
  week: number;
  stage: number;
  final: boolean;
  /** Saved on the gate's attempt; bilingual and fixed, so either interface language finds it. */
  label: string;
  questions: number;
  words: Word[];
};
export type JourneyNode = DayNode | GateNode;
export type Journey = {
  path: Roadmap;
  nodes: JourneyNode[];
  days: number;
  gates: number;
  /** Weeks in each stage, in stage order. */
  stageWeeks: number[];
};
export type Library = {
  words: Word[];
  readings: ReadingLesson[];
  listenings: ListeningLesson[];
  speaking: SpeakingPrompt[];
  writing: WritingPrompt[];
  tenses: Tense[];
};

/** Which lesson a stage's tasks call for; vocabulary and game tasks pair the words with a reading. */
const kindOf: Record<RoadmapSkill, LessonKind> = {
  vocabulary: 'reading',
  translation: 'reading',
  relations: 'reading',
  wordgame: 'reading',
  grammar: 'tense',
  grammargame: 'tense',
  tenses: 'tense',
  reading: 'reading',
  listening: 'listening',
  speaking: 'speaking',
  writing: 'writing',
  assistant: 'speaking',
  placement: 'writing',
};

/** Spreads a path's weeks over its stages, the earlier stages taking any extra week. */
export function stageWeeks(weeks: number, stages: number) {
  const base = Math.floor(weeks / stages);
  return Array.from({ length: stages }, (_, i) => base + (i < weeks % stages ? 1 : 0));
}

type Group = { level: Level; topic: string; group: number; groupId: string; words: Word[] };

/** Every vocabulary group of a level, topic by topic, exactly as the vocabulary page numbers them. */
function groupsOf(words: Word[], level: Level): Group[] {
  const byTopic = new Map<string, Word[]>();
  for (const word of words) {
    if (word.level !== level) continue;
    const list = byTopic.get(word.topic) ?? [];
    list.push(word);
    byTopic.set(word.topic, list);
  }
  return [...byTopic].flatMap(([topic, list]) =>
    Array.from({ length: Math.ceil(list.length / STUDY_GROUP_SIZE) }, (_, i) => ({
      level,
      topic,
      group: i + 1,
      groupId: list[i * STUDY_GROUP_SIZE].id,
      words: list.slice(i * STUDY_GROUP_SIZE, (i + 1) * STUDY_GROUP_SIZE),
    })).filter((g) => g.words.length >= MIN_GROUP),
  );
}

/** Hands out items in order without repeats, then starts again once every item has been used. */
function dealer<T>(items: T[]) {
  let next = 0;
  return () => (items.length ? items[next++ % items.length] : undefined);
}

export function buildJourney(path: Roadmap, library: Library): Journey {
  const weeks = stageWeeks(path.weeks, path.stages.length);
  const half = path.weeks / 2;
  // Vocabulary from the starting level first, then the target level; either one stands in when the other runs out.
  const groupCache = new Map<Level, Group[]>();
  const groupsFor = (level: Level) => {
    if (!groupCache.has(level)) groupCache.set(level, groupsOf(library.words, level));
    return groupCache.get(level)!;
  };
  const used = new Set<string>();
  let reviews = 0;
  const nextGroup = (level: Level) => {
    const pool = [...groupsFor(level), ...groupsFor(level === path.from ? path.to : path.from)];
    const fresh = pool.find((g) => !used.has(g.groupId));
    if (fresh) {
      used.add(fresh.groupId);
      return fresh;
    }
    // Every group has been planned once: review them again in the same order.
    return pool.length ? pool[reviews++ % pool.length] : undefined;
  };

  const lessons = new Map<string, () => LessonActivity | undefined>();
  const lessonDealer = (kind: LessonKind, level: Level) => {
    const key = `${kind}:${level}`;
    if (!lessons.has(key)) {
      const make = (
        items: { id: string; title: string }[],
        label: (item: { id: string; title: string }) => string = (item) => item.title,
      ) => {
        const deal = dealer(items);
        return () => {
          const item = deal();
          return item
            ? { kind, id: '', level, lessonId: item.id, title: item.title, label: label(item) }
            : undefined;
        };
      };
      const of = <T extends { level: Level }>(items: T[]) => items.filter((i) => i.level === level);
      lessons.set(
        key,
        kind === 'reading'
          ? make(of(library.readings))
          : kind === 'listening'
            ? make(of(library.listenings))
            : kind === 'speaking'
              ? make(of(library.speaking))
              : kind === 'writing'
                ? make(of(library.writing))
                : (() => {
                    const tenses = of(library.tenses).sort((a, b) => a.order - b.order);
                    let next = 0;
                    // Each tense is studied once; after the last one the day falls back to a reading.
                    return () => {
                      const tense = tenses[next++];
                      return tense
                        ? {
                            kind,
                            id: '',
                            level,
                            lessonId: tense.id,
                            title: tense.name.en,
                            label: `Các thì / Tenses · ${tense.name.en}`,
                          }
                        : lessonDealer('reading', level)();
                    };
                  })(),
      );
    }
    return lessons.get(key)!;
  };

  const nodes: JourneyNode[] = [];
  let week = 0;
  let day = 0;
  path.stages.forEach((stage, stageIndex) => {
    const kinds = [...new Set(stage.tasks.map((t) => kindOf[t.skill]))];
    if (kinds.length < 2) kinds.push(kinds[0] === 'reading' ? 'listening' : 'reading');
    const levelFor = (kind: LessonKind, fallback: Level) =>
      stage.tasks.find((t) => kindOf[t.skill] === kind)?.level ?? fallback;
    let inStage = 0;
    const stageWords: Word[] = [];
    for (let w = 0; w < weeks[stageIndex]; w++, week++) {
      const vocabularyLevel = week < half ? path.from : path.to;
      const weekWords: Word[] = [];
      for (let d = 0; d < DAYS_PER_WEEK; d++, day++, inStage++) {
        const id = `d${day + 1}`;
        const activities: Activity[] = [];
        const group = nextGroup(vocabularyLevel);
        if (group) {
          activities.push({ kind: 'words', id: `${id}-words`, ...group });
          weekWords.push(...group.words);
        }
        const kind = kinds[inStage % kinds.length];
        const lesson = lessonDealer(kind, levelFor(kind, vocabularyLevel))();
        if (lesson) activities.push({ ...lesson, id: `${id}-lesson` });
        nodes.push({
          type: 'day',
          id,
          number: day + 1,
          week: week + 1,
          stage: stageIndex,
          activities,
        });
      }
      stageWords.push(...weekWords);
      const final = week === path.weeks - 1;
      nodes.push({
        type: 'gate',
        id: `g${week + 1}`,
        week: week + 1,
        stage: stageIndex,
        final,
        label: `Cửa ải / Gate ${week + 1} · ${path.from}→${path.to}`,
        questions: final ? FINAL_GATE_QUESTIONS : GATE_QUESTIONS,
        words: final ? [...stageWords] : weekWords,
      });
    }
  });
  return { path, nodes, days: day, gates: week, stageWeeks: weeks };
}

export type NodeState = 'done' | 'current' | 'locked';
export type JourneyProgress = {
  state: (node: JourneyNode) => NodeState;
  activityDone: (activity: Activity) => boolean;
  /** Words of a vocabulary group the learner has rated at least once. */
  wordsDone: (activity: WordsActivity) => number;
  best: (gate: GateNode) => number | null;
  /** The first unfinished node; null once the whole path is done. */
  current: JourneyNode | null;
  daysDone: number;
  gatesPassed: number;
};

/** What the attempt log says about a journey: finished activities, gate scores and the node to play next. */
export function journeyProgress(journey: Journey, attempts: Attempt[]): JourneyProgress {
  const labels = new Map<string, Set<string>>();
  const speaking: string[] = [];
  const best = new Map<string, number>();
  for (const a of attempts) {
    if ((a.learningLanguage ?? 'en') !== 'en') continue;
    if (!labels.has(a.skill)) labels.set(a.skill, new Set());
    labels.get(a.skill)!.add(a.label);
    if (a.skill === 'speaking') speaking.push(a.label);
    if (a.skill === 'vocabulary') best.set(a.label, Math.max(best.get(a.label) ?? 0, a.score));
  }
  const has = (skill: string, label: string) => labels.get(skill)?.has(label) ?? false;
  const wordsDone = (activity: WordsActivity) =>
    activity.words.filter((w) => has('vocabulary', w.word)).length;
  const activityDone = (activity: Activity) => {
    switch (activity.kind) {
      case 'words':
        return wordsDone(activity) === activity.words.length;
      case 'speaking':
        return speaking.some((l) => l === activity.label || l.startsWith(`${activity.label} (`));
      case 'tense':
        return has('grammar', activity.label);
      default:
        return has(activity.kind, activity.label);
    }
  };
  const gateBest = (gate: GateNode) => best.get(gate.label) ?? null;
  const complete = (node: JourneyNode) =>
    node.type === 'day' ? node.activities.every(activityDone) : (gateBest(node) ?? 0) >= GATE_PASS;
  const currentIndex = journey.nodes.findIndex((node) => !complete(node));
  const index = new Map(journey.nodes.map((node, i) => [node.id, i]));
  const reached = currentIndex === -1 ? journey.nodes.length : currentIndex;
  const before = journey.nodes.slice(0, reached);
  return {
    state: (node) => {
      const i = index.get(node.id) ?? Infinity;
      return i < reached ? 'done' : i === reached ? 'current' : 'locked';
    },
    activityDone,
    wordsDone,
    best: gateBest,
    current: currentIndex === -1 ? null : journey.nodes[currentIndex],
    daysDone: before.filter((n) => n.type === 'day').length,
    gatesPassed: before.filter((n) => n.type === 'gate').length,
  };
}

export type GateQuestion = { word: Word; options: string[]; answer: number };

/** Shuffles a copy with the given random source (tests pass a fixed one). */
function shuffled<T>(items: T[], random: () => number) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** A gate's questions: pick the meaning of each word among four from the same gate's words. */
export function gateQuiz(gate: GateNode, random: () => number = Math.random): GateQuestion[] {
  const byMeaning = new Map<string, Word>();
  for (const word of gate.words)
    if (!byMeaning.has(word.meaning)) byMeaning.set(word.meaning, word);
  const pool = [...byMeaning.values()];
  return shuffled(pool, random)
    .slice(0, gate.questions)
    .map((word) => {
      const others = shuffled(
        pool.filter((w) => w.meaning !== word.meaning),
        random,
      )
        .slice(0, 3)
        .map((w) => w.meaning);
      const options = shuffled([word.meaning, ...others], random);
      return { word, options, answer: options.indexOf(word.meaning) };
    });
}
