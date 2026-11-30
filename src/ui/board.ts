import { boardBounds, isTileFree, type BoardBounds } from '../core/board';
import { displayLetter, letterAccent } from '../core/letters';
import type { Game } from '../core/game';
import type { Tile } from '../core/types';

export interface BoardCallbacks {
  sound: (
    name: 'select' | 'click' | 'match' | 'blocked' | 'shuffle' | 'knock' | 'win',
  ) => void;
  /** Вызывается после анимации пары. Можно вернуть Promise — поле подождёт. */
  onMatch?: (pair: [Tile, Tile]) => Promise<void> | void;
  onWin: () => void;
  onProgress: () => void;
}

/** Кубик уже, чем клетка: длинные стороны — левая и правая. */
const X_STEP = 0.8;
const Y_STEP = 1;
const TILE_W = 0.78;
const TILE_H = 0.96;

const FLIGHT_MS = 520;
const COLLAPSE_MS = 240;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export class BoardView {
  private readonly root: HTMLElement;
  private readonly game: Game;
  private readonly callbacks: BoardCallbacks;
  private readonly bounds: BoardBounds;

  private readonly tileEls = new Map<number, HTMLButtonElement>();
  private blockedIds = new Set<number>();

  private resizeObserver: ResizeObserver | null = null;
  private frame = 0;
  private busy = false;
  private destroyed = false;
  private syncedFree = false;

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
    this.syncedFree = true;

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
        void this.handleMatch(result.pair);
        break;
      case 'ignored':
        break;
    }
  }

  private async handleMatch(pair: [Tile, Tile]): Promise<void> {
    this.busy = true;
    this.callbacks.sound('match');
    this.callbacks.onProgress();

    for (const tile of pair) {
      const el = this.tileEls.get(tile.id);
      if (!el) continue;
      el.classList.remove('is-selected', 'is-hint');
      el.disabled = true;
    }

    await this.flyPair(pair);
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

    try {
      await this.callbacks.onMatch?.(pair);
    } finally {
      if (!this.destroyed) {
        this.busy = false;
        if (this.game.status === 'won') {
          window.setTimeout(() => {
            if (!this.destroyed) this.callbacks.onWin();
          }, 180);
        }
      }
    }
  }

  /**
   * Кубики взлетают к верхнему краю поля, сталкиваются и исчезают.
   * Возвращает Promise, когда анимация закончена.
   */
  private async flyPair(pair: [Tile, Tile]): Promise<void> {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      await wait(180);
      return;
    }

    const items = pair
      .map((tile) => this.tileEls.get(tile.id))
      .filter((el): el is HTMLButtonElement => Boolean(el))
      .map((el) => ({
        el,
        cx: el.offsetLeft + el.offsetWidth / 2,
        cy: el.offsetTop + el.offsetHeight / 2,
      }))
      .sort((a, b) => a.cx - b.cx);

    if (items.length < 2) {
      await wait(FLIGHT_MS);
      return;
    }

    const boardW = this.root.clientWidth;
    const tileW = items[0].el.offsetWidth;
    const tileH = items[0].el.offsetHeight;
    const targetX = boardW / 2;
    const targetY = tileH / 2 + 8;
    const targetXs = [targetX - tileW * 0.42, targetX + tileW * 0.42];

    const flights = items.map((item, index) => {
      const dx = targetXs[index] - item.cx;
      const dy = targetY - item.cy;
      item.el.classList.add('is-flying');
      item.el.style.zIndex = '1600';
      return {
        el: item.el,
        dx,
        dy,
        animation: item.el.animate(
          [
            { transform: 'translate(0, 0) scale(1)', opacity: 1 },
            {
              transform: `translate(${dx * 0.62}px, ${dy * 0.78 - 28}px) scale(1.14)`,
              opacity: 1,
              offset: 0.62,
            },
            {
              transform: `translate(${dx}px, ${dy}px) scale(1.02)`,
              opacity: 1,
            },
          ],
          {
            duration: FLIGHT_MS,
            easing: 'cubic-bezier(.22,.72,.2,1)',
            fill: 'forwards',
          },
        ),
      };
    });

    await Promise.all(flights.map(({ animation }) => animation.finished.catch(() => {})));
    if (this.destroyed) return;

    this.callbacks.sound('knock');
    this.spawnImpact(targetX, targetY);

    await Promise.all(
      flights.map(({ el, dx, dy }) =>
        el
          .animate(
            [
              {
                transform: `translate(${dx}px, ${dy}px) scale(1.02)`,
                opacity: 1,
              },
              {
                transform: `translate(${dx}px, ${dy}px) scale(0.18)`,
                opacity: 0,
              },
            ],
            { duration: COLLAPSE_MS, easing: 'ease-in', fill: 'forwards' },
          )
          .finished.catch(() => {}),
      ),
    );
  }

  private spawnImpact(x: number, y: number): void {
    const impact = document.createElement('span');
    impact.className = 'impact';
    impact.style.left = `${x}px`;
    impact.style.top = `${y}px`;
    for (let index = 0; index < 6; index += 1) {
      const spark = document.createElement('i');
      const angle = (Math.PI * 2 * index) / 6 + Math.random() * 0.4;
      const distance = 22 + Math.random() * 18;
      spark.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
      spark.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
      impact.append(spark);
    }
    this.root.append(impact);
    window.setTimeout(() => impact.remove(), 700);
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

    const unitW = (this.bounds.width - 1) * X_STEP + TILE_W;
    const unitH = (this.bounds.height - 1) * Y_STEP + TILE_H;
    const cell = Math.max(
      30,
      Math.min(availableWidth / unitW, availableHeight / unitH),
    );

    this.root.style.width = `${unitW * cell + pad * 2}px`;
    this.root.style.height = `${unitH * cell + pad * 2}px`;
    this.root.style.setProperty('--cell', `${cell}px`);
    this.root.classList.add('is-ready');

    const tileW = TILE_W * cell;
    const tileH = TILE_H * cell;
    const insetX = (X_STEP * cell - tileW) / 2;
    const insetY = (Y_STEP * cell - tileH) / 2;

    for (const tile of this.game.tiles) {
      const el = this.tileEls.get(tile.id);
      if (!el) continue;
      el.style.width = `${tileW}px`;
      el.style.height = `${tileH}px`;
      el.style.left = `${
        pad +
        (tile.x - this.bounds.minX) * X_STEP * cell +
        insetX -
        tile.z * cell * 0.03
      }px`;
      el.style.top = `${
        pad +
        (tile.y - this.bounds.minY) * Y_STEP * cell +
        insetY -
        tile.z * cell * 0.1
      }px`;
      el.style.fontSize = `${
        tileW * (tile.letter.length > 1 ? 0.46 : 0.66)
      }px`;
      el.style.zIndex = String(
        100 + tile.z * 100 + Math.round((tile.y - this.bounds.minY) * 2),
      );
      el.style.setProperty('--z', String(tile.z));
    }
  }

  private setTileContent(el: HTMLButtonElement, tile: Tile): void {
    const isSyllable = tile.letter.length > 1;
    el.dataset.letter = tile.letter;
    el.dataset.case = tile.faceCase;
    el.style.setProperty('--accent', letterAccent(tile.letter));
    el.setAttribute(
      'aria-label',
      `${isSyllable ? 'Слог' : 'Буква'} ${tile.letter}${
        tile.faceCase === 'lower' ? ', строчная' : ''
      }`,
    );
    el.innerHTML = `<span class="tile-letter">${displayLetter(
      tile.letter,
      tile.faceCase,
    )}</span>`;
    el.classList.toggle('is-lower', tile.faceCase === 'lower');
    el.classList.toggle('is-syllable', isSyllable);
  }

  private syncSelection(): void {
    for (const [id, el] of this.tileEls) {
      el.classList.toggle('is-selected', this.game.selectedId === id);
    }
  }

  private syncFreeStates(): void {
    const nowBlocked = new Set<number>();

    for (const [id, el] of this.tileEls) {
      const tile = this.game.tiles.find((item) => item.id === id);
      const blocked = Boolean(
        tile && !tile.removed && !isTileFree(tile, this.game.tiles),
      );

      if (blocked) nowBlocked.add(id);
      el.classList.toggle('is-blocked', blocked);
      el.setAttribute('aria-disabled', blocked ? 'true' : 'false');

      if (this.syncedFree && !blocked && this.blockedIds.has(id)) {
        el.classList.remove('is-freed');
        void el.offsetWidth;
        el.classList.add('is-freed');
        window.setTimeout(() => el.classList.remove('is-freed'), 750);
      }
    }

    this.blockedIds = nowBlocked;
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
