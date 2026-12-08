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

export function recordDotsWin(
  progress: Progress,
  letter: string,
  stars: number,
): number {
  const previous = progress.dots[letter] ?? 0;
  const best = Math.max(previous, Math.max(1, Math.min(3, stars)));
  progress.dots[letter] = best;
  return best - previous;
}
