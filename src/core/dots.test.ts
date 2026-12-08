import { describe, expect, it } from 'vitest';
import {
  DOTS_DEMOS,
  dotsStarsForMistakes,
  edgeKey,
  normalizeDotsTemplates,
  recordDotsWin,
  validateDotsLetter,
} from './dots';
import { createDefaultProgress } from './storage';

describe('«Точки»: данные и правила', () => {
  it('демо-буквы валидны и лежат в сетке 12×16', () => {
    expect(Object.keys(DOTS_DEMOS).sort()).toEqual(['А', 'М', 'О']);
    for (const [letter, data] of Object.entries(DOTS_DEMOS)) {
      expect(validateDotsLetter(data), letter).toBeNull();
      for (const point of data.points) {
        expect(point.x).toBeGreaterThanOrEqual(0);
        expect(point.x).toBeLessThanOrEqual(12);
        expect(point.y).toBeGreaterThanOrEqual(0);
        expect(point.y).toBeLessThanOrEqual(16);
      }
    }
  });

  it('нормализует ключ линии без направления', () => {
    expect(edgeKey(2, 7)).toBe('2-7');
    expect(edgeKey(7, 2)).toBe('2-7');
  });

  it('звёзды: 3 без ошибок, 2 за одну-две, 1 за три и больше', () => {
    expect(dotsStarsForMistakes(0)).toBe(3);
    expect(dotsStarsForMistakes(1)).toBe(2);
    expect(dotsStarsForMistakes(2)).toBe(2);
    expect(dotsStarsForMistakes(3)).toBe(1);
  });

  it('не принимает одну точку, петлю, дубликат и точку без линии', () => {
    expect(validateDotsLetter({ points: [{ x: 1, y: 1 }], edges: [] })).not.toBeNull();
    expect(
      validateDotsLetter({
        points: [{ x: 1, y: 1 }, { x: 2, y: 2 }],
        edges: [[0, 0]],
      }),
    ).not.toBeNull();
    expect(
      validateDotsLetter({
        points: [{ x: 1, y: 1 }, { x: 2, y: 2 }],
        edges: [[0, 1], [1, 0]],
      }),
    ).not.toBeNull();
    expect(
      validateDotsLetter({
        points: [{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }],
        edges: [[0, 1]],
      }),
    ).not.toBeNull();
  });

  it('нормализует только корректные буквы из хранилища', () => {
    const templates = normalizeDotsTemplates({
      version: 1,
      letters: {
        А: DOTS_DEMOS.А,
        Б: { points: [{ x: 1, y: 1 }], edges: [] },
        ВВ: DOTS_DEMOS.О,
        Г: 'мусор',
      },
    });
    expect(Object.keys(templates)).toEqual(['А']);
  });

  it('хранит лучший результат по букве и возвращает прибавку', () => {
    const progress = createDefaultProgress();
    expect(recordDotsWin(progress, 'А', 2)).toBe(2);
    expect(progress.dots.А).toBe(2);
    expect(recordDotsWin(progress, 'А', 1)).toBe(0);
    expect(progress.dots.А).toBe(2);
    expect(recordDotsWin(progress, 'А', 3)).toBe(1);
    expect(progress.dots.А).toBe(3);
  });
});
