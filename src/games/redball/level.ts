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

export const RED_BALL_COST = 5;
export const RED_BALL_COINS = 5;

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
