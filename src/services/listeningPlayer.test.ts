import {
  castVoices,
  createListeningPlayer,
  englishVoices,
  sentencesOf,
  splitSentences,
  voiceGender,
  type PlayerState,
  type SpeechEngine,
} from './listeningPlayer';

const voice = (name: string, lang = 'en-US') =>
  ({ name, lang, voiceURI: name, localService: true, default: false }) as SpeechSynthesisVoice;
const ZIRA = voice('Microsoft Zira - English (United States)');
const DAVID = voice('Microsoft David - English (United States)');
const MARK = voice('Microsoft Mark - English (United States)');
const HAZEL = voice('Microsoft Hazel - English (United Kingdom)', 'en-GB');
const GEORGE = voice('Microsoft George - English (United Kingdom)', 'en-GB');
const ANDROID = voice('en-us-x-sfg-local', 'en_US');

class FakeUtterance {
  lang = '';
  voice: SpeechSynthesisVoice | null = null;
  rate = 1;
  pitch = 1;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(readonly text: string) {}
}

/** A speech engine that records what it is asked to say; `end()` finishes the current sentence. */
function fakeEngine(voices: SpeechSynthesisVoice[] = [ZIRA, DAVID]) {
  const spoken: FakeUtterance[] = [];
  let current: FakeUtterance | undefined;
  let cancels = 0;
  const engine = {
    speaking: false,
    paused: false,
    getVoices: () => voices,
    speak(utterance: SpeechSynthesisUtterance) {
      current = utterance as unknown as FakeUtterance;
      spoken.push(current);
      engine.speaking = true;
    },
    cancel() {
      cancels++;
      const was = current;
      current = undefined;
      engine.speaking = false;
      // Browsers report the stopped sentence as interrupted.
      was?.onerror?.({ error: 'interrupted' });
    },
    resume() {
      engine.paused = false;
    },
  };
  return {
    engine: engine as SpeechEngine & typeof engine,
    spoken,
    cancels: () => cancels,
    end() {
      const was = current;
      current = undefined;
      engine.speaking = false;
      was?.onend?.();
    },
    fail(error = 'synthesis-failed') {
      const was = current;
      current = undefined;
      engine.speaking = false;
      was?.onerror?.({ error });
    },
  };
}

const LINES = [
  { speaker: 'Mai', text: 'Are you free on Saturday? I need a gift.' },
  { speaker: 'Ben', text: 'I can meet you at eleven.' },
  { speaker: 'Mai', text: 'Great. See you outside the bookshop.' },
];
const CAST = [
  { name: 'Mai', gender: 'female' as const },
  { name: 'Ben', gender: 'male' as const },
];

function player(rate = 1, fake = fakeEngine()) {
  const states: PlayerState[] = [];
  const p = createListeningPlayer({
    sentences: splitSentences(LINES),
    speakers: CAST,
    accent: 'en-US',
    rate,
    engine: fake.engine,
    Utterance: FakeUtterance as unknown as typeof SpeechSynthesisUtterance,
    onChange: (state) => states.push(state),
  });
  return { p, fake, states };
}

test('sentences split at real stops, not after titles, times or decimals', () => {
  expect(sentencesOf('Class starts at eight. Our teacher is Mr. Hill.')).toEqual([
    'Class starts at eight.',
    'Our teacher is Mr. Hill.',
  ]);
  expect(sentencesOf('It costs 3.5 dollars! Come at 7 a.m. tomorrow? Yes')).toEqual([
    'It costs 3.5 dollars!',
    'Come at 7 a.m. tomorrow?',
    'Yes',
  ]);
  expect(splitSentences(LINES).map((s) => `${s.line}:${s.speaker}`)).toEqual([
    '0:Mai',
    '0:Mai',
    '1:Ben',
    '2:Mai',
    '2:Mai',
  ]);
});

test('voice gender comes from the names Windows, Chrome, Edge and Apple use', () => {
  expect(voiceGender(ZIRA)).toBe('female');
  expect(voiceGender(DAVID)).toBe('male');
  expect(voiceGender(voice('Google UK English Male', 'en-GB'))).toBe('male');
  expect(voiceGender(voice('Google UK English Female', 'en-GB'))).toBe('female');
  expect(voiceGender(voice('Google US English'))).toBe('female');
  expect(
    voiceGender(voice('Microsoft AvaMultilingual Online (Natural) - English (United States)')),
  ).toBe('female');
  expect(voiceGender(voice('Microsoft Guy Online (Natural) - English (United States)'))).toBe(
    'male',
  );
  expect(voiceGender(voice('Samantha'))).toBe('female');
  expect(voiceGender(voice('Daniel', 'en-GB'))).toBe('male');
  expect(voiceGender(ANDROID)).toBeUndefined();
});

test('English voices: the chosen accent and natural voices first, effects left out', () => {
  const natural = voice('Microsoft Aria Online (Natural) - English (United States)');
  const list = englishVoices(
    [voice('Bells'), HAZEL, DAVID, natural, voice('Microsoft An - Vietnamese', 'vi-VN')],
    'en-US',
  );
  expect(list).toEqual([natural, DAVID, HAZEL]);
});

test('a woman gets a female voice and a man a male one, each speaker a voice of their own', () => {
  const cast = castVoices(
    [
      { name: 'Mai', gender: 'female' },
      { name: 'Ben', gender: 'male' },
      { name: 'Lan', gender: 'female' },
      { name: 'Tom', gender: 'male' },
    ],
    [DAVID, ZIRA, HAZEL, MARK],
    'en-US',
  );
  expect(cast.get('Mai')).toMatchObject({ voice: ZIRA, pitch: 1, match: 'voice' });
  expect(cast.get('Ben')).toMatchObject({ voice: DAVID, match: 'voice' });
  expect(cast.get('Lan')).toMatchObject({ voice: HAZEL, match: 'voice' });
  expect(cast.get('Tom')).toMatchObject({ voice: MARK, match: 'voice' });
  // The British accent puts the British voices first.
  const british = castVoices(CAST, [ZIRA, DAVID, HAZEL, GEORGE], 'en-GB');
  expect(british.get('Mai')?.voice).toBe(HAZEL);
  expect(british.get('Ben')?.voice).toBe(GEORGE);
});

test('two speakers of one gender share the only voice at different pitches', () => {
  const cast = castVoices(
    [
      { name: 'Mai', gender: 'female' },
      { name: 'Lan', gender: 'female' },
    ],
    [ZIRA, DAVID],
    'en-US',
  );
  expect(cast.get('Mai')).toMatchObject({ voice: ZIRA, pitch: 1, match: 'voice' });
  expect(cast.get('Lan')).toMatchObject({ voice: ZIRA, match: 'shared' });
  expect(cast.get('Lan')?.pitch).not.toBe(1);
});

test('without a voice of the gender, another voice is pitched and the fallback is reported', () => {
  const onlyFemale = castVoices(CAST, [ZIRA], 'en-US');
  expect(onlyFemale.get('Ben')).toMatchObject({ voice: ZIRA, match: 'pitch' });
  expect(onlyFemale.get('Ben')!.pitch).toBeLessThan(1);
  // An unknown-gender voice is used before one of the other gender.
  const android = castVoices(CAST, [DAVID, ANDROID], 'en-US');
  expect(android.get('Mai')).toMatchObject({ voice: ANDROID, match: 'pitch' });
  expect(android.get('Mai')!.pitch).toBeGreaterThan(1);
  // No English voice at all: the browser's default, still pitched by gender.
  const none = castVoices(CAST, [voice('Microsoft An - Vietnamese', 'vi-VN')], 'en-US');
  expect(none.get('Mai')).toEqual({ pitch: expect.any(Number), match: 'none' });
  expect(none.get('Mai')!.pitch).toBeGreaterThan(none.get('Ben')!.pitch);
  // A voice that failed is avoided.
  expect(castVoices(CAST, [ZIRA, DAVID, HAZEL], 'en-US', new Set([ZIRA])).get('Mai')?.voice).toBe(
    HAZEL,
  );
});

test('speakers of an older lesson without genders still get different voices', () => {
  const cast = castVoices([{ name: 'Host' }, { name: 'Guest' }], [ZIRA, HAZEL, DAVID], 'en-US');
  expect(cast.get('Host')?.voice).toBe(ZIRA);
  expect(cast.get('Guest')?.voice).toBe(DAVID);
  expect(cast.get('Guest')?.match).toBe('any');
});

test('the player reads sentence after sentence, each speaker in their own voice, to the end', () => {
  const { p, fake } = player(0.75);
  p.toggle();
  expect(p.state).toMatchObject({ status: 'playing', index: 0 });
  for (let i = 0; i < 5; i++) fake.end();
  expect(fake.spoken.map((u) => u.text)).toEqual(splitSentences(LINES).map((s) => s.text));
  expect(fake.spoken.map((u) => u.voice)).toEqual([ZIRA, ZIRA, DAVID, ZIRA, ZIRA]);
  expect(fake.spoken.every((u) => u.rate === 0.75)).toBe(true);
  expect(p.state).toMatchObject({ status: 'ended', index: 0 });
  // Playing again starts over.
  p.toggle();
  expect(fake.spoken.at(-1)?.text).toBe('Are you free on Saturday?');
});

test('pause really stops, and play resumes at the start of the sentence it was reading', () => {
  const { p, fake } = player();
  p.play();
  fake.end();
  fake.end();
  expect(p.state.index).toBe(2);
  const cancels = fake.cancels();
  p.pause();
  expect(fake.cancels()).toBe(cancels + 1);
  expect(fake.engine.speaking).toBe(false);
  expect(p.state).toMatchObject({ status: 'paused', index: 2 });
  const count = fake.spoken.length;
  // The stopped sentence's late events change nothing.
  fake.end();
  expect(fake.spoken).toHaveLength(count);
  p.toggle();
  expect(fake.spoken.at(-1)?.text).toBe('I can meet you at eleven.');
  expect(p.state).toMatchObject({ status: 'playing', index: 2 });
});

test('a new speed takes effect at once, from the sentence being read', () => {
  const { p, fake } = player();
  p.play();
  fake.end();
  p.setRate(1.25);
  // The second sentence starts again at the new speed.
  expect(fake.spoken.at(-1)).toMatchObject({ text: 'I need a gift.', rate: 1.25 });
  expect(p.state).toMatchObject({ status: 'playing', index: 1 });
  p.pause();
  const count = fake.spoken.length;
  p.setRate(0.5);
  // While paused nothing is said, and the resume uses the new speed.
  expect(fake.spoken).toHaveLength(count);
  p.play();
  expect(fake.spoken.at(-1)).toMatchObject({ text: 'I need a gift.', rate: 0.5 });
  // Speeds stay within what speech engines handle.
  p.setRate(9);
  expect(fake.spoken.at(-1)?.rate).toBe(2);
});

test('replaying one sentence leaves the lesson paused where it was', () => {
  const { p, fake } = player();
  p.play();
  fake.end();
  fake.end();
  p.playSentence(0);
  expect(p.state).toMatchObject({ status: 'playing', index: 0, single: true });
  expect(fake.spoken.at(-1)?.text).toBe('Are you free on Saturday?');
  fake.end();
  expect(p.state).toMatchObject({ status: 'paused', index: 2, single: false });
  p.play();
  expect(fake.spoken.at(-1)?.text).toBe('I can meet you at eleven.');
  // Before the lesson starts, a replay goes back to the start.
  const other = player();
  other.p.playSentence(3);
  other.fake.end();
  expect(other.p.state).toMatchObject({ status: 'idle', index: 0, single: false });
});

test('speech stopped by something else keeps the place', () => {
  const { p, fake } = player();
  p.play();
  fake.end();
  fake.engine.cancel();
  expect(p.state).toMatchObject({ status: 'paused', index: 1 });
  p.play();
  expect(fake.spoken.at(-1)?.text).toBe('I need a gift.');
});

test('a voice that fails is replaced; when nothing can speak the player says so', () => {
  const { p, fake } = player(1, fakeEngine([ZIRA, HAZEL, DAVID]));
  p.play();
  fake.fail();
  expect(fake.spoken.at(-1)).toMatchObject({ text: 'Are you free on Saturday?', voice: HAZEL });
  fake.fail();
  fake.fail();
  expect(p.state).toMatchObject({ status: 'paused', index: 0, failed: true });

  const silent = createListeningPlayer({
    sentences: splitSentences(LINES),
    speakers: CAST,
    accent: 'en-US',
    rate: 1,
    engine: null,
  });
  silent.play();
  expect(silent.state).toMatchObject({ status: 'paused', failed: true });
});

test('a missing end event does not stall the lesson', () => {
  vi.useFakeTimers();
  try {
    const { p, fake } = player();
    p.play();
    // The voice is still speaking: the player waits.
    vi.advanceTimersByTime(8000);
    expect(p.state.index).toBe(0);
    fake.engine.speaking = false;
    vi.advanceTimersByTime(8000);
    expect(p.state.index).toBe(1);
    expect(fake.spoken.at(-1)?.text).toBe('I need a gift.');
  } finally {
    vi.useRealTimers();
  }
});

test('the first sentence waits for the voice list, then each speaker has a voice', () => {
  vi.useFakeTimers();
  try {
    const voices: SpeechSynthesisVoice[] = [];
    const fake = fakeEngine(voices);
    const events = new EventTarget();
    const engine = Object.assign(fake.engine, {
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
    });
    const { p } = player(1, { ...fake, engine });
    p.play();
    expect(p.state.status).toBe('playing');
    expect(fake.spoken).toHaveLength(0);
    voices.push(ZIRA, DAVID);
    events.dispatchEvent(new Event('voiceschanged'));
    expect(fake.spoken.at(-1)).toMatchObject({ text: 'Are you free on Saturday?', voice: ZIRA });
    // A pause while waiting means nothing is said once the list arrives.
    const again = fakeEngine([]);
    const target = new EventTarget();
    const late = player(
      1,
      Object.assign(again, {
        engine: Object.assign(again.engine, {
          addEventListener: target.addEventListener.bind(target),
          removeEventListener: target.removeEventListener.bind(target),
        }),
      }),
    );
    late.p.play();
    late.p.pause();
    vi.advanceTimersByTime(1500);
    expect(again.spoken).toHaveLength(0);
    expect(late.p.state.status).toBe('paused');
  } finally {
    vi.useRealTimers();
  }
});

test('dispose stops the speech and the updates', () => {
  const { p, fake, states } = player();
  p.play();
  const seen = states.length;
  p.dispose();
  expect(fake.engine.speaking).toBe(false);
  fake.end();
  expect(states).toHaveLength(seen);
});
