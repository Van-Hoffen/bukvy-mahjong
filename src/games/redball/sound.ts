/** Маленький Web Audio-набор для «Красного шарика», без внешних ассетов. */
export class RedBallSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private enabled = true;

  constructor(enabled = true) {
    this.enabled = enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.ctx?.suspend().catch(() => {});
    else this.ctx?.resume().catch(() => {});
  }

  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.35 : 0;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  jump(): void {
    this.tone('triangle', 180, 520, 0.15, 0.3);
  }

  star(): void {
    this.tone('sine', 880, 880, 0.16, 0.25);
    window.setTimeout(() => this.tone('sine', 1318, 1318, 0.2, 0.22), 60);
  }

  hurt(): void {
    this.tone('sawtooth', 220, 55, 0.25, 0.3);
  }

  spring(): void {
    this.tone('sine', 150, 620, 0.38, 0.3);
  }

  win(): void {
    [523, 659, 784, 1046].forEach((frequency, index) => {
      window.setTimeout(
        () => this.tone('sine', frequency, frequency, 0.3, 0.22),
        index * 110,
      );
    });
  }

  private tone(
    type: OscillatorType,
    from: number,
    to: number,
    duration: number,
    volume: number,
  ): void {
    if (!this.ctx || !this.master || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
}
