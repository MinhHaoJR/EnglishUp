import { authFetch, useAuth } from './auth';

export type VoiceLang = 'vi' | 'en';
export type RecognitionLang = 'vi-VN' | 'en-US';

export interface VoiceSegment {
  lang: VoiceLang;
  text: string;
}

export interface SpeakTutorOptions {
  onEnd?: () => void;
  onError?: () => void;
  rate?: number;
  enAccent?: 'en-US' | 'en-GB';
  /** Something the learner should know about the reading, such as a missing voice; may come after a short wait. */
  onNotice?: (notice: TutorVoiceNotice) => void;
  /** The server voice that reads whole answers (see ServerVoiceStatus.options); the learner's saved choice by default. */
  voice?: string;
  /** True while Tom's voice is being prepared and nothing is heard yet; false once it sounds or gives up. */
  onPreparing?: (preparing: boolean) => void;
}

/**
 * `no-vi-voice`: neither the device nor the server can read Vietnamese, so those parts are skipped.
 * `no-en-voice`: the device has no English voice, so English parts are skipped.
 * `server-voice-failed`: some Vietnamese parts from the server voice could not be fetched (busy or offline).
 * `voice-fallback`: Tom's own voice could not read this answer, so it is read with the other voices instead.
 */
export type TutorVoiceNotice =
  'no-vi-voice' | 'no-en-voice' | 'server-voice-failed' | 'voice-fallback';

export interface TutorSpeechHandle {
  supported: boolean;
  stop: () => void;
}

export interface RecognitionResultLike {
  isFinal?: boolean;
  length?: number;
  [index: number]: { transcript?: string } | undefined;
}

export interface RecognitionResultListLike {
  length: number;
  [index: number]: RecognitionResultLike | undefined;
}

export interface RecognitionEventLike {
  resultIndex?: number;
  results: RecognitionResultListLike;
}

export interface RecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type RecognitionConstructor = new () => RecognitionInstance;

export type RecognitionErrorCode =
  | 'not-allowed'
  | 'no-speech'
  | 'audio-capture'
  | 'network'
  | 'language-not-supported'
  | 'aborted'
  | 'unsupported'
  | 'unknown';

const AUTO_READ_STORAGE_KEY = 'englishup.tutorAutoRead';
const VOICE_LANG_STORAGE_KEY = 'englishup.tutorVoiceLang';

const VI_DIACRITICS =
  /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ]/;

const ABBREVIATIONS = new Set([
  'mr.',
  'mrs.',
  'ms.',
  'dr.',
  'prof.',
  'sr.',
  'jr.',
  'st.',
  'vs.',
  'etc.',
  'e.g.',
  'i.e.',
  'a.m.',
  'p.m.',
  'u.s.',
  'u.k.',
]);

const QUOTED_SPAN_RE =
  /"([^"\n]+)"|“([^”\n]+)”|‘([^’\n]+)’|(?:^|(?<=[\s([:]))'([^'\n]+?)'(?=$|[\s.,!?;:)\]])/g;

let activeToken = 0;
let activeCancel: (() => void) | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let globalVoicesWired = false;

export function readAutoRead(): boolean {
  try {
    return localStorage.getItem(AUTO_READ_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAutoRead(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_READ_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Storage may be blocked; keep the choice for this visit only.
  }
}

export function readVoiceLang(): RecognitionLang {
  try {
    return localStorage.getItem(VOICE_LANG_STORAGE_KEY) === 'en-US' ? 'en-US' : 'vi-VN';
  } catch {
    return 'vi-VN';
  }
}

export function saveVoiceLang(lang: RecognitionLang): void {
  try {
    localStorage.setItem(VOICE_LANG_STORAGE_KEY, lang);
  } catch {
    // Storage may be blocked; keep the choice for this visit only.
  }
}

const TUTOR_VOICE_STORAGE_KEY = 'englishup.tutorVoice';

/** The learner's saved server voice id, or null when nothing has been chosen yet. */
export function readTutorVoice(): string | null {
  try {
    const saved = localStorage.getItem(TUTOR_VOICE_STORAGE_KEY);
    return saved || null;
  } catch {
    return null;
  }
}

export function saveTutorVoice(voice: string): void {
  try {
    localStorage.setItem(TUTOR_VOICE_STORAGE_KEY, voice);
  } catch {
    // Storage may be blocked; keep the choice for this visit only.
  }
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    !!window.speechSynthesis &&
    typeof window.speechSynthesis.speak === 'function' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function getSpeechRecognitionConstructor(): RecognitionConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function isSpeechRecognitionSupported(): boolean {
  return typeof getSpeechRecognitionConstructor() === 'function';
}

function getVoicesSafely(synth: SpeechSynthesis): SpeechSynthesisVoice[] {
  const live = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
  if (live.length > 0) {
    cachedVoices = live;
    return live;
  }
  return cachedVoices;
}

/** Triggers voice list loading on browsers where speechSynthesis.getVoices() populates asynchronously. */
export function warmTutorVoices(): void {
  if (!isSpeechSynthesisSupported()) return;
  const synth = window.speechSynthesis;
  getVoicesSafely(synth);
  if (!globalVoicesWired && typeof synth.addEventListener === 'function') {
    globalVoicesWired = true;
    synth.addEventListener('voiceschanged', () => {
      if (isSpeechSynthesisSupported()) {
        getVoicesSafely(window.speechSynthesis);
      }
    });
  }
}

/** Resets cached voice state for tests. */
export function resetTutorVoiceCache(): void {
  cachedVoices = [];
  globalVoicesWired = false;
  serverVoice = null;
  knownServerVoice = undefined;
  knownServerPiper = undefined;
  knownAt = 0;
  sharedAudio = null;
}

export interface TutorVoiceOption {
  id: string;
  vi: string;
  en: string;
}

/**
 * What the server can read aloud: `vi` any Vietnamese voice, `mixed` the voice that reads whole answers, `english`
 * whether that voice is a native English one (Gemini; VieNeu is Vietnamese).
 */
export interface ServerVoiceStatus {
  vi: boolean;
  mixed: boolean;
  english: boolean;
  voices: string[];
  options: TutorVoiceOption[];
}
const NO_SERVER_VOICE: ServerVoiceStatus = {
  vi: false,
  mixed: false,
  english: false,
  voices: [],
  options: [],
};
let serverVoice: Promise<ServerVoiceStatus> | null = null;
/** The last answer, so a reading can choose its way at once; undefined until the server was asked. */
let knownServerVoice: ServerVoiceStatus | undefined;
let knownServerPiper: boolean | undefined;
let knownAt = 0;
/** A "no streaming voice" is asked again after this long: the voice may still have been loading. */
const RECHECK_MS = 15_000;
const staleNo = () => knownServerVoice?.mixed === false && Date.now() - knownAt > RECHECK_MS;

function parseVoiceOptions(raw: unknown, voices: string[]): TutorVoiceOption[] {
  if (!Array.isArray(raw)) {
    return voices.map((id) => ({ id, vi: id, en: id }));
  }
  const options: TutorVoiceOption[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.id === 'string' && typeof item.vi === 'string' && typeof item.en === 'string') {
      options.push({ id: item.id, vi: item.vi, en: item.en });
    }
  }
  return options;
}

/** Asks the server which voices it runs; a "none" is asked again next time (the voice may still be loading). */
export function serverVoiceStatus(): Promise<ServerVoiceStatus> {
  if (staleNo()) serverVoice = null;
  serverVoice ??= fetch('/api/tts/status')
    .then((response) => (response.ok ? response.json() : null))
    .then((body: unknown): ServerVoiceStatus => {
      const raw =
        typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
      const voices = Array.isArray(raw?.voices)
        ? raw.voices.filter((voice): voice is string => typeof voice === 'string')
        : [];
      knownServerPiper = typeof raw?.piper === 'boolean' ? raw.piper : raw?.vi === true;
      return {
        vi: raw?.vi === true,
        mixed: raw?.mixed === true,
        english: raw?.english === true,
        voices,
        options: parseVoiceOptions(raw?.voiceOptions, voices),
      };
    })
    .catch(() => {
      knownServerPiper = false;
      return NO_SERVER_VOICE;
    })
    .then((status) => {
      knownServerVoice = status;
      knownAt = Date.now();
      if (!status.vi && !status.mixed) serverVoice = null;
      return status;
    });
  return serverVoice;
}

/** Whether the server's Piper engine (/api/tts) can read standalone Vietnamese chunks aloud. */
export function serverVietnameseVoice(): Promise<boolean> {
  return serverVoiceStatus().then((status) => knownServerPiper ?? status.vi);
}

/** The server reads at most 1000 characters at once; long Vietnamese parts go in sentence-sized pieces. */
const SERVER_CHUNK = 600;
export function serverChunks(text: string): string[] {
  const chunks: string[] = [];
  let current = '';
  const push = (piece: string) => {
    if (!current) current = piece;
    else if (current.length + 1 + piece.length <= SERVER_CHUNK) current = `${current} ${piece}`;
    else {
      chunks.push(current);
      current = piece;
    }
  };
  for (const sentence of text.split(/(?<=[.!?…])\s+/)) {
    if (sentence.length <= SERVER_CHUNK) push(sentence);
    else for (const word of sentence.split(/\s+/)) push(word.slice(0, SERVER_CHUNK));
  }
  if (current) chunks.push(current);
  return chunks.filter((chunk) => chunk.trim());
}

async function fetchServerSpeech(text: string, signal: AbortSignal): Promise<Blob | null> {
  try {
    const response = await authFetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal,
    });
    return response.ok ? await response.blob() : null;
  } catch {
    return null;
  }
}

/** Strips markdown, code fences, link URLs, citation markers, emoji, and extra whitespace for TTS. */
export function speakableText(markdown: string): string {
  if (!markdown) return '';
  let text = markdown.replace(/\r\n?/g, '\n');

  // Remove fenced code blocks completely so raw code syntax is not read aloud.
  text = text.replace(/```[\s\S]*?```/g, '\n').replace(/~~~[\s\S]*?~~~/g, '\n');
  text = text.replace(/^[ \t]*(?:```|~~~)[^\n]*$/gm, '');

  // Strip markdown reference-link definition lines.
  text = text.replace(/^[ \t]*\[[^\]]+\]:[ \t]+\S+.*$/gm, '');

  // Strip numeric citation markers like [1], [1][2], [1, 2], [1-3] before link processing.
  text = text.replace(/\[\s*\d+(?:\s*(?:,|;|–|-)\s*\d+)*\s*\]/g, '');

  // Keep alt text for images and link text for markdown links, stripping URLs.
  text = text
    .replace(/!\[([^\]]*)\]\((?:[^()\s]+|\([^)]*\))+(?:\s+"[^"]*")?\)/g, '$1')
    .replace(/\[([^\]]+)\]\((?:[^()\s]+|\([^)]*\))+(?:\s+"[^"]*")?\)/g, '$1')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');

  // Strip autolinks and bare URLs.
  text = text.replace(/<(https?:\/\/[^>\s]+)>/gi, '').replace(/https?:\/\/[^\s)>\]]+/gi, '');

  // Strip inline code backticks while preserving the enclosed example word/phrase.
  text = text.replace(/`([^`\n]+)`/g, '$1').replace(/`/g, '');

  // Strip block-level markdown markers (headings, blockquotes, rules, lists, table borders).
  text = text
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
    .replace(/[ \t]+#+[ \t]*$/gm, '')
    .replace(/^[ \t]*(?:>[ \t]?)+/gm, '')
    .replace(/^[ \t]*(?:[-*_][ \t]*){3,}$/gm, '')
    .replace(/^[ \t]*\|?(?:[ \t]*:?-{2,}:?[ \t]*\|)+[ \t]*$/gm, '')
    .replace(/^[ \t]*(?:[-*+•◦▪]|\d+[.)])[ \t]+/gm, '')
    .replace(/\|/g, ' ');

  // Strip inline emphasis and strikethrough repeatedly for nested markers like ***word***.
  for (let pass = 0; pass < 3; pass++) {
    const next = text
      .replace(/(\*\*|__)([^\n]+?)\1/g, '$2')
      .replace(/~~([^\n]+?)~~/g, '$1')
      .replace(/\*([^*\n]+?)\*/g, '$1')
      .replace(/(^|[\s(["'“‘])_([^_\n]+?)_(?=$|[\s.,!?;:)\]"'”’])/gm, '$1$2');
    if (next === text) break;
    text = next;
  }

  // Unescape backslash-escaped markdown punctuation.
  text = text.replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, '$1');

  // Strip emoji sequences (keycaps, flags, extended pictographics) without touching plain digits.
  text = text
    .replace(/[0-9#*]\uFE0F?\u20E3/gu, '')
    .replace(
      /(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\uFE0E|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*)/gu,
      '',
    )
    .replace(/[\uFE0F\uFE0E\u20E3]/gu, '');

  // Collapse extra whitespace and clean stray spacing left before punctuation.
  text = text
    .replace(/[ \t\u00A0]+/g, ' ')
    .replace(/ +([.,!?;:)\]])/g, '$1')
    .replace(/([([]) +/g, '$1');

  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

function splitClauses(chunk: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let i = 0;

  while (i < chunk.length) {
    const ch = chunk[i];
    if (ch === ':' || ch === ';' || ch === '—' || ch === '–') {
      let end = i + 1;
      while (end < chunk.length && /[:;—–]/.test(chunk[end])) end++;
      if (end < chunk.length && /\s/.test(chunk[end])) {
        const piece = chunk.slice(start, end).trim();
        if (piece) parts.push(piece);
        while (end < chunk.length && /\s/.test(chunk[end])) end++;
        start = end;
        i = end;
        continue;
      }
    } else if (ch === '.' || ch === '!' || ch === '?' || ch === '…') {
      let end = i + 1;
      while (end < chunk.length && /[.!?…]/.test(chunk[end])) end++;
      while (end < chunk.length && /[)\]]/.test(chunk[end])) end++;

      const isBoundary = end < chunk.length && /\s/.test(chunk[end]);
      if (isBoundary) {
        const prefix = chunk.slice(start, end);
        const lastWordMatch = prefix.match(/([A-Za-z.]+)$/);
        const isAbbreviation = lastWordMatch
          ? ABBREVIATIONS.has(lastWordMatch[1].toLowerCase())
          : false;
        if (!isAbbreviation) {
          const piece = prefix.trim();
          if (piece) parts.push(piece);
          while (end < chunk.length && /\s/.test(chunk[end])) end++;
          start = end;
          i = end;
          continue;
        }
      }
    }
    i++;
  }

  const tail = chunk.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function tokenizeLine(line: string): string[] {
  const tokens: string[] = [];
  let lastIndex = 0;
  QUOTED_SPAN_RE.lastIndex = 0;

  for (const match of line.matchAll(QUOTED_SPAN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push(...splitClauses(line.slice(lastIndex, idx)));
    }
    const quoted = match[0].trim();
    if (quoted) tokens.push(quoted);
    lastIndex = idx + match[0].length;
  }

  if (lastIndex < line.length) {
    tokens.push(...splitClauses(line.slice(lastIndex)));
  }
  return tokens;
}

function classifyChunk(piece: string): VoiceLang | null {
  if (VI_DIACRITICS.test(piece)) return 'vi';
  if (/[A-Za-z]/.test(piece)) return 'en';
  return null;
}

/**
 * Common Vietnamese syllables written without any accent ("anh", "khi", "theo"…). Inside a Vietnamese sentence an
 * unaccented word on this list stays Vietnamese; any other unaccented word is read as English ("routine", "habit").
 */
const VI_PLAIN = new Set(
  (
    'ai an anh ba bao ca cao chi chia cho chung con danh em gia gian giao hai hay hoa khai khi khoa ' +
    'khung kinh mai mang minh mua nam ngay nghe nhanh nhau phong qua quen ra sang sao sau sinh so ta ' +
    'tham thanh thay theo thi tin tinh tra trang tranh trao trong trung vui xa xanh xem xin'
  ).split(' '),
);
/** Plain syllables that are also English words: they follow the words around them. */
const BOTH_LANGS = new Set(['an', 'so', 'tin', 'con', 'sang']);

type WordClass = 'vi' | 'en' | 'amb' | 'neutral';
interface Word {
  start: number;
  end: number;
  core: string;
  cls: WordClass;
}

function wordClass(word: string): { core: string; cls: WordClass } {
  const core = word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (VI_DIACRITICS.test(core)) return { core, cls: 'vi' };
  if (!/[A-Za-z]/.test(core)) return { core, cls: 'neutral' };
  // An acronym or level such as AI, VSTEP or B1 is read the English way.
  if (core.length > 1 && core === core.toUpperCase()) return { core, cls: 'en' };
  const lower = core.toLowerCase();
  if (!VI_PLAIN.has(lower)) return { core, cls: 'en' };
  return { core, cls: BOTH_LANGS.has(lower) ? 'amb' : 'vi' };
}

/**
 * Splits a Vietnamese sentence so the English words inside it ("Từ routine nghĩa là…") get the English voice.
 * A run of unaccented words is English when it holds at least one word that is not a plain Vietnamese syllable.
 * Words that fit both languages ("an", "so") join the English phrase only inside it, or as a leading "an".
 */
function splitMixed(piece: string): VoiceSegment[] {
  const words: Word[] = [...piece.matchAll(/\S+/g)].map((m) => ({
    start: m.index ?? 0,
    end: (m.index ?? 0) + m[0].length,
    ...wordClass(m[0]),
  }));
  const langs: VoiceLang[] = words.map(() => 'vi');

  for (let i = 0; i < words.length;) {
    if (words[i].cls === 'vi') {
      i++;
      continue;
    }
    let j = i;
    while (j < words.length && words[j].cls !== 'vi') j++;
    if (words.slice(i, j).some((w) => w.cls === 'en')) {
      let s = i;
      let e = j - 1;
      while (s <= e && words[s].cls !== 'en' && words[s].core.toLowerCase() !== 'an') s++;
      while (e >= s && words[e].cls !== 'en') e--;
      for (let k = s; k <= e; k++) langs[k] = 'en';
    }
    i = j;
  }

  const parts: VoiceSegment[] = [];
  let from = 0;
  for (let k = 1; k <= words.length; k++) {
    if (k < words.length && langs[k] === langs[from]) continue;
    parts.push({ lang: langs[from], text: piece.slice(words[from].start, words[k - 1].end) });
    from = k;
  }
  return parts;
}

/**
 * Splits cleaned or raw tutor text into ordered `'vi'` and `'en'` segments,
 * merging adjacent segments of the same language.
 */
export function voiceSegments(text: string): VoiceSegment[] {
  const normalized = text.replace(/\r\n?/g, '\n').normalize('NFC').trim();
  if (!normalized) return [];

  const segments: VoiceSegment[] = [];
  let pendingPrefix = '';

  const pushPiece = (rawPiece: string) => {
    let piece = rawPiece.trim();
    if (!piece) return;

    // Attach leading closing punctuation (e.g., period or comma right after a quote) to previous segment.
    const leadingPunct = piece.match(/^([.,!?;:)\]]+)\s*(.*)$/);
    if (leadingPunct) {
      if (segments.length > 0) {
        segments[segments.length - 1].text += leadingPunct[1];
      } else {
        pendingPrefix += leadingPunct[1];
      }
      piece = leadingPunct[2].trim();
      if (!piece) return;
    }

    if (pendingPrefix) {
      piece = `${pendingPrefix} ${piece}`.trim();
      pendingPrefix = '';
    }

    const detected = classifyChunk(piece);
    if (detected === null) {
      if (!/[\p{L}\p{N}]/u.test(piece)) {
        if (segments.length > 0) {
          segments[segments.length - 1].text += piece;
        }
        return;
      }
      const fallbackLang: VoiceLang = segments[segments.length - 1]?.lang ?? 'vi';
      if (segments.length > 0 && segments[segments.length - 1].lang === fallbackLang) {
        segments[segments.length - 1].text = `${segments[segments.length - 1].text} ${piece}`;
      } else {
        segments.push({ lang: fallbackLang, text: piece });
      }
      return;
    }

    const append = (lang: VoiceLang, part: string) => {
      const last = segments[segments.length - 1];
      if (last && last.lang === lang) last.text = `${last.text} ${part}`;
      else segments.push({ lang, text: part });
    };
    if (detected === 'vi') for (const part of splitMixed(piece)) append(part.lang, part.text);
    else append(detected, piece);
  };

  for (const line of normalized.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    for (const token of tokenizeLine(trimmed)) {
      pushPiece(token);
    }
  }

  return segments;
}

function pickVoice(
  voices: SpeechSynthesisVoice[],
  lang: VoiceLang,
  preferredEnAccent: 'en-US' | 'en-GB',
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');

  if (lang === 'vi') {
    return (
      voices.find((v) => norm(v) === 'vi-vn') ??
      voices.find((v) => norm(v).startsWith('vi')) ??
      null
    );
  }

  const preferred = preferredEnAccent.toLowerCase();
  const secondary = preferred === 'en-us' ? 'en-gb' : 'en-us';
  return (
    voices.find((v) => norm(v) === preferred) ??
    voices.find((v) => norm(v) === secondary) ??
    voices.find((v) => norm(v).startsWith('en')) ??
    null
  );
}

/** Stops any active tutor speech playback and cancels queued browser utterances. */
export function stopTutor(): void {
  activeToken += 1;
  if (activeCancel) {
    const cancelPrev = activeCancel;
    activeCancel = null;
    cancelPrev();
  }
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Queues Tom's answer segments with Web Speech API (`speechSynthesis`), choosing `vi-VN`
 * and `en-US`/`en-GB` voices when loaded and falling back to `utterance.lang`.
 */
export function speakTutor(text: string, opts?: SpeakTutorOptions): TutorSpeechHandle {
  // A signed-in learner hears the server voice read the whole answer in one voice, unless the server said it has none.
  const audio =
    useAuth.getState().email && (knownServerVoice?.mixed !== false || staleNo())
      ? audioContext()
      : null;
  if (!audio && !isSpeechSynthesisSupported()) {
    return { supported: false, stop: () => {} };
  }

  stopTutor();
  if (audio) return speakStreamed(audio, text, opts);
  return speakWithBrowser(text, opts);
}

/** The browser's voices, one per language, with the server's Vietnamese voice standing in for a missing one. */
function speakWithBrowser(
  text: string,
  opts?: SpeakTutorOptions,
  afterStreamFallback = false,
): TutorSpeechHandle {
  if (!isSpeechSynthesisSupported()) {
    opts?.onEnd?.();
    return { supported: false, stop: () => {} };
  }
  const synth = window.speechSynthesis;
  const enAccent = opts?.enAccent ?? 'en-US';
  const initialVoices = getVoicesSafely(synth);
  const allSegments = voiceSegments(speakableText(text));
  // Only a loaded voice list can prove a language is missing; while it is still empty, keep every part.
  const missing = initialVoices.length
    ? (['vi', 'en'] as const).filter(
        (lang) =>
          allSegments.some((seg) => seg.lang === lang) && !pickVoice(initialVoices, lang, enAccent),
      )
    : [];
  // No Vietnamese voice on the device: the server's voice reads those parts, in turn with the browser's English.
  if (missing.includes('vi'))
    return speakWithServer(allSegments, missing, synth, enAccent, opts, afterStreamFallback);
  if (missing.includes('en')) opts?.onNotice?.('no-en-voice');
  const segments = allSegments.filter((seg) => !missing.includes(seg.lang));
  if (segments.length === 0) {
    opts?.onEnd?.();
    return { supported: true, stop: () => {} };
  }

  const myToken = ++activeToken;
  const rate = opts?.rate ?? 1;
  let stopped = false;

  interface QueuedSegment {
    lang: VoiceLang;
    fallbackLang: string;
    utterance: SpeechSynthesisUtterance;
    started: boolean;
  }

  const applyVoice = (item: QueuedSegment, voices: SpeechSynthesisVoice[]) => {
    const voice = pickVoice(voices, item.lang, enAccent);
    if (voice) {
      item.utterance.voice = voice;
      item.utterance.lang = voice.lang || item.fallbackLang;
    } else {
      item.utterance.lang = item.fallbackLang;
    }
  };

  const items: QueuedSegment[] = segments.map((seg) => {
    const fallbackLang = seg.lang === 'vi' ? 'vi-VN' : enAccent;
    const utterance = new SpeechSynthesisUtterance(seg.text);
    utterance.rate = rate;
    const item: QueuedSegment = { lang: seg.lang, fallbackLang, utterance, started: false };
    applyVoice(item, initialVoices);
    return item;
  });

  let onVoicesChanged: (() => void) | null = () => {
    if (stopped || myToken !== activeToken) return;
    const loaded = getVoicesSafely(synth);
    if (!loaded.length) return;
    for (const item of items) {
      if (!item.started) applyVoice(item, loaded);
    }
  };

  const cleanupListener = () => {
    if (onVoicesChanged && typeof synth.removeEventListener === 'function') {
      synth.removeEventListener('voiceschanged', onVoicesChanged);
    }
    onVoicesChanged = null;
  };

  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', onVoicesChanged);
  }

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cleanupListener();
    if (activeToken === myToken) {
      activeToken += 1;
      activeCancel = null;
      synth.cancel();
    }
  };

  activeCancel = () => {
    stopped = true;
    cleanupListener();
  };

  items.forEach((item, index) => {
    item.utterance.onstart = () => {
      item.started = true;
    };
    item.utterance.onend = () => {
      if (stopped || myToken !== activeToken) return;
      if (index === items.length - 1) {
        stopped = true;
        cleanupListener();
        activeCancel = null;
        opts?.onEnd?.();
      }
    };
    item.utterance.onerror = (e: SpeechSynthesisErrorEvent) => {
      if (stopped || myToken !== activeToken) return;
      if (e?.error === 'canceled' || e?.error === 'interrupted') return;
      stopped = true;
      cleanupListener();
      if (activeToken === myToken) {
        activeToken += 1;
        activeCancel = null;
        synth.cancel();
      }
      opts?.onError?.();
    };
  });

  for (const item of items) {
    synth.speak(item.utterance);
  }

  return { supported: true, stop };
}

/**
 * Reads the parts one after another: Vietnamese as audio from the server voice (all fetched at once, so each is ready
 * by its turn) and English with the browser's voice. The audio is played from memory and never stored. When the
 * server has no voice either, the Vietnamese parts are skipped rather than spelled out by an English voice.
 */
function speakWithServer(
  segments: VoiceSegment[],
  missing: readonly VoiceLang[],
  synth: SpeechSynthesis,
  enAccent: 'en-US' | 'en-GB',
  opts?: SpeakTutorOptions,
  afterStreamFallback = false,
): TutorSpeechHandle {
  const myToken = ++activeToken;
  const rate = opts?.rate ?? 1;
  const abort = new AbortController();
  let stopped = false;
  let audio: HTMLAudioElement | null = null;
  let audioUrl: string | null = null;
  let wake: ((done: boolean) => void) | null = null;

  const release = () => {
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audio = null;
    audioUrl = null;
  };
  const halt = () => {
    stopped = true;
    abort.abort();
    release();
    wake?.(false);
    wake = null;
  };
  const live = () => !stopped && myToken === activeToken;
  const stop = () => {
    if (stopped) return;
    halt();
    if (activeToken === myToken) {
      activeToken += 1;
      activeCancel = null;
      synth.cancel();
    }
  };
  activeCancel = halt;

  const wait = (start: (done: (ok: boolean) => void) => void) =>
    new Promise<boolean>((resolve) => {
      wake = resolve;
      start((ok) => {
        wake = null;
        resolve(ok);
      });
    });

  const playClip = async (clip: Promise<Blob | null>) => {
    const blob = await clip;
    if (!blob || !live()) return false;
    return wait((done) => {
      audioUrl = URL.createObjectURL(blob);
      const el = new Audio(audioUrl);
      audio = el;
      el.playbackRate = rate;
      el.onended = () => {
        release();
        done(true);
      };
      el.onerror = () => {
        release();
        done(false);
      };
      el.play().catch(() => {
        release();
        done(false);
      });
    });
  };

  const speakEnglish = (text: string) =>
    wait((done) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = rate;
      const voice = pickVoice(getVoicesSafely(synth), 'en', enAccent);
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang || enAccent;
      utterance.onend = () => done(true);
      // A failed English part is passed over so the rest of the answer is still read.
      utterance.onerror = () => done(true);
      synth.speak(utterance);
    });

  void (async () => {
    const serverReady = await serverVietnameseVoice();
    if (!live()) return;
    if (!serverReady && !afterStreamFallback) opts?.onNotice?.('no-vi-voice');
    if (missing.includes('en')) opts?.onNotice?.('no-en-voice');
    const parts = segments.flatMap((seg): VoiceSegment[] => {
      if (seg.lang === 'en') return missing.includes('en') ? [] : [seg];
      return serverReady ? serverChunks(seg.text).map((text) => ({ lang: 'vi', text })) : [];
    });
    const clips = parts.map((part) =>
      part.lang === 'vi' ? fetchServerSpeech(part.text, abort.signal) : null,
    );
    let failed = false;
    for (let i = 0; i < parts.length; i++) {
      const clip = clips[i];
      const ok = clip ? await playClip(clip) : await speakEnglish(parts[i].text);
      if (!live()) return;
      if (!ok) failed = true;
    }
    if (failed) opts?.onNotice?.('server-voice-failed');
    halt();
    activeCancel = null;
    opts?.onEnd?.();
  })();

  return { supported: true, stop };
}

let sharedAudio: AudioContext | null = null;

/** The rate the server voice streams at; the AudioContext runs at it too (see audioContext). */
const STREAM_RATE = 24000;

/**
 * One AudioContext for every reading, made on the learner's click so the browser lets it play. It runs at the stream's
 * own rate, so pieces join sample for sample: at another rate each piece is resampled on its own and the joins click.
 */
function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedAudio) {
      try {
        sharedAudio = new Ctor({ sampleRate: STREAM_RATE });
      } catch {
        sharedAudio = new Ctor();
      }
    }
    void sharedAudio.resume?.();
    return sharedAudio;
  } catch {
    return null;
  }
}

/** Seconds of audio collected before the first sound, and afterwards per scheduled piece. */
const STREAM_START = 0.6;
const STREAM_PIECE = 0.12;
/**
 * When a busy CPU makes the voice slower than speech and the queue runs dry, Tom waits for twice as much audio as the
 * last time (up to this many seconds) before going on: a few longer pauses instead of a stutter of tiny pieces.
 */
const STREAM_MAX_REFILL = 4;
/** With no sound after this long, the backup voices read the answer instead of leaving the learner in silence. */
const FIRST_AUDIO_MS = 25_000;
const STREAM_MAX_TEXT = 6000;

/**
 * Reads the whole answer with one server voice (Vietnamese and English alike): the server streams 16-bit PCM while it
 * makes it, and each piece is scheduled to start exactly where the last one ends, so there is no pause between
 * pieces or languages beyond the voice's own phrasing. The audio lives only in memory. If the server voice cannot
 * start, the answer is read the other way (browser voices, Piper for Vietnamese) instead.
 */
function speakStreamed(
  ctx: AudioContext,
  text: string,
  opts?: SpeakTutorOptions,
): TutorSpeechHandle {
  const myToken = ++activeToken;
  const abort = new AbortController();
  const sources = new Set<AudioBufferSourceNode>();
  let stopped = false;
  let handedOver: TutorSpeechHandle | null = null;
  let preparing = true;
  opts?.onPreparing?.(true);
  const prepared = () => {
    if (!preparing) return;
    preparing = false;
    clearTimeout(firstAudio);
    opts?.onPreparing?.(false);
  };
  // No sound in time: give up on the stream, so the reading below falls back to the other voices.
  let timedOut = false;
  let streamReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const firstAudio = setTimeout(() => {
    if (!preparing || stopped) return;
    timedOut = true;
    abort.abort();
    void streamReader?.cancel().catch(() => {});
  }, FIRST_AUDIO_MS);

  const live = () => !stopped && myToken === activeToken;
  const halt = () => {
    stopped = true;
    prepared();
    abort.abort();
    for (const source of sources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Not started yet or already ended.
      }
    }
    sources.clear();
  };
  const stop = () => {
    if (handedOver) {
      handedOver.stop();
      return;
    }
    if (stopped) return;
    halt();
    if (activeToken === myToken) {
      activeToken += 1;
      activeCancel = null;
    }
  };
  activeCancel = halt;

  const finish = () => {
    if (!live()) return;
    prepared();
    stopped = true;
    activeCancel = null;
    opts?.onEnd?.();
  };
  const fallBack = () => {
    if (!live()) return;
    prepared();
    stopped = true;
    activeCancel = null;
    handedOver = speakWithBrowser(text, opts, true);
  };

  void (async () => {
    const status = await serverVoiceStatus();
    if (!live()) return;
    if (!status.mixed || !status.voices.length) return fallBack();
    const wanted = opts?.voice ?? readTutorVoice();
    const voice = wanted && status.voices.includes(wanted) ? wanted : status.voices[0];
    const spoken = speakableText(text).slice(0, STREAM_MAX_TEXT);
    if (!spoken) return finish();

    let response: Response;
    try {
      response = await authFetch('/api/tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: spoken, voice }),
        signal: abort.signal,
      });
    } catch {
      if (live()) opts?.onNotice?.('voice-fallback');
      return fallBack();
    }
    if (!live()) return;
    if (!response.ok || !response.body) {
      opts?.onNotice?.('voice-fallback');
      return fallBack();
    }

    if (ctx.state === 'suspended' && ctx.resume) {
      let resumeTimer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        Promise.resolve(ctx.resume()).catch(() => {}),
        new Promise<void>((resolve) => {
          resumeTimer = setTimeout(resolve, 250);
        }),
      ]);
      clearTimeout(resumeTimer);
      if (!live()) return;
    }

    const rate = Number(response.headers.get('X-Sample-Rate')) || STREAM_RATE;
    const reader = response.body.getReader();
    streamReader = reader;
    let pending: Float32Array[] = [];
    let pendingLength = 0;
    let carry: number | null = null;
    let nextStart = 0;
    let started = false;
    let ended = false;
    let failed = false;
    let refill = STREAM_START;
    let dryCounted = false;
    const queuedSeconds = () => Math.max(0, nextStart - ctx.currentTime);

    const schedule = () => {
      if (!pendingLength || !live()) return;
      const buffer = ctx.createBuffer(1, pendingLength, rate);
      const channel = buffer.getChannelData(0);
      let offset = 0;
      for (const piece of pending) {
        channel.set(piece, offset);
        offset += piece.length;
      }
      pending = [];
      pendingLength = 0;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      const at = Math.max(nextStart, ctx.currentTime + 0.05);
      source.start(at);
      nextStart = at + buffer.duration;
      sources.add(source);
      started = true;
      prepared();
      source.onended = () => {
        sources.delete(source);
        if (ended && sources.size === 0) finish();
      };
    };

    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (!live()) return;
        if (timedOut) throw new Error('No sound in time');
        if (done) break;
        let bytes = value;
        if (carry !== null) {
          const joined = new Uint8Array(bytes.length + 1);
          joined[0] = carry;
          joined.set(bytes, 1);
          bytes = joined;
          carry = null;
        }
        const even = bytes.length - (bytes.length % 2);
        if (even < bytes.length) carry = bytes[bytes.length - 1];
        const view = new DataView(bytes.buffer, bytes.byteOffset, even);
        const samples = new Float32Array(even / 2);
        for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
        pending.push(samples);
        pendingLength += samples.length;
        const dry = !started || queuedSeconds() < 0.05;
        if (dry && started && !dryCounted) {
          refill = Math.min(refill * 2, STREAM_MAX_REFILL);
          dryCounted = true;
        }
        if (pendingLength >= rate * (dry ? refill : STREAM_PIECE)) {
          schedule();
          dryCounted = false;
        }
      }
    } catch {
      if (!live()) return;
      failed = true;
    }
    if (failed && !started) {
      opts?.onNotice?.('voice-fallback');
      return fallBack();
    }
    schedule();
    ended = true;
    if (failed) opts?.onNotice?.('server-voice-failed');
    if (sources.size === 0) finish();
  })();

  return { supported: true, stop };
}

/** Joins recognized voice transcript onto any existing typed text in the composer. */
export function appendTranscript(base: string, transcript: string): string {
  const clean = transcript.trim();
  if (!clean) return base;
  if (!base.trim()) return clean;
  return /\s$/.test(base) ? `${base}${clean}` : `${base} ${clean}`;
}

export function extractTranscript(results: RecognitionResultListLike): {
  text: string;
  isFinal: boolean;
} {
  const parts: string[] = [];
  let allFinal = results.length > 0;
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const chunk = result?.[0]?.transcript?.trim();
    if (chunk) parts.push(chunk);
    if (result && result.isFinal === false) allFinal = false;
  }
  return { text: parts.join(' '), isFinal: allFinal };
}

export function normalizeRecognitionError(error: string | undefined): RecognitionErrorCode {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'not-allowed';
    case 'no-speech':
      return 'no-speech';
    case 'audio-capture':
      return 'audio-capture';
    case 'network':
      return 'network';
    case 'language-not-supported':
      return 'language-not-supported';
    case 'aborted':
      return 'aborted';
    default:
      return 'unknown';
  }
}
