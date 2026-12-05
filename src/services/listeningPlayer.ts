import type { Gender } from '../data/schema';

/**
 * The listening player. The browser's own speech synthesis (Web Speech `speechSynthesis`) reads the lessons: it
 * works for signed-out learners and offline, and costs no server quota. The player speaks one sentence at a time
 * and keeps its place, so pausing really stops (the queue is cancelled) and resuming starts again at the beginning
 * of the sentence it was reading; a new speed takes effect from that same sentence. `speechSynthesis.pause()` is not
 * used: on some browsers it never resumes, or acts like cancel.
 */

export type { Gender };
export interface Sentence {
  speaker: string;
  text: string;
  /** The transcript line it comes from. */
  line: number;
}
export interface CastMember {
  name: string;
  gender?: Gender;
}

/** A title or short form whose full stop does not end the sentence ("Mr. Hill", "7 a.m. tomorrow"). */
const ABBREVIATION = /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|St|Prof|Mt|Jr|Sr|vs|etc|e\.g|i\.e|a\.m|p\.m)\.$/i;

/** The sentences of one text: a stop is a ., ! or ? before a space or the end, not after a title like "Mr.". */
export function sentencesOf(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  const stop = /[.!?]+["”’)]*(?=\s|$)/g;
  for (let m = stop.exec(text); m; m = stop.exec(text)) {
    const end = m.index + m[0].length;
    if (ABBREVIATION.test(text.slice(start, end)) && end < text.length) continue;
    out.push(text.slice(start, end).trim());
    start = end;
  }
  out.push(text.slice(start).trim());
  return out.filter(Boolean);
}

/** Each line cut into sentences, so a long turn can be replayed and resumed sentence by sentence. */
export function splitSentences(lines: { speaker: string; text: string }[]): Sentence[] {
  return lines.flatMap((line, i) =>
    sentencesOf(line.text).map((text) => ({ speaker: line.speaker.trim(), text, line: i })),
  );
}

// ---------- voices ----------

/** Names of the English voices that Windows, Edge, Chrome, macOS and iOS ship, by the gender they sound. */
const FEMALE_VOICES = new Set(
  (
    'zira hazel susan heera catherine linda aria jenny michelle ana ava emma libby maisie sonia mia natasha clara ' +
    'emily molly neerja leah luna jane nancy sara amber ashley cora elizabeth monica samantha karen moira tessa ' +
    'fiona victoria allison kate serena martha nicky veena isha joanna kendra kimberly salli ivy ruth olivia amy ' +
    'aditi raveena nicole flo sandy shelley grandma kathy princess vicki agnes zoe joelle noelle susie siri female'
  ).split(' '),
);
const MALE_VOICES = new Set(
  (
    'david mark george guy christopher eric roger steffan andrew brian ryan thomas alfie elliot ethan noah oliver ' +
    'william davis jason tony brandon jacob daniel fred tom aaron arthur gordon lee rishi evan nathan ralph reed ' +
    'rocko eddy grandpa matthew justin joey kevin stephen russell prabhat james liam connor neil luke duncan ' +
    'kenneth wayne darren tim male'
  ).split(' '),
);
/** macOS effect voices (bells, whispering, singing): never a speaker. */
const NOVELTY =
  /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|junior)\b/i;

/** The gender a voice sounds, read from its name ("Microsoft Zira", "Google UK English Male"); undefined if unknown. */
export function voiceGender(voice: Pick<SpeechSynthesisVoice, 'name'>): Gender | undefined {
  const name = voice.name.toLowerCase();
  if (/\bfemale\b/.test(name)) return 'female';
  if (/\bmale\b/.test(name)) return 'male';
  if (name === 'google us english') return 'female';
  const words = (name.match(/[a-z]+/g) ?? []).map((w) => w.replace(/multilingual$/, ''));
  if (words.some((w) => FEMALE_VOICES.has(w))) return 'female';
  if (words.some((w) => MALE_VOICES.has(w))) return 'male';
  return undefined;
}

const langOf = (voice: Pick<SpeechSynthesisVoice, 'lang'>) =>
  voice.lang.replace('_', '-').toLowerCase();
const natural = (voice: Pick<SpeechSynthesisVoice, 'name'>) =>
  /natural|neural|online|premium|enhanced/i.test(voice.name);

/** English voices, the accent the learner chose first, natural-sounding ones first within it. */
export function englishVoices(
  voices: readonly SpeechSynthesisVoice[],
  accent: string,
): SpeechSynthesisVoice[] {
  const want = accent.toLowerCase();
  const rank = (v: SpeechSynthesisVoice) => (langOf(v) === want ? 0 : 2) + (natural(v) ? 0 : 1);
  return voices
    .filter((v) => /^en(-|$)/.test(langOf(v)) && !NOVELTY.test(v.name))
    .map((v, i) => ({ v, i }))
    .sort((a, b) => rank(a.v) - rank(b.v) || a.i - b.i)
    .map(({ v }) => v);
}

/**
 * How one speaker is read. `match`: `voice` (a voice of their gender, theirs alone), `shared` (a voice of their
 * gender another speaker also has, told apart by pitch), `pitch` (no voice of their gender on this device: another
 * voice, its pitch raised for a woman or lowered for a man), `any` (the lesson gives no gender), `none` (no English
 * voice: the browser's default, still pitched by gender).
 */
export interface Casting {
  voice?: SpeechSynthesisVoice;
  pitch: number;
  match: 'voice' | 'shared' | 'pitch' | 'any' | 'none';
}

const FALLBACK_PITCH: Record<Gender, number> = { female: 1.3, male: 0.7 };
/** Small pitch steps that tell apart speakers who share a voice. */
const SHARED_PITCH = [1, 0.88, 1.12, 0.8, 1.2];

/**
 * Gives every speaker a voice: a woman a female voice and a man a male one, each speaker of the same gender a
 * different voice while the device has enough, then the same voice at another pitch. A device without a voice of
 * the needed gender falls back to another English voice, pitched up or down, and says so (`match: 'pitch'`).
 */
export function castVoices(
  speakers: readonly CastMember[],
  voices: readonly SpeechSynthesisVoice[],
  accent: string,
  avoid: ReadonlySet<SpeechSynthesisVoice> = new Set(),
): Map<string, Casting> {
  const english = englishVoices(voices, accent).filter((v) => !avoid.has(v));
  const pool = (gender?: Gender) => english.filter((v) => voiceGender(v) === gender);
  const used = new Map<SpeechSynthesisVoice, number>();
  const take = (voice: SpeechSynthesisVoice) => {
    const times = used.get(voice) ?? 0;
    used.set(voice, times + 1);
    return times;
  };
  const cast = new Map<string, Casting>();
  for (const { name, gender } of speakers) {
    if (cast.has(name)) continue;
    if (!english.length) {
      cast.set(name, { pitch: gender ? FALLBACK_PITCH[gender] : 1, match: 'none' });
      continue;
    }
    if (gender) {
      const own = pool(gender);
      const free = own.find((v) => !used.has(v));
      if (free) {
        take(free);
        cast.set(name, { voice: free, pitch: 1, match: 'voice' });
        continue;
      }
      if (own.length) {
        // Every voice of this gender is taken: reuse the least used one at another pitch.
        const voice = [...own].sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0))[0];
        const times = take(voice);
        cast.set(name, {
          voice,
          pitch: SHARED_PITCH[times % SHARED_PITCH.length],
          match: 'shared',
        });
        continue;
      }
      // No voice of this gender: an unknown-gender voice before one of the other gender.
      const other = [...pool(undefined), ...english.filter((v) => voiceGender(v))];
      const voice = other.find((v) => !used.has(v)) ?? other[0];
      take(voice);
      cast.set(name, { voice, pitch: FALLBACK_PITCH[gender], match: 'pitch' });
      continue;
    }
    // No gender given (an older lesson): different voices in turn, a mix of genders first.
    const lastGender = [...cast.values()].reverse().find((c) => c.voice)?.voice;
    const prefer = lastGender ? voiceGender(lastGender) : undefined;
    const ordered = [
      ...english.filter((v) => !used.has(v) && voiceGender(v) !== prefer),
      ...english.filter((v) => !used.has(v)),
      ...english,
    ];
    const voice = ordered[0];
    const times = take(voice);
    cast.set(name, { voice, pitch: SHARED_PITCH[times % SHARED_PITCH.length], match: 'any' });
  }
  return cast;
}

// ---------- the player ----------

export type PlayerStatus = 'idle' | 'playing' | 'paused' | 'ended';
export interface PlayerState {
  status: PlayerStatus;
  /** The sentence being read, or the one a resume starts from. */
  index: number;
  /** True while one sentence is replayed on its own. */
  single: boolean;
  /** The last sentence could not be read (no speech, or every voice failed). */
  failed: boolean;
}

/** The parts of `window.speechSynthesis` the player uses; tests pass a fake. */
export interface SpeechEngine {
  speak(utterance: SpeechSynthesisUtterance): void;
  cancel(): void;
  resume(): void;
  getVoices(): SpeechSynthesisVoice[];
  readonly speaking: boolean;
  readonly paused: boolean;
}
type UtteranceClass = new (text: string) => SpeechSynthesisUtterance;

export interface PlayerOptions {
  sentences: Sentence[];
  speakers: readonly CastMember[];
  accent: string;
  /** Playback rate: the settings' reading speed times the player's speed. */
  rate: number;
  onChange?: (state: PlayerState) => void;
  engine?: SpeechEngine | null;
  Utterance?: UtteranceClass;
}

export interface ListeningPlayer {
  readonly state: PlayerState;
  /** Plays from the start, resumes after a pause, or pauses while playing. */
  toggle(): void;
  play(): void;
  pause(): void;
  /** Back to the first sentence and playing. */
  restart(): void;
  /** Reads one sentence on its own, then pauses where the lesson had stopped. */
  playSentence(index: number): void;
  /** A new rate; while playing, the current sentence starts again at it. */
  setRate(rate: number): void;
  /** Who reads each speaker on this device now. */
  cast(): Map<string, Casting>;
  dispose(): void;
}

const MIN_RATE = 0.3;
const MAX_RATE = 2;
export const clampRate = (rate: number) =>
  Math.min(MAX_RATE, Math.max(MIN_RATE, Number.isFinite(rate) ? rate : 1));

function defaultEngine(): SpeechEngine | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
    ? window.speechSynthesis
    : null;
}
function defaultUtterance(): UtteranceClass | undefined {
  return typeof window !== 'undefined' && 'SpeechSynthesisUtterance' in window
    ? window.SpeechSynthesisUtterance
    : undefined;
}

export function createListeningPlayer(options: PlayerOptions): ListeningPlayer {
  const engine = options.engine === undefined ? defaultEngine() : options.engine;
  const Utterance = options.Utterance ?? defaultUtterance();
  const { sentences, speakers, accent } = options;
  let listener = options.onChange;
  let rate = clampRate(options.rate);
  let state: PlayerState = { status: 'idle', index: 0, single: false, failed: false };
  /** Where the lesson itself is; a single replay leaves it there. */
  let position = 0;
  /** Bumped by every new utterance and every stop, so events of an old one are ignored. */
  let token = 0;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let attempts = 0;
  const failedVoices = new Set<SpeechSynthesisVoice>();

  const set = (next: Partial<PlayerState>) => {
    state = { ...state, ...next };
    listener?.(state);
  };
  const clearWatch = () => {
    if (watchdog !== undefined) clearTimeout(watchdog);
    watchdog = undefined;
  };
  const silence = () => {
    token++;
    clearWatch();
    engine?.cancel();
  };
  /** Stops reading and keeps the place: the lesson's own sentence, also after a single replay. */
  const halt = (failed = false) => {
    silence();
    attempts = 0;
    if (state.single)
      set({ status: position > 0 ? 'paused' : 'idle', index: position, single: false, failed });
    else set({ status: 'paused', index: position, failed });
  };
  const cast = () =>
    castVoices(speakers, engine?.getVoices() ?? [], accent, failedVoices) as Map<string, Casting>;

  /** Moves on after a sentence: the next one, the end of the lesson, or back to the pause a replay came from. */
  function finished() {
    clearWatch();
    attempts = 0;
    if (state.single) {
      set({ status: position > 0 ? 'paused' : 'idle', index: position, single: false });
      return;
    }
    const next = state.index + 1;
    if (next >= sentences.length) {
      position = 0;
      set({ status: 'ended', index: 0 });
      return;
    }
    position = next;
    speakAt(next);
  }

  /**
   * Starts reading at a sentence. Chrome lists its voices only a moment after the first ask, so with none listed yet
   * the first sentence waits for them (at most a second) instead of going out in a default voice.
   */
  function start(index: number) {
    const target = engine as unknown as Partial<EventTarget> | null;
    if (!engine || engine.getVoices().length || typeof target?.addEventListener !== 'function')
      return speakAt(index);
    silence();
    const mine = token;
    set({ status: 'playing', index, failed: false });
    const go = () => {
      target.removeEventListener?.('voiceschanged', go);
      clearTimeout(timer);
      if (mine === token) speakAt(index);
    };
    const timer = setTimeout(go, 1000);
    target.addEventListener('voiceschanged', go);
  }

  function speakAt(index: number) {
    const sentence = sentences[index];
    if (!engine || !Utterance || !sentence) {
      set({
        status: 'paused',
        index: state.single ? position : index,
        single: false,
        failed: true,
      });
      return;
    }
    silence();
    const mine = token;
    const casting = cast().get(sentence.speaker) ?? { pitch: 1, match: 'none' as const };
    const utterance = new Utterance(sentence.text);
    utterance.lang = casting.voice?.lang ?? accent;
    if (casting.voice) utterance.voice = casting.voice;
    utterance.rate = rate;
    utterance.pitch = casting.pitch;
    utterance.onend = () => {
      if (mine === token) finished();
    };
    utterance.onerror = (event) => {
      if (mine !== token) return;
      // Something else stopped the speech (a word's speak button): keep the place, as a pause does.
      if (event.error === 'interrupted' || event.error === 'canceled') return halt();
      // A voice that cannot speak (an online voice while offline, say) is left out and the sentence tried again.
      if (casting.voice) failedVoices.add(casting.voice);
      if (++attempts <= 2) speakAt(index);
      else halt(true);
    };
    set({ status: 'playing', index, failed: false });
    // Some browsers drop the end event of an utterance. If the voice has gone quiet well after the sentence should
    // have ended, the player moves on; while it still speaks, it waits (a slow voice is not cut off).
    const expected = (sentence.text.length * 85) / rate + 4000;
    let checks = 0;
    const watch = () => {
      watchdog = setTimeout(() => {
        if (mine !== token) return;
        if (engine.speaking && ++checks < 4) watch();
        else finished();
      }, expected);
    };
    // A paused engine (another page called pause()) would hold the new sentence forever.
    if (engine.paused) engine.resume();
    engine.speak(utterance);
    watch();
  }

  const player: ListeningPlayer = {
    get state() {
      return state;
    },
    play() {
      if (state.status === 'playing') return;
      if (state.status === 'paused') start(position);
      else {
        position = 0;
        start(0);
      }
    },
    pause() {
      if (state.status === 'playing') halt();
    },
    toggle() {
      if (state.status === 'playing') player.pause();
      else player.play();
    },
    restart() {
      position = 0;
      set({ single: false });
      start(0);
    },
    playSentence(index) {
      if (index < 0 || index >= sentences.length) return;
      // A replay during the lesson pauses the lesson where it was.
      if (state.status === 'playing' && !state.single) position = state.index;
      set({ single: true });
      start(index);
    },
    setRate(next) {
      const clamped = clampRate(next);
      if (clamped === rate) return;
      rate = clamped;
      // The sentence being read starts again at the new speed; nothing else is queued to update.
      if (state.status === 'playing') speakAt(state.index);
    },
    cast,
    dispose() {
      silence();
      listener = undefined;
    },
  };
  return player;
}
