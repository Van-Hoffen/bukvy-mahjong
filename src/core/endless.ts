import type { LevelDef } from './types';
import { LAYOUTS, floorsOf } from './layouts';
import {
  ALL_LETTERS,
  CONSONANT_SYLLABLES,
  THREE_LETTER_WORDS,
  VOWEL_SYLLABLES,
} from './levels';

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface DifficultyDef {
  id: Difficulty;
  title: string;
  subtitle: string;
  fields: number;
  minTiles: number;
  maxTiles: number;
  minFloors: number;
  maxFloors: number;
  scoreMultiplier: number;
  content: string;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  easy: {
    id: 'easy',
    title: 'Спокойный',
    subtitle: '5 полей · 16–22 кубика · 1–2 этажа',
    fields: 5,
    minTiles: 16,
    maxTiles: 22,
    minFloors: 1,
    maxFloors: 2,
    scoreMultiplier: 1,
    content: 'Буквы и простые слоги',
  },
  normal: {
    id: 'normal',
    title: 'Обычный',
    subtitle: '4 поля · 22–28 кубиков · 2–4 этажа',
    fields: 4,
    minTiles: 22,
    maxTiles: 28,
    minFloors: 2,
    maxFloors: 4,
    scoreMultiplier: 1.15,
    content: 'Буквы, слоги и короткие слова',
  },
  hard: {
    id: 'hard',
    title: 'Сложный',
    subtitle: '3 поля · 26–30 кубиков · 3–5 этажей',
    fields: 3,
    minTiles: 26,
    maxTiles: 30,
    minFloors: 3,
    maxFloors: 5,
    scoreMultiplier: 1.3,
    content: 'Слоги, слова и больше похожих букв',
  },
};

export const DIFFICULTY_LIST = [
  DIFFICULTIES.easy,
  DIFFICULTIES.normal,
  DIFFICULTIES.hard,
];

export interface EndlessRun {
  difficulty: Difficulty;
  seed: number;
  field: number;
  totalFields: number;
  score: number;
  hearts: number;
  hints: number;
  bonuses: {
    shuffle: number;
    returnTile: number;
  };
  previousLayoutId?: string;
}

const ALL_SYLLABLES = [...VOWEL_SYLLABLES, ...CONSONANT_SYLLABLES];

function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let index = out.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1));
    [out[index], out[swap]] = [out[swap], out[index]];
  }
  return out;
}

export function createEndlessRun(
  difficulty: Difficulty,
  seed = Math.floor(Math.random() * 1_000_000_000),
): EndlessRun {
  const config = DIFFICULTIES[difficulty];
  return {
    difficulty,
    seed,
    field: 0,
    totalFields: config.fields,
    score: 0,
    hearts: 3,
    hints: 3,
    bonuses: {
      shuffle: 1,
      returnTile: 1,
    },
  };
}

function chooseLayout(run: EndlessRun, rng: () => number) {
  const config = DIFFICULTIES[run.difficulty];
  const progress = run.totalFields <= 1 ? 0 : run.field / (run.totalFields - 1);
  const targetTiles =
    config.minTiles + (config.maxTiles - config.minTiles) * progress;
  const targetFloors =
    config.minFloors + (config.maxFloors - config.minFloors) * progress;

  let candidates = Object.values(LAYOUTS).filter((layout) => {
    const tiles = layout.positions.length;
    const floors = floorsOf(layout.id);
    return (
      tiles % 2 === 0 &&
      tiles >= config.minTiles &&
      tiles <= config.maxTiles &&
      floors >= config.minFloors &&
      floors <= config.maxFloors
    );
  });

  if (candidates.length === 0) {
    candidates = Object.values(LAYOUTS).filter((layout) => {
      const tiles = layout.positions.length;
      return (
        tiles % 2 === 0 &&
        tiles >= config.minTiles &&
        tiles <= config.maxTiles
      );
    });
  }

  const ranked = candidates
    .map((layout) => ({
      layout,
      distance:
        Math.abs(layout.positions.length - targetTiles) +
        Math.abs(floorsOf(layout.id) - targetFloors) * 2,
    }))
    .sort((a, b) => a.distance - b.distance)
    .map((item) => item.layout);

  const withoutPrevious =
    ranked.length > 1
      ? ranked.filter((layout) => layout.id !== run.previousLayoutId)
      : ranked;
  const pool = withoutPrevious.length > 0 ? withoutPrevious : ranked;
  const top = pool.slice(0, Math.min(5, pool.length));
  return top[Math.floor(rng() * top.length)] ?? pool[0];
}

function takeTokens(
  pool: string[],
  count: number,
  rng: () => number,
): string[] {
  if (count <= 0) return [];
  const shuffled = shuffle(pool, rng);
  return Array.from(
    { length: count },
    (_, index) => shuffled[index % shuffled.length],
  );
}

function contentCounts(
  difficulty: Difficulty,
  field: number,
  totalFields: number,
  pairs: number,
): { letters: number; syllables: number; words: number } {
  if (difficulty === 'easy') {
    const late = totalFields > 1 ? field / (totalFields - 1) : 0;
    const syllables = late > 0.5 ? Math.max(1, Math.round(pairs * 0.2)) : 0;
    return { letters: pairs - syllables, syllables, words: 0 };
  }

  if (difficulty === 'normal') {
    const syllables = Math.max(1, Math.round(pairs * 0.3));
    const words = Math.max(1, Math.round(pairs * 0.15));
    return {
      letters: Math.max(0, pairs - syllables - words),
      syllables,
      words,
    };
  }

  const syllables = Math.max(1, Math.round(pairs * 0.45));
  const words = Math.max(1, Math.round(pairs * 0.3));
  return {
    letters: Math.max(0, pairs - syllables - words),
    syllables,
    words,
  };
}

export function generateEndlessLevel(run: EndlessRun): LevelDef {
  const rng = mulberry32(
    (run.seed + run.field * 99_991 + run.difficulty.length * 17) >>> 0,
  );
  const layout = chooseLayout(run, rng);
  const pairs = layout.positions.length / 2;
  const counts = contentCounts(
    run.difficulty,
    run.field,
    run.totalFields,
    pairs,
  );

  const letters = [
    ...takeTokens(ALL_LETTERS, counts.letters, rng),
    ...takeTokens(ALL_SYLLABLES, counts.syllables, rng),
    ...takeTokens(THREE_LETTER_WORDS, counts.words, rng),
  ];

  return {
    id: `endless-${run.seed}-${run.field}`,
    name: layout.name,
    layoutId: layout.id,
    letters: shuffle(letters, rng),
    mixedCase: counts.letters > 0,
    section: 'Забег',
  };
}

export function endlessFieldStars(misses: number, hintsUsed: number): number {
  if (misses === 0 && hintsUsed === 0) return 3;
  if (misses <= 1 && hintsUsed <= 2) return 2;
  return 1;
}

export function endlessFieldScore(
  pairs: number,
  misses: number,
  hintsUsed: number,
  floors: number,
  multiplier = 1,
): number {
  const clean = misses === 0 ? 20 : 0;
  const noHint = hintsUsed === 0 ? 20 : 0;
  const floorBonus = Math.max(0, floors - 1) * 10;
  return Math.round((pairs * 10 + clean + noHint + floorBonus) * multiplier);
}
