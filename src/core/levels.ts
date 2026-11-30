import type { LevelDef } from './types';
import { LAYOUTS } from './layouts';

/**
 * Первые уровни — короткие и открытые.
 * Буквы добавляются волнами: старые повторяются, новые появляются по 2.
 */
export const LEVELS: LevelDef[] = [
  {
    id: 'l1',
    name: 'Солнышко',
    layoutId: 'sun',
    letters: ['А', 'О', 'М', 'У'],
    mixedCase: false,
  },
  {
    id: 'l2',
    name: 'Домик',
    layoutId: 'house',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х'],
    mixedCase: false,
  },
  {
    id: 'l3',
    name: 'Ёлочка',
    layoutId: 'tree',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'П', 'К'],
    mixedCase: false,
  },
  {
    id: 'l4',
    name: 'Пирамидка',
    layoutId: 'pyramid',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'П', 'К'],
    mixedCase: true,
  },
  {
    id: 'l5',
    name: 'Кораблик',
    layoutId: 'boat',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'П', 'К', 'Т', 'Р'],
    mixedCase: true,
  },
  {
    id: 'l6',
    name: 'Кристалл',
    layoutId: 'crystal',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'П', 'К', 'Т', 'Р', 'И', 'Н'],
    mixedCase: true,
  },
  {
    id: 'l7',
    name: 'Бабочка',
    layoutId: 'butterfly',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'П', 'К', 'Б', 'В'],
    mixedCase: true,
  },
  {
    id: 'l8',
    name: 'Цветок',
    layoutId: 'flower',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'Г', 'Д', 'Е', 'Ё'],
    mixedCase: true,
  },
  {
    id: 'l9',
    name: 'Лодочка',
    layoutId: 'boat',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'Ж', 'З', 'Й', 'Л'],
    mixedCase: true,
  },
  {
    id: 'l10',
    name: 'Мотылёк',
    layoutId: 'butterfly',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'Ф', 'Ц', 'Ч', 'Ш'],
    mixedCase: true,
  },
  {
    id: 'l11',
    name: 'Ромашка',
    layoutId: 'flower',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'Щ', 'Ъ', 'Ы', 'Ь'],
    mixedCase: true,
  },
  {
    id: 'l12',
    name: 'Кристалл',
    layoutId: 'crystal',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'П', 'К', 'Э', 'Ю', 'Я', 'Т'],
    mixedCase: true,
  },
];

export function getLevel(id: string): LevelDef | undefined {
  return LEVELS.find((level) => level.id === id);
}

export function layoutFor(level: LevelDef) {
  const layout = LAYOUTS[level.layoutId];
  if (!layout) throw new Error(`Неизвестная раскладка: ${level.layoutId}`);
  return layout;
}
