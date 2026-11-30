import manifest from './voice-manifest.json';

type SpeechKind = 'letter' | 'syllable' | 'word';
type PhraseName = 'wellDone' | 'repeat' | 'listen';

const FILES = manifest as Record<string, string>;

const PHRASE_TOKENS: Record<PhraseName, { token: string; text: string }> = {
  wellDone: { token: 'МОЛОДЕЦ', text: 'Молодец!' },
  repeat: { token: 'ПОВТОРИ', text: 'Повтори.' },
  listen: { token: 'СЛУШАЙ', text: 'Слушай.' },
};

/**
 * Локальные голосовые клипы (Piper) + запасной speechSynthesis.
 * Никаких сетевых запросов: файлы лежат в сборке.
 */
export class Voice {
  private enabled: boolean;
  private current: HTMLAudioElement | null = null;
  private readonly format: 'ogg' | 'mp3';
  private readonly base: string;

  constructor(enabled = true) {
    this.enabled = enabled;
    this.base = import.meta.env.BASE_URL;
    this.format = this.detectFormat();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }

  stop(): void {
    if (this.current) {
      this.current.pause();
      this.current.currentTime = 0;
      this.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  speakToken(token: string, kind: SpeechKind): Promise<void> {
    const slug = FILES[token];
    const fallback =
      kind === 'letter'
        ? `Это буква ${token}.`
        : kind === 'word'
          ? `Это слово ${token}.`
          : `Это ${token}.`;

    if (!slug) return this.speakFallback(fallback);
    return this.playSlug(slug, fallback);
  }

  playPhrase(name: PhraseName): Promise<void> {
    const phrase = PHRASE_TOKENS[name];
    const slug = FILES[phrase.token];
    if (!slug) return this.speakFallback(phrase.text);
    return this.playSlug(slug, phrase.text);
  }

  private playSlug(slug: string, fallback: string): Promise<void> {
    if (!this.enabled) return Promise.resolve();

    this.stop();
    const audio = new Audio(`${this.base}voice/${slug}.${this.format}`);
    audio.preload = 'auto';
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
      audio.addEventListener('error', () => {
        if (settled) return;
        settled = true;
        if (this.current === audio) this.current = null;
        void this.speakFallback(fallback).then(resolve);
      }, { once: true });

      const timer = window.setTimeout(finish, 6000);
      audio.addEventListener('ended', () => window.clearTimeout(timer), { once: true });

      void audio.play().catch(() => {
        if (settled) return;
        settled = true;
        if (this.current === audio) this.current = null;
        void this.speakFallback(fallback).then(resolve);
      });
    });
  }

  private speakFallback(text: string): Promise<void> {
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
      utterance.rate = 0.88;
      utterance.pitch = 1.05;
      utterance.onend = finish;
      utterance.onerror = finish;

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
      window.setTimeout(finish, 5000);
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
