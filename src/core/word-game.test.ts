import { describe, expect, it } from 'vitest';
import {
  makeWordGameTask,
  nextWordGameLevel,
  shuffleBag,
  wordGameEntries,
} from './word-game';

const cat = {
  word: 'КОТ', emoji: '🐱', audio: 'kot', art: 'kot',
};

describe('игра «Слова»', () => {
  it('строит слово с одним пропуском и вариантами ответа', () => {
    const task = makeWordGameTask({
      id: 'kot', word: 'КОТ', image: cat, missingIndex: 1, distractors: ['А', 'У'],
    });
    expect(task.pattern).toEqual(['К', '_', 'Т']);
    expect(task.answer).toBe('О');
    expect(task.options).toEqual(['О', 'А', 'У']);
  });

  it('использует существующие слова и отбрасывает слишком короткие', () => {
    const entries = wordGameEntries([cat, { ...cat, word: 'Я' }]);
    expect(entries).toHaveLength(1);
    expect(entries[0].image.audio).toBe('kot');
  });

  it('выдаёт слова из shuffle-bag без повторов до исчерпания набора', () => {
    const bag = shuffleBag(['А', 'Б', 'В'], () => 0.1);
    const values = [bag.next(), bag.next(), bag.next()];
    expect(new Set(values).size).toBe(3);
    expect(bag.next()).not.toBe(values[2]);
  });

  it('выбирает позицию пропуска по уровням 1–3', () => {
    const entries = wordGameEntries([cat, { ...cat, word: 'АПЕЛЬСИН' }]);
    expect(makeWordGameTask(entries[0], 1).missingIndex).toBe(1);
    expect(makeWordGameTask(entries[0], 2).missingIndex).toBe(0);
    expect(makeWordGameTask(entries[0], 3).missingIndex).toBe(2);
  });

  it('открывает следующий уровень после пяти правильных ответов', () => {
    expect(nextWordGameLevel(1, 4)).toBe(1);
    expect(nextWordGameLevel(1, 5)).toBe(2);
    expect(nextWordGameLevel(3, 5)).toBe(3);
  });
});
