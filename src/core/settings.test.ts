import { describe, expect, it } from 'vitest';
import { normalizeProgress } from './storage';

describe('родительские переключатели', () => {
  it('по умолчанию включает награды в маджонге и игру-награду', () => {
    const progress = normalizeProgress({});
    expect(progress.settings.earnHintsInMahjong).toBe(true);
    expect(progress.settings.redBallEnabled).toBe(true);
  });

  it('сохраняет выключенные переключатели', () => {
    const progress = normalizeProgress({
      settings: { earnHintsInMahjong: false, redBallEnabled: false },
    });
    expect(progress.settings.earnHintsInMahjong).toBe(false);
    expect(progress.settings.redBallEnabled).toBe(false);
  });
});
