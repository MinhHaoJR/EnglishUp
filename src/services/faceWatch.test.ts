import { ABSENT_AFTER_MS, PresenceTally } from './faceWatch';

test('a face missing for a moment is not "gone"; a longer absence is, and counts against presence', () => {
  const tally = new PresenceTally();
  expect(tally.push(1, 0, true)).toBe('present');
  expect(tally.push(1, 1000, true)).toBe('present');
  // A turn of the head: under ABSENT_AFTER_MS the face still counts as there.
  expect(tally.push(0, 1500, true)).toBe('present');
  expect(tally.push(0, 1500 + ABSENT_AFTER_MS - 100, true)).toBe('present');
  expect(tally.push(0, 1500 + ABSENT_AFTER_MS, true)).toBe('absent');
  expect(tally.push(0, 4000, true)).toBe('absent');
  expect(tally.push(2, 5000, true)).toBe('many');
  // 0–3000 present (3000 ms), 3000–5000 absent (2000 ms): 60%.
  expect(tally.share()).toBe(60);
});

test('only the time of the test counts, and a new test starts from nothing', () => {
  const tally = new PresenceTally();
  expect(tally.share()).toBeNull();
  tally.push(0, 0, false);
  tally.push(0, 5000, false);
  expect(tally.share()).toBeNull();
  tally.push(1, 6000, true);
  tally.push(1, 8000, true);
  expect(tally.share()).toBe(100);
  tally.reset();
  expect(tally.share()).toBeNull();
});
