import { describe, expect, it } from 'vitest';
import {
  availablePairs,
  createBoard,
  isSlotFree,
  isTileFree,
  reshuffleRemaining,
} from './board';
import { Game } from './game';
import { LEVELS } from './levels';
import { LAYOUTS } from './layouts';
import type { Slot, Tile } from './types';

function mulberry32(seed: number): () => number {
  let value = seed;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const slot = (id: number, x: number, y: number, z = 0): Slot => ({ id, x, y, z });

const tile = (
  id: number,
  x: number,
  y: number,
  letter: string,
  z = 0,
): Tile => ({
  id,
  x,
  y,
  z,
  letter,
  faceCase: 'upper',
  removed: false,
});

describe('раскладки', () => {
  it('у всех уровней чётное число кубиков и хватает букв', () => {
    for (const level of LEVELS) {
      const layout = LAYOUTS[level.layoutId];
      expect(layout).toBeDefined();
      expect(layout.positions.length % 2).toBe(0);
      expect(layout.positions.length).toBe(level.letters.length * 2);
    }
  });
});

describe('правило свободного кубика', () => {
  it('одинокий кубик свободен', () => {
    const only = slot(1, 0, 0);
    expect(isSlotFree(only, [only])).toBe(true);
  });

  it('кубик между двумя соседями заблокирован', () => {
    const left = slot(1, 0, 0);
    const middle = slot(2, 1, 0);
    const right = slot(3, 2, 0);
    const all = [left, middle, right];
    expect(isSlotFree(middle, all)).toBe(false);
    expect(isSlotFree(left, all)).toBe(true);
    expect(isSlotFree(right, all)).toBe(true);
  });

  it('кубик под верхним слоем заблокирован', () => {
    const bottom = slot(1, 1, 1, 0);
    const top = slot(2, 1.5, 1.5, 1);
    expect(isSlotFree(bottom, [bottom, top])).toBe(false);
    expect(isSlotFree(top, [bottom, top])).toBe(true);
  });

  it('верхний кубик со сдвигом не блокирует, если не перекрывает', () => {
    const bottom = slot(1, 1, 1, 0);
    const top = slot(2, 2.5, 1, 1);
    expect(isSlotFree(bottom, [bottom, top])).toBe(true);
  });
});

describe('генерация поля', () => {
  it('каждый уровень собирается и решается по записанному порядку', () => {
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 12; seed += 1) {
        const board = createBoard(level, mulberry32(seed));
        expect(board.tiles).toHaveLength(level.letters.length * 2);
        expect(board.solution).toHaveLength(level.letters.length);

        const counts = new Map<string, number>();
        for (const item of board.tiles) {
          counts.set(item.letter, (counts.get(item.letter) ?? 0) + 1);
          if (level.mixedCase) {
            expect(['upper', 'lower']).toContain(item.faceCase);
          } else {
            expect(item.faceCase).toBe('upper');
          }
        }
        for (const letter of level.letters) {
          expect(counts.get(letter)).toBe(2);
        }

        // Проверяем, что записанный порядок действительно допустим.
        const active = board.tiles.map((item) => ({ ...item }));
        for (const pair of board.solution) {
          const a = active.find((item) => item.id === pair.a);
          const b = active.find((item) => item.id === pair.b);
          expect(a).toBeDefined();
          expect(b).toBeDefined();
          if (!a || !b) continue;
          expect(a.letter).toBe(b.letter);
          expect(isTileFree(a, active)).toBe(true);
          expect(isTileFree(b, active)).toBe(true);
          a.removed = true;
          b.removed = true;
        }
        expect(active.every((item) => item.removed)).toBe(true);
      }
    }
  });

  it('в смешанном режиме в каждой паре одна заглавная и одна строчная', () => {
    const level = LEVELS.find((item) => item.mixedCase);
    expect(level).toBeDefined();
    if (!level) return;

    const board = createBoard(level, mulberry32(7));
    for (const pair of board.solution) {
      const a = board.tiles[pair.a];
      const b = board.tiles[pair.b];
      expect([a.faceCase, b.faceCase].sort()).toEqual(['lower', 'upper']);
    }
  });
});

describe('доступные пары', () => {
  it('простой режим видит пару даже под верхним слоем', () => {
    const tiles: Tile[] = [
      tile(0, 0, 0, 'А', 0),
      tile(1, 2, 0, 'А', 0),
      tile(2, 0, 0, 'Б', 1),
      tile(3, 2, 0, 'Б', 1),
    ];

    const simple = availablePairs(tiles, false).map((pair) => pair[0].letter);
    expect(simple.sort()).toEqual(['А', 'Б']);

    const classic = availablePairs(tiles, true).map((pair) => pair[0].letter);
    expect(classic).toEqual(['Б']);
  });
});

describe('перемешивание', () => {
  it('сохраняет состав букв и оставляет ходы', () => {
    const level = LEVELS.find((item) => item.mixedCase && item.letters.length >= 6);
    expect(level).toBeDefined();
    if (!level) return;

    const game = new Game(level, true, mulberry32(3));

    // Убираем несколько пар, чтобы осталось поле для перемешивания.
    for (let index = 0; index < 3; index += 1) {
      const pair = availablePairs(game.tiles, true)[0];
      if (!pair) break;
      pair[0].removed = true;
      pair[1].removed = true;
    }

    const removedBefore = game.tiles
      .filter((item) => item.removed)
      .map((item) => `${item.id}:${item.letter}:${item.faceCase}`)
      .sort();

    const countsBefore = new Map<string, number>();
    for (const item of game.tiles) {
      if (item.removed) continue;
      countsBefore.set(item.letter, (countsBefore.get(item.letter) ?? 0) + 1);
    }

    const ok = reshuffleRemaining(game.tiles, level.mixedCase, mulberry32(9));
    expect(ok).toBe(true);

    const removedAfter = game.tiles
      .filter((item) => item.removed)
      .map((item) => `${item.id}:${item.letter}:${item.faceCase}`)
      .sort();
    expect(removedAfter).toEqual(removedBefore);

    const countsAfter = new Map<string, number>();
    for (const item of game.tiles) {
      if (item.removed) continue;
      countsAfter.set(item.letter, (countsAfter.get(item.letter) ?? 0) + 1);
    }
    expect(countsAfter).toEqual(countsBefore);
    expect(availablePairs(game.tiles, true).length).toBeGreaterThan(0);
  });
});

describe('игровой цикл', () => {
  it('одинаковые буквы соединяются в пару', () => {
    const game = new Game(LEVELS[0], false, mulberry32(1));
    const pair = game.tiles.filter((item) => item.letter === 'А');
    expect(pair).toHaveLength(2);

    const first = game.select(pair[0].id);
    expect(first.type).toBe('select');
    const second = game.select(pair[1].id);
    expect(second.type).toBe('match');
    expect(pair[0].removed).toBe(true);
    expect(pair[1].removed).toBe(true);
  });

  it('разные буквы не ошибка, а переключение выбора', () => {
    const game = new Game(LEVELS[0], false, mulberry32(2));
    const a = game.tiles.find((item) => item.letter === 'А');
    const o = game.tiles.find((item) => item.letter === 'О');
    expect(a).toBeDefined();
    expect(o).toBeDefined();
    if (!a || !o) return;

    expect(game.select(a.id).type).toBe('select');
    const result = game.select(o.id);
    expect(result.type).toBe('switch');
    expect(game.selectedId).toBe(o.id);
  });

  it('подсказка уменьшает максимум звёзд', () => {
    const game = new Game(LEVELS[0], false, mulberry32(4));
    const hint = game.hint();
    expect(hint.ids).not.toBeNull();
    expect(game.hintsUsed).toBe(1);
    expect(game.stars()).toBe(2);
  });

  it('поле можно пройти до победы', () => {
    const game = new Game(LEVELS[0], false, mulberry32(5));
    while (game.status === 'playing') {
      const pair = availablePairs(game.tiles, false)[0];
      expect(pair).toBeDefined();
      if (!pair) break;
      game.select(pair[0].id);
      const result = game.select(pair[1].id);
      expect(result.type).toBe('match');
    }
    expect(game.status).toBe('won');
  });
});
