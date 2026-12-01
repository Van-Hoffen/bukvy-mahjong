import type { LayoutDef, Position } from './types';

const p = (x: number, y: number, z = 0): Position => ({ x, y, z });

const grid = (x0: number, y0: number, width: number, height: number, z = 0): Position[] =>
  Array.from({ length: height }, (_, row) =>
    Array.from({ length: width }, (_, col) => p(x0 + col, y0 + row, z)),
  ).flat();

function ring3x3(): Position[] {
  const out: Position[] = [];
  for (let y = 0; y < 3; y += 1) {
    for (let x = 0; x < 3; x += 1) {
      if (x === 1 && y === 1) continue;
      out.push(p(x, y));
    }
  }
  return out;
}

/**
 * Раскладки — «фигуры» из кубиков.
 * Координаты в условных клетках; кубик занимает [x, x+1] × [y, y+1].
 * Верхние слои могут стоять со сдвигом на полклетки — так получается пирамида.
 */
export const LAYOUTS: Record<string, LayoutDef> = {
  sun: {
    id: 'sun',
    name: 'Солнышко',
    positions: ring3x3(),
  },

  house: {
    id: 'house',
    name: 'Домик',
    positions: [
      // крыша
      p(2, 0), p(3, 0),
      // стены
      p(1, 1), p(2, 1), p(3, 1), p(4, 1),
      // основание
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

  pyramid: {
    id: 'pyramid',
    name: 'Пирамидка',
    positions: [
      // нижний ярус 4×3
      ...Array.from({ length: 3 }, (_, row) =>
        Array.from({ length: 4 }, (_, col) => p(1 + col, 1 + row, 0)),
      ).flat(),
      // верхний ярус 2×2 со сдвигом на полклетки
      p(2.5, 1.5, 1), p(3.5, 1.5, 1),
      p(2.5, 2.5, 1), p(3.5, 2.5, 1),
    ],
  },

  boat: {
    id: 'boat',
    name: 'Кораблик',
    positions: [
      // палуба
      p(2, 2), p(3, 2), p(4, 2), p(5, 2),
      // корпус
      p(0, 3), p(1, 3), p(2, 3), p(3, 3), p(4, 3), p(5, 3), p(6, 3), p(7, 3),
      p(1, 4), p(2, 4), p(3, 4), p(4, 4), p(5, 4), p(6, 4),
      // каюта
      p(3.5, 2, 1), p(4.5, 2, 1),
    ],
  },

  crystal: {
    id: 'crystal',
    name: 'Кристалл',
    positions: [
      p(2, 0), p(3, 0),
      p(1, 1), p(2, 1), p(3, 1), p(4, 1),
      p(0, 2), p(1, 2), p(2, 2), p(3, 2), p(4, 2), p(5, 2),
      p(0, 3), p(1, 3), p(2, 3), p(3, 3), p(4, 3), p(5, 3),
      p(1, 4), p(2, 4), p(3, 4), p(4, 4),
      p(2, 5), p(3, 5),
    ],
  },

  flower: {
    id: 'flower',
    name: 'Цветок',
    positions: [
      p(2, 0), p(3, 0),
      p(1, 1), p(2, 1), p(3, 1), p(4, 1),
      p(0, 2), p(1, 2), p(2, 2), p(3, 2), p(4, 2), p(5, 2),
      p(0, 3), p(1, 3), p(2, 3), p(3, 3), p(4, 3), p(5, 3),
      p(2, 4), p(3, 4),
    ],
  },

  butterfly: {
    id: 'butterfly',
    name: 'Бабочка',
    positions: [
      p(0, 0), p(1, 0), p(4, 0), p(5, 0),
      p(0, 1), p(1, 1), p(2, 1), p(3, 1), p(4, 1), p(5, 1),
      p(0, 2), p(1, 2), p(2, 2), p(3, 2), p(4, 2), p(5, 2),
      p(0, 3), p(1, 3), p(4, 3), p(5, 3),
    ],
  },

  tower: {
    id: 'tower',
    name: 'Башня',
    positions: [
      // основание 4×4
      ...Array.from({ length: 4 }, (_, row) =>
        Array.from({ length: 4 }, (_, col) => p(1 + col, 1 + row, 0)),
      ).flat(),
      // средний ярус 2×2
      p(2, 2, 1), p(3, 2, 1), p(2, 3, 1), p(3, 3, 1),
      // верхний ярус 2×2
      p(2, 2, 2), p(3, 2, 2), p(2, 3, 2), p(3, 3, 2),
    ],
  },

  mesa: {
    id: 'mesa',
    name: 'Плато',
    positions: [
      ...grid(1, 1, 4, 4, 0), // 16
      p(2.5, 2.5, 1), p(3.5, 2.5, 1), p(2.5, 3.5, 1), p(3.5, 3.5, 1), // 4
      p(2, 2, 2), p(3, 2, 2), p(2, 3, 2), p(3, 3, 2), // 4
    ],
  },

  pagoda: {
    id: 'pagoda',
    name: 'Пагода',
    positions: [
      ...grid(1, 1, 4, 4, 0), // 16
      p(2.5, 1.5, 1), p(3.5, 1.5, 1),
      p(2.5, 2.5, 1), p(3.5, 2.5, 1),
      p(2.5, 3.5, 1), p(3.5, 3.5, 1), // 6
      p(1.5, 2.5, 2), p(2.5, 2.5, 2), p(3.5, 2.5, 2),
      p(1.5, 1.5, 2), p(2.5, 1.5, 2), p(3.5, 1.5, 2), // 6
    ],
  },

  fortress: {
    id: 'fortress',
    name: 'Крепость',
    positions: [
      ...grid(1, 1, 5, 4, 0), // 20
      ...grid(2.5, 1.5, 2, 4, 1), // 8
    ],
  },

  canyon: {
    id: 'canyon',
    name: 'Ущелье',
    positions: [
      ...grid(1, 1, 5, 4, 0), // 20
      ...grid(2.5, 2.5, 3, 2, 1), // 6
    ],
  },

  pyramid30: {
    id: 'pyramid30',
    name: 'Большая пирамида',
    positions: [
      ...grid(1, 1, 5, 4, 0), // 20
      ...grid(1.5, 1.5, 3, 2, 1), // 6
      ...grid(2.5, 1.5, 2, 2, 2), // 4
    ],
  },

  temple: {
    id: 'temple',
    name: 'Храм',
    positions: [
      ...grid(1, 1, 6, 4, 0), // 24
      ...grid(2.5, 1.5, 3, 2, 1), // 6
    ],
  },

  stairs: {
    id: 'stairs',
    name: 'Лестница',
    positions: [
      ...grid(1, 1, 4, 4, 0), // 16
      ...grid(1.5, 1.5, 3, 2, 1), // 6
      ...grid(2.5, 2.5, 2, 2, 2), // 4
      p(2.5, 2.5, 3), p(3.5, 2.5, 3), // 2
    ],
  },
};

export const LEVEL_LAYOUTS = Object.values(LAYOUTS);
