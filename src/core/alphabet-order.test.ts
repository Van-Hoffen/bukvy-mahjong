import { describe, expect, it } from 'vitest';
import {
  orderNextIndex,
  orderPlacedCount,
  shuffleAlphabetOrder,
  swapOrderAt,
} from './alphabet-order';

const letters = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З'];

function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe('режим «Порядок»', () => {
  it('оставляет все буквы и якорит первую', () => {
    const order = shuffleAlphabetOrder(letters, lcg(42));
    expect(order).toHaveLength(letters.length);
    expect(new Set(order).size).toBe(letters.length);
    expect(order[0]).toBe('А');
  });

  it('не оставляет случайно правильных позиций', () => {
    const order = shuffleAlphabetOrder(letters, lcg(7));
    for (let index = 1; index < letters.length; index += 1) {
      expect(order[index]).not.toBe(letters[index]);
    }
  });

  it('считает placed и следующую букву', () => {
    const order = ['А', 'В', 'Б', 'Г'];
    const target = ['А', 'Б', 'В', 'Г'];
    expect(orderPlacedCount(order, target)).toBe(2);
    expect(orderNextIndex(order, target)).toBe(1);
  });

  it('меняет две буквы местами, не мутируя исходный массив', () => {
    const order = ['А', 'В', 'Б'];
    const swapped = swapOrderAt(order, 1, 2);
    expect(swapped).toEqual(['А', 'Б', 'В']);
    expect(order).toEqual(['А', 'В', 'Б']);
  });
});
