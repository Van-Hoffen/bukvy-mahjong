import { describe, expect, it } from 'vitest';
import { addEconStars, COIN_STARS, RED_BALL_COINS, starsToNextCoin } from './coins';
import { createDefaultProgress } from './storage';

describe('монетки', () => {
  it('конвертирует 3 звезды в монетку', () => {
    const progress = addEconStars(createDefaultProgress(), 3);
    expect(progress.coins).toBe(1);
    expect(progress.econStars).toBe(0);
  });

  it('переносит остаток между монетками', () => {
    let progress = createDefaultProgress();
    progress = addEconStars(progress, 2);
    progress = addEconStars(progress, 2);
    expect(progress.coins).toBe(1);
    expect(progress.econStars).toBe(1);
  });

  it('не меняет прогресс при нуле или отрицательном количестве', () => {
    const base = createDefaultProgress();
    expect(addEconStars(base, 0)).toBe(base);
    expect(addEconStars(base, -1)).toBe(base);
  });

  it('считает звёзды до следующей монетки', () => {
    const progress = addEconStars(createDefaultProgress(), 1);
    expect(starsToNextCoin(progress)).toBe(2);
    const full = addEconStars(createDefaultProgress(), 3);
    expect(starsToNextCoin(full)).toBe(3);
  });

  it('стоимость входа в «Красный шарик» — 5 монеток', () => {
    expect(RED_BALL_COINS).toBe(5);
    expect(COIN_STARS).toBe(3);
  });
});
