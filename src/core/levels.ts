import type { LevelDef } from './types';
import { LAYOUTS } from './layouts';
import pictureWords from './picture-words.json';

export type Mode = 'letters' | 'syllables' | 'reading';

interface PictureWord {
  word: string;
  emoji: string;
}

interface PictureGroup {
  title: string;
  words: PictureWord[];
}

const PICTURE_GROUPS = (pictureWords as { groups: PictureGroup[] }).groups;

/** Сколько пар помещается в раскладку. */
function pairCount(layoutId: string): number {
  const layout = LAYOUTS[layoutId];
  if (!layout) throw new Error(`Неизвестная раскладка: ${layoutId}`);
  if (layout.positions.length % 2 !== 0) {
    throw new Error(`В раскладке ${layoutId} нечётное число кубиков`);
  }
  return layout.positions.length / 2;
}

/** Берёт count элементов, начиная с offset, и повторяет только если не хватает. */
function pickRotated<T>(pool: T[], count: number, offset = 0): T[] {
  if (pool.length === 0) return [];
  const start = ((offset % pool.length) + pool.length) % pool.length;
  const rotated = [...pool.slice(start), ...pool.slice(0, start)];
  return Array.from({ length: count }, (_, index) => rotated[index % rotated.length]);
}

function uniqueWords(words: PictureWord[]): PictureWord[] {
  const seen = new Set<string>();
  const out: PictureWord[] = [];
  for (const item of words) {
    if (seen.has(item.word)) continue;
    seen.add(item.word);
    out.push(item);
  }
  return out;
}

/** В одном поле не должно быть двух разных слов с одинаковой картинкой. */
function uniquePictures(words: PictureWord[]): PictureWord[] {
  const seen = new Set<string>();
  const out: PictureWord[] = [];
  for (const item of words) {
    if (seen.has(item.emoji)) continue;
    seen.add(item.emoji);
    out.push(item);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Буквы: 50 уровней, от одной площадки до трёх этажей
// ---------------------------------------------------------------------------

const LETTER_ADDITIONS: string[][] = [
  ['А', 'О', 'М', 'У'],
  ['С', 'Х'],
  ['П', 'К'],
  ['Т', 'Р'],
  ['И', 'Н'],
  ['Б', 'В'],
  ['Г', 'Д', 'Е', 'Ё'],
  ['Ж', 'З', 'Й', 'Л'],
  ['Ф', 'Ц', 'Ч', 'Ш'],
  ['Щ', 'Ъ', 'Ы', 'Ь'],
  ['Э', 'Ю', 'Я'],
];

const LETTER_POOLS: string[][] = LETTER_ADDITIONS.reduce<string[][]>(
  (pools, addition, index) => {
    const previous = index === 0 ? [] : pools[index - 1];
    pools.push([...previous, ...addition]);
    return pools;
  },
  [],
);

export const ALL_LETTERS = LETTER_POOLS[LETTER_POOLS.length - 1];

/** Новые буквы уровня + добор из уже знакомых, чтобы не было повторов. */
function lettersForLevel(index: number, count: number): string[] {
  const wave = Math.min(index, LETTER_ADDITIONS.length - 1);
  const fresh = pickRotated(LETTER_ADDITIONS[wave], count, index);
  const chosen: string[] = [];

  for (const letter of fresh) {
    if (chosen.length >= count) break;
    if (!chosen.includes(letter)) chosen.push(letter);
  }

  const pool = LETTER_POOLS[wave];
  const fill = pickRotated(pool, pool.length, index * 3);
  for (const letter of fill) {
    if (chosen.length >= count) break;
    if (!chosen.includes(letter)) chosen.push(letter);
  }

  for (const letter of pickRotated(ALL_LETTERS, ALL_LETTERS.length, index * 5)) {
    if (chosen.length >= count) break;
    if (!chosen.includes(letter)) chosen.push(letter);
  }

  return chosen;
}

const LETTER_COMPANION_SYLLABLES = [
  'МА', 'ПА', 'БА', 'ДА', 'НА', 'ТА',
  'НО', 'НУ', 'НИ', 'НЕ', 'НЫ',
  'СА', 'СО', 'СУ', 'СИ',
  'КА', 'КО', 'КУ', 'КИ',
];

const LETTER_LAYOUT_PLAN: string[] = [
  // 1–14: только один этаж, от 8 до 24 кубиков
  'sun', 'house', 'tree', 'square', 'diamond', 'cross', 'star',
  'flower', 'butterfly', 'heart', 'fish', 'crab', 'lantern', 'garden',
  // 15–30: два этажа, от 20 до 28 кубиков
  'boat', 'pyramid', 'steps', 'christmasTree', 'pumpkin', 'phoenix',
  'crane', 'hourglass', 'gate', 'fortress', 'bridge', 'towers',
  'boat', 'pyramid', 'steps', 'fortress',
  // 31–50: три этажа; последние 15 уровней — со слогами
  'pagoda', 'littleTurtle', 'turtle', 'castle', 'temple', 'lotus',
  'rocket', 'moon', 'dragon', 'pagoda', 'littleTurtle', 'turtle',
  'castle', 'temple', 'lotus', 'rocket', 'moon', 'dragon',
  'temple', 'dragon',
];

function letterSection(index: number): string {
  if (index < 14) return '1 этаж · первые фигуры';
  if (index < 30) return '2 этажа · узоры и башни';
  if (index < 35) return '3 этажа · высокие фигуры';
  return '3 этажа · мастер + слоги';
}

export const LETTER_LEVELS: LevelDef[] = LETTER_LAYOUT_PLAN.map(
  (layoutId, index) => {
    const pairs = pairCount(layoutId);
    const syllablePairs = index >= 35 ? Math.max(1, Math.round(pairs * 0.25)) : 0;
    const letterPairs = pairs - syllablePairs;
    const letters = [
      ...lettersForLevel(index, letterPairs),
      ...pickRotated(LETTER_COMPANION_SYLLABLES, syllablePairs, index * 2),
    ];

    return {
      id: `l${index + 1}`,
      name: LAYOUTS[layoutId].name,
      layoutId,
      letters,
      mixedCase: index >= 3,
      section: letterSection(index),
    };
  },
);

// ---------------------------------------------------------------------------
// Слоги: 50 уровней. 7 уровней только гласные, 3 — с согласными,
// 20 — вперемешку, 20 — со словами из трёх букв.
// ---------------------------------------------------------------------------

export const VOWEL_SYLLABLES = [
  'ОН', 'УН', 'АН', 'ИН', 'ЭН', 'ЫН',
  'ОМ', 'УМ', 'АМ', 'ИМ', 'ЭМ', 'ЫМ',
  'АП', 'ОП', 'УП', 'ИП', 'АТ', 'ОТ', 'УТ', 'ИТ',
];

export const CONSONANT_SYLLABLES = [
  'МА', 'ПА', 'БА', 'ДА', 'НА', 'ТА',
  'НО', 'НУ', 'НИ', 'НЕ', 'НЫ',
  'СА', 'СО', 'СУ', 'СИ',
  'КА', 'КО', 'КУ', 'КИ',
];

export const THREE_LETTER_WORDS = [
  'ДОМ', 'КОТ', 'СЫР', 'НОС', 'СОК', 'МАК', 'ЛЕС', 'ЛУК',
  'СУП', 'МЯЧ', 'ШАР', 'РАК', 'СОМ', 'КИТ', 'ШУМ', 'ДЫМ',
  'ЧАЙ', 'ЖУК', 'ЕЛЬ', 'ТАЗ',
];

const SYLLABLE_LAYOUT_PLAN: string[] = [
  // 7 уровней по три этажа, только гласные слоги
  'littleTurtle', 'pagoda', 'rocket', 'lotus', 'turtle', 'castle', 'temple',
  // 3 уровня с согласными, тоже три этажа
  'pagoda', 'turtle', 'temple',
  // 20 уровней вперемешку, три-четыре этажа
  'littleTurtle', 'pagoda', 'rocket', 'lotus', 'turtle', 'castle',
  'temple', 'dragon', 'moon', 'mountain', 'tower4', 'pagoda',
  'turtle', 'castle', 'temple', 'lotus', 'rocket', 'moon',
  'dragon', 'mountain',
  // 20 уровней со словами из трёх букв, три-пять этажей
  'tower4', 'mountain', 'temple', 'dragon', 'castle', 'turtle',
  'pagoda', 'tower5', 'tower4', 'mountain', 'temple', 'dragon',
  'castle', 'turtle', 'pagoda', 'tower5', 'tower4', 'mountain',
  'temple', 'tower5',
];

function syllableSection(index: number): string {
  if (index < 7) return '3 этажа · гласные слоги';
  if (index < 10) return '3 этажа · согласные слоги';
  if (index < 30) return '3–4 этажа · вперемешку';
  return '3–5 этажей · три буквы';
}

function mixedSyllables(index: number, count: number): string[] {
  if (index < 7) {
    return pickRotated(VOWEL_SYLLABLES, count, index * 2);
  }

  if (index < 10) {
    const consonants = Math.min(
      CONSONANT_SYLLABLES.length,
      Math.max(2, Math.round(count * 0.5)),
    );
    const fresh = pickRotated(
      CONSONANT_SYLLABLES,
      consonants,
      (index - 7) * 4,
    );
    const vowels = pickRotated(VOWEL_SYLLABLES, count - fresh.length, index * 3);
    return [...fresh, ...vowels];
  }

  if (index < 30) {
    const half = Math.round(count / 2);
    return [
      ...pickRotated(CONSONANT_SYLLABLES, half, index * 2),
      ...pickRotated(VOWEL_SYLLABLES, count - half, index * 3),
    ];
  }

  const words = Math.max(1, Math.round(count * 0.35));
  const syllables = count - words;
  const half = Math.round(syllables / 2);
  return [
    ...pickRotated(THREE_LETTER_WORDS, words, index * 2),
    ...pickRotated(CONSONANT_SYLLABLES, half, index * 3),
    ...pickRotated(VOWEL_SYLLABLES, syllables - half, index * 5),
  ];
}

export const SYLLABLE_LEVELS: LevelDef[] = SYLLABLE_LAYOUT_PLAN.map(
  (layoutId, index) => ({
    id: `s${index + 1}`,
    name: LAYOUTS[layoutId].name,
    layoutId,
    letters: mixedSyllables(index, pairCount(layoutId)),
    mixedCase: false,
    section: syllableSection(index),
  }),
);

// ---------------------------------------------------------------------------
// Чтение: 50 уровней. 8 — только картинки, 8 — половина слов,
// 34 — слово + картинка. Раскладки от трёх до шести этажей.
// ---------------------------------------------------------------------------

const READING_LAYOUT_PLAN: string[] = [
  // 8 уровней: только картинки, три этажа
  'littleTurtle', 'pagoda', 'rocket', 'lotus', 'turtle', 'castle',
  'temple', 'dragon',
  // 8 уровней: половина пар уже слово + картинка, три-четыре этажа
  'pagoda', 'turtle', 'castle', 'temple', 'dragon', 'lotus',
  'mountain', 'tower4',
  // 34 уровня: все пары слово + картинка, от трёх до шести этажей
  'pagoda', 'turtle', 'castle', 'temple', 'dragon', 'lotus',
  'moon', 'rocket', 'littleTurtle', 'pagoda',
  'mountain', 'tower4', 'mountain', 'tower4', 'mountain', 'tower4',
  'mountain', 'tower4',
  'tower4', 'mountain', 'keep5', 'tower5', 'keep5', 'tower5',
  'keep5', 'tower5', 'keep5', 'tower5', 'keep5',
  'spire6', 'tower6', 'spire6', 'tower6', 'spire6',
];

function readingSection(index: number): string {
  if (index < 8) return 'Только картинки';
  if (index < 16) return 'Половина слов';
  if (index < 40) return 'Слово + картинка';
  return 'Слово + картинка · высокие этажи';
}

function readingWords(
  index: number,
  count: number,
  maxLength?: number,
): PictureWord[] {
  const filter = (words: PictureWord[]) =>
    maxLength
      ? words.filter((item) => item.word.length <= maxLength)
      : words;
  const groupIndex = index % PICTURE_GROUPS.length;
  const primary = filter(PICTURE_GROUPS[groupIndex].words);
  const secondary = filter(
    PICTURE_GROUPS[(groupIndex + 1) % PICTURE_GROUPS.length].words,
  );
  const tertiary = filter(
    PICTURE_GROUPS[(groupIndex + 2) % PICTURE_GROUPS.length].words,
  );
  const nearby = uniquePictures(
    uniqueWords([...primary, ...secondary, ...tertiary]),
  );
  if (nearby.length >= count) {
    return pickRotated(nearby, count, index * 2);
  }

  const all = uniquePictures(
    uniqueWords(
      PICTURE_GROUPS.flatMap((group) => filter(group.words)),
    ),
  );
  return pickRotated(all, count, index * 2);
}

export const READING_LEVELS: LevelDef[] = READING_LAYOUT_PLAN.map(
  (layoutId, index) => {
    const count = pairCount(layoutId);
    const chosen = readingWords(index, count, index < 8 ? 5 : undefined);
    const groupIndex = index % PICTURE_GROUPS.length;
    const cycle = Math.floor(index / PICTURE_GROUPS.length);
    const title = PICTURE_GROUPS[groupIndex].title;
    const picturePairs: Record<string, string> = {};
    for (const item of chosen) picturePairs[item.word] = item.emoji;

    return {
      id: `r${index + 1}`,
      name: cycle > 0 ? `${title} ${cycle + 1}` : title,
      layoutId,
      letters: chosen.map((item) => item.word),
      mixedCase: false,
      picturePairs,
      faceMode: index < 8 ? 'picture' : index < 16 ? 'mixed' : 'word-picture',
      section: readingSection(index),
    };
  },
);

// ---------------------------------------------------------------------------

export const LEVEL_GROUPS: Record<
  Mode,
  { title: string; subtitle: string; levels: LevelDef[] }
> = {
  letters: {
    title: 'Буквы',
    subtitle: '50 уровней: от одной площадки до трёх этажей',
    levels: LETTER_LEVELS,
  },
  syllables: {
    title: 'Слоги',
    subtitle: '50 уровней: гласные, согласные и слова из трёх букв',
    levels: SYLLABLE_LEVELS,
  },
  reading: {
    title: 'Чтение',
    subtitle: '50 уровней: картинки → слова → слово + картинка',
    levels: READING_LEVELS,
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
