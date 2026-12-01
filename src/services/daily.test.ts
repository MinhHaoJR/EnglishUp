import { dailyTasks, GOOD_SCORE, streakOf, weekOf } from './daily';
import { openSkills } from './progress';
import { recommend } from './recommend';
import type { Attempt } from './storage';

// Wednesday 2 December 2026, 15:00 local time.
const now = +new Date(2026, 11, 2, 15);
let next = 0;
/** An attempt `days` calendar days before `now`, at the given local hour. */
const at = (days: number, hour = 9, extra: Partial<Attempt> = {}): Attempt => {
  const d = new Date(now);
  return {
    id: String(next++),
    skill: 'reading',
    score: 70,
    duration: 120,
    timestamp: +new Date(d.getFullYear(), d.getMonth(), d.getDate() - days, hour),
    label: 'test',
    ...extra,
  };
};

describe('streakOf', () => {
  test('a new learner has no flame and aims for the first milestone', () => {
    expect(streakOf([], now)).toEqual({ current: 0, best: 0, lit: false, next: 3 });
  });

  test('today keeps the flame lit and counts in the streak', () => {
    const streak = streakOf([at(0), at(1), at(2), at(2, 20)], now);
    expect(streak).toEqual({ current: 3, best: 3, lit: true, next: 7 });
  });

  test('the streak survives until today is over, then a missed day breaks it', () => {
    const attempts = [at(1), at(2), at(3), at(4)];
    expect(streakOf(attempts, now)).toMatchObject({ current: 4, lit: false });
    const twoDaysLater = now + 2 * 86_400_000;
    expect(streakOf(attempts, twoDaysLater)).toMatchObject({ current: 0, best: 4, lit: false });
  });

  test('the best run is kept after a break', () => {
    const attempts = [at(0), ...[10, 11, 12, 13, 14, 15, 16, 17].map((d) => at(d))];
    expect(streakOf(attempts, now)).toEqual({ current: 1, best: 8, lit: true, next: 3 });
  });

  test('two lessons late at night and early next morning are two days in a row', () => {
    expect(streakOf([at(1, 23), at(0, 0)], now)).toMatchObject({ current: 2 });
  });

  test('there is no next milestone after the last one', () => {
    const year = Array.from({ length: 400 }, (_, d) => at(d));
    expect(streakOf(year, now)).toMatchObject({ current: 400, next: null });
  });
});

describe('weekOf', () => {
  test('runs Monday to Sunday with today and the days still to come marked', () => {
    const week = weekOf([], 10, now);
    expect(week.days.map((d) => d.key)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    expect(week.days.map((d) => d.today)).toEqual([false, false, true, false, false, false, false]);
    expect(week.days.map((d) => d.future)).toEqual([false, false, false, true, true, true, true]);
  });

  test('adds up practice per day and counts days that reached the goal', () => {
    const week = weekOf(
      [
        at(0, 9, { duration: 400 }),
        at(0, 10, { duration: 300 }),
        at(1),
        at(7, 9, { duration: 900 }),
      ],
      10,
      now,
    );
    expect(week.days[2]).toMatchObject({ seconds: 700, count: 2, practised: true, goalMet: true });
    expect(week.days[1]).toMatchObject({ seconds: 120, practised: true, goalMet: false });
    expect(week).toMatchObject({ seconds: 820, activeDays: 2, goalDays: 1 });
  });

  test('compares with the same days of last week only', () => {
    // Last Wednesday counts; last Thursday is after today's weekday, so it does not.
    const week = weekOf([at(7, 9, { duration: 600 }), at(6, 9, { duration: 900 })], 10, now);
    expect(week.lastWeekSeconds).toBe(600);
    expect(week.seconds).toBe(0);
  });

  test('on Sunday the week is the six days before it and today', () => {
    const sunday = +new Date(2026, 11, 6, 20);
    const week = weekOf([], 10, sunday);
    expect(week.days[0].key).toBe('2026-11-30');
    expect(week.days[6]).toMatchObject({ key: '2026-12-06', today: true, future: false });
  });
});

describe('dailyTasks', () => {
  const plan = recommend([], 0, now);

  test('lists the plan, a good score and the daily goal, all open on a new day', () => {
    const tasks = dailyTasks([], plan, 10, now);
    expect(tasks.map((t) => [t.kind, t.done])).toEqual([
      ['skill', false],
      ['skill', false],
      ['skill', false],
      ['score', false],
      ['goal', false],
    ]);
    expect(tasks[3]).toMatchObject({ best: 0, target: GOOD_SCORE });
    expect(tasks[4]).toMatchObject({ minutes: 0, target: 10 });
  });

  test('ticks a step once that skill was practised today, not yesterday', () => {
    const attempts = [
      at(0, 9, { skill: 'vocabulary', score: 85, duration: 300 }),
      at(1, 9, { skill: 'listening', score: 100, duration: 900 }),
    ];
    const tasks = dailyTasks(attempts, plan, 10, now);
    expect(tasks.filter((t) => t.done).map((t) => t.kind)).toEqual(['skill', 'score']);
    expect(tasks[0]).toMatchObject({ done: true, step: { skill: 'vocabulary' } });
    expect(tasks[4]).toMatchObject({ done: false, minutes: 5 });
  });

  test('reaching the daily goal completes the goal task', () => {
    const tasks = dailyTasks(
      [at(0, 9, { duration: 360 }), at(0, 11, { duration: 240 })],
      plan,
      10,
      now,
    );
    expect(tasks[4]).toMatchObject({ kind: 'goal', done: true, minutes: 10 });
  });
});

describe('plans a guest can follow', () => {
  test('a guest is only offered vocabulary, with due cards first', () => {
    expect(openSkills(false)).toEqual(['vocabulary']);
    expect(recommend([], 4, now, 3, openSkills(false))).toEqual([
      { skill: 'vocabulary', reason: { kind: 'due', cards: 4 }, minutes: 3 },
    ]);
    expect(recommend([], 0, now, 3, openSkills(false)).map((r) => r.skill)).toEqual(['vocabulary']);
  });

  test('a signed-in learner keeps the full plan', () => {
    expect(openSkills(true)).toHaveLength(6);
    expect(recommend([], 0, now, 3, openSkills(true))).toEqual(recommend([], 0, now));
  });
});
