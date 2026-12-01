/** Базовые типы игры «Буквы — маджонг-азбука». */

export type FaceCase = 'upper' | 'lower';

/** Позиция кубика на сетке. Кубик занимает квадрат [x, x+1] × [y, y+1]. */
export interface Position {
  x: number;
  y: number;
  z: number;
}

export interface Slot extends Position {
  id: number;
}

export interface Tile extends Slot {
  letter: string;
  faceCase: FaceCase;
  removed: boolean;
}

export interface LayoutDef {
  id: string;
  name: string;
  /** Кубики раскладки. Количество должно быть чётным. */
  positions: Position[];
}

export interface LevelDef {
  id: string;
  name: string;
  layoutId: string;
  /** По одной букве на пару. */
  letters: string[];
  /** true — в паре заглавная и строчная; false — обе заглавные. */
  mixedCase: boolean;
}

export interface Pair {
  letter: string;
  a: number;
  b: number;
}

export interface GeneratedBoard {
  tiles: Tile[];
  /** Один из возможных порядков решения (в обратном порядке удаления). */
  solution: Pair[];
}

export type SelectResult =
  | { type: 'select'; tile: Tile }
  | { type: 'deselect'; tile: Tile }
  | { type: 'switch'; previous: Tile; tile: Tile }
  | { type: 'blocked'; tile: Tile }
  | { type: 'match'; pair: [Tile, Tile] }
  | { type: 'ignored' };

export interface Progress {
  /** id уровня → максимум звёзд (1–3). */
  completed: Record<string, number>;
  settings: {
    sound: boolean;
    /** Проговаривать букву/слог после собранной пары. */
    voice: boolean;
    /** Показывать карточку «Повтори» и ждать подтверждения. */
    askRepeat: boolean;
    /** Скорость воспроизведения буквы/слога (0.7–1.15). */
    voiceRate: number;
    /** Текст поощрения для системного голоса. */
    praiseText: string;
    /** Своя запись поощрения (data URL) или null. */
    praiseAudio: string | null;
    /** Хвалить после каждой пары, а не только в конце уровня. */
    praiseEveryPair: boolean;
  };
}
