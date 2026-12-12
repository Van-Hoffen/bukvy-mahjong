import { describe, expect, it } from 'vitest';
import {
  DOTS_DEMOS,
  dotsDrawingQuality,
  dotsStarsForMistakes,
  edgeKey,
  mergeDotsTemplates,
  normalizeDotsTemplates,
  parseDotsTemplates,
  recordDotsWin,
  resolveDotsTap,
  serializeDotsTemplates,
  splitDotsEdges,
  validateDotsLetter,
  type DotsLetter,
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

  it('качество начертания — звёзды / 3 с ограничением 0..1', () => {
    expect(dotsDrawingQuality(3)).toBe(1);
    expect(dotsDrawingQuality(2)).toBeCloseTo(2 / 3);
    expect(dotsDrawingQuality(1)).toBeCloseTo(1 / 3);
    expect(dotsDrawingQuality(0)).toBe(0);
    expect(dotsDrawingQuality(4)).toBe(1);
    expect(dotsDrawingQuality(Number.NaN)).toBe(0);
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

  it('хранит лучший результат по букве', () => {
    const progress = createDefaultProgress();
    expect(recordDotsWin(progress, 'А', 2).bestStars).toBe(2);
    expect(progress.dots.А).toBe(2);
    expect(recordDotsWin(progress, 'А', 1).bestStars).toBe(2);
    expect(progress.dots.А).toBe(2);
    expect(recordDotsWin(progress, 'А', 3).bestStars).toBe(3);
    expect(progress.dots.А).toBe(3);
  });

  it('одна звезда в копилку за каждые три чистые буквы', () => {
    const progress = createDefaultProgress();
    const first = recordDotsWin(progress, 'А', 3);
    expect(first).toMatchObject({
      cleanCount: 1,
      cleanToNextStar: 2,
      walletAdded: 0,
    });
    expect(recordDotsWin(progress, 'Б', 3).walletAdded).toBe(0);
    expect(recordDotsWin(progress, 'В', 3)).toMatchObject({
      cleanCount: 3,
      cleanToNextStar: 3,
      walletAdded: 1,
    });
    expect(recordDotsWin(progress, 'А', 3).walletAdded).toBe(0);
    expect(recordDotsWin(progress, 'Г', 2).walletAdded).toBe(0);
    expect(recordDotsWin(progress, 'Г', 3)).toMatchObject({
      cleanCount: 4,
      cleanToNextStar: 2,
      walletAdded: 0,
    });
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

  it('делит длинную линию в промежуточной точке', () => {
    const letter: DotsLetter = {
      points: [
        { x: 4, y: 2 },
        { x: 4, y: 8 },
        { x: 4, y: 14 },
        { x: 8, y: 8 },
      ],
      edges: [
        [0, 2],
        [1, 3],
      ],
    };
    const split = splitDotsEdges(letter);
    expect(split.points).toEqual(letter.points);
    expect(split.edges).toEqual(
      expect.arrayContaining([
        [0, 1],
        [1, 2],
        [1, 3],
      ]),
    );
    expect(split.edges).toHaveLength(3);
  });

  it('повторное деление не добавляет лишних участков', () => {
    const letter: DotsLetter = {
      points: [
        { x: 4, y: 2 },
        { x: 4, y: 8 },
        { x: 4, y: 14 },
        { x: 8, y: 8 },
      ],
      edges: [[0, 2], [1, 3]],
    };
    const once = splitDotsEdges(letter);
    expect(splitDotsEdges(once).edges).toEqual(once.edges);
  });

  it('не делит линию в точке, которая стоит в стороне', () => {
    const letter: DotsLetter = {
      points: [
        { x: 2, y: 2 },
        { x: 6, y: 4 },
        { x: 10, y: 2 },
      ],
      edges: [[0, 2]],
    };
    expect(splitDotsEdges(letter).edges).toEqual([[0, 2]]);
  });

  it('принимает длинную линию по частям и целиком', () => {
    const letter: DotsLetter = {
      points: [
        { x: 4, y: 2 },
        { x: 4, y: 8 },
        { x: 4, y: 14 },
        { x: 8, y: 8 },
      ],
      edges: [[0, 2], [1, 3]],
    };
    expect(resolveDotsTap(letter, 0, 1, new Set())).toEqual({
      edges: [[0, 1]],
      already: false,
    });
    expect(resolveDotsTap(letter, 0, 2, new Set())).toEqual({
      edges: [
        [0, 1],
        [1, 2],
      ],
      already: false,
    });
    expect(resolveDotsTap(letter, 0, 2, new Set(['0-1']))).toEqual({
      edges: [[1, 2]],
      already: false,
    });
    expect(resolveDotsTap(letter, 0, 2, new Set(['0-1', '1-2']))).toEqual({
      edges: [],
      already: true,
    });
    expect(resolveDotsTap(letter, 0, 3, new Set())).toBeNull();
  });

  it('принимает диагональ X через центр', () => {
    const letter: DotsLetter = {
      points: [
        { x: 2, y: 2 },
        { x: 6, y: 6 },
        { x: 10, y: 10 },
        { x: 10, y: 2 },
        { x: 2, y: 10 },
        { x: 6, y: 0 },
      ],
      edges: [
        [0, 2],
        [3, 4],
        [1, 5],
      ],
    };
    expect(splitDotsEdges(letter).edges).toEqual([
      [0, 1],
      [1, 2],
      [3, 1],
      [1, 4],
      [1, 5],
    ]);
    expect(resolveDotsTap(letter, 0, 2, new Set())?.edges).toEqual([
      [0, 1],
      [1, 2],
    ]);
    expect(resolveDotsTap(letter, 3, 4, new Set())?.edges).toEqual([
      [3, 1],
      [1, 4],
    ]);
  });

  it('принимает нижнюю перекладину Ш по частям', () => {
    const letter: DotsLetter = {
      points: [
        { x: 2, y: 14 },
        { x: 6, y: 14 },
        { x: 10, y: 14 },
        { x: 2, y: 2 },
        { x: 6, y: 2 },
        { x: 10, y: 2 },
      ],
      edges: [[0, 2], [0, 3], [1, 4], [2, 5]],
    };
    expect(resolveDotsTap(letter, 0, 1, new Set())?.edges).toEqual([[0, 1]]);
    expect(resolveDotsTap(letter, 1, 2, new Set())?.edges).toEqual([[1, 2]]);
    expect(resolveDotsTap(letter, 0, 2, new Set())?.edges).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });

  it('не принимает излом и разрыв линии', () => {
    const turn: DotsLetter = {
      points: [
        { x: 2, y: 2 },
        { x: 6, y: 2 },
        { x: 6, y: 8 },
      ],
      edges: [[0, 1], [1, 2]],
    };
    expect(resolveDotsTap(turn, 0, 2, new Set())).toBeNull();
    const gap: DotsLetter = {
      points: [
        { x: 2, y: 2 },
        { x: 6, y: 2 },
        { x: 10, y: 2 },
        { x: 10, y: 8 },
      ],
      edges: [[0, 1], [2, 3]],
    };
    expect(resolveDotsTap(gap, 0, 2, new Set())).toBeNull();
  });
});
