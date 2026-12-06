import { ALPHABET_DATA } from './alphabet';
import { shuffleAlphabetOrder } from './alphabet-order';

export interface OrderLevelConfig {
  id: string;
  title: string;
  description: string;
  count: number;
  numbers: boolean;
  pictures: boolean;
  guide: boolean;
  windowed: boolean;
  maxMistakes: number;
}

export interface OrderBoard {
  target: string[];
  order: string[];
  anchorIndex: number;
}

export const ORDER_LEVELS: OrderLevelConfig[] = [
  {
    id: 'order1',
    title: 'Первый шаг',
    description: 'Цифры и картинки помогают',
    count: 33,
    numbers: true,
    pictures: true,
    guide: true,
    windowed: false,
    maxMistakes: 5,
  },
  {
    id: 'order2',
    title: 'Без цифр',
    description: 'Картинки остаются, цифры исчезают',
    count: 33,
    numbers: false,
    pictures: true,
    guide: true,
    windowed: false,
    maxMistakes: 5,
  },
  {
    id: 'order3',
    title: 'Только буквы',
    description: 'Ни цифр, ни картинок — слушай алфавит',
    count: 33,
    numbers: false,
    pictures: false,
    guide: false,
    windowed: false,
    maxMistakes: 5,
  },
  {
    id: 'order4',
    title: 'Одиннадцать',
    description: 'Короткое поле: одна буква уже стоит',
    count: 11,
    numbers: false,
    pictures: false,
    guide: false,
    windowed: true,
    maxMistakes: 5,
  },
];

export const ORDER_LEVEL_COUNT = ORDER_LEVELS.length;

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let index = out.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [out[index], out[swap]] = [out[swap], out[index]];
  }
  return out;
}

/**
 * Создаёт поле «Порядка».
 *
 * Для четырёх уровней с окном: якорь — любая буква; окно из 11 подряд идущих
 * букв выбирается так, чтобы якорь в него попал и окно не выходило за Я.
 */
export function createOrderBoard(
  config: OrderLevelConfig,
  random: () => number = Math.random,
): OrderBoard {
  const letters = ALPHABET_DATA.map((item) => item.letter);
  if (!config.windowed) {
    const target = letters.slice(0, config.count);
    return { target, order: shuffleAlphabetOrder(target, random), anchorIndex: 0 };
  }

  const anchorAbsolute = Math.floor(random() * letters.length);
  const minStart = Math.max(0, anchorAbsolute - 10);
  const maxStart = Math.min(anchorAbsolute, letters.length - 11);
  const start = minStart + Math.floor(random() * (maxStart - minStart + 1));
  const target = letters.slice(start, start + 11);
  const anchorIndex = anchorAbsolute - start;

  const order = [...target];
  const positions = target
    .map((_, index) => index)
    .filter((index) => index !== anchorIndex);
  const values = positions.map((index) => target[index]);

  let guard = 0;
  do {
    const shuffled = shuffle(values, random);
    values.splice(0, values.length, ...shuffled);
    guard += 1;
  } while (
    guard < 100 &&
    values.some((letter, index) => letter === target[positions[index]!])
  );

  positions.forEach((position, index) => {
    order[position] = values[index]!;
  });
  order[anchorIndex] = target[anchorIndex]!;

  return { target, order, anchorIndex };
}

export function orderStarsForMistakes(mistakes: number): number {
  if (mistakes <= 0) return 3;
  if (mistakes <= 2) return 2;
  return 1;
}

export function isOrderResumeValid(
  resume: { order: string[] },
  target: string[],
): boolean {
  if (resume.order.length !== target.length) return false;
  if (new Set(resume.order).size !== target.length) return false;
  const targetSet = new Set(target);
  return resume.order.every((letter) => targetSet.has(letter));
}
