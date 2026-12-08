import type { Skill } from '../data/schema';
import { RECENT, recommend, type Recommendation } from './recommend';
import { dayKey } from './srs';
import type { Attempt } from './storage';

/** Streak lengths the flame badge and popover count towards. */
export const MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365] as const;
/** A lesson at or above this score completes the "score" task of the day. */
export const GOOD_SCORE = 80;
/** Default daily goal in minutes when no settings override is provided. */
export const DEFAULT_DAILY_GOAL = 10;

export type StreakOptions = {
  now?: number;
  goalMinutes?: number;
  onlySkills?: readonly Skill[];
  dueCards?: number;
};

export type Streak = {
  /** Consecutive days with every daily task completed, ending today or yesterday. */
  current: number;
  /** Longest run of completed-task days ever. */
  best: number;
  /** All of today's daily tasks are finished, so today's flame is lit. */
  lit: boolean;
  /** The next milestone above the current streak; null after the last one. */
  next: number | null;
};

export type WeekDay = {
  /** Local calendar day, YYYY-MM-DD. */
  key: string;
  /** Local noon of that day, for date labels. */
  time: number;
  seconds: number;
  count: number;
  practised: boolean;
  /** Practice time reached the daily goal. */
  goalMet: boolean;
  /** Every daily task for this day was completed (keeps the streak). */
  tasksDone: boolean;
  today: boolean;
  future: boolean;
};

export type Week = {
  /** Monday to Sunday of the current week, in local time. */
  days: WeekDay[];
  seconds: number;
  activeDays: number;
  goalDays: number;
  /** Practice time on the same days of last week, Monday up to today's weekday, for a fair comparison. */
  lastWeekSeconds: number;
};

export type DailyTask =
  | {
      kind: 'skill';
      done: boolean;
      step: Recommendation;
      sessions: number;
      targetSessions: number;
      bestScore: number | null;
      minutesSpent: number;
    }
  | {
      kind: 'score';
      done: boolean;
      best: number;
      target: number;
      lessonsToday: number;
      qualifyingCount: number;
    }
  | {
      kind: 'goal';
      done: boolean;
      minutes: number;
      target: number;
      seconds: number;
      lessonsToday: number;
    };

/** Whole days since 1970 for a local YYYY-MM-DD key, so runs are counted without clock or DST drift. */
const dayNumber = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

/** Local noon of the day `offset` days from the day of `now`. */
const noon = (now: number, offset: number) => {
  const d = new Date(now);
  return +new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset, 12);
};

/** Local end-of-day timestamp for evaluating completed historical days. */
const endOfDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return +new Date(y, m - 1, d, 23, 59, 59, 999);
};

const resolveOptions = (
  nowOrOptions: number | StreakOptions = Date.now(),
): Required<StreakOptions> => {
  if (typeof nowOrOptions === 'number') {
    return {
      now: nowOrOptions,
      goalMinutes: DEFAULT_DAILY_GOAL,
      onlySkills: ['vocabulary'],
      dueCards: 0,
    };
  }
  return {
    now: nowOrOptions.now ?? Date.now(),
    goalMinutes: nowOrOptions.goalMinutes ?? DEFAULT_DAILY_GOAL,
    onlySkills: nowOrOptions.onlySkills ?? ['vocabulary'],
    dueCards: nowOrOptions.dueCards ?? 0,
  };
};

/** Returns every calendar day key (`YYYY-MM-DD`) where all daily tasks were completed. */
export function completedDaysOf(
  attempts: Attempt[],
  nowOrOptions: number | StreakOptions = Date.now(),
): Set<string> {
  const { now, goalMinutes, onlySkills, dueCards } = resolveOptions(nowOrOptions);
  const valid = attempts.filter((a) => a.timestamp <= now);
  if (valid.length === 0) return new Set();

  const today = dayKey(now);
  const byDay = new Map<string, Attempt[]>();
  for (const a of valid) {
    const key = dayKey(a.timestamp);
    const list = byDay.get(key);
    if (list) list.push(a);
    else byDay.set(key, [a]);
  }

  const keys = [...byDay.keys()].sort();
  const latestBySkill = new Map<Skill, Attempt[]>();
  const completed = new Set<string>();

  for (const key of keys) {
    const dayAttempts = byDay.get(key)!;
    const evalAt = key === today ? now : endOfDay(key);
    const prior: Attempt[] = [];
    for (const list of latestBySkill.values()) prior.push(...list);

    const plan = recommend(prior, key === today ? dueCards : 0, evalAt, 3, onlySkills);
    const tasks = dailyTasks(dayAttempts, plan, goalMinutes, evalAt);
    if (tasks.length > 0 && tasks.every((t) => t.done)) {
      completed.add(key);
    }

    for (const a of dayAttempts) {
      const prev = latestBySkill.get(a.skill);
      if (!prev) {
        latestBySkill.set(a.skill, [a]);
      } else {
        prev.push(a);
        if (prev.length > RECENT) {
          prev.sort((x, y) => y.timestamp - x.timestamp);
          prev.length = RECENT;
        }
      }
    }
  }
  return completed;
}

export function streakOf(
  attempts: Attempt[],
  nowOrOptions: number | StreakOptions = Date.now(),
): Streak {
  const opts = resolveOptions(nowOrOptions);
  const completed = completedDaysOf(attempts, opts);
  const days = [...completed].map(dayNumber).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((day, i) => {
    run = i > 0 && day === days[i - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  const litDays = new Set(days);
  const today = dayNumber(dayKey(opts.now));
  const lit = litDays.has(today);
  let current = 0;
  for (let day = lit ? today : today - 1; litDays.has(day); day--) current++;
  return { current, best, lit, next: MILESTONES.find((m) => m > current) ?? null };
}

export function weekOf(
  attempts: Attempt[],
  goalMinutes: number,
  nowOrOptions: number | StreakOptions = Date.now(),
): Week {
  const opts = resolveOptions(nowOrOptions);
  const now = opts.now;
  const completed = completedDaysOf(attempts, { ...opts, goalMinutes, now });
  const weekday = (new Date(now).getDay() + 6) % 7; // Monday = 0
  const today = dayKey(now);
  const seconds = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const a of attempts) {
    const key = dayKey(a.timestamp);
    seconds.set(key, (seconds.get(key) ?? 0) + a.duration);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const goal = goalMinutes * 60;
  const days = Array.from({ length: 7 }, (_, i): WeekDay => {
    const time = noon(now, i - weekday);
    const key = dayKey(time);
    const spent = seconds.get(key) ?? 0;
    const count = counts.get(key) ?? 0;
    return {
      key,
      time,
      seconds: spent,
      count,
      practised: count > 0,
      goalMet: goal > 0 && spent >= goal,
      tasksDone: completed.has(key),
      today: key === today,
      future: i > weekday,
    };
  });
  let lastWeekSeconds = 0;
  for (let i = 0; i <= weekday; i++)
    lastWeekSeconds += seconds.get(dayKey(noon(now, i - weekday - 7))) ?? 0;
  return {
    days,
    seconds: days.reduce((sum, d) => sum + d.seconds, 0),
    activeDays: days.filter((d) => d.practised).length,
    goalDays: days.filter((d) => d.goalMet).length,
    lastWeekSeconds,
  };
}

/**
 * Today's checklist: the plan's skill steps, one lesson at a good score, then the daily goal.
 * Every step must be completed for the day to count towards the learner's streak.
 */
export function dailyTasks(
  attempts: Attempt[],
  plan: Recommendation[],
  goalMinutes: number,
  now = Date.now(),
): DailyTask[] {
  const today = dayKey(now);
  const todays = attempts.filter((a) => dayKey(a.timestamp) === today && a.timestamp <= now);
  const bySkill = new Map<Skill, Attempt[]>();
  for (const a of todays) {
    const list = bySkill.get(a.skill);
    if (list) list.push(a);
    else bySkill.set(a.skill, [a]);
  }
  const best = Math.round(Math.max(0, ...todays.map((a) => a.score)));
  const qualifyingCount = todays.filter((a) => Math.round(a.score) >= GOOD_SCORE).length;
  const seconds = todays.reduce((sum, a) => sum + a.duration, 0);
  return [
    ...plan.map((step): DailyTask => {
      const list = bySkill.get(step.skill) ?? [];
      return {
        kind: 'skill',
        done: list.length > 0,
        step,
        sessions: list.length,
        targetSessions: 1,
        bestScore: list.length > 0 ? Math.round(Math.max(...list.map((a) => a.score))) : null,
        minutesSpent: Math.floor(list.reduce((sum, a) => sum + a.duration, 0) / 60),
      };
    }),
    {
      kind: 'score',
      done: best >= GOOD_SCORE,
      best,
      target: GOOD_SCORE,
      lessonsToday: todays.length,
      qualifyingCount,
    },
    {
      kind: 'goal',
      done: goalMinutes > 0 && seconds >= goalMinutes * 60,
      minutes: Math.floor(seconds / 60),
      target: goalMinutes,
      seconds,
      lessonsToday: todays.length,
    },
  ];
}
