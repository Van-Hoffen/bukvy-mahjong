import { Sfx } from './core/audio';
import { Game } from './core/game';
import { letterAccent } from './core/letters';
import { LEVELS } from './core/levels';
import { LAYOUTS } from './core/layouts';
import {
  firstUnfinishedIndex,
  isLevelUnlocked,
  loadProgress,
  recordWin,
  resetProgress,
  saveProgress,
  totalStars,
} from './core/storage';
import type { LevelDef, Progress } from './core/types';
import { BoardView } from './ui/board';
import { icon } from './ui/icons';

type Screen = 'home' | 'levels' | 'game' | 'settings';
type SoundName = 'select' | 'click' | 'match' | 'blocked' | 'shuffle' | 'win';

const DECOR_TILES = [
  { letter: 'А', style: 'left:7%;top:16%;--rot:-11deg;--delay:0s' },
  { letter: 'М', style: 'left:14%;top:70%;--rot:8deg;--delay:1.1s' },
  { letter: 'О', style: 'right:9%;top:20%;--rot:12deg;--delay:.6s' },
  { letter: 'У', style: 'right:14%;top:72%;--rot:-7deg;--delay:1.7s' },
  { letter: 'Б', style: 'left:4%;top:44%;--rot:6deg;--delay:2.1s' },
  { letter: 'В', style: 'right:5%;top:47%;--rot:-9deg;--delay:.3s' },
];

export class App {
  private progress: Progress;
  private readonly sfx: Sfx;

  private game: Game | null = null;
  private board: BoardView | null = null;
  private screen: Screen = 'home';
  private currentLevelIndex = 0;

  private resetArmed = false;
  private resetTimer = 0;

  constructor(private readonly root: HTMLElement) {
    this.progress = loadProgress();
    this.sfx = new Sfx(this.progress.settings.sound);

    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('change', this.onChange);
    window.addEventListener('pointerdown', () => this.sfx.unlock(), { once: true });

    this.render();
  }

  private onClick = (event: MouseEvent): void => {
    const target = (event.target as HTMLElement | null)?.closest(
      '[data-action]',
    ) as HTMLElement | null;
    if (!target) return;

    const action = target.dataset.action;
    switch (action) {
      case 'play': {
        this.startLevel(firstUnfinishedIndex(LEVELS, this.progress));
        break;
      }
      case 'levels':
        this.show('levels');
        break;
      case 'settings':
        this.show('settings');
        break;
      case 'home':
      case 'back':
        this.show('home');
        break;
      case 'start-level': {
        const index = Number(target.dataset.level);
        if (!Number.isInteger(index) || !LEVELS[index]) return;
        if (!isLevelUnlocked(index, LEVELS, this.progress)) {
          this.sfx.blocked();
          target.classList.remove('is-shake');
          void target.offsetWidth;
          target.classList.add('is-shake');
          window.setTimeout(() => target.classList.remove('is-shake'), 460);
          return;
        }
        this.startLevel(index);
        break;
      }
      case 'hint':
        this.useHint();
        break;
      case 'sound':
        this.setSound(!this.progress.settings.sound);
        break;
      case 'replay':
        this.startLevel(this.currentLevelIndex);
        break;
      case 'next': {
        const next = this.currentLevelIndex + 1;
        if (next < LEVELS.length) this.startLevel(next);
        else this.show('levels');
        break;
      }
      case 'reset':
        this.handleReset();
        break;
      default:
        break;
    }
  };

  private onChange = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (!input || input.type !== 'checkbox') return;

    if (input.dataset.setting === 'sound') {
      this.setSound(input.checked);
      return;
    }

    if (input.dataset.setting === 'classic') {
      this.progress.settings.classicRules = input.checked;
      saveProgress(this.progress);
      this.sfx.click();
    }
  };

  private show(screen: Screen): void {
    this.screen = screen;
    this.render();
  }

  private startLevel(index: number): void {
    const level = LEVELS[index];
    if (!level) return;
    if (index > 0 && !isLevelUnlocked(index, LEVELS, this.progress)) return;
    this.currentLevelIndex = index;
    this.screen = 'game';
    this.render();
  }

  private render(): void {
    this.destroyBoard();
    this.root.innerHTML = '';

    switch (this.screen) {
      case 'home':
        this.root.innerHTML = this.homeTemplate();
        break;
      case 'levels':
        this.root.innerHTML = this.levelsTemplate();
        break;
      case 'settings':
        this.root.innerHTML = this.settingsTemplate();
        break;
      case 'game':
        this.renderGame();
        break;
    }
  }

  private destroyBoard(): void {
    this.board?.destroy();
    this.board = null;
    this.game = null;
  }

  private renderGame(): void {
    const level = LEVELS[this.currentLevelIndex];
    if (!level) {
      this.screen = 'home';
      this.root.innerHTML = this.homeTemplate();
      return;
    }

    let game: Game;
    try {
      game = new Game(level, this.progress.settings.classicRules);
    } catch (error) {
      console.error('Не удалось собрать поле', error);
      this.screen = 'home';
      this.root.innerHTML = this.homeTemplate();
      return;
    }

    this.game = game;
    this.root.innerHTML = this.gameTemplate(level);

    const boardEl = this.root.querySelector<HTMLElement>('#board');
    if (!boardEl) return;

    this.board = new BoardView(boardEl, game, {
      sound: (name) => this.playSound(name),
      onWin: () => this.finishLevel(),
      onProgress: () => this.updateMeter(),
    });
    this.board.mount();
    this.updateMeter();
  }

  private finishLevel(): void {
    if (!this.game) return;
    if (this.root.querySelector('[data-overlay]')) return;

    const stars = this.game.stars();
    const level = this.game.level;
    this.progress = recordWin(this.progress, level.id, stars);
    this.sfx.win();
    this.showWinOverlay(level, stars);
  }

  private useHint(): void {
    if (!this.game || !this.board) return;

    const result = this.game.hint();
    if (result.reshuffled) {
      this.board.refreshTiles(true);
      this.sfx.shuffle();
      this.showToast('Кубики перемешались');
    }
    if (result.ids) {
      this.board.flashHint(result.ids);
      this.sfx.hint();
    } else {
      this.sfx.blocked();
    }
  }

  private updateMeter(): void {
    const game = this.game;
    if (!game) return;

    const meter = this.root.querySelector<HTMLElement>('#pairs-meter');
    if (meter) {
      const total = game.totalPairs;
      const done = total - game.pairsLeft;
      meter.innerHTML = Array.from(
        { length: total },
        (_, index) => `<span class="meter-dot${index < done ? ' is-done' : ''}"></span>`,
      ).join('');
      meter.setAttribute('aria-label', `Собрано ${done} из ${total} пар`);
    }

    const tip = this.root.querySelector<HTMLElement>('#game-tip');
    if (tip) {
      tip.textContent =
        game.pairsLeft === 0
          ? 'Фигура собрана!'
          : `Осталось пар: ${game.pairsLeft}`;
    }
  }

  private setSound(enabled: boolean): void {
    if (this.progress.settings.sound === enabled) return;
    this.progress.settings.sound = enabled;
    saveProgress(this.progress);
    this.sfx.setEnabled(enabled);
    if (enabled) this.sfx.click();

    this.root
      .querySelectorAll<HTMLButtonElement>('[data-action="sound"]')
      .forEach((button) => {
        button.innerHTML = enabled ? icon('sound') : icon('soundOff');
        button.setAttribute(
          'aria-label',
          enabled ? 'Выключить звук' : 'Включить звук',
        );
      });

    const checkbox = this.root.querySelector<HTMLInputElement>(
      '[data-setting="sound"]',
    );
    if (checkbox) checkbox.checked = enabled;
  }

  private handleReset(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.screen = 'settings';
      this.render();
      this.showToast('Нажми ещё раз, чтобы сбросить');
      window.clearTimeout(this.resetTimer);
      this.resetTimer = window.setTimeout(() => {
        this.resetArmed = false;
        if (this.screen === 'settings') this.render();
      }, 4000);
      return;
    }

    this.resetArmed = false;
    window.clearTimeout(this.resetTimer);
    this.progress = resetProgress();
    this.sfx.click();
    this.render();
    this.showToast('Прогресс сброшен');
  }

  private playSound(name: SoundName): void {
    switch (name) {
      case 'select':
        this.sfx.select();
        break;
      case 'click':
        this.sfx.click();
        break;
      case 'match':
        this.sfx.match();
        break;
      case 'blocked':
        this.sfx.blocked();
        break;
      case 'shuffle':
        this.sfx.shuffle();
        break;
      case 'win':
        this.sfx.win();
        break;
    }
  }

  private showToast(text: string): void {
    document.querySelectorAll('.toast').forEach((toast) => toast.remove());
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = text;
    document.body.append(toast);
    window.setTimeout(() => toast.remove(), 1900);
  }

  private showWinOverlay(level: LevelDef, stars: number): void {
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;

    const hasNext = this.currentLevelIndex + 1 < LEVELS.length;
    const nextButton = hasNext
      ? `<button type="button" class="round-btn primary" data-action="next" aria-label="Следующий уровень" title="Дальше">${icon('next')}</button>`
      : `<button type="button" class="round-btn primary" data-action="levels" aria-label="К уровням" title="К уровням">${icon('grid')}</button>`;

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="overlay" data-overlay data-stars="${stars}" role="dialog" aria-modal="true" aria-label="Уровень пройден">
        <div class="win-card">
          <div class="win-badge">${icon('sparkle')}</div>
          <div class="win-stars">${this.starsMarkup(stars)}</div>
          <h2>Молодец!</h2>
          <p>Фигура «${level.name}» собрана</p>
          <div class="win-figure" aria-hidden="true">${this.layoutPreview(level)}</div>
          <div class="win-actions">
            <button type="button" class="round-btn" data-action="replay" aria-label="Ещё раз" title="Ещё раз">${icon('replay')}</button>
            ${nextButton}
            <button type="button" class="round-btn" data-action="home" aria-label="Домой" title="Домой">${icon('home')}</button>
          </div>
        </div>
      </div>
      `,
    );

    const overlay = screen.querySelector<HTMLElement>('[data-overlay]');
    if (!overlay) return;

    this.spawnConfetti(overlay, 14 * stars);
    window.setTimeout(() => {
      overlay.querySelector<HTMLButtonElement>('button')?.focus();
    }, 120);
  }

  private spawnConfetti(overlay: HTMLElement, count: number): void {
    const colors = ['#d95f4b', '#3f9a70', '#f0b64a', '#e8ae4f', '#f8f2df'];
    for (let index = 0; index < count; index += 1) {
      const piece = document.createElement('span');
      piece.className = 'confetti';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colors[index % colors.length];
      piece.style.width = `${6 + Math.random() * 6}px`;
      piece.style.height = `${8 + Math.random() * 8}px`;
      piece.style.animationDelay = `${Math.random() * 0.45}s`;
      piece.style.animationDuration = `${1.6 + Math.random() * 1.2}s`;
      piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 140}px`);
      overlay.append(piece);
      window.setTimeout(() => piece.remove(), 3400);
    }
  }

  private starsMarkup(stars: number): string {
    return `<span class="stars" aria-label="${stars} из 3 звёзд">${[0, 1, 2]
      .map(
        (index) =>
          `<span class="star ${index < stars ? 'is-on' : 'is-off'}">${icon(
            'star',
          )}</span>`,
      )
      .join('')}</span>`;
  }

  private layoutPreview(level: LevelDef): string {
    const layout = LAYOUTS[level.layoutId];
    if (!layout) return '';

    const xs = layout.positions.map((position) => position.x);
    const ys = layout.positions.map((position) => position.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const width = Math.max(...xs) + 1 - minX;
    const height = Math.max(...ys) + 1 - minY;

    const rects = layout.positions
      .map((position) => {
        const opacity = position.z > 0 ? 0.42 : 0.8;
        return `<rect x="${(position.x - minX + 0.06).toFixed(
          2,
        )}" y="${(position.y - minY + 0.06 - position.z * 0.08).toFixed(
          2,
        )}" width="0.88" height="0.88" rx="0.2" fill="currentColor" opacity="${opacity}"/>`;
      })
      .join('');

    return `<svg class="layout-preview" viewBox="-0.08 -0.08 ${width + 0.16} ${
      height + 0.16
    }" aria-hidden="true">${rects}</svg>`;
  }

  private homeTemplate(): string {
    const decor = DECOR_TILES.map(
      (tile) =>
        `<span class="deco-tile" aria-hidden="true" style="--accent:${letterAccent(
          tile.letter,
        )};${tile.style}">${tile.letter}</span>`,
    ).join('');

    return `
      <section class="screen home-screen">
        <div class="home-decor" aria-hidden="true">${decor}</div>
        <div class="home-content">
          <div class="brand">
            <div class="brand-stack" aria-hidden="true">
              <span class="brand-tile bt1">Б</span>
              <span class="brand-tile bt2">А</span>
              <span class="brand-tile bt3">В</span>
            </div>
            <h1>Буквы</h1>
            <p class="brand-sub">маджонг-азбука</p>
          </div>
          <button type="button" class="play-button" data-action="play" aria-label="Играть">
            <span class="play-circle">${icon('play')}</span>
            <span class="play-label">Играть</span>
          </button>
          <div class="home-actions">
            <button type="button" class="pill-btn" data-action="levels">
              <span class="pill-icon">${icon('grid')}</span>Уровни
            </button>
            <button type="button" class="pill-btn" data-action="settings">
              <span class="pill-icon">${icon('gear')}</span>Родителям
            </button>
          </div>
        </div>
        <p class="home-note">${icon('sparkle')} Для детей 5–7 лет · играет без интернета</p>
      </section>
    `;
  }

  private levelsTemplate(): string {
    const total = totalStars(LEVELS, this.progress);
    const completed = LEVELS.filter(
      (level) => (this.progress.completed[level.id] ?? 0) > 0,
    ).length;

    const cards = LEVELS.map((level, index) => {
      const unlocked = isLevelUnlocked(index, LEVELS, this.progress);
      const stars = this.progress.completed[level.id] ?? 0;
      const classes = [
        'level-card',
        unlocked ? '' : 'is-locked',
        stars > 0 ? 'is-done' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const label = `Уровень ${index + 1}, ${level.name}${
        unlocked ? '' : ', закрыт'
      }`;

      return `
        <button type="button" class="${classes}" data-action="start-level" data-level="${index}" aria-label="${label}">
          <span class="level-index">${index + 1}</span>
          <span class="level-art">${this.layoutPreview(level)}</span>
          <span class="level-meta">
            <span class="level-name">${level.name}</span>
            <span class="level-stars">${this.starsMarkup(stars)}</span>
          </span>
          ${
            unlocked
              ? stars > 0
                ? `<span class="level-check">${icon('check')}</span>`
                : ''
              : `<span class="level-lock">${icon('lock')}</span>`
          }
        </button>
      `;
    }).join('');

    return `
      <section class="screen levels-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Назад">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Выбери фигуру</h2>
            <span>${completed} из ${LEVELS.length} собрано</span>
          </div>
          <div class="star-pill" aria-label="Всего звёзд: ${total}">${icon('star')}<span>${total}</span></div>
        </header>
        <div class="level-grid">${cards}</div>
        <p class="screen-note">Новые буквы появляются постепенно. С 4-го уровня — заглавные и строчные.</p>
      </section>
    `;
  }

  private settingsTemplate(): string {
    return `
      <section class="screen settings-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Назад">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Родителям</h2>
            <span>настройки и прогресс</span>
          </div>
          <span class="topbar-tail"></span>
        </header>

        <div class="settings-card">
          <label class="setting-row">
            <span class="setting-copy">
              <strong>Звук</strong>
              <small>Щелчки, колокольчики и победа</small>
            </span>
            <span class="switch-wrap">
              <input type="checkbox" data-setting="sound" ${this.progress.settings.sound ? 'checked' : ''}>
              <span class="switch" aria-hidden="true"></span>
            </span>
          </label>

          <label class="setting-row">
            <span class="setting-copy">
              <strong>Правила маджонга</strong>
              <small>Брать только свободные кубики. Для первых игр лучше выключить.</small>
            </span>
            <span class="switch-wrap">
              <input type="checkbox" data-setting="classic" ${this.progress.settings.classicRules ? 'checked' : ''}>
              <span class="switch" aria-hidden="true"></span>
            </span>
          </label>

          <div class="howto">
            <h3>Как играть</h3>
            <p>Ребёнок ищет две одинаковые буквы и нажимает на них. С 4-го уровня одна буква заглавная, другая строчная — это готовит к чтению.</p>
            <p>Подсказка подсвечивает пару, но не отнимает прогресс. Ошибиться нельзя: игра только подсказывает и хвалит.</p>
          </div>

          <div class="danger-zone">
            <button type="button" class="text-btn" data-action="reset">
              ${this.resetArmed ? 'Точно сбросить? Нажми ещё раз' : 'Сбросить прогресс'}
            </button>
          </div>

          <div class="about">
            <h3>Про голос</h3>
            <p>В следующей версии появится локальное распознавание речи: ребёнок называет букву, игра слушает. Голос не будет уходить в интернет.</p>
            <p>Сейчас прототип работает полностью офлайн после загрузки. Версия 0.1.</p>
          </div>
        </div>
      </section>
    `;
  }

  private gameTemplate(level: LevelDef): string {
    return `
      <section class="screen game-screen">
        <header class="hud">
          <button type="button" class="icon-btn" data-action="home" aria-label="Домой">${icon('home')}</button>
          <div class="hud-title">
            <span class="hud-kicker">Уровень ${this.currentLevelIndex + 1} из ${LEVELS.length}</span>
            <h2>${level.name}</h2>
          </div>
          <div class="hud-actions">
            <button type="button" class="icon-btn" data-action="hint" aria-label="Подсказка">${icon('bulb')}</button>
            <button type="button" class="icon-btn" data-action="sound" aria-label="${this.progress.settings.sound ? 'Выключить звук' : 'Включить звук'}">${this.progress.settings.sound ? icon('sound') : icon('soundOff')}</button>
          </div>
        </header>

        <div class="board-stage">
          <div class="board-wrap">
            <div class="board" id="board"></div>
          </div>
        </div>

        <footer class="game-footer">
          <div class="pairs-meter" id="pairs-meter"></div>
          <p class="game-tip" id="game-tip"></p>
        </footer>
      </section>
    `;
  }
}
