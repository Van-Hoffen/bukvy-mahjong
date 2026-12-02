import { boardBounds, isTileFree, type BoardBounds } from '../core/board';
import { displayLetter, letterAccent, tokenLines } from '../core/letters';
import type { Game } from '../core/game';
import type { PickResult, Tile } from '../core/types';

export interface BoardCallbacks {
  sound: (
    name:
      | 'select'
      | 'click'
      | 'match'
      | 'blocked'
      | 'shuffle'
      | 'knock'
      | 'shatter'
      | 'win',
  ) => void;
  /** Вызывается после разрушения пары. Можно вернуть Promise — поле подождёт. */
  onMatch?: (pair: [Tile, Tile]) => Promise<void> | void;
  /** Кубик вытеснен из лотка — переполнение. */
  onMiss?: (tile: Tile) => void;
  /** Игра сама перемешала кубики, потому что не осталось ходов. */
  onReshuffle?: () => void;
  onWin: () => void;
  onProgress: () => void;
}

type AnimatedPick = Exclude<PickResult, { type: 'blocked' } | { type: 'ignored' }>;

const X_STEP = 0.8;
const Y_STEP = 1;
const TILE_W = 0.78;
const TILE_H = 0.96;
const TRAY_SLOTS = 4;

function tileFontRatio(tile: Tile): number {
  if (tile.face === 'picture') return 0.62;
  if (tile.letter.length === 1) return 0.66;
  if (tile.letter.length === 2) return 0.46;
  if (tile.letter.length === 3) return 0.32;
  const lines = tokenLines(tile.letter);
  const longest = Math.max(...lines.map((line) => line.length));
  if (longest <= 2) return 0.38;
  if (longest === 3) return 0.34;
  return 0.29;
}

export class BoardView {
  private readonly boardEl: HTMLElement;
  private readonly trayEl: HTMLElement;
  private readonly game: Game;
  private readonly callbacks: BoardCallbacks;
  private readonly bounds: BoardBounds;

  private readonly tileEls = new Map<number, HTMLButtonElement>();
  private readonly trayEls = new Map<number, HTMLButtonElement>();
  private traySlots: HTMLElement[] = [];
  private blockedIds = new Set<number>();

  private resizeObserver: ResizeObserver | null = null;
  private trayObserver: ResizeObserver | null = null;
  private frame = 0;
  private busy = false;
  private destroyed = false;
  private pickQueue: AnimatedPick[] = [];
  private syncedFree = false;

  constructor(
    boardEl: HTMLElement,
    trayEl: HTMLElement,
    game: Game,
    callbacks: BoardCallbacks,
  ) {
    this.boardEl = boardEl;
    this.trayEl = trayEl;
    this.game = game;
    this.callbacks = callbacks;
    this.bounds = boardBounds(game.level);
  }

  mount(): void {
    this.boardEl.innerHTML = '';
    this.boardEl.classList.add('board');
    this.boardEl.setAttribute('aria-label', `Поле «${this.game.level.name}»`);
    this.traySlots = Array.from(
      this.trayEl.querySelectorAll<HTMLElement>('.tray-slot'),
    ).slice(0, TRAY_SLOTS);

    for (const tile of this.game.tiles) {
      this.ensureBoardTile(tile);
    }
    this.renderTray();

    this.layout();
    this.syncSelection();
    this.syncFreeStates();
    this.syncedFree = true;

    if (this.boardEl.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.scheduleLayout());
      this.resizeObserver.observe(this.boardEl.parentElement);
    }
    this.trayObserver = new ResizeObserver(() => this.scheduleLayout());
    this.trayObserver.observe(this.trayEl);
    window.addEventListener('resize', this.scheduleLayout);
  }

  destroy(): void {
    this.destroyed = true;
    this.pickQueue = [];
    this.resizeObserver?.disconnect();
    this.trayObserver?.disconnect();
    window.removeEventListener('resize', this.scheduleLayout);
    if (this.frame) cancelAnimationFrame(this.frame);
  }

  flashHint(boardIds: number[], trayId?: number): void {
    const all: HTMLElement[] = [];
    for (const id of boardIds) {
      const el = this.tileEls.get(id);
      if (el) all.push(el);
    }
    if (trayId !== undefined) {
      const el = this.trayEls.get(trayId);
      if (el) all.push(el);
    }

    for (const el of all) {
      el.classList.remove('is-hint');
      void el.offsetWidth;
      el.classList.add('is-hint');
    }
    window.setTimeout(() => {
      for (const el of all) el.classList.remove('is-hint');
    }, 1900);
  }

  /** Бонус «Вернуть из домика»: возвращает кубик на поле. */
  returnFromHouse(id: number): boolean {
    if (this.busy || this.destroyed || this.game.status === 'won') return false;
    const tile = this.game.returnFromTray(id);
    if (!tile) return false;
    this.busy = true;
    void this.animateTrayToBoard(tile).then(() => {
      if (this.destroyed) return;
      this.busy = false;
      this.syncFreeStates();
    });
    return true;
  }

  /** Полная перерисовка после перемешивания/возврата лотка. */
  refreshAll(animate = false): void {
    const trayIds = new Set(this.game.tray.map((tile) => tile.id));
    const activeIds = new Set<number>();

    for (const tile of this.game.tiles) {
      if (tile.removed && !trayIds.has(tile.id)) {
        const el = this.tileEls.get(tile.id);
        el?.remove();
        this.tileEls.delete(tile.id);
        continue;
      }
      activeIds.add(tile.id);
      const el = this.ensureBoardTile(tile);
      el.classList.toggle('is-in-tray', trayIds.has(tile.id));
      el.disabled = trayIds.has(tile.id);
      if (!trayIds.has(tile.id) && animate) {
        el.classList.remove('is-new');
        void el.offsetWidth;
        el.classList.add('is-new');
        window.setTimeout(() => el.classList.remove('is-new'), 700);
      }
    }

    this.renderTray();
    this.layout();
    this.syncSelection();
    this.syncFreeStates();
    this.syncedFree = true;
  }

  private handleBoardClick(id: number): void {
    if (this.destroyed || this.game.status === 'won') return;
    if (this.pickQueue.length >= 4) return;

    const result = this.game.pick(id);
    if (result.type === 'blocked') {
      this.callbacks.sound('blocked');
      this.nope(id);
      return;
    }
    if (result.type === 'ignored') return;

    // Состояние игры обновляется сразу, а анимации идут очередью:
    // можно выбрать следующий кубик, пока предыдущая пара ещё стукается.
    this.syncFreeStates();
    this.pickQueue.push(result);
    if (!this.busy) void this.drainPicks();
  }

  private async drainPicks(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.pickQueue.length > 0 && !this.destroyed) {
        const result = this.pickQueue.shift();
        if (result) await this.animatePick(result);
      }

      if (!this.destroyed) {
        // Перемешиваем только когда очередь анимаций опустела,
        // иначе можно перепутать кубики, которые уже выбраны.
        const reshuffled = this.game.ensurePlayable();
        if (reshuffled) {
          this.callbacks.sound('shuffle');
          this.callbacks.onReshuffle?.();
          this.refreshAll(true);
        }
        if (this.game.status === 'won') {
          window.setTimeout(() => {
            if (!this.destroyed) this.callbacks.onWin();
          }, 180);
        }
      }
    } finally {
      this.busy = false;
    }
  }

  private async animatePick(result: AnimatedPick): Promise<void> {
    const picked = result.type === 'pair' ? result.pair[1] : result.tile;
    const boardEl = this.tileEls.get(picked.id);
    if (boardEl) {
      boardEl.classList.add('is-in-tray');
      boardEl.disabled = true;
    }
    this.syncFreeStates();

    if (result.type === 'tray' && result.returned) {
      await this.animateTrayToBoard(result.returned);
      this.callbacks.onMiss?.(result.returned);
    }

    const slot = this.firstFreeSlot();
    await this.animateBoardToTray(picked, slot);

    if (result.type === 'tray') return;

    const pair = result.pair;
    const firstEl = this.trayEls.get(pair[0].id);
    const secondEl = this.trayEls.get(pair[1].id);
    if (firstEl && secondEl) {
      await this.animatePair(firstEl, secondEl);
    }

    for (const tile of pair) {
      this.removeTrayTile(tile.id);
      const el = this.tileEls.get(tile.id);
      el?.remove();
      this.tileEls.delete(tile.id);
    }

    this.callbacks.onProgress();
    await this.callbacks.onMatch?.(pair);
  }

  private async animateBoardToTray(tile: Tile, slot: number): Promise<void> {
    const boardEl = this.tileEls.get(tile.id);
    const slotEl = this.traySlots[slot];
    if (!boardEl || !slotEl) {
      this.createTrayTile(tile, slot);
      return;
    }

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      this.createTrayTile(tile, slot);
      return;
    }

    const from = boardEl.getBoundingClientRect();
    const to = slotEl.getBoundingClientRect();
    const clone = this.createFlightClone(tile, from);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const scaleX = to.width / from.width;
    const scaleY = to.height / from.height;

    await clone
      .animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: 1 },
          {
            transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 36}px) scale(1.04)`,
            opacity: 1,
            offset: 0.55,
          },
          {
            transform: `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`,
            opacity: 1,
          },
        ],
        { duration: 430, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' },
      )
      .finished.catch(() => {});

    clone.remove();
    if (!this.destroyed) this.createTrayTile(tile, slot);
  }

  private async animateTrayToBoard(tile: Tile): Promise<void> {
    const trayEl = this.trayEls.get(tile.id);
    const boardEl = this.ensureBoardTile(tile);
    if (!trayEl || !boardEl) {
      this.showBoardTile(tile);
      this.removeTrayTile(tile.id);
      return;
    }

    const from = trayEl.getBoundingClientRect();
    const to = boardEl.getBoundingClientRect();
    const clone = this.createFlightClone(tile, from);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const scaleX = to.width / from.width;
    const scaleY = to.height / from.height;

    await clone
      .animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: 1 },
          {
            transform: `translate(${dx * 0.6}px, ${dy * 0.6 - 30}px) scale(1.04)`,
            opacity: 1,
            offset: 0.6,
          },
          {
            transform: `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`,
            opacity: 1,
          },
        ],
        { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' },
      )
      .finished.catch(() => {});

    clone.remove();
    this.removeTrayTile(tile.id);
    this.showBoardTile(tile);
  }

  private async animatePair(
    firstEl: HTMLButtonElement,
    secondEl: HTMLButtonElement,
  ): Promise<void> {
    const trayRect = this.trayEl.getBoundingClientRect();
    const leftMode = window.matchMedia(
      '(min-width: 900px) and (orientation: landscape)',
    ).matches;
    const tileW = firstEl.offsetWidth;
    const tileH = firstEl.offsetHeight;
    const centerX = trayRect.left + trayRect.width / 2;
    const centerY = trayRect.top + trayRect.height / 2;

    const items = [firstEl, secondEl]
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return { el, cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
      })
      .sort((a, b) => (leftMode ? a.cy - b.cy : a.cx - b.cx));

    const targets = leftMode
      ? [
          { x: centerX + tileW * 0.85, y: centerY - tileH * 0.55 },
          { x: centerX + tileW * 0.85, y: centerY + tileH * 0.55 },
        ]
      : [
          { x: centerX - tileW * 0.55, y: centerY - tileH * 0.72 },
          { x: centerX + tileW * 0.55, y: centerY - tileH * 0.72 },
        ];

    const duration = 920;
    const animations = items.map((item, index) => {
      const target = targets[index];
      const sign = index === 0 ? -1 : 1;
      const dx = target.x - item.cx;
      const dy = target.y - item.cy;
      // Кубики встречаются краями, а не накладываются друг на друга.
      const collide = leftMode
        ? { x: centerX + tileW * 0.85, y: centerY + sign * (tileH * 0.5) }
        : { x: centerX + sign * (tileW * 0.5), y: target.y };
      const apart = leftMode
        ? { x: collide.x, y: collide.y + sign * 14 }
        : { x: collide.x + sign * 14, y: collide.y };

      item.el.classList.add('is-flying');
      item.el.style.zIndex = '2200';
      return {
        el: item.el,
        animation: item.el.animate(
          [
            { transform: 'translate(0, 0) scale(1)', offset: 0 },
            {
              transform: `translate(${dx}px, ${dy}px) scale(1.04)`,
              offset: 0.3,
            },
            {
              transform: `translate(${dx}px, ${dy}px) scale(1.04)`,
              offset: 0.42,
            },
            {
              transform: `translate(${apart.x - item.cx}px, ${apart.y - item.cy}px) scale(1.04)`,
              offset: 0.52,
            },
            {
              transform: `translate(${collide.x - item.cx}px, ${collide.y - item.cy}px) scale(1.07)`,
              offset: 0.62,
            },
            {
              transform: `translate(${apart.x - item.cx}px, ${apart.y - item.cy}px) scale(1.04)`,
              offset: 0.72,
            },
            {
              transform: `translate(${collide.x - item.cx}px, ${collide.y - item.cy}px) scale(1.09)`,
              offset: 0.82,
            },
            {
              transform: `translate(${collide.x - item.cx}px, ${collide.y - item.cy}px) scale(1.09)`,
              offset: 1,
            },
          ],
          { duration, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' },
        ),
      };
    });

    window.setTimeout(() => {
      if (this.destroyed) return;
      this.callbacks.sound('knock');
    }, duration * 0.62);

    window.setTimeout(() => {
      if (this.destroyed) return;
      const impactX = leftMode ? centerX + tileW * 0.85 : centerX;
      const impactY = leftMode ? centerY : targets[0].y;
      this.callbacks.sound('shatter');
      this.spawnShatter(
        impactX,
        impactY,
        firstEl.style.getPropertyValue('--accent'),
      );
    }, duration * 0.82);

    await Promise.all(
      animations.map(({ animation }) => animation.finished.catch(() => {})),
    );
  }

  private spawnShatter(x: number, y: number, accent: string): void {
    const layer = document.createElement('div');
    layer.className = 'shatter-layer';
    layer.style.left = '0';
    layer.style.top = '0';
    document.body.append(layer);

    const impact = document.createElement('span');
    impact.className = 'shatter-impact';
    impact.style.left = `${x}px`;
    impact.style.top = `${y}px`;
    layer.append(impact);

    const colors = ['#fffdf4', '#f0e2c2', '#5a9370', accent || '#f0b64a'];
    for (let index = 0; index < 18; index += 1) {
      const shard = document.createElement('i');
      shard.className = 'shard';
      shard.style.left = `${x}px`;
      shard.style.top = `${y}px`;
      shard.style.width = `${5 + Math.random() * 8}px`;
      shard.style.height = `${7 + Math.random() * 12}px`;
      shard.style.background = colors[index % colors.length];
      shard.style.setProperty('--dx', `${(Math.random() - 0.5) * 260}px`);
      shard.style.setProperty(
        '--dy',
        `${window.innerHeight - y + 80 + Math.random() * 120}px`,
      );
      shard.style.setProperty('--rot', `${(Math.random() - 0.5) * 900}deg`);
      shard.style.animationDelay = `${Math.random() * 0.12}s`;
      shard.style.animationDuration = `${0.75 + Math.random() * 0.5}s`;
      layer.append(shard);
    }

    window.setTimeout(() => layer.remove(), 1600);
  }

  private createFlightClone(
    tile: Tile,
    rect: DOMRect,
  ): HTMLButtonElement {
    const clone = document.createElement('button');
    clone.type = 'button';
    clone.className = 'tile flight-tile';
    clone.style.left = `${rect.left}px`;
    clone.style.top = `${rect.top}px`;
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
    clone.style.fontSize = `${rect.width * tileFontRatio(tile)}px`;
    clone.style.setProperty('--cell', `${rect.width}px`);
    this.setTileContent(clone, tile);
    document.body.append(clone);
    return clone;
  }

  private ensureBoardTile(tile: Tile): HTMLButtonElement {
    const existing = this.tileEls.get(tile.id);
    if (existing) {
      this.setTileContent(existing, tile);
      return existing;
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tile';
    button.dataset.id = String(tile.id);
    button.addEventListener('click', () => this.handleBoardClick(tile.id));
    this.setTileContent(button, tile);
    this.boardEl.append(button);
    this.tileEls.set(tile.id, button);
    return button;
  }

  private renderTray(): void {
    for (const el of this.trayEls.values()) el.remove();
    this.trayEls.clear();
    for (let index = 0; index < this.game.tray.length; index += 1) {
      this.createTrayTile(this.game.tray[index], index);
    }
    this.positionTrayTiles();
  }

  private createTrayTile(tile: Tile, slot: number): void {
    this.removeTrayTile(tile.id);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tile tray-tile';
    button.dataset.id = String(tile.id);
    button.dataset.slot = String(slot);
    button.classList.add('is-in-house');
    button.setAttribute('aria-label', `Кубик в домике: ${tile.letter}`);
    this.setTileContent(button, tile);
    this.trayEl.append(button);
    this.trayEls.set(tile.id, button);
    this.positionTrayTiles();
  }

  private removeTrayTile(id: number): void {
    this.trayEls.get(id)?.remove();
    this.trayEls.delete(id);
  }

  private showBoardTile(tile: Tile): void {
    const el = this.ensureBoardTile(tile);
    el.classList.remove('is-in-tray');
    el.disabled = false;
    this.setTileContent(el, tile);
    this.syncFreeStates();
  }

  private firstFreeSlot(): number {
    const used = new Set<number>();
    for (const el of this.trayEls.values()) {
      used.add(Number(el.dataset.slot));
    }
    for (let index = 0; index < TRAY_SLOTS; index += 1) {
      if (!used.has(index)) return index;
    }
    return 0;
  }

  private scheduleLayout = (): void => {
    if (this.frame || this.destroyed) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.layout();
    });
  };

  private layout(): void {
    const parent = this.boardEl.parentElement;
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

    this.boardEl.style.width = `${unitW * cell + pad * 2}px`;
    this.boardEl.style.height = `${unitH * cell + pad * 2}px`;
    this.boardEl.style.setProperty('--cell', `${cell}px`);
    this.boardEl.classList.add('is-ready');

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
        tile.z * cell * 0.05
      }px`;
      el.style.top = `${
        pad +
        (tile.y - this.bounds.minY) * Y_STEP * cell +
        insetY -
        tile.z * cell * 0.14
      }px`;
      el.style.fontSize = `${tileW * tileFontRatio(tile)}px`;
      el.style.zIndex = String(
        100 + tile.z * 100 + Math.round((tile.y - this.bounds.minY) * 2),
      );
      el.style.setProperty('--z', String(tile.z));
    }

    this.positionTrayTiles();
  }

  private positionTrayTiles(): void {
    for (const [id, el] of this.trayEls) {
      const slotIndex = Number(el.dataset.slot ?? 0);
      const slot = this.traySlots[slotIndex];
      if (!slot) continue;
      const width = slot.offsetWidth;
      const height = slot.offsetHeight;
      el.style.width = `${width}px`;
      el.style.height = `${height}px`;
      el.style.left = `${slot.offsetLeft}px`;
      el.style.top = `${slot.offsetTop}px`;
      const tile = this.game.tiles.find((item) => item.id === id);
      el.style.fontSize = `${width * (tile ? tileFontRatio(tile) : 0.46)}px`;
      el.style.setProperty('--cell', `${width}px`);
      el.style.zIndex = '10';
    }
  }

  private setTileContent(el: HTMLButtonElement, tile: Tile): void {
    el.dataset.letter = tile.letter;
    el.dataset.case = tile.faceCase;
    el.dataset.face = tile.face;
    el.style.setProperty('--accent', letterAccent(tile.letter));

    if (tile.face === 'picture') {
      el.setAttribute('aria-label', `Картинка: ${tile.letter}`);
      el.innerHTML = `<span class="tile-picture">${tile.picture ?? '?'}</span>`;
      el.classList.remove('is-lower', 'is-syllable', 'is-word');
      el.classList.add('is-picture');
      return;
    }

    const isWord = tile.letter.length >= 3;
    const isSyllable = tile.letter.length > 1;
    const shown = displayLetter(tile.letter, tile.faceCase);
    const lines = tokenLines(shown);
    el.setAttribute(
      'aria-label',
      `${isWord ? 'Слово' : isSyllable ? 'Слог' : 'Буква'} ${tile.letter}${
        tile.faceCase === 'lower' ? ', строчная' : ''
      }`,
    );
    el.innerHTML = `<span class="tile-letter${
      lines.length > 1 ? ' is-stacked' : ''
    }">${lines.map((line) => `<span>${line}</span>`).join('')}</span>`;
    el.classList.toggle('is-lower', tile.faceCase === 'lower');
    el.classList.toggle('is-syllable', isSyllable);
    el.classList.toggle('is-word', isWord);
    el.classList.remove('is-picture');
  }

  private syncSelection(): void {
    // Выбор на поле больше не нужен: кубик сразу уходит в лоток.
  }

  private syncFreeStates(): void {
    const nowBlocked = new Set<number>();

    for (const [id, el] of this.tileEls) {
      const tile = this.game.tiles.find((item) => item.id === id);
      if (!tile || tile.removed) {
        el.classList.remove('is-blocked');
        continue;
      }
      const blocked = !isTileFree(tile, this.game.tiles);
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
