import type {
  FaceCase,
  GeneratedBoard,
  LevelDef,
  Pair,
  Slot,
  Tile,
} from './types';
import { LAYOUTS } from './layouts';

const EPS = 1e-6;

/** Пересекаются ли площади двух кубиков (по горизонтали). */
export function overlaps(a: Slot, b: Slot): boolean {
  return Math.abs(a.x - b.x) < 1 - EPS && Math.abs(a.y - b.y) < 1 - EPS;
}

export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function randomOf<T>(items: T[], rng: () => number = Math.random): T {
  if (items.length === 0) throw new Error('Нельзя выбрать из пустого списка');
  return items[Math.floor(rng() * items.length)];
}

function verticalOverlap(a: Slot, b: Slot): boolean {
  return a.y < b.y + 1 - EPS && a.y + 1 > b.y + EPS;
}

/**
 * Свободен ли кубик по правилам маджонга:
 * сверху ничего не лежит, и хотя бы один бок открыт.
 * `slots` — только оставшиеся (не удалённые) кубики.
 */
export function isSlotFree(slot: Slot, slots: Slot[]): boolean {
  const others = slots.filter((s) => s.id !== slot.id);
  if (others.some((s) => s.z > slot.z && overlaps(s, slot))) return false;

  const sameLayer = others.filter((s) => s.z === slot.z && verticalOverlap(s, slot));
  const left = sameLayer.some(
    (s) => s.x < slot.x - EPS && s.x + 1 >= slot.x - EPS,
  );
  const right = sameLayer.some(
    (s) => s.x > slot.x + EPS && s.x <= slot.x + 1 + EPS,
  );
  return !(left && right);
}

export function isTileFree(tile: Tile, tiles: Tile[]): boolean {
  const active = tiles.filter((t) => !t.removed);
  return isSlotFree(tile, active);
}

interface Assignment {
  pairs: Pair[];
  cases: Map<number, FaceCase>;
}

/**
 * Ищет порядок удаления пар, при котором на каждом шаге оба кубика свободны.
 * Нужен для гарантии решаемости, особенно для высоких башен.
 */
function findRemovalSequence(
  slots: Slot[],
  rng: () => number,
): Array<[Slot, Slot]> | null {
  const indexById = new Map<number, number>(
    slots.map((slot, index) => [slot.id, index]),
  );
  const failed = new Set<number>();
  const allMask = (1 << slots.length) - 1;

  const search = (mask: number): Array<[Slot, Slot]> | null => {
    if (mask === 0) return [];
    if (failed.has(mask)) return null;

    const remaining = slots.filter((_, index) => mask & (1 << index));
    const free = remaining.filter((slot) => isSlotFree(slot, remaining));
    if (free.length < 2) {
      failed.add(mask);
      return null;
    }

    const candidates: Array<[Slot, Slot]> = [];
    for (let i = 0; i < free.length; i += 1) {
      for (let j = i + 1; j < free.length; j += 1) {
        candidates.push([free[i], free[j]]);
      }
    }

    // Сначала пробуем пары с самым «первым» свободным кубиком, затем остальные.
    const priority = candidates.filter(([a]) => a.id === free[0].id);
    const rest = shuffle(
      candidates.filter(([a]) => a.id !== free[0].id),
      rng,
    );
    for (const [a, b] of [...shuffle(priority, rng), ...rest]) {
      const nextMask =
        mask &
        ~(1 << (indexById.get(a.id) ?? 0)) &
        ~(1 << (indexById.get(b.id) ?? 0));
      const tail = search(nextMask);
      if (tail) return [[a, b], ...tail];
    }

    failed.add(mask);
    return null;
  };

  return search(allMask);
}

/**
 * Собирает пары «обратным ходом»: на каждом шаге берём два свободных
 * кубика и назначаем им букву. Такой порядок гарантированно решаем.
 */
function assignPairs(
  slots: Slot[],
  letters: string[],
  mixedCase: boolean,
  rng: () => number,
): Assignment {
  if (slots.length !== letters.length * 2) {
    throw new Error(
      `Кубиков ${slots.length}, а букв ${letters.length}: нужно ровно в два раза больше кубиков`,
    );
  }

  const sequence = findRemovalSequence(slots, rng);
  if (!sequence) {
    throw new Error('Не удалось найти решаемый порядок для раскладки');
  }

  const shuffledLetters = shuffle(letters, rng);
  const pairs: Pair[] = [];
  const cases = new Map<number, FaceCase>();

  for (let index = 0; index < sequence.length; index += 1) {
    const [a, b] = sequence[index];
    const letter = shuffledLetters[index];
    pairs.push({ letter, a: a.id, b: b.id });

    if (mixedCase) {
      const aUpper = rng() < 0.5;
      cases.set(a.id, aUpper ? 'upper' : 'lower');
      cases.set(b.id, aUpper ? 'lower' : 'upper');
    } else {
      cases.set(a.id, 'upper');
      cases.set(b.id, 'upper');
    }
  }

  return { pairs, cases };
}

export function createBoard(
  level: LevelDef,
  rng: () => number = Math.random,
): GeneratedBoard {
  const layout = LAYOUTS[level.layoutId];
  if (!layout) throw new Error(`Неизвестная раскладка: ${level.layoutId}`);

  const slots: Slot[] = layout.positions.map((position, id) => ({ ...position, id }));
  const { pairs, cases } = assignPairs(slots, level.letters, level.mixedCase, rng);

  const letterById = new Map<number, string>();
  for (const pair of pairs) {
    letterById.set(pair.a, pair.letter);
    letterById.set(pair.b, pair.letter);
  }

  const pictureById = new Map<number, string>();
  if (level.picturePairs) {
    for (const pair of pairs) {
      const picture = level.picturePairs[pair.letter];
      if (!picture) continue;
      const slotId = rng() < 0.5 ? pair.a : pair.b;
      pictureById.set(slotId, picture);
    }
  }

  const tiles: Tile[] = slots.map((slot) => ({
    ...slot,
    letter: letterById.get(slot.id) ?? '',
    faceCase: cases.get(slot.id) ?? 'upper',
    face: pictureById.has(slot.id) ? 'picture' : 'token',
    picture: pictureById.get(slot.id),
    removed: false,
  }));

  return { tiles, solution: pairs };
}

/** Все доступные сейчас пары: оба кубика должны быть свободны. */
export function availablePairs(tiles: Tile[]): Array<[Tile, Tile]> {
  const active = tiles.filter((tile) => !tile.removed);
  const groups = new Map<string, Tile[]>();

  for (const tile of active) {
    const list = groups.get(tile.letter);
    if (list) list.push(tile);
    else groups.set(tile.letter, [tile]);
  }

  const result: Array<[Tile, Tile]> = [];
  for (const list of groups.values()) {
    const candidates = list.filter((tile) => isTileFree(tile, tiles));
    if (candidates.length >= 2) {
      result.push([candidates[0], candidates[1]]);
    }
  }
  return result;
}

export function hintPair(
  tiles: Tile[],
  rng: () => number = Math.random,
): [Tile, Tile] | null {
  const pairs = availablePairs(tiles);
  return pairs.length > 0 ? randomOf(pairs, rng) : null;
}

/**
 * Перемешивает буквы между оставшимися кубиками, сохраняя решаемость.
 * Нужно только для классических правил, когда свободных пар не осталось.
 */
export function reshuffleRemaining(
  tiles: Tile[],
  mixedCase: boolean,
  rng: () => number = Math.random,
): boolean {
  const active = tiles.filter((tile) => !tile.removed);
  if (active.length === 0) return false;

  const counts = new Map<string, number>();
  for (const tile of active) {
    counts.set(tile.letter, (counts.get(tile.letter) ?? 0) + 1);
  }

  const pairLetters: string[] = [];
  for (const [letter, count] of counts) {
    if (count % 2 !== 0) return false;
    for (let i = 0; i < count / 2; i += 1) pairLetters.push(letter);
  }

  const slots: Slot[] = active.map((tile) => ({
    id: tile.id,
    x: tile.x,
    y: tile.y,
    z: tile.z,
  }));

  const { pairs, cases } = assignPairs(
    slots,
    shuffle(pairLetters, rng),
    mixedCase,
    rng,
  );

  const byId = new Map<number, Tile>(active.map((tile) => [tile.id, tile]));
  for (const pair of pairs) {
    const a = byId.get(pair.a);
    const b = byId.get(pair.b);
    if (!a || !b) return false;
    a.letter = pair.letter;
    b.letter = pair.letter;
    a.faceCase = cases.get(a.id) ?? 'upper';
    b.faceCase = cases.get(b.id) ?? 'upper';
  }

  return true;
}

export interface BoardBounds {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

export function boardBounds(level: LevelDef): BoardBounds {
  const layout = LAYOUTS[level.layoutId];
  if (!layout || layout.positions.length === 0) {
    throw new Error(`Пустая раскладка: ${level.layoutId}`);
  }
  const xs = layout.positions.map((position) => position.x);
  const ys = layout.positions.map((position) => position.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    minX,
    minY,
    width: Math.max(...xs) + 1 - minX,
    height: Math.max(...ys) + 1 - minY,
  };
}
