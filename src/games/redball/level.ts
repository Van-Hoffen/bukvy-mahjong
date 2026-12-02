export interface RedBallRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RedBallStar {
  x: number;
  y: number;
}

export interface RedBallEnemy {
  x: number;
  y: number;
  minX: number;
  maxX: number;
}

export interface RedBallCrate {
  x: number;
  y: number;
}

export interface RedBallLevel {
  id: string;
  name: string;
  width: number;
  height: number;
  spawn: { x: number; y: number };
  finish: { x: number; y: number };
  terrain: RedBallRect[];
  stars: RedBallStar[];
  enemies: RedBallEnemy[];
  crates: RedBallCrate[];
}

/**
 * Первый уровень «Красного шарика».
 * Координаты в тайлах: 1T = 64px, Y направлен вниз.
 */
export const RED_BALL_LEVEL: RedBallLevel = {
  id: 'rb1',
  name: 'Первый шаг',
  width: 56,
  height: 16,
  spawn: { x: 2, y: 10.2 },
  finish: { x: 51, y: 10.55 },
  terrain: [
    { x: 0, y: 11, w: 9, h: 5 },
    { x: 12, y: 10.5, w: 8, h: 5.5 },
    { x: 23, y: 11, w: 7, h: 5 },
    { x: 33, y: 9.5, w: 6, h: 6.5 },
    { x: 42, y: 11, w: 11, h: 5 },
  ],
  stars: [
    { x: 6, y: 9.3 },
    { x: 10.5, y: 8.6 },
    { x: 16, y: 7.9 },
    { x: 26, y: 8.2 },
    { x: 35.5, y: 7.1 },
    { x: 47, y: 8.8 },
  ],
  enemies: [{ x: 26.5, y: 10.55, minX: 23.7, maxX: 29.3 }],
  crates: [{ x: 17, y: 10 }],
};

export const RED_BALL_COST = 5;

/** 1 тайл = 64px. */
export const RED_BALL_TILE = 64;

/** Жёсткие лимиты проходимости из GDD, в тайлах. */
export const RED_BALL_LIMITS = {
  jumpHeight: 2.6,
  safeLedge: 2.1,
  crateLedge: 3.2,
  jumpLength: 4.5,
  safeGap: 3.5,
  minPassage: 1.5,
} as const;
