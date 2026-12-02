import type { LevelDef } from './types';

/**
 * Очки азбуки за прохождение уровня чтения.
 *
 * Начисляются только там, где слово нужно прочитать и сопоставить с
 * картинкой: `mixed` и `word-picture`. Уровни «только картинки», буквы и
 * слоги очков не дают.
 *
 * Награда — разница между новым и прежним рекордом звёзд (0–3), поэтому
 * повторное прохождение с тем же результатом очков не приносит.
 */
export function readingPointReward(
  faceMode: LevelDef['faceMode'],
  previousStars: number,
  stars: number,
): number {
  if (faceMode !== 'mixed' && faceMode !== 'word-picture') return 0;
  return Math.max(0, Math.min(3, stars) - Math.min(3, previousStars));
}
