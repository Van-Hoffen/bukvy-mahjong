import { Sfx } from './core/audio';
import { Game } from './core/game';
import { letterAccent } from './core/letters';
import { LEVEL_GROUPS, levelsFor, type Mode } from './core/levels';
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
import type { LevelDef, Progress, Tile } from './core/types';
import { Voice } from './core/voice';
import { wordHint, type WordHint } from './core/words';
import { BoardView } from './ui/board';
import { icon } from './ui/icons';

type Screen = 'home' | 'levels' | 'game' | 'settings';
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

const APP_VERSION = '0.4.0';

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

  private sayResolve: (() => void) | null = null;
  private sayToken: string | null = null;

  private resetArmed = false;
  private resetTimer = 0;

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
        this.startLevel(this.mode, firstUnfinishedIndex(this.levels, this.progress));
        break;
      case 'play-syllables':
        this.mode = 'syllables';
        this.startLevel(
          'syllables',
          firstUnfinishedIndex(levelsFor('syllables'), this.progress),
        );
        break;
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
        if (!isLevelUnlocked(index, levels, this.progress)) {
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
            wordHint(this.sayToken),
          );
        }
        break;
      case 'voice-preview': {
        const token = target.dataset.token ?? 'А';
        const kind = (target.dataset.kind as SpeechKind | undefined) ?? 'letter';
        void this.voice.speakSequence(token, kind, wordHint(token));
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

  private show(screen: Screen): void {
    this.screen = screen;
    window.scrollTo(0, 0);
    this.render();
  }

  private startLevel(mode: Mode, index: number): void {
    const levels = levelsFor(mode);
    const level = levels[index];
    if (!level) return;
    if (index > 0 && !isLevelUnlocked(index, levels, this.progress)) return;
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
    this.closeSayGate(false);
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
    this.root.innerHTML = this.gameTemplate(level);

    const boardEl = this.root.querySelector<HTMLElement>('#board');
    const trayEl = this.root.querySelector<HTMLElement>('#tray');
    if (!boardEl || !trayEl) return;

    this.board = new BoardView(boardEl, trayEl, game, {
      sound: (name) => this.playSound(name),
      onMatch: (pair) => this.afterMatch(pair),
      onWin: () => this.finishLevel(),
      onProgress: () => this.updateMeter(),
    });
    this.board.mount();
    this.updateMeter();
  }

  /** После пары: произнести букву/слог и, если включено, попросить повторить. */
  private async afterMatch(pair: [Tile, Tile]): Promise<void> {
    const token = pair[0].letter;
    const kind = this.speechKind(token);
    const hint = wordHint(token);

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
    const display = token;
    const isLong = token.length > 2;
    const wordBlock = hint
      ? `<div class="say-word">${this.wordMarkup(hint)}</div>`
      : '';

    return new Promise((resolve) => {
      this.sayResolve = resolve;
      screen.insertAdjacentHTML(
        'beforeend',
        `
        <div class="say-gate" data-say-gate role="dialog" aria-modal="true" aria-label="Повтори">
          <div class="say-card" style="--accent:${letterAccent(token)}">
            <span class="say-kicker">Повтори</span>
            <div class="say-token${isLong ? ' is-long' : ''}">${display}</div>
            ${wordBlock}
            <div class="say-actions">
              <button type="button" class="say-listen" data-action="say-replay" aria-label="Послушать ещё раз" title="Послушать ещё раз">${icon('sound')}</button>
              <button type="button" class="say-done" data-action="say-done" disabled aria-label="Я сказал" title="Я сказал">${icon('check')}<span>Я сказал</span></button>
            </div>
            <p class="say-note">Скажи: ${token}${hint ? ` — ${hint.word}` : ''}</p>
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

    const stars = this.game.stars();
    const level = this.game.level;
    this.progress = recordWin(this.progress, level.id, stars);
    this.sfx.win();
    void this.voice.playPraise(
      this.progress.settings.praiseText,
      this.progress.settings.praiseAudio,
    );
    this.showWinOverlay(level, stars);
  }

  private useHint(): void {
    if (!this.game || !this.board) return;

    const result = this.game.hint();
    if (result.reshuffled) {
      this.board.refreshAll(true);
      this.sfx.shuffle();
      this.showToast('Кубики перемешались');
    }
    if (result.boardIds.length > 0 || result.trayId !== undefined) {
      this.board.flashHint(result.boardIds, result.trayId);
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
      void this.voice.speakSequence('А', 'letter', wordHint('А'));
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

  private showWinOverlay(level: LevelDef, stars: number): void {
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
            <button type="button" class="pill-btn" data-action="play-syllables">
              <span class="pill-icon">${icon('chat')}</span>Слоги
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

    const tabs = (['letters', 'syllables'] as Mode[])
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

    const sectionTitles: Record<number, string> =
      this.mode === 'letters' ? { 0: 'Первые буквы', 3: 'Сложные фигуры' } : {};

    const cards = levels
      .map((level, index) => {
        const unlocked = isLevelUnlocked(index, levels, this.progress);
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
        const header = sectionTitles[index]
          ? `<div class="level-section">${sectionTitles[index]}</div>`
          : '';

        return `${header}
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
      })
      .join('');

    return `
      <section class="screen levels-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Назад">${icon('back')}</button>
          <div class="topbar-title">
            <h2>${this.mode === 'letters' ? 'Выбери фигуру' : 'Выбери слоги'}</h2>
            <span>${completed} из ${levels.length} собрано</span>
          </div>
          <div class="star-pill" aria-label="Всего звёзд: ${total}">${icon('star')}<span>${total}</span></div>
        </header>
        <div class="mode-tabs" role="tablist" aria-label="Режим">${tabs}</div>
        <p class="mode-subtitle">${info.subtitle}</p>
        <div class="level-grid">${cards}</div>
        <p class="screen-note">Свободные кубики яркие, закрытые — тусклые. Кубик можно взять, только если сверху ничего нет и хотя бы одна длинная сторона свободна.</p>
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
            <p>С 4-го уровня буквы идут парами «заглавная + строчная». В режиме «Слоги» ребёнок читает ОН, УН, МА, ПА и первые слова.</p>
            <p>Подсказка подсвечивает пару и не отнимает прогресс. Ошибиться нельзя: игра только подсказывает и хвалит.</p>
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
            <button type="button" class="icon-btn" data-action="hint" aria-label="Подсказка">${icon('bulb')}</button>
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
