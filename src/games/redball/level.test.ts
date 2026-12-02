import { describe, expect, it } from 'vitest';
import { RED_BALL_LEVEL, RED_BALL_LIMITS } from './level';

describe('уровень «Красного шарика»', () => {
  const blocks = [...RED_BALL_LEVEL.terrain].sort((a, b) => a.x - b.x);

  it('все пропасти перепрыгиваются без помощи', () => {
    for (let index = 0; index < blocks.length - 1; index += 1) {
      const current = blocks[index];
      const next = blocks[index + 1];
      const gap = next.x - (current.x + current.w);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(RED_BALL_LIMITS.safeGap);
    }
  });

  it('все уступы доступны обычным прыжком', () => {
    for (let index = 0; index < blocks.length - 1; index += 1) {
      const current = blocks[index];
      const next = blocks[index + 1];
      const rise = current.y - next.y;
      expect(rise).toBeLessThanOrEqual(RED_BALL_LIMITS.safeLedge);
    }
  });

  it('враг патрулирует внутри своей платформы', () => {
    for (const enemy of RED_BALL_LEVEL.enemies) {
      const platform = blocks.find(
        (block) =>
          enemy.x >= block.x &&
          enemy.x <= block.x + block.w &&
          Math.abs(block.y - enemy.y) < 1.5,
      );
      expect(platform).toBeDefined();
      if (!platform) continue;
      expect(enemy.minX).toBeGreaterThanOrEqual(platform.x);
      expect(enemy.maxX).toBeLessThanOrEqual(platform.x + platform.w);
    }
  });

  it('старт и финиш стоят на твёрдой земле', () => {
    const under = (x: number, y: number) =>
      blocks.find(
        (block) => x >= block.x && x <= block.x + block.w && y <= block.y + 0.6,
      );
    expect(under(RED_BALL_LEVEL.spawn.x, RED_BALL_LEVEL.spawn.y)).toBeDefined();
    expect(under(RED_BALL_LEVEL.finish.x, RED_BALL_LEVEL.finish.y)).toBeDefined();
  });

  it('звёзды висят в воздухе и не улетают за границы уровня', () => {
    for (const star of RED_BALL_LEVEL.stars) {
      const insideGround = blocks.some(
        (block) =>
          star.x > block.x - 0.3 &&
          star.x < block.x + block.w + 0.3 &&
          star.y > block.y - 0.3,
      );
      expect(insideGround).toBe(false);
      expect(star.y).toBeGreaterThan(3);
      expect(star.y).toBeLessThan(RED_BALL_LEVEL.height - 2);
    }
  });

  it('на уровне есть враг, ящик и шесть звёзд', () => {
    expect(RED_BALL_LEVEL.enemies.length).toBeGreaterThan(0);
    expect(RED_BALL_LEVEL.crates.length).toBeGreaterThan(0);
    expect(RED_BALL_LEVEL.stars).toHaveLength(6);
  });
});
