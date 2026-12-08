import { RED_BALL_LEVELS } from '../games/redball/levels';
import { ORDER_LEVELS } from './order';
import {
  firstUnfinishedIndex,
  isLevelUnlocked,
  redBallUnlocked,
} from './storage';
import { levelsFor, type Mode } from './levels';
import type { LastGame, Progress } from './types';

export type HomeRowId =
  | 'alpha'
  | 'mahjong'
  | 'order'
  | 'dots'
  | 'words'
  | 'ball';

export type HomeOpenState = HomeRowId | 'closed';

export interface MahjongTarget {
  mode: Mode;
  index: number;
}

export interface OrderTarget {
  index: number;
  levelId: string;
  resume: boolean;
}

const MODES: Mode[] = ['letters', 'syllables', 'reading'];

export function homeRowForGame(game: LastGame): HomeRowId {
  if (game === 'mahjong') return 'mahjong';
  if (game === 'order') return 'order';
  if (game === 'redball') return 'ball';
  if (game === 'dots') return 'dots';
  return 'alpha';
}

export function defaultHomeOpen(progress: Progress): HomeRowId {
  if (
    progress.lastGame === 'redball' &&
    !progress.settings.redBallEnabled
  ) {
    return 'alpha';
  }
  return homeRowForGame(progress.lastGame);
}

export function toggleHomeRow(
  current: HomeOpenState,
  row: HomeRowId,
): HomeOpenState {
  return current === row ? 'closed' : row;
}

/** Куда ведёт «Продолжить» в маджонге: последний запущенный уровень или первый незакрытый. */
export function resolveMahjongTarget(
  progress: Progress,
  preferred: Mode,
): MahjongTarget | null {
  const last = progress.lastMahjongLevel;
  if (last) {
    const levels = levelsFor(last.mode);
    if (
      last.index >= 0 &&
      last.index < levels.length &&
      (progress.settings.debugMode ||
        isLevelUnlocked(last.index, levels, progress))
    ) {
      return { mode: last.mode, index: last.index };
    }
  }

  const order = [preferred, ...MODES.filter((mode) => mode !== preferred)];
  for (const mode of order) {
    const levels = levelsFor(mode);
    const index = firstUnfinishedIndex(levels, progress);
    const level = levels[index];
    if (!level || (progress.completed[level.id] ?? 0) > 0) continue;
    if (
      progress.settings.debugMode ||
      isLevelUnlocked(index, levels, progress)
    ) {
      return { mode, index };
    }
  }
  return null;
}

/** Куда ведёт «Продолжить» в «Порядке»: сохранённая партия или первый уровень без звёзд. */
export function resolveOrderTarget(progress: Progress): OrderTarget | null {
  const current = progress.order.current;
  if (current) {
    const index = ORDER_LEVELS.findIndex(
      (level) => level.id === current.levelId,
    );
    if (index >= 0) {
      return {
        index,
        levelId: current.levelId,
        resume: true,
      };
    }
  }

  const index = ORDER_LEVELS.findIndex(
    (level) => (progress.order.bestStars[level.id] ?? 0) === 0,
  );
  const target = ORDER_LEVELS[index >= 0 ? index : 0];
  if (!target) return null;
  return { index: index >= 0 ? index : 0, levelId: target.id, resume: false };
}

/** Куда ведёт «Продолжить» в «Красном шарике»: последний запущенный или первый незакрытый. */
export function resolveRedBallTarget(progress: Progress): number | null {
  const last = progress.lastRedBallLevel;
  if (
    last !== null &&
    last >= 0 &&
    last < RED_BALL_LEVELS.length &&
    redBallUnlocked(last, RED_BALL_LEVELS, progress)
  ) {
    return last;
  }

  const index = RED_BALL_LEVELS.findIndex(
    (level) => (progress.redball[level.id] ?? 0) === 0,
  );
  if (index >= 0) return index;
  return RED_BALL_LEVELS.length > 0 ? RED_BALL_LEVELS.length - 1 : null;
}
