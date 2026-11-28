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
