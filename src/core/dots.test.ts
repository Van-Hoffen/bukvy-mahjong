import { describe, expect, it } from 'vitest';
import {
  DOTS_DEMOS,
  dotsStarsForMistakes,
  edgeKey,
  mergeDotsTemplates,
  normalizeDotsTemplates,
  parseDotsTemplates,
  recordDotsWin,
  serializeDotsTemplates,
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

  it('сериализует и читает набор букв без потерь', () => {
    const json = serializeDotsTemplates(
      DOTS_DEMOS,
      new Date('2026-12-08T10:00:00.000Z'),
    );
    expect(json).toContain('"format": "bukvy-dots"');
    expect(json).toContain('"exportedAt": "2026-12-08T10:00:00.000Z"');
    const parsed = parseDotsTemplates(json);
    expect(parsed.total).toBe(3);
    expect(parsed.valid).toBe(3);
    expect(Object.keys(parsed.templates).sort()).toEqual(['А', 'М', 'О']);
    expect(parsed.templates.А).toEqual(DOTS_DEMOS.А);
  });

  it('отклоняет пустой, невалидный и не-JSON файл', () => {
    expect(() => parseDotsTemplates('{oops')).toThrow('Файл не похож на JSON');
    expect(() => parseDotsTemplates('{}')).toThrow('В файле нет набора букв');
    expect(() =>
      parseDotsTemplates(JSON.stringify({ letters: {} })),
    ).toThrow('В файле нет валидных букв');
    expect(() =>
      parseDotsTemplates(
        JSON.stringify({ letters: { Б: { points: [{ x: 1, y: 1 }], edges: [] } } }),
      ),
    ).toThrow('В файле нет валидных букв');
  });

  it('добавляет буквы из файла поверх текущих', () => {
    const merged = mergeDotsTemplates(
      { А: DOTS_DEMOS.А },
      { О: DOTS_DEMOS.О },
    );
    expect(Object.keys(merged).sort()).toEqual(['А', 'О']);
    const overridden = mergeDotsTemplates(DOTS_DEMOS, {
      А: { points: [{ x: 1, y: 1 }, { x: 2, y: 2 }], edges: [[0, 1]] },
    });
    expect(overridden.А.points).toHaveLength(2);
    expect(overridden.М).toEqual(DOTS_DEMOS.М);
  });

  it('не принимает латинские ключи, оставляет русские буквы', () => {
    const templates = normalizeDotsTemplates({
      letters: {
        A: DOTS_DEMOS.А,
        А: DOTS_DEMOS.А,
      },
    });
    expect(Object.keys(templates)).toEqual(['А']);
  });
});
