import raw from './alphabet-data.json';
import type { WordHint } from './words';

export interface AlphabetWord {
  word: string;
  emoji: string;
  audio: string;
  /** Слаг(и) картинки в public/art/words; если нет — показываем emoji. */
  art?: string | string[];
}

export interface AlphabetLetter {
  letter: string;
  words: AlphabetWord[];
}

export const ALPHABET_DATA = (raw as { letters: AlphabetLetter[] }).letters;

export const ALPHABET_BY_LETTER = new Map(
  ALPHABET_DATA.map((item) => [item.letter, item]),
);

export function pickAlphabetWord(
  letter: string,
  rng: () => number = Math.random,
): AlphabetWord | null {
  const item = ALPHABET_BY_LETTER.get(letter);
  if (!item || item.words.length === 0) return null;
  return item.words[Math.floor(rng() * item.words.length)] ?? item.words[0];
}

/** Индекс буквы внутри слова: для Ъ/Ь/Ы буква стоит не первой. */
export function wordLetterIndex(word: string, letter: string): number {
  const upper = word.toLocaleUpperCase('ru-RU');
  const index = upper.indexOf(letter.toLocaleUpperCase('ru-RU'));
  return index >= 0 ? index : 0;
}

/** Подсказка для Voice: слово, буква для подсветки и аудио. */
export function alphabetHint(
  letter: string,
  word: AlphabetWord,
): WordHint {
  return {
    word: word.word.toLocaleLowerCase('ru-RU'),
    start: wordLetterIndex(word.word, letter),
    length: 1,
    audio: word.audio,
  };
}
