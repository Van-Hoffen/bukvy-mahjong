import manifest from './voice-manifest.json';
import type { WordHint } from './words';

type SpeechKind = 'letter' | 'syllable' | 'word';
type PhraseName = 'wellDone' | 'repeat' | 'listen';

const FILES = manifest as Record<string, string>;

const PHRASE_TOKENS: Record<PhraseName, { token: string; text: string }> = {
  wellDone: { token: 'МОЛОДЕЦ', text: 'Молодец!' },
  repeat: { token: 'ПОВТОРИ', text: 'Повтори.' },
  listen: { token: 'СЛУШАЙ', text: 'Слушай.' },
};

/**
 * Локальные голосовые клипы (Yandex SpeechKit) + системный синтез для поощрения.
 * В клипах только сама буква/слог — без фраз «это буква», чтобы не сливалось.
 */
export class Voice {
  private enabled: boolean;
  private current: HTMLAudioElement | null = null;
  private rate: number;
  private readonly format: 'ogg' | 'mp3';
  private readonly base: string;
  /** Эпоха воспроизведения: растёт при остановке и начале новой последовательности. */
  private epoch = 0;

  constructor(enabled = true, rate = 0.9) {
    this.enabled = enabled;
    this.rate = rate;
    this.base = import.meta.env.BASE_URL;
    this.format = this.detectFormat();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }

  setRate(rate: number): void {
    this.rate = Math.min(1.15, Math.max(0.7, rate));
    if (this.current) this.current.playbackRate = this.rate;
  }

  stop(): void {
    // Отменяем незавершённые последовательности (буква → слово), чтобы
    // «хвост» предыдущей партии не произносился после закрытия окна.
    this.epoch += 1;
    this.pauseCurrent();
  }

  /** Гасит текущий клип, не отменяя последовательность (старт следующего шага). */
  private pauseCurrent(): void {
    if (this.current) {
      this.current.pause();
      this.current.currentTime = 0;
      this.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  /** Произносит только букву/слог/слово, без поясняющей фразы. */
  speakToken(token: string, _kind: SpeechKind): Promise<void> {
    const slug = FILES[token];
    if (!slug) return this.speakFallback(token);
    return this.playSlug(slug, token);
  }

  /** Буква/слог → небольшая пауза → слово; слово произносится один раз. */
  async speakSequence(
    token: string,
    kind: SpeechKind,
    hint?: WordHint,
  ): Promise<void> {
    // Новая последовательность отменяет все предыдущие.
    const epoch = ++this.epoch;
    if (kind === 'word' && hint?.audio) {
      await this.speakWord(hint.audio, hint.word);
      return;
    }

    await this.speakToken(token, kind);
    if (this.epoch !== epoch) return;
    if (kind === 'word') return;
    if (!hint?.audio) return;
    await new Promise((resolve) => window.setTimeout(resolve, 420));
    if (this.epoch !== epoch) return;
    await this.speakWord(hint.audio, hint.word);
  }

  speakWord(audio: string, word: string): Promise<void> {
    return this.playUrl(`${this.base}voice/words/${audio}.${this.format}`, word, 1);
  }

  /**
   * Поощрение: своя запись родителя, локальный клип «Молодец!» для
   * стандартной фразы или системный голос для произвольного текста.
   */
  playPraise(text: string, customAudio: string | null): Promise<void> {
    if (!this.enabled) return Promise.resolve();
    if (customAudio) return this.playUrl(customAudio, text, 1);

    const phrase = text.trim();
    if (!phrase || phrase === 'Молодец!') {
      return this.playPhrase('wellDone');
    }

    if ('speechSynthesis' in window) {
      return this.speakFallback(text, 0.95, 1.12);
    }

    return this.playPhrase('wellDone');
  }

  playPhrase(name: PhraseName): Promise<void> {
    const phrase = PHRASE_TOKENS[name];
    const slug = FILES[phrase.token];
    if (!slug) return this.speakFallback(phrase.text);
    return this.playSlug(slug, phrase.text);
  }

  private playSlug(slug: string, fallback: string): Promise<void> {
    return this.playUrl(
      `${this.base}voice/${slug}.${this.format}`,
      fallback,
      this.rate,
    );
  }

  private playUrl(
    url: string,
    fallback: string,
    rate: number,
    allowFormatFallback = true,
  ): Promise<void> {
    if (!this.enabled) return Promise.resolve();

    this.pauseCurrent();
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.playbackRate = rate;
    audio.preservesPitch = true;
    this.current = audio;

    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (this.current === audio) this.current = null;
        resolve();
      };

      audio.addEventListener('ended', finish, { once: true });
      const fail = () => {
        if (settled) return;
        settled = true;
        if (this.current === audio) this.current = null;
        if (allowFormatFallback && url.endsWith('.ogg')) {
          void this.playUrl(
            url.slice(0, -4) + '.mp3',
            fallback,
            rate,
            false,
          ).then(resolve);
          return;
        }
        void this.speakFallback(fallback).then(resolve);
      };

      audio.addEventListener('error', fail, { once: true });

      const timer = window.setTimeout(finish, 8000);
      audio.addEventListener('ended', () => window.clearTimeout(timer), { once: true });

      void audio.play().catch(fail);
    });
  }

  private speakFallback(
    text: string,
    rate = 0.9,
    pitch = 1.08,
  ): Promise<void> {
    if (!this.enabled || !('speechSynthesis' in window)) return Promise.resolve();

    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ru-RU';
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.onend = finish;
      utterance.onerror = finish;

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
      window.setTimeout(finish, 6000);
    });
  }

  private detectFormat(): 'ogg' | 'mp3' {
    try {
      const audio = document.createElement('audio');
      if (audio.canPlayType('audio/ogg; codecs="opus"')) return 'ogg';
    } catch {
      // ignore
    }
    return 'mp3';
  }
}
