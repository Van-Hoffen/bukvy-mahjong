import type { LayoutDef, Position } from './types';

const p = (x: number, y: number, z = 0): Position => ({ x, y, z });

/** Прямоугольная площадка width × height. */
const rect = (x0: number, y0: number, width: number, height: number, z = 0): Position[] =>
  Array.from({ length: height }, (_, row) =>
    Array.from({ length: width }, (_, col) => p(x0 + col, y0 + row, z)),
  ).flat();

/** Рамка по периметру прямоугольника. */
function ring(x0: number, y0: number, width: number, height: number, z = 0): Position[] {
  const out: Position[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        out.push(p(x0 + x, y0 + y, z));
      }
    }
  }
  return out;
}

const row = (x0: number, y: number, count: number, z = 0): Position[] =>
  Array.from({ length: count }, (_, index) => p(x0 + index, y, z));

/**
 * Раскладки — узнаваемые фигуры маджонга, уменьшенные до 8–30 кубиков.
 * Координаты в условных клетках; кубик занимает [x, x+1] × [y, y+1].
 * Верхние слои стоят со сдвигом на полклетки и перекрывают четыре нижних,
 * поэтому башни и пирамиды читаются как настоящие этажи.
 */
export const LAYOUTS: Record<string, LayoutDef> = {
  // ---------- 1 этаж: простые и открытые ----------
  sun: {
    id: 'sun',
    name: 'Солнышко',
    positions: ring(0, 0, 3, 3),
  },

  house: {
    id: 'house',
    name: 'Домик',
    positions: [
      p(2, 0), p(3, 0),
      p(1, 1), p(2, 1), p(3, 1), p(4, 1),
      p(0, 2), p(1, 2), p(2, 2), p(3, 2), p(4, 2), p(5, 2),
    ],
  },

  tree: {
    id: 'tree',
    name: 'Ёлочка',
    positions: [
      p(3, 0),
      p(2, 1), p(3, 1), p(4, 1),
      p(1, 2), p(2, 2), p(3, 2), p(4, 2), p(5, 2),
      p(0, 3), p(1, 3), p(2, 3), p(3, 3), p(4, 3), p(5, 3), p(6, 3),
    ],
  },

  square: {
    id: 'square',
    name: 'Площадь',
    positions: rect(0, 0, 4, 4),
  },

  diamond: {
    id: 'diamond',
    name: 'Ромб',
    positions: [
      ...row(2, 0, 2),
      ...row(1, 1, 4),
      ...row(0, 2, 6),
      ...row(1, 3, 4),
      ...row(2, 4, 2),
    ],
  },

  cross: {
    id: 'cross',
    name: 'Крест',
    positions: [
      ...rect(2, 1, 2, 4),
      ...rect(0, 2, 2, 2),
      ...rect(4, 2, 2, 2),
    ],
  },

  heart: {
    id: 'heart',
    name: 'Сердце',
    positions: [
      p(1, 0), p(2, 0), p(4, 0), p(5, 0),
      ...row(0, 1, 6),
      ...row(0, 2, 6),
      ...row(1, 3, 4),
      ...row(2, 4, 2),
    ],
  },

  star: {
    id: 'star',
    name: 'Звезда',
    positions: [
      ...row(2, 0, 2),
      ...row(0, 1, 6),
      ...row(0, 2, 6),
      ...row(1, 3, 4),
      ...row(2, 4, 2),
    ],
  },

  boat: {
    id: 'boat',
    name: 'Кораблик',
    positions: [
      p(2, 2), p(3, 2), p(4, 2), p(5, 2),
      p(0, 3), p(1, 3), p(2, 3), p(3, 3), p(4, 3), p(5, 3), p(6, 3), p(7, 3),
      p(1, 4), p(2, 4), p(3, 4), p(4, 4), p(5, 4), p(6, 4),
      p(3.5, 2, 1), p(4.5, 2, 1),
    ],
  },

  butterfly: {
    id: 'butterfly',
    name: 'Бабочка',
    positions: [
      p(0, 0), p(1, 0), p(4, 0), p(5, 0),
      ...row(0, 1, 6),
      ...row(0, 2, 6),
      p(0, 3), p(1, 3), p(4, 3), p(5, 3),
    ],
  },

  flower: {
    id: 'flower',
    name: 'Цветок',
    positions: [
      ...row(2, 0, 2),
      ...row(1, 1, 4),
      ...row(0, 2, 6),
      ...row(0, 3, 6),
      ...row(2, 4, 2),
    ],
  },

  fish: {
    id: 'fish',
    name: 'Рыбка',
    positions: [
      ...rect(2, 1, 4, 4),
      p(0, 1), p(1, 1), p(0, 2), p(1, 2),
    ],
  },

  crab: {
    id: 'crab',
    name: 'Краб',
    positions: [
      ...rect(2, 2, 4, 3),
      ...rect(0, 1, 2, 2),
      ...rect(6, 1, 2, 2),
      p(2, 5), p(5, 5),
    ],
  },

  lantern: {
    id: 'lantern',
    name: 'Фонарик',
    positions: [
      ...row(2, 0, 2),
      ...row(0, 1, 6),
      ...row(0, 2, 6),
      ...row(0, 3, 6),
      ...row(2, 4, 2),
    ],
  },

  garden: {
    id: 'garden',
    name: 'Сад',
    positions: [
      ...rect(0, 0, 3, 2),
      ...rect(5, 0, 3, 2),
      ...rect(0, 3, 3, 2),
      ...rect(5, 3, 3, 2),
    ],
  },

  // ---------- 2–3 этажа: средние фигуры ----------
  pyramid: {
    id: 'pyramid',
    name: 'Пирамида',
    positions: [
      ...rect(1, 1, 4, 4),
      ...rect(2, 2, 2, 2, 1),
    ],
  },

  pagoda: {
    id: 'pagoda',
    name: 'Пагода',
    positions: [
      ...rect(1, 1, 4, 4),
      p(2.5, 2.5, 1), p(3.5, 2.5, 1), p(2.5, 3.5, 1), p(3.5, 3.5, 1),
      ...rect(2, 2, 2, 2, 2),
    ],
  },

  fortress: {
    id: 'fortress',
    name: 'Крепость',
    positions: [
      ...rect(1, 1, 5, 4),
      p(2.5, 1.5, 1), p(3.5, 1.5, 1), p(2.5, 2.5, 1), p(3.5, 2.5, 1),
    ],
  },

  bridge: {
    id: 'bridge',
    name: 'Мост',
    positions: [
      ...rect(0, 1, 3, 3),
      ...rect(6, 1, 3, 3),
      ...rect(3, 1, 3, 2, 1),
    ],
  },

  littleTurtle: {
    id: 'littleTurtle',
    name: 'Малая черепаха',
    positions: [
      ...rect(1, 1, 4, 3),
      ...rect(1.5, 1.5, 3, 2, 1),
      p(2.5, 2.5, 2), p(3.5, 2.5, 2),
    ],
  },

  steps: {
    id: 'steps',
    name: 'Ступени',
    positions: [
      ...row(0, 0, 3),
      ...row(0, 1, 6),
      ...row(0, 2, 6),
      ...row(3, 3, 3),
      ...rect(1.5, 1.5, 3, 2, 1),
    ],
  },

  christmasTree: {
    id: 'christmasTree',
    name: 'Новогодняя ёлка',
    positions: [
      ...row(2, 0, 2),
      ...row(1, 1, 4),
      ...row(0, 2, 6),
      ...row(1, 3, 4),
      ...row(2, 4, 2),
      ...rect(2, 2, 2, 2, 1),
    ],
  },

  pumpkin: {
    id: 'pumpkin',
    name: 'Тыква',
    positions: [
      ...row(2, 0, 2),
      ...row(1, 1, 4),
      ...row(0, 2, 6),
      ...row(1, 3, 4),
      ...row(2, 4, 2),
      p(2.5, 2.5, 1), p(3.5, 2.5, 1),
    ],
  },

  crown: {
    id: 'crown',
    name: 'Корона',
    positions: [
      ...rect(1, 2, 5, 2),
      p(1, 1), p(3, 1), p(5, 1),
      p(1, 0), p(3, 0), p(5, 0),
      ...rect(2, 2, 3, 2, 1),
      p(3, 2, 2), p(4, 2, 2),
    ],
  },

  rocket: {
    id: 'rocket',
    name: 'Ракета',
    positions: [
      ...rect(2, 1, 3, 4),
      p(3, 0), p(4, 0),
      p(1, 3), p(1, 4), p(5, 3), p(5, 4),
      ...rect(2.5, 1.5, 2, 2, 1),
      p(3, 2, 2), p(4, 2, 2),
    ],
  },

  lotus: {
    id: 'lotus',
    name: 'Лотос',
    positions: [
      ...row(2, 0, 2),
      ...row(1, 1, 4),
      ...row(0, 2, 6),
      ...row(0, 3, 6),
      ...row(1, 4, 4),
      p(2.5, 2.5, 1), p(3.5, 2.5, 1),
      p(2.5, 2.5, 2), p(3.5, 2.5, 2),
    ],
  },

  gate: {
    id: 'gate',
    name: 'Ворота',
    positions: [
      ...rect(1, 1, 2, 5),
      ...rect(5, 1, 2, 5),
      ...rect(3, 1, 2, 1),
      ...rect(2, 2, 4, 1, 1),
    ],
  },

  phoenix: {
    id: 'phoenix',
    name: 'Феникс',
    positions: [
      p(0, 0), p(1, 0), p(4, 0), p(5, 0),
      ...row(0, 1, 6),
      ...row(0, 2, 6),
      ...row(1, 3, 4),
      p(2, 4), p(3, 4),
      ...rect(1.5, 1.5, 3, 2, 1),
    ],
  },

  crane: {
    id: 'crane',
    name: 'Журавль',
    positions: [
      ...rect(1, 1, 4, 3),
      p(4, 0), p(5, 0), p(5, 1),
      p(1, 4), p(2, 4), p(3, 4),
      ...rect(1.5, 1.5, 2, 2, 1),
    ],
  },

  hourglass: {
    id: 'hourglass',
    name: 'Песочные часы',
    positions: [
      ...rect(1, 0, 4, 2),
      ...rect(2, 2, 2, 2),
      ...rect(1, 4, 4, 2),
      ...rect(2, 2, 2, 2, 1),
    ],
  },

  // ---------- 3–5 этажей: высокие фигуры ----------
  turtle: {
    id: 'turtle',
    name: 'Черепаха',
    positions: [
      ...rect(1, 1, 5, 4),
      ...rect(2, 2, 3, 2, 1),
      p(2.5, 2.5, 2), p(3.5, 2.5, 2),
    ],
  },

  towers: {
    id: 'towers',
    name: 'Башни',
    positions: [
      ...rect(0, 1, 3, 3),
      ...rect(5, 1, 3, 3),
      ...rect(2, 4, 4, 1),
      ...rect(2, 1, 3, 2, 1),
    ],
  },

  castle: {
    id: 'castle',
    name: 'Замок',
    positions: [
      ...rect(1, 1, 5, 4),
      p(1, 1, 1), p(5, 1, 1), p(1, 4, 1), p(5, 4, 1),
      p(1, 1, 2), p(5, 1, 2), p(1, 4, 2), p(5, 4, 2),
    ],
  },

  temple: {
    id: 'temple',
    name: 'Храм',
    positions: [
      ...rect(1, 1, 5, 4),
      ...rect(2.5, 1.5, 3, 2, 1),
      ...rect(2, 2, 2, 2, 2),
    ],
  },

  moon: {
    id: 'moon',
    name: 'Луна',
    positions: [
      ...ring(0, 0, 5, 5),
      ...rect(1.5, 1.5, 2, 2, 1),
      ...rect(1.5, 1.5, 2, 2, 2),
    ],
  },

  dragon: {
    id: 'dragon',
    name: 'Дракон',
    positions: [
      ...rect(1, 1, 5, 4),
      ...rect(2, 2, 3, 2, 1),
      ...rect(2, 2, 2, 2, 2),
    ],
  },

  mountain: {
    id: 'mountain',
    name: 'Гора',
    positions: [
      ...rect(0, 1, 6, 3),
      ...rect(2, 1.5, 3, 2, 1),
      p(2.5, 2.5, 2), p(3.5, 2.5, 2), p(2.5, 3.5, 2), p(3.5, 3.5, 2),
      p(2.5, 2.5, 3), p(3.5, 2.5, 3),
    ],
  },

  tower4: {
    id: 'tower4',
    name: 'Четыре этажа',
    positions: [
      ...ring(0, 0, 4, 4),
      ...rect(1.5, 1.5, 2, 2, 1),
      ...rect(1.5, 1.5, 2, 2, 2),
      ...rect(1.5, 1.5, 2, 2, 3),
    ],
  },

  tower5: {
    id: 'tower5',
    name: 'Пять этажей',
    positions: [
      ...ring(0, 0, 4, 4),
      ...rect(1.5, 1.5, 3, 2, 1),
      ...rect(1.5, 1.5, 2, 2, 2),
      ...rect(1.5, 1.5, 2, 2, 3),
      ...rect(1, 1, 2, 1, 4),
    ],
  },

  tower6: {
    id: 'tower6',
    name: 'Шесть этажей',
    positions: [
      ...ring(0, 0, 4, 4),
      ...rect(1.5, 1.5, 3, 2, 1),
      ...rect(1.5, 1.5, 2, 2, 2),
      ...rect(1.5, 1.5, 2, 2, 3),
      ...rect(1, 1, 2, 1, 4),
      ...rect(1, 1, 2, 1, 5),
    ],
  },

  keep5: {
    id: 'keep5',
    name: 'Пять башен',
    positions: [
      ...ring(0, 0, 4, 4),
      ...rect(1.5, 1.5, 3, 2, 1),
      ...rect(1.5, 1.5, 2, 2, 2),
      ...rect(1, 1, 2, 1, 3),
      ...rect(1, 1, 2, 1, 4),
    ],
  },

  spire6: {
    id: 'spire6',
    name: 'Шпиль',
    positions: [
      ...ring(0, 0, 5, 5),
      ...rect(1.5, 1.5, 2, 2, 1),
      ...rect(1.5, 1.5, 2, 2, 2),
      ...rect(1, 1, 2, 1, 3),
      ...rect(1, 1, 2, 1, 4),
      ...rect(1, 1, 2, 1, 5),
    ],
  },
};

export const LEVEL_LAYOUTS = Object.values(LAYOUTS);

export function floorsOf(layoutId: string): number {
  const layout = LAYOUTS[layoutId];
  if (!layout) return 1;
  return Math.max(...layout.positions.map((position) => position.z)) + 1;
}
