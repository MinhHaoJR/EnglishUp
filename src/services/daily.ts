import type { Skill } from '../data/schema';
import type { Recommendation } from './recommend';
import { dayKey } from './srs';
import type { Attempt } from './storage';

/** Streak lengths the flame card counts towards. */
export const MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365] as const;
/** A lesson at or above this score completes the "score" task of the day. */
export const GOOD_SCORE = 80;

export type Streak = {
  /** Days in a row with practice, ending today, or ending yesterday while today is still open. */
  current: number;
  /** Longest run of days in a row ever. */
  best: number;
  /** Practised today, so the flame is kept for today. */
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
  | { kind: 'skill'; done: boolean; step: Recommendation }
  | { kind: 'score'; done: boolean; best: number; target: number }
  | { kind: 'goal'; done: boolean; minutes: number; target: number };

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

export function streakOf(attempts: Attempt[], now = Date.now()): Streak {
  const days = [
    ...new Set(attempts.filter((a) => a.timestamp <= now).map((a) => dayKey(a.timestamp))),
  ]
    .map(dayNumber)
    .sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((day, i) => {
    run = i > 0 && day === days[i - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  const practised = new Set(days);
  const today = dayNumber(dayKey(now));
  const lit = practised.has(today);
  let current = 0;
  for (let day = lit ? today : today - 1; practised.has(day); day--) current++;
  return { current, best, lit, next: MILESTONES.find((m) => m > current) ?? null };
}

export function weekOf(attempts: Attempt[], goalMinutes: number, now = Date.now()): Week {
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
 * A step counts as done once any lesson of that skill was saved today.
 */
export function dailyTasks(
  attempts: Attempt[],
  plan: Recommendation[],
  goalMinutes: number,
  now = Date.now(),
): DailyTask[] {
  const today = dayKey(now);
  const todays = attempts.filter((a) => dayKey(a.timestamp) === today && a.timestamp <= now);
  const practised = new Set<Skill>(todays.map((a) => a.skill));
  const best = Math.round(Math.max(0, ...todays.map((a) => a.score)));
  const seconds = todays.reduce((sum, a) => sum + a.duration, 0);
  return [
    ...plan.map((step): DailyTask => ({ kind: 'skill', done: practised.has(step.skill), step })),
    { kind: 'score', done: best >= GOOD_SCORE, best, target: GOOD_SCORE },
    {
      kind: 'goal',
      done: goalMinutes > 0 && seconds >= goalMinutes * 60,
      minutes: Math.floor(seconds / 60),
      target: goalMinutes,
    },
  ];
}
