export type ParticleShape = 'circle' | 'square' | 'spark' | 'text';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  rotation: number;
  vRot: number;
  shape: ParticleShape;
  text?: string;
}

/**
 * Лёгкая система частиц для «Красного шарика».
 * Координаты — мировые пиксели, рисовать внутри translate(-camera).
 */
export class ParticleSystem {
  private particles: Particle[] = [];
  private readonly maxParticles = 250;

  private spawn(particle: Omit<Particle, 'alpha' | 'maxLife'>): void {
    if (this.particles.length >= this.maxParticles) {
      this.particles.shift();
    }
    this.particles.push({ ...particle, alpha: 1, maxLife: particle.life });
  }

  emitDust(x: number, y: number, intensity = 1): void {
    const count = Math.min(4 + Math.floor(intensity * 6), 12);
    for (let index = 0; index < count; index += 1) {
      const direction = index % 2 === 0 ? 1 : -1;
      this.spawn({
        x: x + (Math.random() - 0.5) * 16,
        y: y - Math.random() * 4,
        vx: direction * (30 + Math.random() * 70 * intensity),
        vy: -(15 + Math.random() * 45 * intensity),
        size: 3 + Math.random() * 4,
        color: '#e0e0e0',
        life: 0.28 + Math.random() * 0.2,
        gravity: 40,
        drag: 0.92,
        rotation: 0,
        vRot: 0,
        shape: 'circle',
      });
    }
  }

  emitStarSparks(x: number, y: number): void {
    const count = 10;
    for (let index = 0; index < count; index += 1) {
      const angle = (Math.PI * 2 * index) / count + (Math.random() - 0.5) * 0.4;
      const speed = 70 + Math.random() * 90;
      this.spawn({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 3.5,
        color: index % 2 === 0 ? '#ffd54f' : '#fff59d',
        life: 0.35 + Math.random() * 0.2,
        gravity: 120,
        drag: 0.94,
        rotation: angle,
        vRot: (Math.random() - 0.5) * 10,
        shape: 'spark',
      });
    }

    this.spawn({
      x,
      y: y - 10,
      vx: 0,
      vy: -55,
      size: 18,
      color: '#ffd54f',
      life: 0.7,
      gravity: 0,
      drag: 0.96,
      rotation: 0,
      vRot: 0,
      shape: 'text',
      text: '+1',
    });
  }

  emitEnemyDebris(x: number, y: number): void {
    const count = 12;
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 140;
      this.spawn({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 90,
        size: 5 + Math.random() * 6,
        color: index % 4 === 0 ? '#424242' : '#212121',
        life: 0.45 + Math.random() * 0.25,
        gravity: 520,
        drag: 0.97,
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 14,
        shape: 'square',
      });
    }
  }

  emitHurt(x: number, y: number): void {
    for (let index = 0; index < 8; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 90;
      this.spawn({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 3,
        color: index % 2 === 0 ? '#e53935' : '#ffcdd2',
        life: 0.3 + Math.random() * 0.2,
        gravity: 160,
        drag: 0.95,
        rotation: 0,
        vRot: 0,
        shape: 'circle',
      });
    }
  }

  update(dt: number): void {
    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index];
      particle.life -= dt;
      if (particle.life <= 0) {
        this.particles.splice(index, 1);
        continue;
      }

      particle.vy += particle.gravity * dt;
      const drag = Math.pow(particle.drag, dt * 60);
      particle.vx *= drag;
      particle.vy *= drag;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.rotation += particle.vRot * dt;
      particle.alpha = Math.max(0, particle.life / particle.maxLife);
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const particle of this.particles) {
      ctx.save();
      ctx.globalAlpha = particle.alpha;
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.rotation);
      ctx.fillStyle = particle.color;

      if (particle.shape === 'circle') {
        const radius = particle.size * (0.5 + 0.5 * particle.alpha);
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (particle.shape === 'square') {
        const size = particle.size * (0.4 + 0.6 * particle.alpha);
        ctx.fillRect(-size / 2, -size / 2, size, size);
      } else if (particle.shape === 'spark') {
        ctx.beginPath();
        ctx.moveTo(0, -particle.size);
        ctx.lineTo(particle.size * 0.45, 0);
        ctx.lineTo(0, particle.size);
        ctx.lineTo(-particle.size * 0.45, 0);
        ctx.closePath();
        ctx.fill();
      } else if (particle.shape === 'text' && particle.text) {
        ctx.font = `bold ${particle.size}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#795548';
        ctx.strokeText(particle.text, 0, 0);
        ctx.fillText(particle.text, 0, 0);
      }

      ctx.restore();
    }
    ctx.restore();
  }

  clear(): void {
    this.particles.length = 0;
  }
}
