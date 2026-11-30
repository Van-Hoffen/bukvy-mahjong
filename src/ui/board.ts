import { boardBounds, isTileFree, type BoardBounds } from '../core/board';
import { displayLetter, letterAccent } from '../core/letters';
import { LAYOUTS } from '../core/layouts';
import type { Game } from '../core/game';
import type { Tile } from '../core/types';

export interface BoardCallbacks {
  sound: (name: 'select' | 'click' | 'match' | 'blocked' | 'shuffle' | 'win') => void;
  onWin: () => void;
  onProgress: () => void;
}

const MATCH_ANIMATION_MS = 420;

export class BoardView {
  private readonly root: HTMLElement;
  private readonly game: Game;
  private readonly callbacks: BoardCallbacks;
  private readonly bounds: BoardBounds;

  private readonly tileEls = new Map<number, HTMLButtonElement>();
  private readonly silhouetteEls: HTMLElement[] = [];

  private resizeObserver: ResizeObserver | null = null;
  private frame = 0;
  private busy = false;
  private destroyed = false;

  constructor(root: HTMLElement, game: Game, callbacks: BoardCallbacks) {
    this.root = root;
    this.game = game;
    this.callbacks = callbacks;
    this.bounds = boardBounds(game.level);
  }

  mount(): void {
    this.root.innerHTML = '';
    this.root.classList.add('board');
    this.root.setAttribute('aria-label', `Поле «${this.game.level.name}»`);

    const silhouette = document.createElement('div');
    silhouette.className = 'silhouette-layer';
    silhouette.setAttribute('aria-hidden', 'true');

    const layout = LAYOUTS[this.game.level.layoutId];
    for (const position of layout.positions) {
      const cell = document.createElement('span');
      cell.className = 'silhouette-tile';
      cell.dataset.x = String(position.x);
      cell.dataset.y = String(position.y);
      cell.dataset.z = String(position.z);
      silhouette.append(cell);
      this.silhouetteEls.push(cell);
    }
    this.root.append(silhouette);

    for (const tile of this.game.tiles) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tile';
      button.dataset.id = String(tile.id);
      button.addEventListener('click', () => this.handleClick(tile.id));
      this.setTileContent(button, tile);
      this.tileEls.set(tile.id, button);
      this.root.append(button);
    }

    this.layout();
    this.syncSelection();
    this.syncFreeStates();

    if (this.root.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.scheduleLayout());
      this.resizeObserver.observe(this.root.parentElement);
    }
    window.addEventListener('resize', this.scheduleLayout);
  }

  destroy(): void {
    this.destroyed = true;
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.scheduleLayout);
    if (this.frame) cancelAnimationFrame(this.frame);
  }

  flashHint(ids: [number, number]): void {
    for (const id of ids) {
      const el = this.tileEls.get(id);
      if (!el) continue;
      el.classList.remove('is-hint');
      void el.offsetWidth;
      el.classList.add('is-hint');
    }
    window.setTimeout(() => {
      for (const id of ids) this.tileEls.get(id)?.classList.remove('is-hint');
    }, 1900);
  }

  refreshTiles(animate = false): void {
    for (const tile of this.game.tiles) {
      const el = this.tileEls.get(tile.id);
      if (!el) continue;
      if (tile.removed) {
        el.remove();
        this.tileEls.delete(tile.id);
        continue;
      }
      this.setTileContent(el, tile);
      if (animate) {
        el.classList.remove('is-new');
        void el.offsetWidth;
        el.classList.add('is-new');
        window.setTimeout(() => el.classList.remove('is-new'), 700);
      }
    }
    this.syncSelection();
    this.syncFreeStates();
  }

  private handleClick(id: number): void {
    if (this.busy || this.destroyed || this.game.status === 'won') return;

    const result = this.game.select(id);
    switch (result.type) {
      case 'select':
        this.callbacks.sound('select');
        this.syncSelection();
        break;
      case 'deselect':
        this.callbacks.sound('click');
        this.syncSelection();
        break;
      case 'switch':
        this.callbacks.sound('click');
        this.syncSelection();
        break;
      case 'blocked':
        this.callbacks.sound('blocked');
        this.nope(result.tile.id);
        break;
      case 'match':
        this.handleMatch(result.pair);
        break;
      case 'ignored':
        break;
    }
  }

  private handleMatch(pair: [Tile, Tile]): void {
    this.busy = true;
    this.callbacks.sound('match');
    this.callbacks.onProgress();

    for (const tile of pair) {
      const el = this.tileEls.get(tile.id);
      if (!el) continue;
      el.classList.remove('is-selected', 'is-hint');
      el.classList.add('is-matched');
      el.disabled = true;
    }

    window.setTimeout(() => {
      if (this.destroyed) return;
      for (const tile of pair) {
        this.tileEls.get(tile.id)?.remove();
        this.tileEls.delete(tile.id);
      }

      const reshuffled = this.game.ensurePlayable();
      if (reshuffled) {
        this.callbacks.sound('shuffle');
        this.refreshTiles(true);
      }

      this.syncSelection();
      this.syncFreeStates();
      this.busy = false;

      if (this.game.status === 'won') {
        window.setTimeout(() => {
          if (!this.destroyed) this.callbacks.onWin();
        }, 240);
      }
    }, MATCH_ANIMATION_MS);
  }

  private scheduleLayout = (): void => {
    if (this.frame || this.destroyed) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.layout();
    });
  };

  private layout(): void {
    const parent = this.root.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;

    const pad = Math.max(10, Math.min(rect.width, rect.height) * 0.035);
    const availableWidth = Math.max(1, rect.width - pad * 2);
    const availableHeight = Math.max(1, rect.height - pad * 2);
    const cell = Math.max(
      26,
      Math.min(availableWidth / this.bounds.width, availableHeight / this.bounds.height),
    );

    this.root.style.width = `${this.bounds.width * cell + pad * 2}px`;
    this.root.style.height = `${this.bounds.height * cell + pad * 2}px`;
    this.root.style.setProperty('--cell', `${cell}px`);
    this.root.classList.add('is-ready');

    const tileSize = cell * 0.9;
    const inset = (cell - tileSize) / 2;

    for (const tile of this.game.tiles) {
      const el = this.tileEls.get(tile.id);
      if (!el) continue;
      this.positionTile(
        el,
        tile.x - this.bounds.minX,
        tile.y - this.bounds.minY,
        tile.z,
        cell,
        pad,
        tileSize,
        inset,
      );
      el.style.fontSize = `${tileSize * 0.52}px`;
      el.style.zIndex = String(
        100 + tile.z * 100 + Math.round((tile.y - this.bounds.minY) * 2),
      );
      el.style.setProperty('--z', String(tile.z));
    }

    for (const silhouetteEl of this.silhouetteEls) {
      const x = Number(silhouetteEl.dataset.x ?? 0) - this.bounds.minX;
      const y = Number(silhouetteEl.dataset.y ?? 0) - this.bounds.minY;
      const z = Number(silhouetteEl.dataset.z ?? 0);
      this.positionTile(
        silhouetteEl,
        x,
        y,
        z,
        cell,
        pad,
        tileSize * 0.94,
        (cell - tileSize * 0.94) / 2,
      );
      silhouetteEl.style.zIndex = '1';
    }
  }

  private positionTile(
    el: HTMLElement,
    x: number,
    y: number,
    z: number,
    cell: number,
    pad: number,
    size: number,
    inset: number,
  ): void {
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.left = `${pad + x * cell + inset}px`;
    el.style.top = `${pad + y * cell + inset - z * cell * 0.035}px`;
  }

  private setTileContent(el: HTMLButtonElement, tile: Tile): void {
    el.dataset.letter = tile.letter;
    el.dataset.case = tile.faceCase;
    el.style.setProperty('--accent', letterAccent(tile.letter));
    el.setAttribute(
      'aria-label',
      `Буква ${tile.letter}${tile.faceCase === 'lower' ? ', строчная' : ''}`,
    );
    el.innerHTML = `<span class="tile-letter">${displayLetter(
      tile.letter,
      tile.faceCase,
    )}</span>`;
    el.classList.toggle('is-lower', tile.faceCase === 'lower');
  }

  private syncSelection(): void {
    for (const [id, el] of this.tileEls) {
      el.classList.toggle('is-selected', this.game.selectedId === id);
    }
  }

  private syncFreeStates(): void {
    for (const [id, el] of this.tileEls) {
      const tile = this.game.tiles.find((item) => item.id === id);
      const blocked = Boolean(
        this.game.blocking && tile && !tile.removed && !isTileFree(tile, this.game.tiles),
      );
      el.classList.toggle('is-blocked', blocked);
      el.setAttribute('aria-disabled', blocked ? 'true' : 'false');
    }
  }

  private nope(id: number): void {
    const el = this.tileEls.get(id);
    if (!el) return;
    el.classList.remove('is-nope');
    void el.offsetWidth;
    el.classList.add('is-nope');
    window.setTimeout(() => el.classList.remove('is-nope'), 420);
  }
}
