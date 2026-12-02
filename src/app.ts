import { Sfx } from './core/audio';
import { Game } from './core/game';
import { letterAccent, letterKind } from './core/letters';
import { LEVEL_GROUPS, levelsFor, type Mode } from './core/levels';
import { LAYOUTS } from './core/layouts';
import {
  addHints,
  firstUnfinishedIndex,
  hintReward,
  isLevelUnlocked,
  loadProgress,
  MAX_HINTS,
  recordWin,
  resetProgress,
  saveProgress,
  totalStars,
} from './core/storage';
import type { LevelDef, Progress, Tile } from './core/types';
import { Voice } from './core/voice';
import { pickWordHint, type WordHint } from './core/words';
import { BoardView } from './ui/board';
import { icon } from './ui/icons';

type Screen = 'home' | 'levels' | 'game' | 'settings' | 'rules';
type SoundName =
  | 'select'
  | 'click'
  | 'match'
  | 'blocked'
  | 'shuffle'
  | 'knock'
  | 'shatter'
  | 'win';
type SpeechKind = 'letter' | 'syllable' | 'word';

const APP_VERSION = '0.8.3';

const MINI_LETTERS = ['А', 'О', 'М', 'У', 'С', 'К', 'П', 'Н', 'Т', 'Р', 'И', 'Л'];

type MiniGameId = 'bubbles' | 'memory' | 'path' | 'odd' | 'sort';

const MINI_GAMES: MiniGameId[] = ['bubbles', 'memory', 'path', 'odd', 'sort'];

const MINI_TITLES: Record<MiniGameId, string> = {
  bubbles: 'Лопай пузыри',
  memory: 'Найди пару',
  path: 'Прыгай по кочкам',
  odd: 'Кто лишний?',
  sort: 'Разложи по корзинкам',
};

const MINI_HINTS: Record<MiniGameId, string> = {
  bubbles: 'Лопни все пузыри с нужной буквой',
  memory: 'Открой две одинаковые карточки',
  path: 'Нажимай буквы по порядку',
  odd: 'Найди карточку, которая отличается',
  sort: 'Выбери: гласная или согласная',
};

const SORT_VOWELS = ['А', 'О', 'У', 'И', 'Ы', 'Э', 'Ю', 'Я', 'Е', 'Ё'];
const SORT_CONSONANTS = [
  'М', 'П', 'К', 'Т', 'Р', 'С', 'Н', 'Л', 'Б', 'В',
  'Г', 'Д', 'Ж', 'З', 'Ш', 'Х', 'Ц', 'Ч', 'Щ', 'Ф',
];

function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let state = seed * 2654435761 + 1013904223;
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let index = out.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(next() * (index + 1));
    [out[index], out[swap]] = [out[swap], out[index]];
  }
  return out;
}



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
  private readonly voice: Voice;

  private game: Game | null = null;
  private board: BoardView | null = null;
  private screen: Screen = 'home';
  private mode: Mode = 'letters';
  private currentLevelIndex = 0;
  private livesLost = 0;

  private sayResolve: (() => void) | null = null;
  private sayToken: string | null = null;
  private sayHint: WordHint | null = null;

  private resetArmed = false;
  private resetTimer = 0;

  private miniTimer = 0;
  private miniBag: MiniGameId[] = [];
  private miniRecent: MiniGameId[] = [];
  private miniGame: MiniGameId = 'bubbles';
  private miniTarget = 'А';
  private miniCollected = 0;
  private miniDone = false;
  private miniBusy = false;
  private memoryDeck: string[] = [];
  private memoryOpen: number[] = [];
  private memoryMatched = new Set<number>();
  private pathSequence: string[] = [];
  private pathStep = 0;
  private pathStones: string[] = [];
  private oddRound = 0;
  private oddBase = 'А';
  private oddOther = 'О';
  private sortQueue: string[] = [];
  private sortIndex = 0;
  private pendingWin: {
    level: LevelDef;
    stars: number;
    hints: number;
  } | null = null;

  private mediaRecorder: MediaRecorder | null = null;
  private recordStream: MediaStream | null = null;
  private recordChunks: Blob[] = [];
  private recordTimer = 0;
  private recording = false;

  constructor(private readonly root: HTMLElement) {
    this.progress = loadProgress();
    this.sfx = new Sfx(this.progress.settings.sound);
    this.voice = new Voice(
      this.progress.settings.sound && this.progress.settings.voice,
      this.progress.settings.voiceRate,
    );

    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('change', this.onChange);
    this.root.addEventListener('input', this.onInput);
    window.addEventListener('pointerdown', () => this.sfx.unlock(), { once: true });
    document.addEventListener('fullscreenchange', this.syncFullscreenButtons);
    document.addEventListener('webkitfullscreenchange', this.syncFullscreenButtons);

    this.render();
  }

  private get levels(): LevelDef[] {
    return levelsFor(this.mode);
  }

  private onClick = (event: MouseEvent): void => {
    const target = (event.target as HTMLElement | null)?.closest(
      '[data-action]',
    ) as HTMLElement | null;
    if (!target) return;

    const action = target.dataset.action;
    switch (action) {
      case 'play':
        this.mode = 'letters';
        this.startLevel('letters', firstUnfinishedIndex(this.levels, this.progress));
        break;
      case 'levels':
        this.show('levels');
        break;
      case 'rules':
        this.show('rules');
        break;
      case 'intro-done':
        this.progress.settings.seenIntro = true;
        saveProgress(this.progress);
        this.closeIntro();
        break;
      case 'settings':
        this.show('settings');
        break;
      case 'home':
      case 'back':
        this.show('home');
        break;
      case 'set-mode': {
        const mode = target.dataset.mode as Mode | undefined;
        if (!mode || !(mode in LEVEL_GROUPS)) return;
        this.mode = mode;
        this.currentLevelIndex = firstUnfinishedIndex(
          levelsFor(mode),
          this.progress,
        );
        this.show('levels');
        break;
      }
      case 'start-level': {
        const index = Number(target.dataset.level);
        const levels = this.levels;
        if (!Number.isInteger(index) || !levels[index]) return;
        if (
          !this.progress.settings.debugMode &&
          !isLevelUnlocked(index, levels, this.progress)
        ) {
          this.sfx.blocked();
          target.classList.remove('is-shake');
          void target.offsetWidth;
          target.classList.add('is-shake');
          window.setTimeout(() => target.classList.remove('is-shake'), 460);
          return;
        }
        this.startLevel(this.mode, index);
        break;
      }
      case 'hint':
        this.useHint();
        break;
      case 'sound':
        this.setSound(!this.progress.settings.sound);
        break;
      case 'say-done':
        this.closeSayGate(
          this.progress.settings.praiseEveryPair &&
            this.game?.status !== 'won',
        );
        break;
      case 'say-replay':
        if (this.sayToken) {
          void this.voice.speakSequence(
            this.sayToken,
            this.speechKind(this.sayToken),
            this.sayHint ?? pickWordHint(this.sayToken),
          );
        }
        break;
      case 'voice-preview': {
        const token = target.dataset.token ?? 'А';
        const kind = (target.dataset.kind as SpeechKind | undefined) ?? 'letter';
        void this.voice.speakSequence(token, kind, pickWordHint(token));
        break;
      }
      case 'praise-preview':
        void this.voice.playPraise(
          this.progress.settings.praiseText,
          this.progress.settings.praiseAudio,
        );
        break;
      case 'praise-preset': {
        const text = target.dataset.text ?? 'Молодец!';
        this.progress.settings.praiseText = text;
        saveProgress(this.progress);
        const field = this.root.querySelector<HTMLInputElement>(
          '[data-setting="praiseText"]',
        );
        if (field) field.value = text;
        void this.voice.playPraise(text, this.progress.settings.praiseAudio);
        break;
      }
      case 'praise-record':
        void this.togglePraiseRecording();
        break;
      case 'praise-clear':
        this.progress.settings.praiseAudio = null;
        saveProgress(this.progress);
        this.render();
        this.showToast('Запись поощрения удалена');
        break;
      case 'force-update':
        void this.forceUpdate();
        break;
      case 'fullscreen':
        void this.toggleFullscreen();
        break;
      case 'mini-pop':
        this.handleMiniPop(target);
        break;
      case 'mini-memory':
        this.handleMiniMemory(target);
        break;
      case 'mini-path':
        this.handleMiniPath(target);
        break;
      case 'mini-odd':
        this.handleMiniOdd(target);
        break;
      case 'mini-sort':
        this.handleMiniSort(target);
        break;
      case 'mini-done':
        this.closeMiniGame();
        break;
      case 'replay':
        this.startLevel(this.mode, this.currentLevelIndex);
        break;
      case 'next': {
        const next = this.currentLevelIndex + 1;
        if (next < this.levels.length) this.startLevel(this.mode, next);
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

    if (input.dataset.setting === 'voice') {
      this.setVoice(input.checked);
      return;
    }

    if (input.dataset.setting === 'askRepeat') {
      this.progress.settings.askRepeat = input.checked;
      saveProgress(this.progress);
      this.sfx.click();
      return;
    }

    if (input.dataset.setting === 'praiseEveryPair') {
      this.progress.settings.praiseEveryPair = input.checked;
      saveProgress(this.progress);
      this.sfx.click();
      return;
    }

    if (input.dataset.setting === 'strictMode') {
      this.progress.settings.strictMode = input.checked;
      saveProgress(this.progress);
      this.sfx.click();
      this.updateLives();
      return;
    }

    if (input.dataset.setting === 'debugMode') {
      this.progress.settings.debugMode = input.checked;
      saveProgress(this.progress);
      this.sfx.click();
    }
  };

  private onInput = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;

    if (input.dataset.setting === 'voiceRate') {
      const rate = Math.min(1.15, Math.max(0.7, Number(input.value) || 0.9));
      this.progress.settings.voiceRate = rate;
      this.voice.setRate(rate);
      saveProgress(this.progress);
      const output = this.root.querySelector<HTMLElement>('[data-voice-rate]');
      if (output) output.textContent = `${rate.toFixed(2)}×`;
      return;
    }

    if (input.dataset.setting === 'praiseText') {
      this.progress.settings.praiseText = input.value.slice(0, 80);
      saveProgress(this.progress);
    }
  };

  private isFullscreen(): boolean {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
  }

  private syncFullscreenButtons = (): void => {
    const fullscreen = this.isFullscreen();
    const element = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: unknown;
    };
    const supported = Boolean(
      document.fullscreenEnabled || element.webkitRequestFullscreen,
    );

    this.root
      .querySelectorAll<HTMLElement>('[data-action="fullscreen"]')
      .forEach((button) => {
        button.hidden = !supported;
        button.innerHTML = fullscreen ? icon('compress') : icon('expand');
        button.setAttribute(
          'aria-label',
          fullscreen ? 'Выйти из полного экрана' : 'Во весь экран',
        );
        button.setAttribute(
          'title',
          fullscreen ? 'Выйти из полного экрана' : 'Во весь экран',
        );
      });
  };

  private async toggleFullscreen(): Promise<void> {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const element = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    try {
      if (this.isFullscreen()) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } else if (element.requestFullscreen) {
        await element.requestFullscreen();
      } else {
        await element.webkitRequestFullscreen?.();
      }
    } catch {
      this.showToast('Полный экран недоступен в этом браузере');
    }
    this.syncFullscreenButtons();
  }

  private show(screen: Screen): void {
    this.screen = screen;
    window.scrollTo(0, 0);
    this.render();
  }

  private scrollToCurrentLevel(): void {
    if (this.screen !== 'levels') return;
    const card = this.root.querySelector<HTMLElement>('.level-card.is-current');
    if (!card) return;
    window.setTimeout(() => {
      if (this.screen === 'levels') {
        card.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }, 90);
  }

  private startLevel(mode: Mode, index: number): void {
    const levels = levelsFor(mode);
    const level = levels[index];
    if (!level) return;
    if (
      !this.progress.settings.debugMode &&
      index > 0 &&
      !isLevelUnlocked(index, levels, this.progress)
    ) {
      return;
    }
    this.mode = mode;
    this.currentLevelIndex = index;
    this.screen = 'game';
    window.scrollTo(0, 0);
    this.render();
  }

  private render(): void {
    if (this.recording && this.screen !== 'settings') {
      this.stopPraiseRecording();
    }
    this.destroyBoard();
    this.root.innerHTML = '';

    switch (this.screen) {
      case 'home':
        this.root.innerHTML = this.homeTemplate();
        break;
      case 'levels':
        this.root.innerHTML = this.levelsTemplate();
        this.scrollToCurrentLevel();
        break;
      case 'settings':
        this.root.innerHTML = this.settingsTemplate();
        break;
      case 'rules':
        this.root.innerHTML = this.rulesTemplate();
        break;
      case 'game':
        this.renderGame();
        break;
    }
    this.syncFullscreenButtons();
  }

  private destroyBoard(): void {
    this.closeIntro();
    this.closeSayGate(false);
    this.clearMiniGame();
    this.board?.destroy();
    this.board = null;
    this.game = null;
  }

  private renderGame(): void {
    const level = this.levels[this.currentLevelIndex];
    if (!level) {
      this.screen = 'home';
      this.root.innerHTML = this.homeTemplate();
      return;
    }

    let game: Game;
    try {
      game = new Game(level);
    } catch (error) {
      console.error('Не удалось собрать поле', error);
      this.screen = 'home';
      this.root.innerHTML = this.homeTemplate();
      return;
    }

    this.game = game;
    this.livesLost = 0;
    this.root.innerHTML = this.gameTemplate(level);

    const boardEl = this.root.querySelector<HTMLElement>('#board');
    const trayEl = this.root.querySelector<HTMLElement>('#tray');
    if (!boardEl || !trayEl) return;

    this.board = new BoardView(boardEl, trayEl, game, {
      sound: (name) => this.playSound(name),
      onMatch: (pair) => this.afterMatch(pair),
      onMiss: () => this.handleMiss(),
      onReshuffle: () => this.showToast('Нет ходов — кубики перемешались'),
      onWin: () => this.finishLevel(),
      onProgress: () => this.updateMeter(),
    });
    this.board.mount();
    this.updateMeter();
    this.updateLives();
    if (!this.progress.settings.seenIntro) {
      window.setTimeout(() => this.showIntro(), 120);
    }
  }

  /** После пары: произнести букву/слог и, если включено, попросить повторить. */
  private async afterMatch(pair: [Tile, Tile]): Promise<void> {
    const token = pair[0].letter;
    const kind = this.speechKind(token);
    const hint = pickWordHint(token);

    if (this.progress.settings.askRepeat) {
      await this.showSayGate(token, kind, hint);
      return;
    }

    if (this.progress.settings.voice) {
      void this.voice.speakSequence(token, kind, hint).then(() => {
        if (this.progress.settings.praiseEveryPair) {
          void this.voice.playPraise(
            this.progress.settings.praiseText,
            this.progress.settings.praiseAudio,
          );
        }
      });
    } else if (this.progress.settings.praiseEveryPair) {
      void this.voice.playPraise(
        this.progress.settings.praiseText,
        this.progress.settings.praiseAudio,
      );
    }
  }

  private speechKind(token: string): SpeechKind {
    if (token.length === 1) return 'letter';
    if (token.length > 2) return 'word';
    return 'syllable';
  }

  private showSayGate(
    token: string,
    kind: SpeechKind,
    hint?: WordHint,
  ): Promise<void> {
    this.closeSayGate(false);
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return Promise.resolve();

    this.sayToken = token;
    this.sayHint = hint ?? null;
    const display = token;
    const isWordToken = token.length >= 3 && Boolean(hint);
    const wordBlock =
      hint && !isWordToken
        ? `<div class="say-word">${this.wordMarkup(hint)}</div>`
        : '';
    const bigBlock = isWordToken && hint
      ? `<div class="say-token is-word">${this.wordMarkup(hint)}</div>`
      : `<div class="say-token${token.length > 2 ? ' is-long' : ''}" style="--accent:${letterAccent(
          token,
        )}">${display}</div>`;
    const note = isWordToken && hint
      ? `Скажи: ${hint.word}`
      : `Скажи: ${token}${hint ? ` — ${hint.word}` : ''}`;

    return new Promise((resolve) => {
      this.sayResolve = resolve;
      screen.insertAdjacentHTML(
        'beforeend',
        `
        <div class="say-gate" data-say-gate role="dialog" aria-modal="true" aria-label="Повтори">
          <div class="say-card" style="--accent:${letterAccent(token)}">
            <span class="say-kicker">Повтори</span>
            ${bigBlock}
            ${wordBlock}
            <div class="say-actions">
              <button type="button" class="say-listen" data-action="say-replay" aria-label="Послушать ещё раз" title="Послушать ещё раз">${icon('sound')}</button>
              <button type="button" class="say-done" data-action="say-done" disabled aria-label="Я сказал" title="Я сказал">${icon('check')}<span>Я сказал</span></button>
            </div>
            <p class="say-note">${note}</p>
          </div>
        </div>
        `,
      );

      const gate = screen.querySelector<HTMLElement>('[data-say-gate]');
      if (!gate) {
        resolve();
        return;
      }

      const done = gate.querySelector<HTMLButtonElement>('[data-action="say-done"]');
      const spoken = this.progress.settings.voice
        ? this.voice.speakSequence(token, kind, hint)
        : Promise.resolve();
      const minimum = new Promise<void>((r) => window.setTimeout(r, 750));

      void Promise.all([spoken, minimum]).then(() => {
        if (done && !this.sayToken) return;
        if (done) {
          done.disabled = false;
          done.focus();
        }
      });
    });
  }

  private wordMarkup(hint: WordHint): string {
    const before = this.escapeHtml(hint.word.slice(0, hint.start));
    const mark = this.escapeHtml(
      hint.word.slice(hint.start, hint.start + hint.length),
    );
    const after = this.escapeHtml(
      hint.word.slice(hint.start + hint.length),
    );
    return `${before}<span class="word-mark">${mark}</span>${after}`;
  }

  private closeSayGate(praise = false): void {
    const resolve = this.sayResolve;
    this.sayResolve = null;
    this.sayToken = null;
    this.sayHint = null;
    this.root.querySelector('[data-say-gate]')?.remove();
    if (praise) {
      void this.voice.playPraise(
        this.progress.settings.praiseText,
        this.progress.settings.praiseAudio,
      );
    }
    resolve?.();
  }

  private finishLevel(): void {
    if (!this.game) return;
    if (this.root.querySelector('[data-overlay]')) return;
    if (this.root.querySelector('[data-mini]')) return;

    const stars = this.game.stars(this.progress.settings.strictMode);
    const level = this.game.level;
    const previous = this.progress.completed[level.id] ?? 0;
    const reward = hintReward(previous, stars);
    this.progress = recordWin(this.progress, level.id, stars);
    const added = addHints(this.progress, reward);
    this.sfx.win();
    void this.voice.playPraise(
      this.progress.settings.praiseText,
      this.progress.settings.praiseAudio,
    );
    this.updateHintCount();

    if (this.mode === 'reading' && (this.currentLevelIndex + 1) % 5 === 0) {
      this.showMiniGame(level, stars, added);
    } else {
      this.showWinOverlay(level, stars, added);
    }
  }

  private handleMiss(): void {
    if (!this.game || !this.progress.settings.strictMode) return;
    this.sfx.shatter();
    this.updateLives();
    const left = 3 - Math.min(3, this.game.misses);
    if (left <= 0) {
      this.showFailOverlay();
    } else {
      this.showToast(`💔 Сердечко −1. Осталось: ${left}`);
    }
  }

  private updateLives(): void {
    const lives = this.root.querySelector<HTMLElement>('#lives');
    if (!lives) return;
    if (!this.game || !this.progress.settings.strictMode) {
      lives.innerHTML = '';
      lives.classList.add('is-hidden');
      lives.setAttribute('aria-hidden', 'true');
      this.livesLost = 0;
      return;
    }

    const lost = Math.min(3, this.game.misses);
    const breaking = lost > this.livesLost ? 3 - lost : -1;
    lives.classList.remove('is-hidden');
    lives.setAttribute('aria-hidden', 'false');
    lives.setAttribute(
      'aria-label',
      `Осталось сердечек: ${3 - lost} из 3`,
    );
    lives.innerHTML = Array.from({ length: 3 }, (_, index) => {
      const on = index < 3 - lost;
      return `<span class="life ${on ? 'is-on' : 'is-off'}${
        index === breaking ? ' is-breaking' : ''
      }" aria-hidden="true">${icon('heart')}</span>`;
    }).join('');

    if (breaking >= 0) {
      const screen = this.root.querySelector<HTMLElement>('.game-screen');
      screen?.classList.add('is-hurt');
      window.setTimeout(() => screen?.classList.remove('is-hurt'), 520);
    }
    this.livesLost = lost;
  }

  private showIntro(): void {
    if (!this.game || this.root.querySelector('[data-intro]')) return;
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="intro-overlay" data-intro role="dialog" aria-modal="true" aria-label="Как играть">
        <div class="intro-card">
          <span class="mini-kicker">Первый раз</span>
          <h2>Как играть</h2>
          <div class="intro-row">
            <span class="intro-icon">${icon('grid')}</span>
            <p><strong>Свободный кубик</strong> яркий. Нажми на него — он уедет в лоток.</p>
          </div>
          <div class="intro-row">
            <span class="intro-icon">${icon('check')}</span>
            <p><strong>Одинаковая буква</strong> в лотке — это пара. Пара красиво рассыпается.</p>
          </div>
          <div class="intro-row">
            <span class="intro-icon">${icon('heart')}</span>
            <p><strong>3 сердечка.</strong> Если лоток переполнится, одно сгорит. На нуле — «Почти!».</p>
          </div>
          <div class="intro-row">
            <span class="intro-icon">${icon('bulb')}</span>
            <p><strong>Подсказки</strong> тратятся. Новые дают за звёзды.</p>
          </div>
          <button type="button" class="primary-btn" data-action="intro-done">Понятно, играть</button>
        </div>
      </div>
      `,
    );
    window.setTimeout(() => {
      screen.querySelector<HTMLButtonElement>('[data-intro] button')?.focus();
    }, 80);
  }

  private closeIntro(): void {
    this.root.querySelector('[data-intro]')?.remove();
  }

  private showFailOverlay(): void {
    if (this.root.querySelector('[data-fail]')) return;
    document.querySelectorAll('.toast').forEach((toast) => toast.remove());
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;

    const broken = Array.from({ length: 3 }, () =>
      `<span class="fail-heart">${icon('heart')}</span>`,
    ).join('');

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="overlay" data-fail role="dialog" aria-modal="true" aria-label="Попробуем ещё раз">
        <div class="win-card fail-card">
          <div class="fail-hearts" aria-hidden="true">${broken}</div>
          <h2>Почти!</h2>
          <p>Сердечки закончились. Не беда — попробуем ещё раз?</p>
          <p class="fail-note">Подсказки и открытые уровни сохранятся.</p>
          <div class="win-actions">
            <button type="button" class="round-btn primary" data-action="replay" aria-label="Ещё раз" title="Ещё раз">${icon('replay')}</button>
            <button type="button" class="round-btn" data-action="home" aria-label="Домой" title="Домой">${icon('home')}</button>
          </div>
        </div>
      </div>
      `,
    );
    window.setTimeout(() => {
      screen.querySelector<HTMLButtonElement>('[data-fail] button')?.focus();
    }, 120);
  }

  /** Случайный мешок: игра не повторяется в следующие два раза. */
  private nextMiniGame(): MiniGameId {
    if (this.miniBag.length === 0) {
      const fresh = MINI_GAMES.filter(
        (game) => !this.miniRecent.includes(game),
      );
      this.miniBag = seededShuffle(
        fresh.length > 0 ? fresh : MINI_GAMES,
        Math.floor(Math.random() * 1_000_000_000),
      );
    }
    const game = this.miniBag.pop() ?? MINI_GAMES[0];
    this.miniRecent.push(game);
    this.miniRecent = this.miniRecent.slice(-2);
    return game;
  }

  private showMiniGame(level: LevelDef, stars: number, hints = 0): void {
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) {
      this.showWinOverlay(level, stars, hints);
      return;
    }

    const forced = new URLSearchParams(location.search).get('mini');
    this.miniGame =
      forced && (MINI_GAMES as string[]).includes(forced)
        ? (forced as MiniGameId)
        : this.nextMiniGame();
    this.pendingWin = { level, stars, hints };
    this.miniCollected = 0;
    this.miniDone = false;
    this.miniBusy = false;
    this.memoryOpen = [];
    this.memoryMatched = new Set();
    this.pathStep = 0;
    this.oddRound = 0;
    this.sortIndex = 0;
    this.miniTarget = this.pickMiniTokens(1)[0] ?? 'А';

    this.root.querySelector('[data-mini]')?.remove();
    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="mini-overlay" data-mini role="dialog" aria-modal="true" aria-label="Перемена">
        <div class="mini-card" data-mini-game="${this.miniGame}">
          <span class="mini-kicker">Перемена</span>
          <h2 class="mini-title">${MINI_TITLES[this.miniGame]}</h2>
          <p class="mini-hint">${MINI_HINTS[this.miniGame]}</p>
          <div class="mini-body" data-mini-body></div>
          <div class="mini-progress" data-mini-progress></div>
          <button type="button" class="mini-next" data-action="mini-done">Дальше</button>
        </div>
      </div>
      `,
    );

    this.prepareMiniGame();
    this.renderMiniBody();
    if (this.miniGame === 'bubbles') {
      void this.voice.speakToken(this.miniTarget, 'letter');
    }
    this.miniTimer = window.setTimeout(() => this.finishMiniGame(), 120000);
  }

  private prepareMiniGame(): void {
    if (this.miniGame === 'memory') {
      const pair = this.pickMiniTokens(3);
      this.memoryDeck = this.shuffleMini([...pair, ...pair]);
    }
    if (this.miniGame === 'path') {
      this.pathSequence = this.pickMiniTokens(3);
      const distractors = this.pickMiniTokens(6, this.pathSequence);
      this.pathStones = this.shuffleMini([...this.pathSequence, ...distractors]);
    }
    if (this.miniGame === 'odd') {
      const [base, other] = this.pickMiniTokens(2);
      this.oddBase = base ?? 'А';
      this.oddOther = other ?? 'О';
    }
    if (this.miniGame === 'sort') {
      const vowels = seededShuffle(SORT_VOWELS, 11).slice(0, 3);
      const consonants = seededShuffle(SORT_CONSONANTS, 23).slice(0, 3);
      this.sortQueue = seededShuffle([...vowels, ...consonants], 31);
    }
  }

  private pickMiniTokens(count: number, exclude: string[] = []): string[] {
    const source = this.game?.level.letters ?? [];
    const fromLevel = source
      .map((token) => (token.length > 2 ? token[0] : token))
      .filter((token): token is string => Boolean(token));
    const pool = Array.from(
      new Set([
        ...fromLevel,
        ...MINI_LETTERS,
        ...SORT_VOWELS,
        ...SORT_CONSONANTS,
      ]),
    ).filter((token) => !exclude.includes(token));
    const shuffled = seededShuffle(pool, fromLevel.length + count);
    const out: string[] = [];
    for (let index = 0; index < count; index += 1) {
      out.push(shuffled[index % shuffled.length] ?? 'А');
    }
    return out;
  }

  private shuffleMini<T>(items: T[]): T[] {
    return seededShuffle(items, items.length * 13 + this.miniTarget.length);
  }

  private renderMiniBody(): void {
    const body = this.root.querySelector<HTMLElement>('[data-mini-body]');
    if (!body) return;
    body.innerHTML = this.miniBodyMarkup();
    this.updateMiniProgress();
    if (this.miniGame === 'sort' && !this.miniDone) {
      const letter = this.sortQueue[this.sortIndex];
      if (letter) void this.voice.speakToken(letter, 'letter');
    }
  }

  private miniBodyMarkup(): string {
    if (this.miniGame === 'bubbles') {
      const distractors = this.pickMiniTokens(7, [this.miniTarget]);
      const tokens = this.shuffleMini([
        ...Array.from({ length: 5 }, () => this.miniTarget),
        ...distractors,
      ]);
      const colors = ['#f6d06f', '#7fc7a6', '#f19a86', '#9fc3ea', '#f0c7a1'];
      const bubbles = tokens
        .map(
          (token, index) =>
            `<button type="button" class="mini-bubble" data-action="mini-pop" data-letter="${token}" aria-label="Буква ${token}" style="--bubble:${colors[index % colors.length]};--delay:${((index % 5) * 0.23).toFixed(2)}s">${token}</button>`,
        )
        .join('');
      return `
        <div class="mini-target">${this.miniTarget}</div>
        <div class="mini-field mini-bubble-grid">${bubbles}</div>
      `;
    }

    if (this.miniGame === 'memory') {
      const cards = this.memoryDeck
        .map((token, index) => {
          const open = this.memoryOpen.includes(index);
          const matched = this.memoryMatched.has(index);
          return `<button type="button" class="mini-memory-card ${
            open || matched ? 'is-open' : ''
          } ${matched ? 'is-matched' : ''}" data-action="mini-memory" data-index="${index}" aria-label="${
            open || matched ? `Карточка ${token}` : 'Закрытая карточка'
          }">${open || matched ? token : '?'}</button>`;
        })
        .join('');
      return `<div class="mini-memory-grid">${cards}</div>`;
    }

    if (this.miniGame === 'path') {
      const stones = this.pathStones
        .map(
          (token, index) =>
            `<button type="button" class="mini-stone ${
              this.pathStep > 0 && this.pathSequence.slice(0, this.pathStep).includes(token)
                ? 'is-done'
                : ''
            }" data-action="mini-path" data-token="${token}" data-index="${index}" aria-label="Кочка ${token}">${token}</button>`,
        )
        .join('');
      return `
        <div class="mini-path-target">${this.pathSequence
          .map(
            (token, index) =>
              `<span class="${index < this.pathStep ? 'is-done' : ''}">${token}</span>`,
          )
          .join('<i>→</i>')}</div>
        <div class="mini-stones">${stones}</div>
      `;
    }

    if (this.miniGame === 'odd') {
      const cards = this.shuffleMini([
        ...Array.from({ length: 3 }, () => this.oddBase),
        this.oddOther,
      ])
        .map(
          (token) =>
            `<button type="button" class="mini-odd-card" data-action="mini-odd" data-token="${token}" data-correct="${
              token === this.oddOther
            }" aria-label="Карточка ${token}">${token}</button>`,
        )
        .join('');
      return `<div class="mini-odd-grid">${cards}</div>`;
    }

    const letter = this.sortQueue[this.sortIndex] ?? 'А';
    const kind = letterKind(letter) === 'vowel' ? 'vowel' : 'consonant';
    return `
      <div class="mini-sort-letter is-${kind}">${letter}</div>
      <div class="mini-sort-baskets">
        <button type="button" class="mini-basket" data-action="mini-sort" data-kind="vowel"><span class="basket-example">А</span>Гласная</button>
        <button type="button" class="mini-basket" data-action="mini-sort" data-kind="consonant"><span class="basket-example">М</span>Согласная</button>
      </div>
    `;
  }

  private miniProgressText(): string {
    switch (this.miniGame) {
      case 'bubbles':
        return `${Math.min(5, this.miniCollected)} / 5`;
      case 'memory':
        return `${this.memoryMatched.size / 2} / 3`;
      case 'path':
        return `${this.pathStep} / 3`;
      case 'odd':
        return `${this.oddRound} / 3`;
      case 'sort':
        return `${this.sortIndex} / 6`;
    }
  }

  private updateMiniProgress(): void {
    const progress = this.root.querySelector<HTMLElement>('[data-mini-progress]');
    if (progress) progress.textContent = this.miniProgressText();
  }

  private shakeMini(button: HTMLElement, className = 'is-wrong'): void {
    this.sfx.blocked();
    button.classList.remove(className);
    void button.offsetWidth;
    button.classList.add(className);
    window.setTimeout(() => button.classList.remove(className), 430);
  }

  private handleMiniPop(button: HTMLElement): void {
    if (!this.pendingWin || this.miniDone) return;
    const letter = button.dataset.letter;
    if (letter !== this.miniTarget) {
      this.shakeMini(button);
      return;
    }
    if (button.classList.contains('is-popped')) return;
    button.classList.add('is-popped');
    button.setAttribute('disabled', '');
    this.sfx.select();
    this.miniCollected += 1;
    this.updateMiniProgress();
    if (this.miniCollected >= 5) this.finishMiniGame();
  }

  private handleMiniMemory(button: HTMLElement): void {
    if (!this.pendingWin || this.miniDone || this.miniBusy) return;
    const index = Number(button.dataset.index);
    if (!Number.isInteger(index) || this.memoryOpen.includes(index) || this.memoryMatched.has(index)) {
      return;
    }
    this.memoryOpen.push(index);
    this.sfx.select();
    this.renderMiniBody();

    if (this.memoryOpen.length < 2) return;
    const [a, b] = this.memoryOpen;
    if (this.memoryDeck[a] === this.memoryDeck[b]) {
      this.memoryMatched.add(a);
      this.memoryMatched.add(b);
      this.memoryOpen = [];
      this.sfx.match();
      this.renderMiniBody();
      if (this.memoryMatched.size >= this.memoryDeck.length) this.finishMiniGame();
      return;
    }

    this.miniBusy = true;
    window.setTimeout(() => {
      this.memoryOpen = [];
      this.miniBusy = false;
      if (!this.miniDone) this.renderMiniBody();
    }, 760);
  }

  private handleMiniPath(button: HTMLElement): void {
    if (!this.pendingWin || this.miniDone) return;
    const token = button.dataset.token;
    if (token !== this.pathSequence[this.pathStep]) {
      this.shakeMini(button);
      return;
    }
    this.pathStep += 1;
    this.sfx.match();
    this.renderMiniBody();
    if (this.pathStep >= this.pathSequence.length) this.finishMiniGame();
  }

  private handleMiniOdd(button: HTMLElement): void {
    if (!this.pendingWin || this.miniDone) return;
    if (button.dataset.correct !== 'true') {
      this.shakeMini(button);
      return;
    }
    this.sfx.match();
    this.oddRound += 1;
    if (this.oddRound >= 3) {
      this.finishMiniGame();
      return;
    }
    const [base, other] = this.pickMiniTokens(2);
    this.oddBase = base ?? 'А';
    this.oddOther = other ?? 'О';
    this.renderMiniBody();
  }

  private handleMiniSort(button: HTMLElement): void {
    if (!this.pendingWin || this.miniDone) return;
    const letter = this.sortQueue[this.sortIndex] ?? 'А';
    const expected = letterKind(letter) === 'vowel' ? 'vowel' : 'consonant';
    if (button.dataset.kind !== expected) {
      this.shakeMini(button);
      return;
    }
    this.sfx.match();
    this.sortIndex += 1;
    if (this.sortIndex >= this.sortQueue.length) {
      this.finishMiniGame();
      return;
    }
    this.renderMiniBody();
  }

  private finishMiniGame(): void {
    if (this.miniDone) return;
    this.miniDone = true;
    window.clearTimeout(this.miniTimer);
    const overlay = this.root.querySelector<HTMLElement>('[data-mini]');
    if (!overlay) return;
    overlay.classList.add('is-complete');
    overlay.querySelectorAll<HTMLButtonElement>('[data-mini-body] button').forEach((button) => {
      button.disabled = true;
    });
    overlay.querySelectorAll<HTMLElement>('.mini-bubble').forEach((bubble) => {
      if (!bubble.classList.contains('is-popped')) bubble.classList.add('is-dim');
    });
    const title = overlay.querySelector<HTMLElement>('.mini-title');
    if (title) title.textContent = 'Молодец!';
    const hint = overlay.querySelector<HTMLElement>('.mini-hint');
    if (hint) hint.textContent = 'Перемена окончена — можно играть дальше';
    const progress = overlay.querySelector<HTMLElement>('[data-mini-progress]');
    if (progress) progress.textContent = 'Готово!';
    const next = overlay.querySelector<HTMLElement>('[data-action="mini-done"]');
    next?.classList.add('is-visible');
    (next as HTMLButtonElement | null)?.focus();
  }

  private closeMiniGame(): void {
    window.clearTimeout(this.miniTimer);
    const pending = this.pendingWin;
    this.pendingWin = null;
    this.miniDone = false;
    this.miniCollected = 0;
    this.miniBusy = false;
    this.root.querySelector('[data-mini]')?.remove();
    if (pending) this.showWinOverlay(pending.level, pending.stars, pending.hints);
  }

  private clearMiniGame(): void {
    window.clearTimeout(this.miniTimer);
    this.pendingWin = null;
    this.miniDone = false;
    this.miniCollected = 0;
    this.miniBusy = false;
    this.memoryOpen = [];
    this.memoryMatched = new Set();
    this.pathStep = 0;
    this.oddRound = 0;
    this.sortIndex = 0;
  }

  private useHint(): void {
    if (!this.game || !this.board) return;

    if (this.progress.hints <= 0) {
      this.sfx.blocked();
      this.showToast('Подсказки закончились. Пройди уровень на звёзды — получишь ещё.');
      return;
    }

    const result = this.game.hint();
    if (result.reshuffled) {
      this.board.refreshAll(true);
      this.sfx.shuffle();
      this.showToast('Кубики перемешались');
    }
    if (result.boardIds.length > 0 || result.trayId !== undefined) {
      this.progress.hints = Math.max(0, this.progress.hints - 1);
      saveProgress(this.progress);
      this.updateHintCount();
      this.board.flashHint(result.boardIds, result.trayId);
      this.sfx.hint();
      this.showToast(`Подсказка. Осталось: ${this.progress.hints}`);
    } else {
      this.sfx.blocked();
      this.showToast('Пока нет свободной пары');
    }
  }

  private updateHintCount(): void {
    this.root
      .querySelectorAll<HTMLElement>('[data-hint-count]')
      .forEach((node) => {
        node.textContent = String(this.progress.hints);
      });
    const hintButton = this.root.querySelector<HTMLElement>(
      '[data-action="hint"]',
    );
    if (hintButton) {
      hintButton.setAttribute(
        'aria-label',
        `Подсказка. Осталось: ${this.progress.hints} из ${MAX_HINTS}`,
      );
      hintButton.classList.toggle('is-empty', this.progress.hints <= 0);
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
    this.progress.settings.sound = enabled;
    saveProgress(this.progress);
    this.sfx.setEnabled(enabled);
    this.voice.setEnabled(enabled && this.progress.settings.voice);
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

  private setVoice(enabled: boolean): void {
    this.progress.settings.voice = enabled;
    saveProgress(this.progress);
    this.voice.setEnabled(this.progress.settings.sound && enabled);
    if (enabled) {
      void this.voice.speakSequence('А', 'letter', pickWordHint('А'));
    } else {
      this.sfx.click();
    }

    const checkbox = this.root.querySelector<HTMLInputElement>(
      '[data-setting="voice"]',
    );
    if (checkbox) checkbox.checked = enabled;
  }

  private async togglePraiseRecording(): Promise<void> {
    if (this.recording) {
      this.stopPraiseRecording();
      return;
    }

    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      this.showToast('Микрофон не поддерживается этим браузером');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      this.showToast('Нет доступа к микрофону');
      return;
    }

    this.recordStream = stream;
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
    ];
    const mime =
      candidates.find(
        (type) =>
          typeof MediaRecorder.isTypeSupported !== 'function' ||
          MediaRecorder.isTypeSupported(type),
      ) ?? '';
    const recorder = mime
      ? new MediaRecorder(stream, { mimeType: mime })
      : new MediaRecorder(stream);

    this.mediaRecorder = recorder;
    this.recordChunks = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) this.recordChunks.push(event.data);
    };

    recorder.onstop = () => {
      this.recording = false;
      this.mediaRecorder = null;
      this.stopRecordStream();
      const blob = new Blob(this.recordChunks, {
        type: mime || 'audio/webm',
      });
      this.recordChunks = [];

      const reader = new FileReader();
      reader.onload = () => {
        const data = typeof reader.result === 'string' ? reader.result : '';
        if (data) {
          this.progress.settings.praiseAudio = data;
          saveProgress(this.progress);
        }
        if (this.screen === 'settings') this.render();
        this.showToast(data ? 'Поощрение записано' : 'Не удалось записать');
      };
      reader.readAsDataURL(blob);
    };

    this.recording = true;
    recorder.start();
    this.recordTimer = window.setTimeout(() => this.stopPraiseRecording(), 7000);
    this.updateRecordingButton();
    this.showToast('Говорите — записываю');
  }

  private stopPraiseRecording(): void {
    window.clearTimeout(this.recordTimer);
    const recorder = this.mediaRecorder;
    this.mediaRecorder = null;
    this.recording = false;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    else this.stopRecordStream();
    this.updateRecordingButton();
  }

  private stopRecordStream(): void {
    this.recordStream?.getTracks().forEach((track) => track.stop());
    this.recordStream = null;
  }

  private updateRecordingButton(): void {
    const button = this.root.querySelector<HTMLButtonElement>(
      '[data-action="praise-record"]',
    );
    if (!button) return;
    button.textContent = this.recording ? 'Стоп' : 'Записать голос';
    button.classList.toggle('is-recording', this.recording);
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (char) => {
      switch (char) {
        case '&':
          return '&amp;';
        case '<':
          return '&lt;';
        case '>':
          return '&gt;';
        case '"':
          return '&quot;';
        default:
          return '&#39;';
      }
    });
  }

  private async forceUpdate(): Promise<void> {
    if (!navigator.onLine) {
      this.showToast('Для обновления нужен интернет');
      return;
    }

    this.showToast('Проверяю обновление…');
    try {
      const basePath = new URL('./', location.href).pathname;
      if ('serviceWorker' in navigator) {
        const registrations = (
          await navigator.serviceWorker.getRegistrations()
        ).filter((registration) => registration.scope.includes(basePath));

        for (const registration of registrations) {
          try {
            void registration.update().catch(() => {});
            registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
            void registration.unregister().catch(() => {});
          } catch {
            // Продолжаем: главное — сбросить кэш и перезагрузиться.
          }
        }
      }

      if ('caches' in window) {
        const keys = (await caches.keys()).filter((key) =>
          key.includes(basePath),
        );
        await Promise.allSettled(keys.map((key) => caches.delete(key)));
      }

      const url = new URL('./', location.href);
      url.searchParams.set('v', String(Date.now()));
      window.setTimeout(() => {
        // Если replace по какой-то причине не сработал.
        if (document.visibilityState !== 'hidden') location.reload();
      }, 1800);
      location.replace(url.toString());
    } catch {
      location.reload();
    }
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
      case 'knock':
        this.sfx.knock();
        break;
      case 'shatter':
        this.sfx.shatter();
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

  private showWinOverlay(level: LevelDef, stars: number, hints = 0): void {
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;

    const hasNext = this.currentLevelIndex + 1 < this.levels.length;
    const nextButton = hasNext
      ? `<button type="button" class="round-btn primary" data-action="next" aria-label="Следующий уровень" title="Дальше">${icon('next')}</button>`
      : `<button type="button" class="round-btn primary" data-action="levels" aria-label="К уровням" title="К уровням">${icon('grid')}</button>`;
    const text =
      this.mode === 'letters'
        ? `Фигура «${level.name}» собрана`
        : `Уровень «${level.name}» пройден`;

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="overlay" data-overlay data-stars="${stars}" role="dialog" aria-modal="true" aria-label="Уровень пройден">
        <div class="win-card">
          <div class="win-badge">${icon('sparkle')}</div>
          <div class="win-stars">${this.starsMarkup(stars)}</div>
          <h2>Молодец!</h2>
          <p>${text}</p>
          ${
            hints > 0
              ? `<p class="win-reward">${icon('bulb')} Подсказки +${hints}</p>`
              : ''
          }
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
        return `<rect x="${((position.x - minX) * 0.8 + 0.02).toFixed(
          2,
        )}" y="${((position.y - minY) * 1 + 0.03 - position.z * 0.08).toFixed(
          2,
        )}" width="0.78" height="0.92" rx="0.18" fill="currentColor" opacity="${opacity}"/>`;
      })
      .join('');

    const viewW = (width - 1) * 0.8 + 0.78 + 0.12;
    const viewH = (height - 1) * 1 + 0.92 + 0.12;
    return `<svg class="layout-preview" viewBox="-0.06 -0.06 ${viewW} ${viewH}" aria-hidden="true">${rects}</svg>`;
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
        <button type="button" class="icon-btn home-fullscreen" data-action="fullscreen" aria-label="Во весь экран" title="Во весь экран">${icon('expand')}</button>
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
            <button type="button" class="pill-btn" data-action="rules">
              <span class="pill-icon">${icon('book')}</span>Правила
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
    const levels = this.levels;
    const info = LEVEL_GROUPS[this.mode];
    const total = totalStars(levels, this.progress);
    const completed = levels.filter(
      (level) => (this.progress.completed[level.id] ?? 0) > 0,
    ).length;
    const currentIndex = firstUnfinishedIndex(levels, this.progress);

    const tabs = (['letters', 'syllables', 'reading'] as Mode[])
      .map(
        (mode) => `
          <button type="button" class="mode-tab ${
            this.mode === mode ? 'is-active' : ''
          }" data-action="set-mode" data-mode="${mode}" aria-pressed="${
            this.mode === mode
          }">${LEVEL_GROUPS[mode].title}</button>
        `,
      )
      .join('');

    const floorWord = (floors: number) =>
      floors === 1 ? 'этаж' : floors < 5 ? 'этажа' : 'этажей';

    let previousSection = '';
    const cards = levels
      .map((level, index) => {
        const unlocked =
          this.progress.settings.debugMode ||
          isLevelUnlocked(index, levels, this.progress);
        const stars = this.progress.completed[level.id] ?? 0;
        const classes = [
          'level-card',
          unlocked ? '' : 'is-locked',
          stars > 0 ? 'is-done' : '',
          index === currentIndex ? 'is-current' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const label = `Уровень ${index + 1}, ${level.name}${
          unlocked ? '' : ', закрыт'
        }`;
        const layout = LAYOUTS[level.layoutId];
        const floors = layout
          ? Math.max(...layout.positions.map((position) => position.z)) + 1
          : 1;
        const header =
          level.section && level.section !== previousSection
            ? `<div class="level-section">${level.section}</div>`
            : '';
        previousSection = level.section ?? previousSection;

        return `${header}
          <button type="button" class="${classes}" data-action="start-level" data-level="${index}" aria-label="${label}">
            <span class="level-index">${index + 1}</span>
            <span class="level-floor">${floors} ${floorWord(floors)}</span>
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
      })
      .join('');

    return `
      <section class="screen levels-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Назад">${icon('back')}</button>
          <div class="topbar-title">
            <h2>${info.title}</h2>
            <span>${completed} из ${levels.length} собрано</span>
          </div>
          <div class="level-pills">
            <div class="star-pill" aria-label="Всего звёзд: ${total}">${icon('star')}<span>${total}</span></div>
            <div class="hint-pill" aria-label="Подсказок: ${this.progress.hints}">${icon('bulb')}<span data-hint-count>${this.progress.hints}</span></div>
          </div>
        </header>
        <div class="mode-tabs" role="tablist" aria-label="Режим">${tabs}</div>
        <p class="mode-subtitle">${info.subtitle}${this.progress.settings.debugMode ? ' · режим отладки: все уровни открыты' : ''}</p>
        <div class="level-grid">${cards}</div>
        <p class="screen-note">Кубик можно взять, только если сверху ничего нет и хотя бы одна длинная сторона свободна. За уровень даётся 3 сердца, а подсказки зарабатываются звёздами.</p>
      </section>
    `;
  }

  private rulesTemplate(): string {
    return `
      <section class="screen rules-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Назад">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Правила</h2>
            <span>как играть и как зарабатывать звёзды</span>
          </div>
          <button type="button" class="icon-btn" data-action="settings" aria-label="Родителям">${icon('gear')}</button>
        </header>

        <div class="rules-card rules-intro">
          <span class="rules-badge">${icon('sparkle')}</span>
          <div>
            <h3>Цель игры</h3>
            <p>Убери все кубики с поля. Кубики убираются только парами: одинаковая буква, слог или слово. Найди пару, нажми на кубики — и она исчезнет.</p>
          </div>
        </div>

        <div class="rules-grid">
          <article class="rules-card">
            <h3>${icon('grid')} Свободный кубик</h3>
            <p>Кубик можно взять, если:</p>
            <ul>
              <li><strong>сверху</strong> на нём ничего не лежит;</li>
              <li><strong>слева или справа</strong> свободна хотя бы одна длинная сторона.</li>
            </ul>
            <p>Свободные кубики яркие и приподняты. Закрытые — тусклые: их нельзя нажать.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('grid')} Лоток на 4 кубика</h3>
            <p>Свободный кубик сначала едет в лоток. Если в лотке уже есть такая же буква, слог или слово — пара собирается и красиво рассыпается.</p>
            <p>В лотке всего 4 места. Пятый кубик вытесняет самый старый обратно на поле — и это стоит сердечка.</p>
          </article>

          <article class="rules-card rules-hearts">
            <h3>${icon('heart')} Сердечки</h3>
            <p>На каждый уровень даётся <strong>3 сердца</strong>. Сердечко теряется, когда лоток переполняется.</p>
            <p>Нажатие на закрытый кубик сердечко не отнимает — игра только показывает, что кубик занят.</p>
            <p>Когда сердца заканчиваются — «Почти!». Уровень можно начать заново, а прогресс и открытые уровни останутся.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('star')} Звёзды</h3>
            <p><strong>3 звезды</strong> — уровень пройден без подсказок и без потери сердечек.</p>
            <p><strong>2 звезды</strong> — не больше 2 подсказок и не больше 1 потерянного сердечка.</p>
            <p><strong>1 звезда</strong> — уровень пройден, но с подсказками или потерями.</p>
            <p>Звёзды — это рекорд. Если пройти уровень лучше, рекорд обновится.</p>
          </article>

          <article class="rules-card rules-hints">
            <h3>${icon('bulb')} Подсказки</h3>
            <p>Подсказка подсвечивает подходящую пару. Она стоит <strong>1 подсказку</strong>.</p>
            <p>Сначала даётся <strong>3 подсказки</strong>. Новые дают за звёзды: 3 звезды — +3, 2 звезды — +2, 1 звезда — +1. Если улучшить свой рекорд, добавится разница.</p>
            <p>Больше <strong>${MAX_HINTS}</strong> подсказок не копится. Подсказка уменьшает звёзды, поэтому её лучше беречь.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('sparkle')} Победа и проигрыш</h3>
            <p><strong>Победа:</strong> все пары собраны, поле пустое.</p>
            <p><strong>Проигрыш:</strong> закончились сердечки. Это не сбрасывает прогресс — просто попробуй ещё раз.</p>
            <p>Если свободных пар не осталось, игра сама вернёт лоток и перемешает кубики.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('chat')} Три раздела</h3>
            <ul>
              <li><strong>Буквы</strong> — 50 уровней: от одной площадки до трёх этажей. В конце появляются слоги.</li>
              <li><strong>Слоги</strong> — 50 уровней: гласные, согласные, вперемешку и слова из трёх букв.</li>
              <li><strong>Чтение</strong> — 50 уровней: картинки, потом слово + картинка.</li>
            </ul>
            <p>Уровни открываются по порядку. Режим отладки в «Родителям» открывает всё сразу.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('gear')} Родителям</h3>
            <p>В разделе «Родителям» можно выключить испытание с сердечками, включить режим отладки, изменить голос, скорость и поощрение.</p>
            <p>Прогресс хранится только на этом устройстве. Игра работает без интернета.</p>
          </article>
        </div>

        <div class="rules-actions">
          <button type="button" class="primary-btn" data-action="home">Понятно, играть</button>
        </div>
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
          <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран" title="Во весь экран">${icon('expand')}</button>
          <button type="button" class="icon-btn" data-action="force-update" aria-label="Обновить игру" title="Обновить игру">${icon('replay')}</button>
        </header>

        <div class="settings-card">
          <label class="setting-row">
            <span class="setting-copy">
              <strong>Звук и голос</strong>
              <small>Щелчки, стук, колокольчики и произношение букв</small>
            </span>
            <span class="switch-wrap">
              <input type="checkbox" data-setting="sound" ${this.progress.settings.sound ? 'checked' : ''}>
              <span class="switch" aria-hidden="true"></span>
            </span>
          </label>

          <label class="setting-row">
            <span class="setting-copy">
              <strong>Проговаривать после пары</strong>
              <small>Буква или слог, пауза и простое слово</small>
            </span>
            <span class="switch-wrap">
              <input type="checkbox" data-setting="voice" ${this.progress.settings.voice ? 'checked' : ''}>
              <span class="switch" aria-hidden="true"></span>
            </span>
          </label>

          <label class="setting-row">
            <span class="setting-copy">
              <strong>Просить повторить</strong>
              <small>Показать большую букву и подождать, пока ребёнок скажет её вслух</small>
            </span>
            <span class="switch-wrap">
              <input type="checkbox" data-setting="askRepeat" ${this.progress.settings.askRepeat ? 'checked' : ''}>
              <span class="switch" aria-hidden="true"></span>
            </span>
          </label>

          <label class="setting-row">
            <span class="setting-copy">
              <strong>Испытание с сердечками</strong>
              <small>3 сердца. Переполнение лотка отнимает сердце; на нуле уровень начинается заново.</small>
            </span>
            <span class="switch-wrap">
              <input type="checkbox" data-setting="strictMode" ${this.progress.settings.strictMode ? 'checked' : ''}>
              <span class="switch" aria-hidden="true"></span>
            </span>
          </label>

          <label class="setting-row">
            <span class="setting-copy">
              <strong>Режим отладки</strong>
              <small>Открыть все уровни и режимы для выбора. Для проверки контента.</small>
            </span>
            <span class="switch-wrap">
              <input type="checkbox" data-setting="debugMode" ${this.progress.settings.debugMode ? 'checked' : ''}>
              <span class="switch" aria-hidden="true"></span>
            </span>
          </label>

          <div class="voice-lab">
            <h3>Голос и поощрение</h3>

            <div class="setting-row setting-row-range">
              <span class="setting-copy">
                <strong>Скорость буквы</strong>
                <small>Левее — протяжнее, правее — быстрее</small>
              </span>
              <div class="range-wrap">
                <input type="range" data-setting="voiceRate" min="0.7" max="1.15" step="0.05" value="${this.progress.settings.voiceRate.toFixed(2)}">
                <output data-voice-rate>${this.progress.settings.voiceRate.toFixed(2)}×</output>
              </div>
            </div>

            <div class="voice-preview-row">
              <button type="button" class="mini-btn" data-action="voice-preview" data-token="А" data-kind="letter">Проверить «А»</button>
              <button type="button" class="mini-btn" data-action="voice-preview" data-token="ОН" data-kind="syllable">Проверить «ОН»</button>
            </div>

            <label class="praise-field">
              <span class="praise-label">Фраза поощрения</span>
              <input type="text" data-setting="praiseText" maxlength="80" value="${this.escapeHtml(this.progress.settings.praiseText)}" placeholder="Молодец!">
            </label>

            <div class="preset-row">
              <button type="button" class="mini-btn" data-action="praise-preset" data-text="Молодец!">Молодец!</button>
              <button type="button" class="mini-btn" data-action="praise-preset" data-text="Умница!">Умница!</button>
              <button type="button" class="mini-btn" data-action="praise-preset" data-text="Ты справился!">Ты справился!</button>
              <button type="button" class="mini-btn" data-action="praise-preset" data-text="Супер!">Супер!</button>
            </div>

            <div class="praise-actions">
              <button type="button" class="mini-btn" data-action="praise-preview">Прослушать</button>
              <button type="button" class="mini-btn ${this.recording ? 'is-recording' : ''}" data-action="praise-record">${this.recording ? 'Стоп' : 'Записать голос'}</button>
              ${this.progress.settings.praiseAudio ? '<button type="button" class="mini-btn mini-btn-danger" data-action="praise-clear">Удалить запись</button>' : ''}
            </div>

            <p class="setting-note">
              ${
                this.progress.settings.praiseAudio
                  ? 'Сейчас играет ваша запись. Она хранится только на этом устройстве.'
                  : 'Пока используется системный голос. Лучше запишите своё поощрение: живой голос звучит теплее. Системный голос зависит от планшета, запись — полностью локальна.'
              }
            </p>

            <label class="setting-row setting-row-plain">
              <span class="setting-copy">
                <strong>Хвалить после каждой пары</strong>
                <small>Иначе поощрение звучит в конце уровня</small>
              </span>
              <span class="switch-wrap">
                <input type="checkbox" data-setting="praiseEveryPair" ${this.progress.settings.praiseEveryPair ? 'checked' : ''}>
                <span class="switch" aria-hidden="true"></span>
              </span>
            </label>
          </div>

          <div class="howto">
            <h3>Как играть</h3>
            <p>Кубик можно взять, если сверху на нём ничего не лежит и хотя бы одна длинная (левая или правая) сторона свободна. Свободные кубики яркие, закрытые — тусклые.</p>
            <p>На уровень даётся 3 сердца. Сердце теряется, когда лоток переполняется. На нуле — «Почти!», прогресс при этом сохраняется.</p>
            <p>Подсказки зарабатываются звёздами: 3 звезды — +3, 2 звезды — +2, 1 звезда — +1. Одна подсказка стоит 1. Больше ${MAX_HINTS} не копится.</p>
            <p>Подробные правила — на главном экране, кнопка «Правила».</p>
          </div>

          <div class="danger-zone">
            <button type="button" class="text-btn" data-action="reset">
              ${this.resetArmed ? 'Точно сбросить? Нажми ещё раз' : 'Сбросить прогресс'}
            </button>
          </div>

          <div class="update-zone">
            <button type="button" class="mini-btn" data-action="force-update">Обновить игру</button>
            <span class="version-label">Версия ${APP_VERSION}</span>
            <p class="setting-note">Если открылась старая версия — нажмите «Обновить игру». Нужен интернет; прогресс сохранится.</p>
          </div>

          <div class="about">
            <h3>Про голос</h3>
            <p>Игра использует локальные записи букв и слогов. Поощрение можно записать своим голосом — оно останется на устройстве. Системный голос зависит от планшета.</p>
            <p>Распознавания речи пока нет: игра не проверяет произношение, а даёт время сказать вслух. Следующий шаг — локальное распознавание речи.</p>
            <p>Версия ${APP_VERSION} · работает офлайн после установки.</p>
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
            <span class="hud-kicker">${LEVEL_GROUPS[this.mode].title} · уровень ${this.currentLevelIndex + 1} из ${this.levels.length}</span>
            <h2>${level.name}</h2>
          </div>
          <div class="hud-actions">
            <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран" title="Во весь экран">${icon('expand')}</button>
            <button type="button" class="icon-btn hint-btn" data-action="hint" aria-label="Подсказка. Осталось: ${this.progress.hints} из ${MAX_HINTS}">
              ${icon('bulb')}<span class="hint-count" data-hint-count>${this.progress.hints}</span>
            </button>
            <button type="button" class="icon-btn" data-action="sound" aria-label="${this.progress.settings.sound ? 'Выключить звук' : 'Включить звук'}">${this.progress.settings.sound ? icon('sound') : icon('soundOff')}</button>
          </div>
        </header>

        <div class="play-area">
          <div class="tray-wrap">
            <div class="tray" id="tray" aria-label="Поле для четырёх кубиков">
              <div class="tray-slot" aria-hidden="true"></div>
              <div class="tray-slot" aria-hidden="true"></div>
              <div class="tray-slot" aria-hidden="true"></div>
              <div class="tray-slot" aria-hidden="true"></div>
            </div>
          </div>
          <div class="board-stage">
            <div class="lives" id="lives" aria-label="Жизни"></div>
            <div class="board-wrap">
              <div class="board" id="board"></div>
            </div>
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
