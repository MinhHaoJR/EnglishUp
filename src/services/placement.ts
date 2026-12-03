import { quizzes, vocabulary } from '../data/content';
import { levelSchema, type Level, type Quiz, type Word } from '../data/schema';
import type { OnboardingProfile } from './storage';

export const LEVELS = levelSchema.options;
/** Questions in the level check. */
export const PLACEMENT_QUESTIONS = 7;
/** A level counts as reached with at least this share right, on it and on every level below. */
export const PASS_SHARE = 0.6;

type SelfLevel = OnboardingProfile['selfLevel'];
/** Where the check starts for each self-rating in the profile step. */
export const START_LEVEL: Record<SelfLevel, Level> = {
  beginner: 'A1',
  basic: 'A2',
  intermediate: 'B1',
  advanced: 'B2',
};

export type PlacementQuestion = {
  id: string;
  level: Level;
  kind: 'grammar' | 'word';
  /** A sentence with ___ (grammar) or an English word (vocabulary). */
  prompt: string;
  options: string[];
  answer: number;
};

const shuffle = <T>(items: T[], random: () => number) =>
  items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);

const pick = <T>(items: T[], random: () => number) => items[Math.floor(random() * items.length)];

function grammarQuestion(quiz: Quiz, level: Level, random: () => number): PlacementQuestion {
  const options = shuffle(quiz.options, random);
  return {
    id: quiz.id,
    level,
    kind: 'grammar',
    prompt: quiz.sentence,
    options,
    answer: options.indexOf(quiz.answer),
  };
}

function wordQuestion(word: Word, level: Level, random: () => number): PlacementQuestion {
  // Wrong options are other meanings from the same level.
  const others = new Set(vocabulary.filter((w) => w.level === level).map((w) => w.meaning));
  others.delete(word.meaning);
  const options = shuffle([word.meaning, ...shuffle([...others], random).slice(0, 3)], random);
  return {
    id: word.id,
    level,
    kind: 'word',
    prompt: word.word,
    options,
    answer: options.indexOf(word.meaning),
  };
}

/**
 * The next question of the adaptive level check. The first one is at the self-rated level; after
 * that the check goes one level up after a right answer and one level down after a wrong one
 * (within A1–C2), so the questions gather around the learner's real level. Grammar blanks and word
 * meanings take turns, drawn from the live library, and no question comes twice.
 */
export function nextPlacementQuestion(
  asked: PlacementQuestion[],
  answers: number[],
  selfLevel: SelfLevel,
  random: () => number = Math.random,
): PlacementQuestion {
  const last = asked.at(-1);
  const at = last
    ? LEVELS.indexOf(last.level) + (answers[asked.length - 1] === last.answer ? 1 : -1)
    : LEVELS.indexOf(START_LEVEL[selfLevel]);
  const level = LEVELS[Math.min(LEVELS.length - 1, Math.max(0, at))];
  const seen = new Set(asked.map((q) => q.id));
  const grammar = quizzes.filter((q) => q.level === level && !seen.has(q.id));
  const words = vocabulary.filter((w) => w.level === level && !seen.has(w.id));
  // A level that has run out of one kind asks the other.
  if (grammar.length && (asked.length % 2 === 0 || !words.length))
    return grammarQuestion(pick(grammar, random), level, random);
  if (words.length) return wordQuestion(pick(words, random), level, random);
  throw new Error(`The library has no level check question left at ${level}`);
}

export type PlacementResult = {
  /** Out of 100. */
  score: number;
  correct: number;
  total: number;
  perLevel: { level: Level; correct: number; total: number; passed: boolean }[];
  /** The highest level passed with every level below it; null when even A1 was not passed. */
  level: Level | null;
};

/**
 * Scores the answers (option index per question, -1 = skipped) and estimates the level. Levels with
 * no questions, which the adaptive check passes over, neither raise nor stop the estimate.
 */
export function scorePlacement(questions: PlacementQuestion[], answers: number[]): PlacementResult {
  const right = questions.map((q, i) => answers[i] === q.answer);
  const correct = right.filter(Boolean).length;
  let level: Level | null = null;
  let climbing = true;
  const perLevel = LEVELS.map((lvl) => {
    const at = questions.flatMap((q, i) => (q.level === lvl ? [right[i]] : []));
    const got = at.filter(Boolean).length;
    const passed = at.length > 0 && got >= Math.ceil(at.length * PASS_SHARE);
    // The estimate stops at the first level not passed, so a lucky guess higher up does not count.
    if (climbing && passed) level = lvl;
    else if (at.length) climbing = false;
    return { level: lvl, correct: got, total: at.length, passed };
  });
  return {
    score: questions.length ? Math.round((correct / questions.length) * 100) : 0,
    correct,
    total: questions.length,
    perLevel,
    level,
  };
}

/** The path that starts at the estimated level (A1→A2 below A1; C2 learners keep the C1→C2 path). */
export function roadmapFor(level: Level | null) {
  const from = level === null ? 'A1' : level === 'C2' ? 'C1' : level;
  const to = LEVELS[LEVELS.indexOf(from) + 1];
  return `rm-${from.toLowerCase()}-${to.toLowerCase()}`;
}

/** Combines the multiple-choice assessment score with the learner's self-rating to recommend a starting level and roadmap. */
export function recommendOnboardingRoadmap(
  scored: PlacementResult,
  selfLevel: SelfLevel,
): { level: Level | null; roadmapId: string } {
  let recommended = scored.level;
  if (selfLevel === 'basic' && recommended === null && scored.score >= 35) {
    recommended = 'A1';
  } else if (selfLevel === 'intermediate') {
    if (recommended === null && scored.score >= 45) recommended = 'A1';
    else if (recommended === 'A1' && scored.score >= 55) recommended = 'A2';
    else if (recommended === 'A2' && scored.score >= 70) recommended = 'B1';
  } else if (selfLevel === 'advanced') {
    if ((recommended === 'A2' || recommended === 'A1') && scored.score >= 60) recommended = 'B1';
    else if (recommended === 'B1' && scored.score >= 72) recommended = 'B2';
  }
  return { level: recommended, roadmapId: roadmapFor(recommended) };
}
