import { describe, expect, it } from 'vitest';
import { readingPointReward } from './rewards';

describe('очки за уровни чтения', () => {
  it('даёт по очку за каждую новую звезду', () => {
    expect(readingPointReward('word-picture', 0, 1)).toBe(1);
    expect(readingPointReward('word-picture', 0, 2)).toBe(2);
    expect(readingPointReward('word-picture', 0, 3)).toBe(3);
    expect(readingPointReward('word-picture', 1, 2)).toBe(1);
    expect(readingPointReward('word-picture', 2, 3)).toBe(1);
  });

  it('не даёт очков за повтор с тем же результатом', () => {
    expect(readingPointReward('word-picture', 3, 3)).toBe(0);
    expect(readingPointReward('mixed', 2, 1)).toBe(0);
  });

  it('уровни только с картинками очков не дают', () => {
    expect(readingPointReward('picture', 0, 3)).toBe(0);
    expect(readingPointReward('token', 0, 3)).toBe(0);
  });

  it('смешанные уровни со словами тоже дают очки', () => {
    expect(readingPointReward('mixed', 0, 1)).toBe(1);
  });
});
