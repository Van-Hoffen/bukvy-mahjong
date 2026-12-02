import type {
  RedBallCrate,
  RedBallEnemy,
  RedBallLevel,
  RedBallRect,
  RedBallStar,
} from './level';

const FLOOR = 16;
const MIN_GROUND = 8.5;
const MAX_GROUND = 11.5;

const LEVEL_NAMES = [
  'Первый шаг',
  'Через ручей',
  'Лесная тропинка',
  'Высокий пень',
  'Кто в кустах?',
  'Ступеньки',
  'Ветреный холм',
  'Три ручья',
  'Каменный мост',
  'Ящик-помощник',
  'Тёмная чаща',
  'Прыжок вверх',
  'Короткая дорога',
  'Два врага',
  'Лесенка',
  'Глубокий овраг',
  'Камни и корни',
  'Быстрый ручей',
  'Высокая башня',
  'Тропа ежей',
  'Старый мост',
  'Сложный подъём',
  'Лесные качели',
  'Длинный путь',
  'Пещера',
  'Три ступени',
  'Ветки',
  'Последний ручей',
  'Высоко в горах',
  'Финишная поляна',
] as const;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: T[]): T {
  return items[Math.floor(rng() * items.length)] ?? items[0];
}

type ChunkType = 'flat' | 'gap' | 'enemy' | 'crate' | 'stairs';

function availableChunks(levelIndex: number, last: ChunkType | null): ChunkType[] {
  const pool: ChunkType[] = ['flat', 'gap'];
  if (levelIndex >= 1) pool.push('enemy');
  if (levelIndex >= 3) pool.push('crate');
  if (levelIndex >= 5) pool.push('stairs');
  const filtered = pool.filter((type) => type !== last);
  return filtered.length > 0 ? filtered : ['flat'];
}

function makeLevel(index: number): RedBallLevel {
  const rng = mulberry32(4242 + index * 7919);
  const number = index + 1;
  const terrain: RedBallRect[] = [];
  const stars: RedBallStar[] = [];
  const enemies: RedBallEnemy[] = [];
  const crates: RedBallCrate[] = [];

  let x = 0;
  let y = 10.5;
  const startY = y;

  const ground = (left: number, top: number, width: number) => {
    terrain.push({ x: left, y: top, w: width, h: FLOOR - top });
  };

  ground(0, y, 8);
  stars.push({ x: 4, y: y - 1.5 });
  x = 8;

  const chunkCount = Math.min(6 + Math.floor(index / 2), 14);
  let last: ChunkType | null = null;

  for (let chunk = 0; chunk < chunkCount; chunk += 1) {
    const type: ChunkType = pick<ChunkType>(rng, availableChunks(index, last));
    last = type;

    if (type === 'flat') {
      const width = 6 + Math.floor(rng() * 3);
      ground(x, y, width);
      stars.push({ x: x + width * 0.5, y: y - 1.5 });
      if (rng() > 0.5) {
        stars.push({ x: x + width - 1, y: y - 1.2 });
      }
      if (index >= 1 && width >= 7 && rng() > 0.55) {
        enemies.push({
          x: x + width * 0.55,
          y: y - 0.45,
          minX: x + 1,
          maxX: x + width - 1,
        });
      }
      x += width;
      continue;
    }

    if (type === 'gap') {
      const runup = 2.5;
      const gap = 2.1 + rng() * 1.1;
      ground(x, y, runup);
      const delta = pick(rng, [-1, 0, 0, 1]);
      const nextY = Math.max(
        MIN_GROUND,
        Math.min(MAX_GROUND, y + delta),
      );
      const landing = 3.5;
      stars.push({
        x: x + runup + gap * 0.5,
        y: Math.min(y, nextY) - 1.7,
      });
      x += runup + gap;
      y = nextY;
      ground(x, y, landing);
      stars.push({ x: x + landing * 0.5, y: y - 1.4 });
      x += landing;
      continue;
    }

    if (type === 'enemy') {
      const width = 8 + Math.floor(rng() * 2);
      ground(x, y, width);
      enemies.push({
        x: x + width * 0.5,
        y: y - 0.45,
        minX: x + 1,
        maxX: x + width - 1,
      });
      stars.push({ x: x + 2, y: y - 1.4 });
      stars.push({ x: x + width - 2, y: y - 2.1 });
      x += width;
      continue;
    }

    if (type === 'crate') {
      const lower = 7;
      const rise = 2.5 + rng() * 0.3;
      ground(x, y, lower);
      crates.push({ x: x + 2.5, y: y - 0.5 });
      stars.push({ x: x + 1.5, y: y - 1.3 });
      const upperY = Math.max(MIN_GROUND, y - rise);
      ground(x + lower, upperY, 4);
      stars.push({ x: x + lower + 2, y: upperY - 1.3 });
      x += lower + 4;
      y = upperY;
      continue;
    }

    // stairs: two small steps without a crate
    const first = 4.5;
    const rise = 1.25 + rng() * 0.25;
    ground(x, y, first);
    const upperY = Math.max(MIN_GROUND, y - rise);
    stars.push({ x: x + first * 0.5, y: y - 1.2 });
    ground(x + first, upperY, 4.5);
    stars.push({ x: x + first + 2.2, y: upperY - 1.2 });
    x += first + 4.5;
    y = upperY;
  }

  ground(x, y, 8);
  const finish = { x: x + 4, y: y - 0.45 };
  x += 8;

  return {
    id: `rb${number}`,
    name: LEVEL_NAMES[index] ?? `Уровень ${number}`,
    width: x,
    height: FLOOR,
    spawn: { x: 2, y: startY - 0.8 },
    finish,
    terrain,
    stars,
    enemies,
    crates,
  };
}

/** 30 уровней «Красного шарика», детерминированных по номеру. */
export const RED_BALL_LEVELS: RedBallLevel[] = Array.from(
  { length: LEVEL_NAMES.length },
  (_, index) => makeLevel(index),
);

export function getRedBallLevel(index: number): RedBallLevel | undefined {
  return RED_BALL_LEVELS[index];
}

export const RED_BALL_LEVEL_COUNT = RED_BALL_LEVELS.length;
