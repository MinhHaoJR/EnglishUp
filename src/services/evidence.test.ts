import { evidenceSegments } from './evidence';

const text =
  'Last Sunday, my family went to the zoo. We went by bus, and the trip took forty minutes. Mrs. Tran met us at the gate.\n\nThe lions were sleeping in the sun, so we did not see them move. We went home at four.';

test('marks the whole sentence that holds each evidence, with its question number', () => {
  const segments = evidenceSegments(text, [
    { text: 'the trip took forty minutes', mark: { n: 1, right: true } },
    { text: 'The lions were sleeping', mark: { n: 2, right: false } },
  ]);
  expect(segments.map((s) => s.text).join('')).toBe(text);
  const marked = segments.filter((s) => s.marks.length);
  expect(marked.map((s) => [s.text, s.marks.map((m) => m.n)])).toEqual([
    ['We went by bus, and the trip took forty minutes.', [1]],
    ['The lions were sleeping in the sun, so we did not see them move.', [2]],
  ]);
  expect(marked[1].marks[0].right).toBe(false);
});

test('a title like "Mrs." does not end the sentence, and one sentence can answer two questions', () => {
  const segments = evidenceSegments(text, [
    { text: 'met us at the gate', mark: { n: 3, right: true } },
    { text: 'Tran met us', mark: { n: 1, right: false } },
  ]);
  const marked = segments.filter((s) => s.marks.length);
  expect(marked).toEqual([
    {
      text: 'Mrs. Tran met us at the gate.',
      marks: [
        { n: 1, right: false },
        { n: 3, right: true },
      ],
    },
  ]);
});

test('a transcript line can mark each quote exactly, two questions apart in one sentence', () => {
  const line = 'I have a dental appointment at nine, but I can meet you at eleven.';
  const segments = evidenceSegments(
    line,
    [
      { text: 'a dental appointment at nine', mark: { n: 2, right: false } },
      { text: 'I can meet you at eleven', mark: { n: 3, right: true } },
    ],
    { whole: false },
  );
  expect(segments.map((s) => s.text).join('')).toBe(line);
  expect(segments.filter((s) => s.marks.length)).toEqual([
    { text: 'a dental appointment at nine', marks: [{ n: 2, right: false }] },
    { text: 'I can meet you at eleven', marks: [{ n: 3, right: true }] },
  ]);
});

test('evidence missing from the passage marks nothing', () => {
  const segments = evidenceSegments(text, [{ text: 'a giraffe', mark: { n: 1, right: true } }]);
  expect(segments).toEqual([{ text, marks: [] }]);
});
