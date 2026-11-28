import {
  matchesTranslation,
  scrambledPieces,
  maskedWord,
  blankedExample,
  translationSession,
  translationSides,
  wordTranslation,
} from './translation';
import { translations, vocabulary } from '../data/content';

test('matching normalizes Unicode and punctuation but preserves Vietnamese accents', () => {
  expect(matchesTranslation('  TÔI học mỗi ngày! ', ['Tôi học mỗi ngày.'])).toBe(true);
  expect(matchesTranslation('Tôi'.normalize('NFD'), ['Tôi'])).toBe(true);
  expect(matchesTranslation('toi', ['tôi'])).toBe(false);
  expect(matchesTranslation('wrong', ['correct'])).toBe(false);
  expect(matchesTranslation(' ... ', ['anything'])).toBe(false);
});
test('words accept listed meanings and reverse correctly', () => {
  const item = wordTranslation({ ...vocabulary[0], meaning: 'thói quen; tập quán' });
  expect(translationSides(item, 'vi-en').answers).toEqual([vocabulary[0].word]);
  expect(matchesTranslation('tập quán', translationSides(item, 'en-vi').answers)).toBe(true);
});
test('random sessions cover valid content without modifying the source', () => {
  expect(new Set(translations.map((item) => item.topic)).size).toBe(8);
  const before = translations.map((item) => item.id);
  const session = translationSession(translations);
  expect(session).toHaveLength(10);
  expect(new Set(session.map((item) => item.id)).size).toBe(10);
  expect(translations.map((item) => item.id)).toEqual(before);
  expect(translationSession([])).toEqual([]);
});
test('hint pieces shuffle the words of a sentence, or the letters of a single word', () => {
  const sentence = scrambledPieces('I make breakfast every morning.');
  expect(sentence.joiner).toBe(' ');
  expect([...sentence.pieces].sort()).toEqual(
    ['I', 'breakfast', 'every', 'make', 'morning'].sort(),
  );
  expect(sentence.pieces.join(' ')).not.toBe('I make breakfast every morning');

  const word = scrambledPieces('routine');
  expect(word.joiner).toBe('');
  expect([...word.pieces].sort().join('')).toBe([...'routine'].sort().join(''));
  expect(word.pieces.join('')).not.toBe('routine');
});
test('word hints show a letter pattern and blank the word in its example', () => {
  expect(maskedWord('routine')).toBe('r _ _ _ _ _ e');
  expect(maskedWord('price tag')).toBe('p _ _ _ e   t _ _');
  expect(maskedWord('in stock')).toBe('i _   s _ _ _ k');
  expect(blankedExample('A short walk is part of my morning routine.', 'routine')).toBe(
    'A short walk is part of my morning _____.',
  );
  expect(blankedExample('She walks and walked home.', 'walk')).toBe('She _____ and _____ home.');
});
