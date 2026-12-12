import { ALPHABET_DATA } from './alphabet';
import type { Progress } from './types';

export interface DotsPoint {
  x: number;
  y: number;
}

export interface DotsLetter {
  points: DotsPoint[];
  edges: [number, number][];
}

export type DotsTemplates = Record<string, DotsLetter>;

export const DOTS_COLS = 12;
export const DOTS_ROWS = 16;
export const DOTS_STORAGE_KEY = 'bukvy.dots.v1';
export const DOTS_GATE_ANSWER = '56';
export const DOTS_EXPORT_FORMAT = 'bukvy-dots';
export const DOTS_EXPORT_VERSION = 1;

const ALPHABET_LETTERS = new Set(ALPHABET_DATA.map((item) => item.letter));

export function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export function dotsStarsForMistakes(mistakes: number): number {
  if (mistakes <= 0) return 3;
  if (mistakes <= 2) return 2;
  return 1;
}

/**
 * Качество начертания для учебного прогресса: 1 звезда — 1/3, 2 — 2/3,
 * 3 — 1. Это отдельная величина от кошелька звёзд «Точек».
 */
export function dotsDrawingQuality(stars: number): number {
  if (!Number.isFinite(stars)) return 0;
  return Math.max(0, Math.min(1, stars / 3));
}

export function validateDotsLetter(letter: DotsLetter): string | null {
  if (letter.points.length < 2) return 'Нужно хотя бы две точки';
  if (letter.edges.length < 1) return 'Нужна хотя бы одна линия';
  const seenPoints = new Set<string>();
  for (const point of letter.points) {
    if (
      !Number.isInteger(point.x) ||
      !Number.isInteger(point.y) ||
      point.x < 0 ||
      point.x > DOTS_COLS ||
      point.y < 0 ||
      point.y > DOTS_ROWS
    ) {
      return 'Точка вне сетки';
    }
    const key = `${point.x},${point.y}`;
    if (seenPoints.has(key)) return 'Две точки в одном месте';
    seenPoints.add(key);
  }
  const used = new Set<number>();
  const seenEdges = new Set<string>();
  for (const [a, b] of letter.edges) {
    if (a === b) return 'Линия не может соединять точку с собой';
    if (a < 0 || b < 0 || a >= letter.points.length || b >= letter.points.length) {
      return 'Линия ссылается на несуществующую точку';
    }
    const key = edgeKey(a, b);
    if (seenEdges.has(key)) return 'Такая линия уже есть';
    seenEdges.add(key);
    used.add(a);
    used.add(b);
  }
  if (used.size !== letter.points.length) return 'Есть точки без линий';
  return null;
}

function demo(): DotsTemplates {
  return {
    А: {
      points: [
        { x: 3, y: 14 },
        { x: 6, y: 2 },
        { x: 9, y: 14 },
        { x: 4, y: 9 },
        { x: 8, y: 9 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [3, 4],
      ],
    },
    О: {
      points: [
        { x: 6, y: 2 },
        { x: 9, y: 4 },
        { x: 10, y: 8 },
        { x: 9, y: 12 },
        { x: 6, y: 14 },
        { x: 3, y: 12 },
        { x: 2, y: 8 },
        { x: 3, y: 4 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 6],
        [6, 7],
        [7, 0],
      ],
    },
    М: {
      points: [
        { x: 2, y: 14 },
        { x: 2, y: 2 },
        { x: 6, y: 9 },
        { x: 10, y: 2 },
        { x: 10, y: 14 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
      ],
    },
  };
}

export const DOTS_DEMOS: DotsTemplates = demo();

function normalizeLetter(value: unknown): DotsLetter | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<DotsLetter>;
  if (!Array.isArray(raw.points) || !Array.isArray(raw.edges)) return null;
  const points = raw.points
    .filter(
      (point): point is DotsPoint =>
        Boolean(point) &&
        typeof point === 'object' &&
        typeof (point as DotsPoint).x === 'number' &&
        typeof (point as DotsPoint).y === 'number',
    )
    .map((point) => ({ x: Math.round(point.x), y: Math.round(point.y) }));
  const edges = raw.edges
    .filter(
      (edge): edge is [number, number] =>
        Array.isArray(edge) &&
        edge.length === 2 &&
        Number.isInteger(edge[0]) &&
        Number.isInteger(edge[1]),
    )
    .map((edge) => [edge[0], edge[1]] as [number, number]);
  const letter = { points, edges };
  return validateDotsLetter(letter) ? null : letter;
}

export function normalizeDotsTemplates(value: unknown): DotsTemplates {
  if (!value || typeof value !== 'object') return {};
  const raw = value as { letters?: unknown };
  if (!raw.letters || typeof raw.letters !== 'object') return {};
  const out: DotsTemplates = {};
  for (const [letter, data] of Object.entries(
    raw.letters as Record<string, unknown>,
  )) {
    if (letter.length !== 1 || !ALPHABET_LETTERS.has(letter)) continue;
    const normalized = normalizeLetter(data);
    if (normalized) out[letter] = normalized;
  }
  return out;
}

export function loadDotsTemplates(): DotsTemplates {
  try {
    const raw = window.localStorage.getItem(DOTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { letters?: unknown };
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !parsed.letters ||
        typeof parsed.letters !== 'object'
      ) {
        return demo();
      }
      return normalizeDotsTemplates(parsed);
    }
  } catch {
    // Повреждённое хранилище — работаем с демо.
  }
  return demo();
}

export function saveDotsTemplates(templates: DotsTemplates): void {
  try {
    window.localStorage.setItem(
      DOTS_STORAGE_KEY,
      JSON.stringify({ version: 1, letters: templates }),
    );
  } catch {
    // Приватный режим: шаблоны живут до перезагрузки.
  }
}

export interface DotsImport {
  templates: DotsTemplates;
  total: number;
  valid: number;
}

export function serializeDotsTemplates(
  templates: DotsTemplates,
  now: Date = new Date(),
): string {
  return JSON.stringify(
    {
      format: DOTS_EXPORT_FORMAT,
      version: DOTS_EXPORT_VERSION,
      exportedAt: now.toISOString(),
      letters: templates,
    },
    null,
    2,
  );
}

export function parseDotsTemplates(text: string): DotsImport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Файл не похож на JSON');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('В файле нет набора букв');
  }
  const raw = parsed as { letters?: unknown };
  if (!raw.letters || typeof raw.letters !== 'object') {
    throw new Error('В файле нет набора букв');
  }
  const total = Object.keys(raw.letters as Record<string, unknown>).length;
  const templates = normalizeDotsTemplates(parsed);
  const valid = Object.keys(templates).length;
  if (valid === 0) throw new Error('В файле нет валидных букв');
  return { templates, total, valid };
}

export function mergeDotsTemplates(
  current: DotsTemplates,
  imported: DotsTemplates,
): DotsTemplates {
  return { ...current, ...imported };
}

export interface DotsWinResult {
  bestStars: number;
  cleanCount: number;
  cleanToNextStar: number;
  /** Сколько звёзд уходит в общий кошелёк за третью чистую букву. */
  walletAdded: number;
}

export function countCleanDotsLetters(progress: Progress): number {
  return Object.values(progress.dots).filter((stars) => stars === 3).length;
}

export function recordDotsWin(
  progress: Progress,
  letter: string,
  stars: number,
): DotsWinResult {
  const previous = progress.dots[letter] ?? 0;
  const cleanBefore = countCleanDotsLetters(progress);
  const best = Math.max(previous, Math.max(1, Math.min(3, stars)));
  progress.dots[letter] = best;
  const cleanAfter = countCleanDotsLetters(progress);
  const cleanToNextStar = 3 - (cleanAfter % 3);
  return {
    bestStars: best,
    cleanCount: cleanAfter,
    cleanToNextStar,
    walletAdded: Math.floor(cleanAfter / 3) - Math.floor(cleanBefore / 3),
  };
}

/** Допуск, с которым точка считается лежащей на линии (в клетках). */
export const DOTS_LINE_TOLERANCE = 0.6;

export interface DotsTapResult {
  /** Непроведённые участки, которые нужно дорисовать. */
  edges: [number, number][];
  /** Всё, что покрывает тап, уже нарисовано. */
  already: boolean;
}

function distanceToLine(
  point: DotsPoint,
  a: DotsPoint,
  b: DotsPoint,
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  return Math.abs((point.x - a.x) * dy - (point.y - a.y) * dx) / length;
}

function projectionOnLine(
  point: DotsPoint,
  a: DotsPoint,
  b: DotsPoint,
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length2 = dx * dx + dy * dy;
  if (length2 === 0) return 0;
  return ((point.x - a.x) * dx + (point.y - a.y) * dy) / length2;
}

/**
 * Делит каждую линию в точках, которые лежат на ней. Это нужно только для
 * игры: ребёнок может вести длинную линию по частям через промежуточные точки.
 * Шаблон родителя и файл при этом не меняются.
 */
export function splitDotsEdges(letter: DotsLetter): DotsLetter {
  const edges: [number, number][] = [];
  const seen = new Set<string>();

  const add = (a: number, b: number): void => {
    const key = edgeKey(a, b);
    if (seen.has(key)) return;
    seen.add(key);
    edges.push([a, b]);
  };

  for (const [a, b] of letter.edges) {
    const start = letter.points[a];
    const end = letter.points[b];
    if (!start || !end) {
      add(a, b);
      continue;
    }
    const intermediate: Array<{ index: number; t: number }> = [];
    letter.points.forEach((point, index) => {
      if (index === a || index === b) return;
      const t = projectionOnLine(point, start, end);
      if (t <= 0.05 || t >= 0.95) return;
      if (distanceToLine(point, start, end) > DOTS_LINE_TOLERANCE) return;
      intermediate.push({ index, t });
    });
    intermediate.sort((left, right) => left.t - right.t);
    const chain = [a, ...intermediate.map((item) => item.index), b];
    for (let i = 0; i < chain.length - 1; i += 1) {
      const from = chain[i];
      const to = chain[i + 1];
      if (from !== undefined && to !== undefined) add(from, to);
    }
  }

  return { points: letter.points, edges };
}

/**
 * Разбирает тап «точка → точка». Если обе точки лежат на одной цепочке
 * коллинеарных линий, возвращает недостающие участки. Порядок и направление
 * рисования не важны; промежуточные точки можно пропускать или проходить.
 */
export function resolveDotsTap(
  letter: DotsLetter,
  from: number,
  to: number,
  drawn: ReadonlySet<string>,
): DotsTapResult | null {
  if (from === to) return null;
  const split = splitDotsEdges(letter);
  const a = split.points[from];
  const b = split.points[to];
  if (!a || !b) return null;

  const adjacency = new Map<number, number[]>();
  for (const [left, right] of split.edges) {
    const leftList = adjacency.get(left) ?? [];
    leftList.push(right);
    adjacency.set(left, leftList);
    const rightList = adjacency.get(right) ?? [];
    rightList.push(left);
    adjacency.set(right, rightList);
  }

  const visited = new Set<number>([from]);
  const path: [number, number][] = [];

  const dfs = (current: number): boolean => {
    if (current === to && path.length > 0) return true;
    const currentPoint = split.points[current];
    if (!currentPoint) return false;
    const currentProjection = projectionOnLine(currentPoint, a, b);
    for (const next of adjacency.get(current) ?? []) {
      if (visited.has(next)) continue;
      const nextPoint = split.points[next];
      if (!nextPoint) continue;
      if (distanceToLine(nextPoint, a, b) > DOTS_LINE_TOLERANCE) continue;
      if (projectionOnLine(nextPoint, a, b) <= currentProjection + 0.001) {
        continue;
      }
      visited.add(next);
      path.push([current, next]);
      if (dfs(next)) return true;
      path.pop();
      visited.delete(next);
    }
    return false;
  };

  if (!dfs(from)) return null;

  const missing = path.filter(([left, right]) => !drawn.has(edgeKey(left, right)));
  if (missing.length === 0) return { edges: [], already: true };
  return { edges: missing, already: false };
}
