import { describe, expect, it } from 'vitest';
import { RED_BALL_LEVELS } from '../games/redball/levels';
import {
  defaultHomeOpen,
  homeRowForGame,
  resolveMahjongTarget,
  resolveOrderTarget,
  resolveRedBallTarget,
  toggleHomeRow,
} from './home';
import { levelsFor } from './levels';
import { ORDER_LEVELS, createOrderBoard } from './order';
import { DEFAULT_PROGRESS } from './storage';
import type { Progress } from './types';

function fresh(): Progress {
  return structuredClone(DEFAULT_PROGRESS);
}

describe('главный экран — аккордеон', () => {
  it('сопоставляет последнюю игру строке', () => {
    expect(homeRowForGame('alphabet')).toBe('alpha');
    expect(homeRowForGame('mahjong')).toBe('mahjong');
    expect(homeRowForGame('order')).toBe('order');
    expect(homeRowForGame('redball')).toBe('ball');
  });

  it('по умолчанию открывает последнюю игру, а выключенный шарик — азбуку', () => {
    const progress = fresh();
    progress.lastGame = 'mahjong';
    expect(defaultHomeOpen(progress)).toBe('mahjong');
    progress.lastGame = 'redball';
    expect(defaultHomeOpen(progress)).toBe('ball');
    progress.settings.redBallEnabled = false;
    expect(defaultHomeOpen(progress)).toBe('alpha');
  });

  it('переключает строки: одна открыта или все закрыты', () => {
    expect(toggleHomeRow('closed', 'order')).toBe('order');
    expect(toggleHomeRow('order', 'mahjong')).toBe('mahjong');
    expect(toggleHomeRow('order', 'order')).toBe('closed');
  });

  it('ведёт «Продолжить» маджонга на последний уровень', () => {
    const progress = fresh();
    const levels = levelsFor('letters');
    progress.completed[levels[0]!.id] = 3;
    progress.completed[levels[1]!.id] = 2;
    progress.lastMahjongLevel = { mode: 'letters', index: 1 };
    expect(resolveMahjongTarget(progress, 'letters')).toEqual({
      mode: 'letters',
      index: 1,
    });
  });

  it('откатывается на первый незакрытый уровень, если последний закрыт', () => {
    const progress = fresh();
    const levels = levelsFor('letters');
    progress.completed[levels[0]!.id] = 3;
    progress.completed[levels[1]!.id] = 3;
    progress.completed[levels[2]!.id] = 3;
    progress.lastMahjongLevel = { mode: 'letters', index: 20 };
    expect(resolveMahjongTarget(progress, 'letters')).toEqual({
      mode: 'letters',
      index: 3,
    });
  });

  it('переходит в следующий раздел, если предыдущий пройден', () => {
    const progress = fresh();
    for (const level of levelsFor('letters')) {
      progress.completed[level.id] = 3;
    }
    expect(resolveMahjongTarget(progress, 'letters')).toEqual({
      mode: 'syllables',
      index: 0,
    });
  });

  it('возвращает сохранённую партию «Порядка»', () => {
    const progress = fresh();
    const level = ORDER_LEVELS[2]!;
    const board = createOrderBoard(level, () => 0.42);
    progress.order.current = {
      levelId: level.id,
      target: board.target,
      anchorIndex: board.anchorIndex,
      order: board.order,
      mistakes: 1,
      moves: 4,
    };
    expect(resolveOrderTarget(progress)).toEqual({
      index: 2,
      levelId: level.id,
      resume: true,
    });
  });

  it('без сохранённой партии берёт первый уровень без звёзд', () => {
    const progress = fresh();
    progress.order.bestStars[ORDER_LEVELS[0]!.id] = 3;
    progress.order.bestStars[ORDER_LEVELS[1]!.id] = 2;
    expect(resolveOrderTarget(progress)).toEqual({
      index: 2,
      levelId: ORDER_LEVELS[2]!.id,
      resume: false,
    });
  });

  it('ведёт «Продолжить» шарика на последний открытый уровень', () => {
    const progress = fresh();
    progress.redball[RED_BALL_LEVELS[4]!.id] = 1;
    progress.lastRedBallLevel = 5;
    expect(resolveRedBallTarget(progress)).toBe(5);
  });

  it('без последнего уровня шарик начинает с первого незакрытого', () => {
    const progress = fresh();
    progress.redball[RED_BALL_LEVELS[0]!.id] = 2;
    expect(resolveRedBallTarget(progress)).toBe(1);
  });
});
