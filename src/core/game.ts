import {
  availablePairs,
  createBoard,
  hintPair,
  isTileFree,
  reshuffleRemaining,
} from './board';
import type { LevelDef, PickResult, Tile } from './types';

export interface HintResult {
  boardIds: number[];
  trayId?: number;
  reshuffled: boolean;
}

export class Game {
  readonly level: LevelDef;
  readonly tiles: Tile[];
  tray: Tile[] = [];

  hintsUsed = 0;
  reshuffles = 0;
  misses = 0;
  matchedPairs = 0;
  status: 'playing' | 'won' = 'playing';

  private readonly rng: () => number;

  constructor(level: LevelDef, rng: () => number = Math.random) {
    this.level = level;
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
    return this.totalPairs - this.matchedPairs;
  }

  /**
   * Ребёнок выбрал кубик на поле. Свободный кубик уходит в лоток.
   * Если в лотке уже есть такая же буква — образуется пара.
   */
  pick(id: number): PickResult {
    if (this.status === 'won') return { type: 'ignored' };

    const tile = this.tiles.find((item) => item.id === id && !item.removed);
    if (!tile) return { type: 'ignored' };
    if (!isTileFree(tile, this.tiles)) return { type: 'blocked', tile };

    tile.removed = true;

    const other = this.tray.find((item) => item.letter === tile.letter);
    if (other) {
      this.tray = this.tray.filter((item) => item.id !== other.id);
      this.matchedPairs += 1;
      if (this.activeTiles.length === 0 && this.tray.length === 0) {
        this.status = 'won';
      }
      return { type: 'pair', pair: [other, tile] };
    }

    this.tray.push(tile);

    // Домик на 4 места. Если четвёртая плитка не образовала пару —
    // это потеря сердечка; пятой плитки в домике нет.
    let returned: Tile | undefined;
    if (this.tray.length >= 4) {
      returned = this.tray.shift();
      if (returned) {
        returned.removed = false;
        this.misses += 1;
      }
    }

    return { type: 'tray', tile, returned };
  }

  /** Вернуть кубик из лотка на поле (нажатие на кубик в лотке). */
  returnFromTray(id: number): Tile | null {
    const index = this.tray.findIndex((tile) => tile.id === id);
    if (index < 0) return null;
    const [tile] = this.tray.splice(index, 1);
    tile.removed = false;
    return tile;
  }

  hint(): HintResult {
    const reshuffled = this.ensurePlayable();

    for (const trayTile of this.tray) {
      const match = this.activeTiles.find(
        (tile) =>
          tile.letter === trayTile.letter && isTileFree(tile, this.tiles),
      );
      if (match) {
        this.hintsUsed += 1;
        return { boardIds: [match.id], trayId: trayTile.id, reshuffled };
      }
    }

    const pair = hintPair(this.tiles, this.rng);
    if (!pair) return { boardIds: [], reshuffled };
    this.hintsUsed += 1;
    return { boardIds: [pair[0].id, pair[1].id], reshuffled };
  }

  /** Бонус «Перемешать»: меняет лица, сохраняя конфигурацию и решаемость. */
  shuffleBoard(): boolean {
    if (this.status !== 'playing' || this.tray.length > 0) return false;
    const ok = reshuffleRemaining(this.tiles, this.level, this.rng);
    if (ok) this.reshuffles += 1;
    return ok;
  }

  /** Если ходов нет: возвращает лоток на поле и/или перемешивает. */
  ensurePlayable(): boolean {
    if (this.status === 'won') return false;
    if (availablePairs(this.tiles).length > 0) return false;
    if (this.trayMatchExists()) return false;

    let changed = false;
    if (this.tray.length > 0) {
      for (const tile of this.tray) tile.removed = false;
      this.tray = [];
      changed = true;
      if (availablePairs(this.tiles).length > 0) return true;
    }

    const ok = reshuffleRemaining(this.tiles, this.level, this.rng);
    if (ok) this.reshuffles += 1;
    return changed || ok;
  }

  stars(strict = true): number {
    const misses = strict ? this.misses : 0;
    if (this.hintsUsed === 0 && misses === 0) return 3;
    if (this.hintsUsed <= 2 && misses <= 1) return 2;
    return 1;
  }

  private trayMatchExists(): boolean {
    if (this.tray.length === 0) return false;
    return this.tray.some((trayTile) =>
      this.activeTiles.some(
        (tile) =>
          tile.letter === trayTile.letter && isTileFree(tile, this.tiles),
      ),
    );
  }
}
