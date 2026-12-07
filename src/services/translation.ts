import type { Word, Level } from '../data/schema';

export type TranslationDirection = 'vi-en' | 'en-vi';
export interface TranslationItem {
  id: string;
  level: Level;
  topic: string;
  en: string[];
  vi: string[];
}

// Keep Vietnamese accents: ma and má are different words.
export function normalizeTranslation(text: string) {
  return text
    .normalize('NFC')
    .toLocaleLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[.,!?;:“”"…]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesTranslation(answer: string, accepted: string[]) {
  const normalized = normalizeTranslation(answer);
  return !!normalized && accepted.some((text) => normalizeTranslation(text) === normalized);
}

export function wordTranslation(word: Word): TranslationItem {
  return {
    id: word.id,
    level: word.level,
    topic: word.topic,
    en: [word.word],
    vi: [
      ...new Set([
        word.meaning,
        ...word.meaning
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter(Boolean),
      ]),
    ],
  };
}

export function translationSides(item: TranslationItem, direction: TranslationDirection) {
  return direction === 'vi-en'
    ? { prompt: item.vi[0], answers: item.en, language: 'en' }
    : { prompt: item.en[0], answers: item.vi, language: 'vi' };
}

export function translationSession(items: TranslationItem[]) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 10);
}

/**
 * Hint pieces for one reference answer, shuffled: its words, or its letters when the answer is a single word.
 * Punctuation is dropped because matching ignores it; `joiner` rebuilds the answer from the pieces.
 */
export function scrambledPieces(answer: string, random: () => number = Math.random) {
  const words = answer
    .normalize('NFC')
    .replace(/[.,!?;:“”"…]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const byLetter = words.length === 1;
  const pieces = byLetter ? [...words[0]] : words;
  const shuffled = [...pieces];
  // Reshuffle a few times so the hint never shows the answer already in order.
  for (let attempt = 0; attempt < 6; attempt++) {
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (new Set(pieces).size < 2 || shuffled.join('\u0000') !== pieces.join('\u0000')) break;
  }
  return { pieces: shuffled, joiner: byLetter ? '' : ' ' };
}

/**
 * Letter pattern for a word hint, such as "m _ _ _ _ _ e": each word keeps its first letter, and its last
 * letter when it has four or more; spaces between words stay wide so phrases read as phrases.
 */
export function maskedWord(word: string) {
  return word
    .trim()
    .split(/\s+/)
    .map((part) =>
      [...part]
        .map((char, i, chars) =>
          i === 0 || (chars.length >= 4 && i === chars.length - 1) || !/\p{L}/u.test(char)
            ? char
            : '_',
        )
        .join(' '),
    )
    .join('   ');
}

/** The example sentence with the word (and its endings, such as -s or -ed) replaced by a blank. */
export function blankedExample(example: string, word: string) {
  const escaped = word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return example.replace(new RegExp(`\\b${escaped}\\w*`, 'gi'), '_____');
}

export interface SlotChar {
  kind: 'letter' | 'punct';
  target: string;
  isFirstLetter: boolean;
}

export interface SlotWord {
  chars: SlotChar[];
}

export interface TranslationSlots {
  words: SlotWord[];
  letterCount: number;
  firstLetter: string;
}

export interface AlignedSlotWord {
  chars: (SlotChar & { typed?: string; caretBefore: boolean })[];
  extraTyped: string[];
  extraCaretIndex: number | null;
  caretAtEnd: boolean;
}

export interface AlignedTranslationSlots {
  words: AlignedSlotWord[];
  extraWords: { chars: string[]; caretIndex: number | null }[];
}

const isFillableChar = (char: string) => /[\p{L}\p{N}]/u.test(char);
const stripToFillable = (text: string) => [...text.normalize('NFC')].filter(isFillableChar);

/** Breaks a reference translation into non-breaking word groups of fillable letter slots and punctuation. */
export function buildTranslationSlots(target: string): TranslationSlots {
  let seenFirst = false;
  let letterCount = 0;
  let firstLetter = '';
  const words = target
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => ({
      chars: [...part.normalize('NFC')].map((char): SlotChar => {
        if (isFillableChar(char)) {
          const isFirstLetter = !seenFirst;
          if (isFirstLetter) firstLetter = char;
          seenFirst = true;
          letterCount++;
          return { kind: 'letter', target: char, isFirstLetter };
        }
        return { kind: 'punct', target: char, isFirstLetter: false };
      }),
    }));
  return { words, letterCount, firstLetter };
}

/** Formats the pattern text ("_ _ _   _ _ _" or "c _ _   _ _ _") for screen readers and clue summaries. */
export function slotMaskText(target: string, revealFirstLetter: boolean) {
  let seenFirst = false;
  return target
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) =>
      [...part.normalize('NFC')]
        .map((char) => {
          if (!isFillableChar(char)) return char;
          const show = revealFirstLetter && !seenFirst;
          seenFirst = true;
          return show ? char : '_';
        })
        .join(' '),
    )
    .join('   ');
}

/** Maps the learner's typed text and textarea caret offset onto the visual word/letter slot structure. */
export function alignAnswerToSlots(
  answer: string,
  cursorOffset: number | null,
  slots: TranslationSlots,
): AlignedTranslationSlots {
  const trimmed = answer.trimStart();
  const leadingTrim = answer.length - trimmed.length;
  const typedGroups = trimmed ? trimmed.split(/\s+/) : [''];
  const rawCaret =
    cursorOffset === null ? answer.length : Math.max(0, Math.min(cursorOffset, answer.length));
  const prefix = answer.slice(0, Math.max(leadingTrim, rawCaret)).slice(leadingTrim);
  const prefixGroups = prefix.split(/\s+/);
  const caretWord = Math.max(0, prefixGroups.length - 1);
  const caretPosInWord = stripToFillable(prefixGroups[caretWord] ?? '').length;

  const words: AlignedSlotWord[] = slots.words.map((word, wIdx) => {
    const typedLetters = stripToFillable(typedGroups[wIdx] ?? '');
    const fillableTotal = word.chars.filter((c) => c.kind === 'letter').length;
    let letterSlot = 0;
    const chars = word.chars.map((char) => {
      if (char.kind === 'punct') return { ...char, caretBefore: false };
      const idx = letterSlot++;
      return {
        ...char,
        typed: typedLetters[idx],
        caretBefore: wIdx === caretWord && idx === caretPosInWord,
      };
    });
    const extraTyped = typedLetters.slice(fillableTotal);
    const inWordCaret = wIdx === caretWord;
    const extraCaretIndex =
      inWordCaret &&
      caretPosInWord >= fillableTotal &&
      caretPosInWord < fillableTotal + extraTyped.length
        ? caretPosInWord - fillableTotal
        : null;
    const caretAtEnd = inWordCaret && caretPosInWord >= fillableTotal + extraTyped.length;
    return { chars, extraTyped, extraCaretIndex, caretAtEnd };
  });

  const extraWords = typedGroups.slice(slots.words.length).map((group, offset) => {
    const wIdx = slots.words.length + offset;
    const chars = stripToFillable(group);
    return {
      chars,
      caretIndex: wIdx === caretWord ? Math.min(caretPosInWord, chars.length) : null,
    };
  });

  return { words, extraWords };
}
