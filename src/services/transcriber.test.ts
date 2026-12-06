import { createTranscriber, type RecognitionLike } from './transcriber';

/** A recognizer the test drives: it says words, finishes runs and fails on cue. */
class FakeRecognition implements RecognitionLike {
  static made: FakeRecognition[] = [];
  lang = '';
  continuous = false;
  interimResults = false;
  onresult: RecognitionLike['onresult'] = null;
  onerror: RecognitionLike['onerror'] = null;
  onend: RecognitionLike['onend'] = null;
  started = 0;
  stopped = false;
  constructor() {
    FakeRecognition.made.push(this);
  }
  start() {
    this.started++;
  }
  stop() {
    this.stopped = true;
  }
  abort() {
    this.onend?.();
  }
  /** The words of this run so far; the last one may still be changing. */
  say(...parts: string[]) {
    const results = parts.map((transcript, i) => ({
      isFinal: i < parts.length - 1,
      0: { transcript },
    }));
    this.onresult?.({
      resultIndex: 0,
      results: Object.assign(results, { length: results.length }),
    });
  }
}
const latest = () => FakeRecognition.made[FakeRecognition.made.length - 1];

beforeEach(() => {
  FakeRecognition.made = [];
});

test('joins what each recognizer run heard, starting a new run when one ends', async () => {
  const texts: string[] = [];
  const t = createTranscriber({
    lang: 'en-US',
    onText: (x) => texts.push(x),
    Recognition: FakeRecognition,
  })!;
  t.start();
  expect(latest().lang).toBe('en-US');
  expect(latest().continuous).toBe(true);
  latest().say('I usually', ' read books');
  latest().onend?.();
  // The recognizer stopped by itself after a pause: a new run carries on the same answer.
  expect(FakeRecognition.made).toHaveLength(2);
  latest().say('in the evening');
  expect(texts.at(-1)).toBe('I usually read books in the evening');
  const done = t.stop();
  expect(latest().stopped).toBe(true);
  // The last words arrive while stopping.
  latest().say('in the evening', ' before bed');
  latest().onend?.();
  await expect(done).resolves.toBe('I usually read books in the evening before bed');
  expect(FakeRecognition.made).toHaveLength(2);
});

test('a refused microphone stops the answer and says why', () => {
  const errors: string[] = [];
  const t = createTranscriber({
    lang: 'en-GB',
    onError: (e) => errors.push(e),
    Recognition: FakeRecognition,
  })!;
  t.start();
  latest().onerror?.({ error: 'no-speech' });
  expect(errors).toEqual([]);
  latest().onerror?.({ error: 'not-allowed' });
  latest().onend?.();
  expect(errors).toEqual(['denied']);
  expect(FakeRecognition.made).toHaveLength(1);
});

test('a stop that hears nothing more still ends, and there is no transcriber without a recognizer', async () => {
  vi.useFakeTimers();
  try {
    const t = createTranscriber({ lang: 'en-US', Recognition: FakeRecognition })!;
    t.start();
    latest().say('Hello there');
    const done = t.stop();
    vi.advanceTimersByTime(1500);
    await expect(done).resolves.toBe('Hello there');
  } finally {
    vi.useRealTimers();
  }
  expect(createTranscriber({ lang: 'en-US', Recognition: undefined })).toBeNull();
});
