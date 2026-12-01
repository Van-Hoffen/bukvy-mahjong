/**
 * Маленький синтезатор звуков: без внешних файлов и без сети.
 * Мягкие «деревянные» щелчки, колокольчики, победная арпеджио.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private enabled: boolean;

  constructor(enabled = true) {
    this.enabled = enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.master) this.master.gain.value = enabled ? 0.5 : 0;
  }

  unlock(): void {
    try {
      const ctx = this.ensure();
      if (ctx.state === 'suspended') void ctx.resume();
    } catch {
      // Нет аудио — не критично.
    }
  }

  click(): void {
    this.tone(520, 0.06, { type: 'triangle', volume: 0.16 });
  }

  select(): void {
    this.tone(660, 0.09, { type: 'triangle', volume: 0.18 });
  }

  match(): void {
    this.sequence([
      [660, 0, 0.1, 0.16],
      [880, 0.07, 0.12, 0.14],
      [1100, 0.15, 0.18, 0.12],
    ]);
  }

  /** Мягкий деревянный стук при столкновении кубиков. */
  knock(): void {
    this.tone(180, 0.12, { type: 'triangle', volume: 0.22 });
    this.tone(90, 0.17, { type: 'sine', volume: 0.18, delay: 0.012 });
    this.tone(430, 0.055, { type: 'triangle', volume: 0.08, delay: 0.02 });
  }

  /** Хруст/осыпание после удара пары. */
  shatter(): void {
    if (!this.enabled) return;
    try {
      const ctx = this.ensure();
      const duration = 0.32;
      const buffer = ctx.createBuffer(
        1,
        Math.floor(ctx.sampleRate * duration),
        ctx.sampleRate,
      );
      const data = buffer.getChannelData(0);
      for (let index = 0; index < data.length; index += 1) {
        const fade = 1 - index / data.length;
        data[index] = (Math.random() * 2 - 1) * fade * fade;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1600;
      filter.Q.value = 0.7;
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.master ?? ctx.destination);
      source.start(now);
    } catch {
      // ignore
    }
    this.knock();
  }

  hint(): void {
    this.tone(880, 0.16, { type: 'sine', volume: 0.14 });
    this.tone(1320, 0.12, { type: 'sine', volume: 0.07, delay: 0.08 });
  }

  blocked(): void {
    this.tone(220, 0.1, { type: 'triangle', volume: 0.1 });
  }

  shuffle(): void {
    this.sequence([
      [620, 0, 0.08, 0.12],
      [520, 0.06, 0.08, 0.12],
      [420, 0.12, 0.1, 0.1],
    ]);
  }

  win(): void {
    this.sequence([
      [523.25, 0, 0.18, 0.16],
      [659.25, 0.12, 0.18, 0.15],
      [783.99, 0.24, 0.2, 0.15],
      [1046.5, 0.38, 0.3, 0.14],
      [1318.5, 0.52, 0.35, 0.1],
    ]);
  }

  private sequence(
    notes: Array<[frequency: number, delay: number, duration: number, volume: number]>,
  ): void {
    for (const [frequency, delay, duration, volume] of notes) {
      this.tone(frequency, duration, { type: 'triangle', volume, delay });
    }
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.5 : 0;
      this.master.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private tone(
    frequency: number,
    duration: number,
    options: {
      type?: OscillatorType;
      volume?: number;
      delay?: number;
    } = {},
  ): void {
    if (!this.enabled) return;
    try {
      const ctx = this.ensure();
      if (ctx.state === 'suspended') void ctx.resume();

      const start = ctx.currentTime + (options.delay ?? 0);
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const volume = options.volume ?? 0.12;

      oscillator.type = options.type ?? 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      oscillator.connect(gain);
      gain.connect(this.master ?? ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    } catch {
      // Звук не обязателен для игры.
    }
  }
}
