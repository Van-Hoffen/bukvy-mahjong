import raw from './word-hints.json';
import variantsRaw from './word-variants.json';
import pictureRaw from './picture-hints.json';

export interface WordHint {
  /** Слово для показа и озвучки. */
  word: string;
  /** Индекс первой буквы/слога, которую подчёркиваем. */
  start: number;
  /** Сколько символов подчеркнуть. */
  length: number;
  /** Имя файла в public/voice/words (без расширения) или null. */
  audio: string | null;
}

export const WORD_HINTS = {
  ...(raw as unknown as Record<string, WordHint>),
  ...(pictureRaw as unknown as Record<string, WordHint>),
};
export const WORD_VARIANTS = variantsRaw as unknown as Record<
  string,
  WordHint[]
>;

export function wordHint(token: string): WordHint | undefined {
  return WORD_HINTS[token];
}

/** Случайное слово из всех вариантов токена. */
export function pickWordHint(
  token: string,
  rng: () => number = Math.random,
): WordHint | undefined {
  const list: WordHint[] = [];
  const primary = WORD_HINTS[token];
  if (primary) list.push(primary);
  const variants = WORD_VARIANTS[token] ?? [];
  list.push(...variants);
  if (list.length === 0) return undefined;
  return list[Math.floor(rng() * list.length)];
}
