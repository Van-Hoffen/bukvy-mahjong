import type { AlphabetWord } from './alphabet';

export interface WordGameEntry {
  id: string;
  word: string;
  image: AlphabetWord;
  missingIndex: number;
  distractors: string[];
}

export interface WordGameTask extends WordGameEntry {
  answer: string;
  pattern: string[];
  options: string[];
}

export interface ShuffleBag<T> {
  next(): T;
}

export function shuffleBag<T>(items: T[], rng: () => number = Math.random): ShuffleBag<T> {
  let bag: T[] = [];
  let last: T | undefined;
  return {
    next(): T {
      if (bag.length === 0) {
        bag = [...items];
        for (let index = bag.length - 1; index > 0; index -= 1) {
          const swap = Math.floor(rng() * (index + 1));
          [bag[index], bag[swap]] = [bag[swap], bag[index]];
        }
        if (bag.length > 1 && Object.is(bag[0], last)) {
          [bag[0], bag[1]] = [bag[1], bag[0]];
        }
      }
      const value = bag.shift() as T;
      last = value;
      return value;
    },
  };
}

export function nextWordGameLevel(level: number, successes: number): number {
  return Math.min(3, level + (successes >= 5 ? 1 : 0));
}

export function makeWordGameTask(
  entry: WordGameEntry,
  level = 1,
): WordGameTask {
  const word = entry.word.toLocaleUpperCase('ru-RU');
  const missingIndex = level === 1
    ? Math.min(1, word.length - 2)
    : level === 2
      ? 0
      : Math.min(2, word.length - 1);
  const answer = word[missingIndex] ?? word[0] ?? '';
  const pattern = [...word];
  pattern[missingIndex] = '_';
  const options = [answer, ...entry.distractors]
    .filter((letter, index, list) => list.indexOf(letter) === index)
    .map((letter) => letter.toLocaleUpperCase('ru-RU'));
  return {
    ...entry,
    word,
    missingIndex,
    answer,
    pattern,
    options,
  };
}

export function wordGameEntries(words: AlphabetWord[]): WordGameEntry[] {
  return words
    .filter((word) => word.word.length >= 3)
    .map((word, index) => {
      const upper = word.word.toLocaleUpperCase('ru-RU');
      const missingIndex = Math.min(1, upper.length - 2);
      const distractors = ['А', 'О', 'У', 'Е', 'И', 'Ы'].filter(
        (letter) => letter !== upper[missingIndex],
      );
      return {
        id: `word-${index + 1}-${upper.toLocaleLowerCase('ru-RU')}`,
        word: upper,
        image: word,
        missingIndex,
        distractors: distractors.slice(0, 2),
      };
    });
}
