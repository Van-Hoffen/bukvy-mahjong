import { describe, expect, it } from 'vitest';
import {
  ORDER_LEVELS,
  createOrderBoard,
  isOrderResumeValid,
  orderStarsForMistakes,
} from './order';
import { ALPHABET_DATA } from './alphabet';

function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const letters = ALPHABET_DATA.map((item) => item.letter);

describe('игра «Порядок»', () => {
  it('содержит четыре уровня с нужными правилами', () => {
    expect(ORDER_LEVELS).toHaveLength(4);
    expect(ORDER_LEVELS[0]).toMatchObject({
      count: 33,
      numbers: true,
      pictures: true,
      guide: true,
      windowed: false,
    });
    expect(ORDER_LEVELS[1]).toMatchObject({ numbers: false, pictures: true });
    expect(ORDER_LEVELS[2]).toMatchObject({ pictures: false, guide: false });
    expect(ORDER_LEVELS[3]).toMatchObject({
      count: 10,
      windowed: true,
      numbers: false,
      pictures: false,
    });
  });

  it('полное поле: 33 буквы, А на месте, остальные без совпадений', () => {
    const board = createOrderBoard(ORDER_LEVELS[0]!, lcg(42));
    expect(board.target).toHaveLength(33);
    expect(board.order).toHaveLength(33);
    expect(new Set(board.order).size).toBe(33);
    expect(board.order[0]).toBe('А');
    for (let index = 1; index < 33; index += 1) {
      expect(board.order[index]).not.toBe(board.target[index]);
    }
  });

  it('окно из 10 букв всегда заполнено и содержит якорь', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const board = createOrderBoard(ORDER_LEVELS[3]!, lcg(seed));
      expect(board.target).toHaveLength(10);
      expect(board.order).toHaveLength(10);
      expect(new Set(board.order).size).toBe(10);
      expect(board.order[board.anchorIndex]).toBe(
        board.target[board.anchorIndex],
      );
      const start = letters.indexOf(board.target[0]!);
      expect(start).toBeGreaterThanOrEqual(0);
      expect(start + 10).toBeLessThanOrEqual(letters.length);
      board.target.forEach((letter, index) => {
        expect(letter).toBe(letters[start + index]);
      });
    }
  });

  it('считает звёзды по ошибкам', () => {
    expect(orderStarsForMistakes(0)).toBe(3);
    expect(orderStarsForMistakes(1)).toBe(2);
    expect(orderStarsForMistakes(2)).toBe(2);
    expect(orderStarsForMistakes(3)).toBe(1);
    expect(orderStarsForMistakes(4)).toBe(1);
  });

  it('проверяет сохранённое поле', () => {
    const board = createOrderBoard(ORDER_LEVELS[3]!, lcg(7));
    expect(isOrderResumeValid({ order: board.order }, board.target)).toBe(true);
    expect(
      isOrderResumeValid({ order: [...board.order, 'А'] }, board.target),
    ).toBe(false);
  });
});
