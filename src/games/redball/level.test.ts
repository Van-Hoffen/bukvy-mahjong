import { describe, expect, it } from 'vitest';
import { RED_BALL_LIMITS, type RedBallLevel } from './level';
import { RED_BALL_LEVELS } from './levels';

function blocksOf(level: RedBallLevel) {
  return [...level.terrain].sort((a, b) => a.x - b.x);
}

describe('уровни «Красного шарика»', () => {
  it('создаёт 30 уникальных уровней с именами и финишем', () => {
    expect(RED_BALL_LEVELS).toHaveLength(30);
    expect(new Set(RED_BALL_LEVELS.map((level) => level.id)).size).toBe(30);
    expect(new Set(RED_BALL_LEVELS.map((level) => level.name)).size).toBe(30);
    for (const level of RED_BALL_LEVELS) {
      expect(level.width).toBeGreaterThan(40);
      expect(level.finish.x).toBeLessThan(level.width);
      expect(level.stars.length).toBeGreaterThanOrEqual(4);
    }
    expect(RED_BALL_LEVELS[29].width).toBeGreaterThan(
      RED_BALL_LEVELS[0].width,
    );
  });

  it('все пропасти перепрыгиваются без помощи', () => {
    for (const level of RED_BALL_LEVELS) {
      const blocks = blocksOf(level);
      for (let index = 0; index < blocks.length - 1; index += 1) {
        const current = blocks[index];
        const next = blocks[index + 1];
        const gap = next.x - (current.x + current.w);
        expect(gap, `${level.id}: gap at ${current.x + current.w}`).toBeGreaterThanOrEqual(0);
        if (gap > 0) {
          expect(gap, `${level.id}: gap at ${current.x + current.w}`).toBeLessThanOrEqual(
            RED_BALL_LIMITS.safeGap,
          );
        }
      }
    }
  });

  it('все уступы доступны: обычным прыжком или с ящиком', () => {
    for (const level of RED_BALL_LEVELS) {
      const blocks = blocksOf(level);
      for (let index = 0; index < blocks.length - 1; index += 1) {
        const current = blocks[index];
        const next = blocks[index + 1];
        const rise = current.y - next.y;
        if (rise <= RED_BALL_LIMITS.safeLedge) continue;

        expect(rise, `${level.id}: rise at ${next.x}`).toBeLessThanOrEqual(
          RED_BALL_LIMITS.crateLedge,
        );
        const helper = level.crates.find(
          (crate) =>
            crate.x >= current.x &&
            crate.x <= current.x + current.w &&
            Math.abs(crate.y + 0.5 - current.y) < 0.1,
        );
        expect(helper, `${level.id}: no crate for rise at ${next.x}`).toBeDefined();
      }
    }
  });

  it('враги патрулируют внутри своей платформы', () => {
    for (const level of RED_BALL_LEVELS) {
      const blocks = blocksOf(level);
      for (const enemy of level.enemies) {
        const platform = blocks.find(
          (block) =>
            enemy.x >= block.x &&
            enemy.x <= block.x + block.w &&
            Math.abs(block.y - (enemy.y + 0.45)) < 0.2,
        );
        expect(platform, `${level.id}: enemy at ${enemy.x}`).toBeDefined();
        if (!platform) continue;
        expect(enemy.minX).toBeGreaterThanOrEqual(platform.x);
        expect(enemy.maxX).toBeLessThanOrEqual(platform.x + platform.w);
      }
    }
  });

  it('ящики стоят на земле и не прижаты к краю', () => {
    for (const level of RED_BALL_LEVELS) {
      const blocks = blocksOf(level);
      for (const crate of level.crates) {
        const platform = blocks.find(
          (block) =>
            crate.x >= block.x &&
            crate.x <= block.x + block.w &&
            Math.abs(block.y - (crate.y + 0.5)) < 0.1,
        );
        expect(platform, `${level.id}: crate at ${crate.x}`).toBeDefined();
        if (!platform) continue;
        expect(crate.x - platform.x).toBeGreaterThanOrEqual(1.5);
        expect(platform.x + platform.w - crate.x).toBeGreaterThanOrEqual(2.5);
      }
    }
  });

  it('старт и финиш стоят на твёрдой земле', () => {
    for (const level of RED_BALL_LEVELS) {
      const blocks = blocksOf(level);
      const under = (x: number, y: number) =>
        blocks.find(
          (block) =>
            x >= block.x && x <= block.x + block.w && y <= block.y + 0.6,
        );
      expect(under(level.spawn.x, level.spawn.y), `${level.id}: spawn`).toBeDefined();
      expect(under(level.finish.x, level.finish.y), `${level.id}: finish`).toBeDefined();
    }
  });

  it('звёзды висят в воздухе и не улетают за границы уровня', () => {
    for (const level of RED_BALL_LEVELS) {
      const blocks = blocksOf(level);
      for (const star of level.stars) {
        const insideGround = blocks.some(
          (block) =>
            star.x > block.x - 0.3 &&
            star.x < block.x + block.w + 0.3 &&
            star.y > block.y - 0.3,
        );
        expect(insideGround, `${level.id}: star at ${star.x},${star.y}`).toBe(false);
        expect(star.y).toBeGreaterThan(3);
        expect(star.y).toBeLessThan(level.height - 2);
      }
    }
  });
});
