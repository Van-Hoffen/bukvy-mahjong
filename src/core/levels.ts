import type { LevelDef } from './types';
import { LAYOUTS } from './layouts';

export type Mode = 'letters' | 'syllables' | 'reading';

/**
 * Первые уровни — короткие и открытые.
 * Буквы добавляются волнами: старые повторяются, новые появляются по 2.
 */
export const LETTER_LEVELS: LevelDef[] = [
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
  {
    id: 'l13',
    name: 'Башня',
    layoutId: 'tower',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'П', 'К', 'Б', 'В', 'Г', 'Д'],
    mixedCase: true,
  },
  {
    id: 'l14',
    name: 'Лодочка',
    layoutId: 'boat',
    letters: ['А', 'О', 'М', 'У', 'С', 'Х', 'П', 'К', 'Т', 'Р'],
    mixedCase: true,
  },
  {
    id: 'l15',
    name: 'Плато',
    layoutId: 'mesa',
    letters: ['Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З', 'И', 'Й', 'Л', 'Н'],
    mixedCase: true,
  },
  {
    id: 'l16',
    name: 'Кристалл',
    layoutId: 'crystal',
    letters: ['Ц', 'Ч', 'Ш', 'Щ', 'Ъ', 'Ы', 'Ь', 'Э', 'Ю', 'Я', 'А', 'О'],
    mixedCase: true,
  },
  {
    id: 'l17',
    name: 'Башня',
    layoutId: 'tower',
    letters: ['М', 'У', 'С', 'Х', 'П', 'К', 'Т', 'Р', 'И', 'Н', 'Б', 'В'],
    mixedCase: true,
  },
  {
    id: 'l18',
    name: 'Малахит',
    layoutId: 'mesa',
    letters: ['Г', 'Д', 'Е', 'Ё', 'Ж', 'З', 'Й', 'Л', 'Ф', 'Ц', 'Ч', 'Ш'],
    mixedCase: true,
  },
  {
    id: 'l19',
    name: 'Ущелье',
    layoutId: 'canyon',
    letters: ['Щ', 'Ъ', 'Ы', 'Ь', 'Э', 'Ю', 'Я', 'А', 'О', 'М', 'У', 'С', 'Х'],
    mixedCase: true,
  },
  {
    id: 'l20',
    name: 'Пагода',
    layoutId: 'pagoda',
    letters: ['П', 'К', 'Т', 'Р', 'И', 'Н', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З'],
    mixedCase: true,
  },
  {
    id: 'l21',
    name: 'Крепость',
    layoutId: 'fortress',
    letters: ['Й', 'Л', 'Ф', 'Ц', 'Ч', 'Ш', 'Щ', 'Ъ', 'Ы', 'Ь', 'Э', 'Ю', 'Я', 'А'],
    mixedCase: true,
  },
  {
    id: 'l22',
    name: 'Лестница',
    layoutId: 'stairs',
    letters: ['О', 'М', 'У', 'С', 'Х', 'П', 'К', 'Т', 'Р', 'И', 'Н', 'Б', 'В', 'Г'],
    mixedCase: true,
  },
  {
    id: 'l23',
    name: 'Храм',
    layoutId: 'temple',
    letters: ['Д', 'Е', 'Ё', 'Ж', 'З', 'Й', 'Л', 'Ф', 'Ц', 'Ч', 'Ш', 'Щ', 'Ъ', 'Ы', 'Ь'],
    mixedCase: true,
  },
  {
    id: 'l24',
    name: 'Большая пирамида',
    layoutId: 'pyramid30',
    letters: ['Э', 'Ю', 'Я', 'А', 'О', 'М', 'У', 'С', 'Х', 'П', 'К', 'Т', 'Р', 'И', 'Н'],
    mixedCase: true,
  },
  {
    id: 'l25',
    name: 'Плато',
    layoutId: 'mesa',
    letters: ['Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З', 'И', 'Й', 'К', 'Л'],
    mixedCase: true,
  },
  {
    id: 'l26',
    name: 'Пагода',
    layoutId: 'pagoda',
    letters: ['М', 'Н', 'О', 'П', 'Р', 'С', 'Т', 'У', 'Ф', 'Х', 'Ц', 'Ч', 'Ш', 'Щ'],
    mixedCase: true,
  },
  {
    id: 'l27',
    name: 'Храм',
    layoutId: 'temple',
    letters: ['Ъ', 'Ы', 'Ь', 'Э', 'Ю', 'Я', 'А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З'],
    mixedCase: true,
  },
  {
    id: 'l28',
    name: 'Пирамида',
    layoutId: 'pyramid30',
    letters: ['И', 'Й', 'К', 'Л', 'М', 'Н', 'О', 'П', 'Р', 'С', 'Т', 'У', 'Ф', 'Х', 'Ц'],
    mixedCase: true,
  },
  {
    id: 'l29',
    name: 'Лестница',
    layoutId: 'stairs',
    letters: ['Ч', 'Ш', 'Щ', 'Ъ', 'Ы', 'Ь', 'Э', 'Ю', 'Я', 'А', 'О', 'М', 'У', 'С'],
    mixedCase: true,
  },
  {
    id: 'l30',
    name: 'Ущелье',
    layoutId: 'canyon',
    letters: ['Х', 'П', 'К', 'Т', 'Р', 'И', 'Н', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё'],
    mixedCase: true,
  },
  {
    id: 'l31',
    name: 'Крепость',
    layoutId: 'fortress',
    letters: ['Ж', 'З', 'Й', 'Л', 'Ф', 'Ц', 'Ч', 'Ш', 'Щ', 'Ъ', 'Ы', 'Ь', 'Э', 'Ю'],
    mixedCase: true,
  },
  {
    id: 'l32',
    name: 'Пирамида',
    layoutId: 'pyramid30',
    letters: ['Я', 'А', 'О', 'М', 'У', 'С', 'Х', 'П', 'К', 'Т', 'Р', 'И', 'Н', 'Б', 'В'],
    mixedCase: true,
  },
  {
    id: 'l33',
    name: 'Храм',
    layoutId: 'temple',
    letters: ['Г', 'Д', 'Е', 'Ё', 'Ж', 'З', 'Й', 'Л', 'Ф', 'Ц', 'Ч', 'Ш', 'Щ', 'Ъ', 'Ы'],
    mixedCase: true,
  },
];

/**
 * Слоги и первые слова. Токены могут быть длиннее одной буквы;
 * плитка автоматически уменьшает шрифт.
 */
export const SYLLABLE_LEVELS: LevelDef[] = [
  {
    id: 's1',
    name: 'Гласные',
    layoutId: 'sun',
    letters: ['А', 'О', 'У', 'И'],
    mixedCase: false,
  },
  {
    id: 's2',
    name: 'ОН и УН',
    layoutId: 'sun',
    letters: ['ОН', 'УН', 'АН', 'ИН'],
    mixedCase: false,
  },
  {
    id: 's3',
    name: 'Слоги с Н',
    layoutId: 'house',
    letters: ['ОН', 'УН', 'АН', 'ИН', 'ЭН', 'ЫН'],
    mixedCase: false,
  },
  {
    id: 's4',
    name: 'Слоги с М',
    layoutId: 'house',
    letters: ['ОМ', 'УМ', 'АМ', 'ИМ', 'ЭМ', 'ЫМ'],
    mixedCase: false,
  },
  {
    id: 's5',
    name: 'МА и ПА',
    layoutId: 'house',
    letters: ['МА', 'ПА', 'БА', 'ДА', 'НА', 'ТА'],
    mixedCase: false,
  },
  {
    id: 's6',
    name: 'НО и НУ',
    layoutId: 'house',
    letters: ['НО', 'НУ', 'НИ', 'НЕ', 'НЫ', 'НА'],
    mixedCase: false,
  },
  {
    id: 's7',
    name: 'СА и КА',
    layoutId: 'house',
    letters: ['СА', 'СО', 'СУ', 'СИ', 'КА', 'КО'],
    mixedCase: false,
  },
  {
    id: 's8',
    name: 'Слова',
    layoutId: 'sun',
    letters: ['МАМА', 'ПАПА', 'БАБА', 'ДЕДА'],
    mixedCase: false,
  },
];

export const READING_LEVELS: LevelDef[] = [
  {
    id: 'r1',
    name: 'Буквы',
    layoutId: 'sun',
    letters: ['А', 'О', 'М', 'У'],
    mixedCase: false,
  },
  {
    id: 'r2',
    name: 'Гласные слоги',
    layoutId: 'sun',
    letters: ['ОН', 'УН', 'АН', 'ИН'],
    mixedCase: false,
  },
  {
    id: 'r3',
    name: 'Согласные',
    layoutId: 'house',
    letters: ['МА', 'ПА', 'КА', 'НО', 'СА', 'КИ'],
    mixedCase: false,
  },
  {
    id: 'r4',
    name: 'Три буквы',
    layoutId: 'house',
    letters: ['ДОМ', 'КОТ', 'СЫР', 'НОС', 'СОК', 'МАК'],
    mixedCase: true,
  },
  {
    id: 'r5',
    name: 'Семья',
    layoutId: 'sun',
    letters: ['МАМА', 'ПАПА', 'БАБА', 'ДЕДА'],
    mixedCase: false,
    picturePairs: {
      МАМА: '👩',
      ПАПА: '👨',
      БАБА: '👵',
      ДЕДА: '👴',
    },
  },
  {
    id: 'r6',
    name: 'Звери',
    layoutId: 'house',
    letters: ['КОТ', 'ПЁС', 'ЛИСА', 'ЗАЯЦ', 'ВОЛК', 'СЛОН'],
    mixedCase: false,
    picturePairs: {
      КОТ: '🐱',
      ПЁС: '🐶',
      ЛИСА: '🦊',
      ЗАЯЦ: '🐰',
      ВОЛК: '🐺',
      СЛОН: '🐘',
    },
  },
  {
    id: 'r7',
    name: 'Дом',
    layoutId: 'house',
    letters: ['ДОМ', 'ОКНО', 'СТУЛ', 'КЛЮЧ', 'СВЕТ', 'ДВОР'],
    mixedCase: false,
    picturePairs: {
      ДОМ: '🏠',
      ОКНО: '🪟',
      СТУЛ: '🪑',
      КЛЮЧ: '🔑',
      СВЕТ: '💡',
      ДВОР: '🏡',
    },
  },
  {
    id: 'r8',
    name: 'Еда',
    layoutId: 'house',
    letters: ['СЫР', 'СОК', 'СУП', 'ТОРТ', 'ХЛЕБ', 'ЛУК'],
    mixedCase: false,
    picturePairs: {
      СЫР: '🧀',
      СОК: '🥤',
      СУП: '🍲',
      ТОРТ: '🎂',
      ХЛЕБ: '🍞',
      ЛУК: '🧅',
    },
  },
  {
    id: 'r9',
    name: 'Природа',
    layoutId: 'house',
    letters: ['ЛЕС', 'ЛУНА', 'ГОРА', 'НЕБО', 'СНЕГ', 'РЕКА'],
    mixedCase: false,
    picturePairs: {
      ЛЕС: '🌲',
      ЛУНА: '🌙',
      ГОРА: '⛰',
      НЕБО: '☁️',
      СНЕГ: '❄️',
      РЕКА: '🏞',
    },
  },
  {
    id: 'r10',
    name: 'Игрушки',
    layoutId: 'house',
    letters: ['МЯЧ', 'ЮЛА', 'ШАР', 'КОНЬ', 'КОЗА', 'ЛИСА'],
    mixedCase: false,
    picturePairs: {
      МЯЧ: '⚽',
      ЮЛА: '🌀',
      ШАР: '🎈',
      КОНЬ: '🐴',
      КОЗА: '🐐',
      ЛИСА: '🦊',
    },
  },
];

export const LEVEL_GROUPS: Record<
  Mode,
  { title: string; subtitle: string; levels: LevelDef[] }
> = {
  reading: {
    title: 'Чтение',
    subtitle: 'Слоги, слова и картинки',
    levels: READING_LEVELS,
  },
  letters: {
    title: 'Буквы',
    subtitle: '33 буквы и фигуры',
    levels: LETTER_LEVELS,
  },
  syllables: {
    title: 'Слоги',
    subtitle: 'ОН, УН, МА, ПА и первые слова',
    levels: SYLLABLE_LEVELS,
  },
};

export const ALL_LEVELS: LevelDef[] = [
  ...LETTER_LEVELS,
  ...SYLLABLE_LEVELS,
  ...READING_LEVELS,
];

export function levelsFor(mode: Mode): LevelDef[] {
  return LEVEL_GROUPS[mode].levels;
}

export function getLevel(id: string): LevelDef | undefined {
  return ALL_LEVELS.find((level) => level.id === id);
}

export function layoutFor(level: LevelDef) {
  const layout = LAYOUTS[level.layoutId];
  if (!layout) throw new Error(`Неизвестная раскладка: ${level.layoutId}`);
  return layout;
}
