import raw from './word-hints.json';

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

export const WORD_HINTS = raw as unknown as Record<string, WordHint>;

export function wordHint(token: string): WordHint | undefined {
  return WORD_HINTS[token];
}
