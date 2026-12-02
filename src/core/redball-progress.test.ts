import { describe, expect, it } from 'vitest';
import {
  createDefaultProgress,
  normalizeProgress,
  recordRedBallWin,
  redBallUnlocked,
  totalRedBallStars,
} from './storage';

const levels = [{ id: 'rb1' }, { id: 'rb2' }, { id: 'rb3' }];

describe('прогресс «Красного шарика»', () => {
  it('сохраняет лучшие звёзды за уровень', () => {
    const progress = createDefaultProgress();
    recordRedBallWin(progress, 'rb1', 2);
    recordRedBallWin(progress, 'rb1', 1);
    expect(progress.redball.rb1).toBe(2);
    recordRedBallWin(progress, 'rb1', 3);
    expect(progress.redball.rb1).toBe(3);
  });

  it('открывает следующий уровень после прохождения', () => {
    const progress = createDefaultProgress();
    expect(redBallUnlocked(0, levels, progress)).toBe(true);
    expect(redBallUnlocked(1, levels, progress)).toBe(false);
    recordRedBallWin(progress, 'rb1', 1);
    expect(redBallUnlocked(1, levels, progress)).toBe(true);
    expect(redBallUnlocked(2, levels, progress)).toBe(false);
  });

  it('режим отладки открывает все уровни', () => {
    const progress = createDefaultProgress();
    progress.settings.debugMode = true;
    expect(redBallUnlocked(2, levels, progress)).toBe(true);
  });

  it('добавляет redball при загрузке старого профиля', () => {
    const progress = normalizeProgress({
      completed: { l1: 2 },
      hints: 3,
      alphabet: { points: 4 },
    });
    expect(progress.redball).toEqual({});
    expect(progress.completed.l1).toBe(2);
    expect(progress.alphabet.points).toBe(4);
  });

  it('считает суммарные звёзды', () => {
    const progress = createDefaultProgress();
    recordRedBallWin(progress, 'rb1', 3);
    recordRedBallWin(progress, 'rb2', 2);
    expect(totalRedBallStars(levels, progress)).toBe(5);
  });
});
