/** Экономика монеток: накопительные звёзды конвертируются в монетки. */
import type { Progress } from './types';

/** Сколько экономических звёзд нужно для одной монетки. */
export const COIN_STARS = 3;

/** Вход в «Красный шарик». */
export const RED_BALL_COINS = 5;

/**
 * Добавляет экономические звёзды. Каждые {@link COIN_STARS} звёзд превращаются
 * в монетку, остаток остаётся в `econStars` (0..2).
 */
export function addEconStars(progress: Progress, amount: number): Progress {
  if (!Number.isFinite(amount) || amount <= 0) return progress;
  const total = progress.econStars + Math.floor(amount);
  const coins = Math.floor(total / COIN_STARS);
  return {
    ...progress,
    coins: progress.coins + coins,
    econStars: total % COIN_STARS,
  };
}

/** Сколько звёзд осталось накопить до следующей монетки. */
export function starsToNextCoin(progress: Progress): number {
  return (COIN_STARS - (progress.econStars % COIN_STARS)) % COIN_STARS;
}
