import { COIN_STARS } from './coins';
import {
  learningTokenKey,
  normalizeLearningProgress,
} from './learning-progress';
import type {
  LearningProgress,
  LearningTokenProgress,
  LevelDef,
  Progress,
} from './types';

const STORAGE_KEY = 'bukvy.progress.v1';

export const MAX_HINTS = 9;
export const START_HINTS = 3;

export const DEFAULT_PROGRESS: Progress = {
  completed: {},
  hints: START_HINTS,
  runBonuses: {
    returnTile: 0,
    shuffle: 0,
  },
  alphabet: {
    points: 0,
    bonusProgress: 0,
    bonusesEarned: 0,
    stats: {},
  },
  learning: {
    tokens: {},
    successfulWordPictureMatches: [],
    rewardedLetters: [],
  },
  redball: {},
  redBallHearts: 0,
  dots: {},
  coins: 0,
  econStars: 0,
  coinStreak: 0,
  order: {
    bestStars: {},
    current: null,
  },
  lastGame: 'alphabet',
  lastMahjongLevel: null,
  lastRedBallLevel: null,
  settings: {
    sound: true,
    voice: true,
    askRepeat: true,
    voiceRate: 0.9,
    praiseText: 'Молодец!',
    praiseAudio: null,
    praiseEveryPair: false,
    strictMode: true,
    debugMode: false,
    seenIntro: false,
    alphabetHints: true,
    alphabetOrderNumbers: true,
    earnHintsInMahjong: true,
    redBallEnabled: true,
  },
};

export function createDefaultProgress(): Progress {
  return cloneDefault();
}

function cloneDefault(): Progress {
  return {
    completed: {},
    hints: START_HINTS,
    runBonuses: { ...DEFAULT_PROGRESS.runBonuses },
    alphabet: {
      ...DEFAULT_PROGRESS.alphabet,
      stats: {},
    },
    learning: {
      tokens: {},
      successfulWordPictureMatches: [],
      rewardedLetters: [],
    },
    redball: {},
    redBallHearts: 0,
    dots: {},
    coins: 0,
    econStars: 0,
    coinStreak: 0,
    order: {
      bestStars: {},
      current: null,
    },
    lastGame: 'alphabet',
    lastMahjongLevel: null,
    lastRedBallLevel: null,
    settings: { ...DEFAULT_PROGRESS.settings },
  };
}

function clampInt(value: unknown, min: number, max: number, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function loadAlphabet(value: unknown): Progress['alphabet'] {
  if (!value || typeof value !== 'object') {
    return { ...DEFAULT_PROGRESS.alphabet, stats: {} };
  }
  const raw = value as Partial<Progress['alphabet']>;
  const stats: Progress['alphabet']['stats'] = {};
  for (const [letter, item] of Object.entries(raw.stats ?? {})) {
    if (!item || typeof item !== 'object') continue;
    stats[letter] = {
      attempts: clampInt(item.attempts, 0, 999999),
      correct: clampInt(item.correct, 0, 999999),
      lastSeen:
        typeof item.lastSeen === 'string' ? item.lastSeen.slice(0, 32) : '',
    };
  }
  return {
    points: clampInt(raw.points, 0, 999999),
    bonusProgress: clampInt(raw.bonusProgress, 0, 9),
    bonusesEarned: clampInt(raw.bonusesEarned, 0, 999999),
    stats,
  };
}

/**
 * Seeds direct letter-recognition aggregates from the legacy alphabet table.
 * Only `letter` tokens are created: old attempts/correct never become syllable
 * or word evidence.
 */
function migrateLegacyLearning(
  stats: Progress['alphabet']['stats'],
): LearningProgress {
  const tokens: Record<string, LearningTokenProgress> = {};
  for (const [rawLetter, item] of Object.entries(stats)) {
    const letter = rawLetter.trim().toLocaleUpperCase('ru-RU');
    if (!/^[А-ЯЁ]$/u.test(letter)) continue;
    const attempts = Math.max(0, Math.floor(item.attempts));
    if (attempts === 0) continue;
    const successes = Math.min(attempts, Math.max(0, Math.floor(item.correct)));
    const mistakes = attempts - successes;
    tokens[learningTokenKey(letter, 'letter')] = {
      token: letter,
      kind: 'letter',
      attempts,
      successes,
      mistakes,
      bestQuality: 0,
      lastSeen: item.lastSeen,
      bySource: {
        alphabet: {
          attempts,
          successes,
          mistakes,
          bestQuality: 0,
          lastSeen: item.lastSeen,
        },
      },
      readingSuccesses: 0,
      directSuccesses: successes,
      hardSuccesses: 0,
    };
  }
  return normalizeLearningProgress({
    tokens,
    successfulWordPictureMatches: [],
    rewardedLetters: [],
  });
}

function loadLearning(
  value: unknown,
  stats: Progress['alphabet']['stats'],
): LearningProgress {
  const normalized = normalizeLearningProgress(value);
  if (Object.keys(normalized.tokens).length > 0) return normalized;
  const matches = normalized.successfulWordPictureMatches;
  if (matches.length > 0) {
    // Matches are reading evidence on their own: seed the legacy letter table,
    // but never drop them just because no token aggregates were persisted.
    return {
      tokens: migrateLegacyLearning(stats).tokens,
      successfulWordPictureMatches: matches,
      rewardedLetters: normalized.rewardedLetters,
    };
  }
  return migrateLegacyLearning(stats);
}

function loadOrder(value: unknown): Progress['order'] {
  const result: Progress['order'] = { bestStars: {}, current: null };
  if (!value || typeof value !== 'object') return result;
  const raw = value as Partial<Progress['order']>;
  for (const [id, stars] of Object.entries(raw.bestStars ?? {})) {
    if (typeof stars === 'number' && stars >= 1 && stars <= 3) {
      result.bestStars[id] = Math.round(stars);
    }
  }
  const current = raw.current;
  const validLetters = (items: unknown): items is string[] =>
    Array.isArray(items) &&
    (items.length === 10 || items.length === 33) &&
    items.every((letter) => typeof letter === 'string') &&
    new Set(items).size === items.length;
  if (
    current &&
    typeof current === 'object' &&
    typeof current.levelId === 'string' &&
    validLetters(current.target) &&
    validLetters(current.order) &&
    current.target.length === current.order.length &&
    typeof current.anchorIndex === 'number' &&
    current.anchorIndex >= 0 &&
    current.anchorIndex < current.target.length &&
    current.order.every((letter) => current.target!.includes(letter))
  ) {
    result.current = {
      levelId: current.levelId.slice(0, 30),
      target: current.target.slice(),
      anchorIndex: current.anchorIndex,
      order: current.order.slice(),
      mistakes: clampInt(current.mistakes, 0, 5),
      moves: clampInt(current.moves, 0, 9999),
    };
  }
  return result;
}

function loadDotsStars(value: unknown): Record<string, number> {
  const stars: Record<string, number> = {};
  if (!value || typeof value !== 'object') return stars;
  for (const [letter, count] of Object.entries(value)) {
    if (letter.length !== 1) continue;
    if (typeof count === 'number' && count >= 1 && count <= 3) {
      stars[letter] = Math.round(count);
    }
  }
  return stars;
}

function loadLastMahjongLevel(
  value: unknown,
): Progress['lastMahjongLevel'] {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { mode?: unknown; index?: unknown };
  if (
    (raw.mode === 'letters' ||
      raw.mode === 'syllables' ||
      raw.mode === 'reading') &&
    typeof raw.index === 'number' &&
    Number.isInteger(raw.index) &&
    raw.index >= 0 &&
    raw.index < 50
  ) {
    return { mode: raw.mode, index: raw.index };
  }
  return null;
}

function loadLastRedBallLevel(value: unknown): number | null {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < 30
    ? value
    : null;
}

function loadLastGame(value: unknown): Progress['lastGame'] {
  return value === 'mahjong' ||
    value === 'order' ||
    value === 'redball' ||
    value === 'dots'
    ? value
    : 'alphabet';
}

function loadRedBall(value: unknown): Record<string, number> {
  const stars: Record<string, number> = {};
  if (!value || typeof value !== 'object') return stars;
  for (const [id, count] of Object.entries(value as Record<string, unknown>)) {
    if (typeof count === 'number' && count >= 1 && count <= 3) {
      stars[id] = Math.round(count);
    }
  }
  return stars;
}

function clampHints(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return START_HINTS;
  return Math.max(0, Math.min(MAX_HINTS, Math.round(value)));
}

export function normalizeProgress(value: unknown): Progress {
  if (!value || typeof value !== 'object') return cloneDefault();
  const parsed = value as Partial<Progress>;

  const completed: Record<string, number> = {};
  for (const [id, stars] of Object.entries(parsed.completed ?? {})) {
    if (typeof stars === 'number' && stars >= 1 && stars <= 3) {
      completed[id] = Math.round(stars);
    }
  }

  const alphabet = loadAlphabet(parsed.alphabet);

  const rawRate = parsed.settings?.voiceRate;
  const voiceRate =
    typeof rawRate === 'number' && Number.isFinite(rawRate)
      ? Math.min(1.15, Math.max(0.7, rawRate))
      : 0.9;
  const rawPraise = parsed.settings?.praiseText;
  const praiseText =
    typeof rawPraise === 'string' && rawPraise.trim()
      ? rawPraise.slice(0, 80)
      : 'Молодец!';
  const rawAudio = parsed.settings?.praiseAudio;
  const praiseAudio =
    typeof rawAudio === 'string' && rawAudio.startsWith('data:audio/')
      ? rawAudio
      : null;

  return {
    completed,
    hints: clampHints(parsed.hints),
    runBonuses: {
      returnTile: clampInt(parsed.runBonuses?.returnTile, 0, 3),
      shuffle: clampInt(parsed.runBonuses?.shuffle, 0, 3),
    },
    alphabet,
    learning: loadLearning(parsed.learning, alphabet.stats),
    redball: loadRedBall(parsed.redball),
    redBallHearts: clampInt(parsed.redBallHearts, 0, 3),
    dots: loadDotsStars(parsed.dots),
    coins: clampInt(parsed.coins, 0, 999999),
    econStars: clampInt(parsed.econStars, 0, COIN_STARS - 1),
    coinStreak: clampInt(parsed.coinStreak, 0, COIN_STARS),
    order: loadOrder(parsed.order),
    lastGame: loadLastGame(parsed.lastGame),
    lastMahjongLevel: loadLastMahjongLevel(parsed.lastMahjongLevel),
    lastRedBallLevel: loadLastRedBallLevel(parsed.lastRedBallLevel),
    settings: {
      sound: parsed.settings?.sound !== false,
      voice: parsed.settings?.voice !== false,
      askRepeat: parsed.settings?.askRepeat !== false,
      voiceRate,
      praiseText,
      praiseAudio,
      praiseEveryPair: parsed.settings?.praiseEveryPair === true,
      strictMode: parsed.settings?.strictMode !== false,
      debugMode: parsed.settings?.debugMode === true,
      seenIntro: parsed.settings?.seenIntro === true,
      alphabetHints: parsed.settings?.alphabetHints !== false,
      alphabetOrderNumbers: parsed.settings?.alphabetOrderNumbers !== false,
      earnHintsInMahjong: parsed.settings?.earnHintsInMahjong !== false,
      redBallEnabled: parsed.settings?.redBallEnabled !== false,
    },
  };
}

export function loadProgress(): Progress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefault();
    return normalizeProgress(JSON.parse(raw));
  } catch {
    return cloneDefault();
  }
}

export function saveProgress(progress: Progress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Приватный режим или переполнение — игра продолжает работать без сохранения.
  }
}

export function resetProgress(): Progress {
  return cloneDefault();
}

export function recordWin(
  progress: Progress,
  levelId: string,
  stars: number,
): Progress {
  const previous = progress.completed[levelId] ?? 0;
  progress.completed[levelId] = Math.max(previous, Math.max(1, Math.min(3, stars)));
  return progress;
}

export function recordOrderWin(
  progress: Progress,
  levelId: string,
  stars: number,
): number {
  const previous = progress.order.bestStars[levelId] ?? 0;
  const best = Math.max(previous, Math.max(1, Math.min(3, stars)));
  progress.order.bestStars[levelId] = best;
  return best - previous;
}

export function saveOrderResume(
  progress: Progress,
  resume: Progress['order']['current'],
): void {
  progress.order.current = resume;
  progress.lastGame = 'order';
}

export function recordRedBallWin(
  progress: Progress,
  levelId: string,
  stars: number,
): Progress {
  const previous = progress.redball[levelId] ?? 0;
  progress.redball[levelId] = Math.max(
    previous,
    Math.max(1, Math.min(3, stars)),
  );
  return progress;
}

export function redBallUnlocked(
  index: number,
  levels: Array<{ id: string }>,
  progress: Progress,
): boolean {
  if (index <= 0) return true;
  if (progress.settings.debugMode) return true;
  const previous = levels[index - 1];
  return Boolean(previous && (progress.redball[previous.id] ?? 0) > 0);
}

export function totalRedBallStars(
  levels: Array<{ id: string }>,
  progress: Progress,
): number {
  return levels.reduce(
    (sum, level) => sum + (progress.redball[level.id] ?? 0),
    0,
  );
}

export function isLevelUnlocked(
  index: number,
  levels: LevelDef[],
  progress: Progress,
): boolean {
  if (index <= 0) return true;
  const previous = levels[index - 1];
  if (!previous) return false;
  return (progress.completed[previous.id] ?? 0) > 0;
}

export function firstUnfinishedIndex(
  levels: LevelDef[],
  progress: Progress,
): number {
  const index = levels.findIndex((level) => !(progress.completed[level.id] > 0));
  return index === -1 ? Math.max(0, levels.length - 1) : index;
}

export function totalStars(levels: LevelDef[], progress: Progress): number {
  return levels.reduce(
    (sum, level) => sum + (progress.completed[level.id] ?? 0),
    0,
  );
}

/** Сколько подсказок дать за результат: только за улучшение личного рекорда. */
export function hintReward(previousStars: number, stars: number): number {
  return Math.max(0, Math.min(3, stars) - Math.max(0, Math.min(3, previousStars)));
}

export function addHints(progress: Progress, amount: number): number {
  const before = clampHints(progress.hints);
  progress.hints = clampHints(before + Math.max(0, amount));
  return progress.hints - before;
}
