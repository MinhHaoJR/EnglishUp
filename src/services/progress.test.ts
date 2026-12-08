import { getProgress } from './progress';
import type { Attempt } from './storage';

const attempt = (
  date: string,
  skill: Attempt['skill'] = 'vocabulary',
  duration = 600,
  score = 80,
): Attempt => ({
  id: date,
  skill,
  score,
  duration,
  timestamp: +new Date(date),
  label: 'test',
});

test('streak includes yesterday only when all daily tasks are completed, and stops at partial or missed days', () => {
  const now = +new Date(2026, 9, 4, 12);
  // Two full completed days (yesterday & day before) preserve streak = 2 while today is open.
  expect(
    getProgress([attempt('2026-10-03T09:00:00'), attempt('2026-10-02T09:00:00')], now).streak,
  ).toBe(2);
  // A short partial attempt (120s < 600s goal) does not keep the streak.
  expect(getProgress([attempt('2026-10-03T09:00:00', 'vocabulary', 120)], now).streak).toBe(0);
  // Two days ago alone breaks before yesterday.
  expect(getProgress([attempt('2026-10-01T09:00:00')], now).streak).toBe(0);
});

test('aggregates today and skill results independent of order', () => {
  const now = +new Date(2026, 9, 4, 12);
  const result = getProgress(
    [
      attempt('2026-10-04T09:00:00', 'vocabulary', 420),
      attempt('2026-10-04T10:00:00', 'writing', 240),
      attempt('2026-10-03T09:00:00', 'vocabulary', 600),
    ],
    now,
  );
  expect(result.todaySeconds).toBe(660);
  expect(result.streak).toBe(2);
  expect(result.perSkill.find((s) => s.skill === 'vocabulary')?.count).toBe(2);
  expect(result.week).toHaveLength(7);
});
