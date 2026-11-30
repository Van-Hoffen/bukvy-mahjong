import {
  availablePairs,
  createBoard,
  hintPair,
  isTileFree,
  reshuffleRemaining,
} from './board';
import type { LevelDef, SelectResult, Tile } from './types';

export interface HintResult {
  ids: [number, number] | null;
  reshuffled: boolean;
}

export class Game {
  readonly level: LevelDef;
  readonly blocking: boolean;
  readonly tiles: Tile[];

  selectedId: number | null = null;
  hintsUsed = 0;
  reshuffles = 0;
  status: 'playing' | 'won' = 'playing';

  private readonly rng: () => number;

  constructor(level: LevelDef, blocking: boolean, rng: () => number = Math.random) {
    this.level = level;
    this.blocking = blocking;
    this.rng = rng;
    this.tiles = createBoard(level, rng).tiles;
  }

  get activeTiles(): Tile[] {
    return this.tiles.filter((tile) => !tile.removed);
  }

  get totalPairs(): number {
    return this.tiles.length / 2;
  }

  get pairsLeft(): number {
    return this.activeTiles.length / 2;
  }

  select(id: number): SelectResult {
    if (this.status === 'won') return { type: 'ignored' };

    const tile = this.tiles.find((item) => item.id === id && !item.removed);
    if (!tile) return { type: 'ignored' };

    if (this.blocking && !isTileFree(tile, this.tiles)) {
      return { type: 'blocked', tile };
    }

    if (this.selectedId === null) {
      this.selectedId = id;
      return { type: 'select', tile };
    }

    if (this.selectedId === id) {
      this.selectedId = null;
      return { type: 'deselect', tile };
    }

    const previous = this.tiles.find(
      (item) => item.id === this.selectedId && !item.removed,
    );
    if (!previous) {
      this.selectedId = id;
      return { type: 'select', tile };
    }

    if (previous.letter === tile.letter) {
      previous.removed = true;
      tile.removed = true;
      this.selectedId = null;
      if (this.activeTiles.length === 0) this.status = 'won';
      return { type: 'match', pair: [previous, tile] };
    }

    // Не ошибка: просто переключаем выбор на новую букву.
    this.selectedId = id;
    return { type: 'switch', previous, tile };
  }

  hint(): HintResult {
    const reshuffled = this.ensurePlayable();
    const pair = hintPair(this.tiles, this.blocking, this.rng);
    if (!pair) return { ids: null, reshuffled };
    this.hintsUsed += 1;
    return { ids: [pair[0].id, pair[1].id], reshuffled };
  }

  /** Если по классическим правилам ходов нет — перемешиваем. */
  ensurePlayable(): boolean {
    if (this.status === 'won') return false;
    if (!this.blocking) return false;
    if (this.activeTiles.length === 0) return false;
    if (availablePairs(this.tiles, true).length > 0) return false;

    const ok = reshuffleRemaining(this.tiles, this.level.mixedCase, this.rng);
    if (ok) {
      this.reshuffles += 1;
      this.selectedId = null;
    }
    return ok;
  }

  stars(): number {
    if (this.hintsUsed === 0) return 3;
    if (this.hintsUsed <= 2) return 2;
    return 1;
  }
}
