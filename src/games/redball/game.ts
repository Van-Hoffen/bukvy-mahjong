import Matter from 'matter-js';
import type { RedBallLevel } from './level';
import { ParticleSystem } from './particles';
import { RedBallSound } from './sound';

const T = 64;
const FIXED_STEP = 1000 / 60;

export interface RedBallHud {
  hearts: number;
  stars: number;
  totalStars: number;
  paused: boolean;
  time: number;
}

export interface RedBallCallbacks {
  onHud: (hud: RedBallHud) => void;
  onFinish: (stars: number, totalStars: number, time: number) => void;
  onGameOver: () => void;
}

type TouchControl = 'left' | 'right' | 'jump';

export class RedBallGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly callbacks: RedBallCallbacks;
  private readonly sound: RedBallSound;
  private readonly level: RedBallLevel;

  private engine!: Matter.Engine;
  private world!: Matter.World;
  private ball!: Matter.Body;
  private terrain: Matter.Body[] = [];
  private solid: Matter.Body[] = [];
  private crates: Matter.Body[] = [];
  private enemies: Array<{ body: Matter.Body; dir: 1 | -1; minX: number; maxX: number }> = [];
  private stars: Array<{ body: Matter.Body; collected: boolean }> = [];
  private finish!: Matter.Body;

  private keys = new Set<string>();
  private touch: Record<TouchControl, boolean> = {
    left: false,
    right: false,
    jump: false,
  };
  private jumpBuffer = 0;
  private coyote = 0;
  private lastVy = 0;
  private hearts = 3;
  private starCount = 0;
  private invulnerableUntil = 0;
  private paused = false;
  private finished = false;
  private gameOver = false;
  private startedAt = 0;
  private elapsed = 0;
  private raf = 0;
  private last = 0;
  private accumulator = 0;
  private camX = 0;
  private camY = 0;
  private readonly particles = new ParticleSystem();
  private squashX = 1;
  private squashY = 1;
  private blinkTimer = 3;
  private blinking = false;
  private shakeTime = 0;
  private shakePower = 0;
  private destroyed = false;
  private resizeObserver: ResizeObserver | null = null;
  private previousJump = false;

  constructor(
    canvas: HTMLCanvasElement,
    level: RedBallLevel,
    callbacks: RedBallCallbacks,
    soundEnabled = true,
    startHearts = 3,
  ) {
    this.canvas = canvas;
    this.level = level;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Нет 2D-контекста для «Красного шарика»');
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.sound = new RedBallSound(soundEnabled);
    this.buildWorld(startHearts);
    this.bindInput();
    this.resize();
    this.startedAt = performance.now();
    this.callbacks.onHud(this.hud());
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.resizeObserver?.disconnect();
    Matter.Engine.clear(this.engine);
    this.sound.setEnabled(false);
  }

  restart(): void {
    if (this.gameOver || this.hearts <= 0) return;
    this.buildWorld(this.hearts);
    this.startedAt = performance.now();
    this.elapsed = 0;
    this.callbacks.onHud(this.hud());
    this.sound.unlock();
  }

  togglePause(): void {
    this.paused = !this.paused;
    this.callbacks.onHud(this.hud());
  }

  setTouch(control: TouchControl, pressed: boolean): void {
    this.touch[control] = pressed;
    if (pressed) this.sound.unlock();
  }

  setSound(enabled: boolean): void {
    this.sound.setEnabled(enabled);
  }

  unlockSound(): void {
    this.sound.unlock();
  }

  /** Только для автотестов: переносит шарик к финишу. */
  debugTeleportToFinish(): void {
    Matter.Body.setPosition(this.ball, {
      x: this.finish.position.x,
      y: this.finish.position.y,
    });
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
  }

  /** Только для автотестов: роняет шарик в пропасть. */
  debugDropToPit(): void {
    Matter.Body.setPosition(this.ball, {
      x: this.ball.position.x,
      y: (this.level.height + 3) * T,
    });
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
  }

  getDebugState(): {
    x: number;
    y: number;
    vx: number;
    vy: number;
    hearts: number;
    stars: number;
    finished: boolean;
    paused: boolean;
    gameOver: boolean;
  } {
    return {
      x: this.ball.position.x / T,
      y: this.ball.position.y / T,
      vx: this.ball.velocity.x,
      vy: this.ball.velocity.y,
      hearts: this.hearts,
      stars: this.starCount,
      finished: this.finished,
      paused: this.paused,
      gameOver: this.gameOver,
    };
  }

  private buildWorld(startHearts = 3): void {
    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: 1, scale: 0.001 },
    });
    this.world = this.engine.world;
    this.terrain = [];
    this.solid = [];
    this.crates = [];
    this.enemies = [];
    this.stars = [];
    this.particles.clear();
    this.hearts = Math.max(1, Math.min(3, startHearts));
    this.starCount = 0;
    this.invulnerableUntil = 0;
    this.paused = false;
    this.finished = false;
    this.gameOver = false;
    this.jumpBuffer = 0;
    this.coyote = 0;
    this.squashX = 1;
    this.squashY = 1;
    this.blinkTimer = 3;
    this.blinking = false;
    this.shakeTime = 0;
    this.shakePower = 0;
    this.camX = 0;
    this.camY = 0;

    for (const rect of this.level.terrain) {
      const body = Matter.Bodies.rectangle(
        (rect.x + rect.w / 2) * T,
        (rect.y + rect.h / 2) * T,
        rect.w * T,
        rect.h * T,
        {
          isStatic: true,
          label: 'ground',
          friction: 0.8,
          restitution: 0,
        },
      );
      this.terrain.push(body);
      this.solid.push(body);
    }

    for (const crate of this.level.crates) {
      const body = Matter.Bodies.rectangle(crate.x * T, crate.y * T, T, T, {
        label: 'crate',
        density: 0.002,
        friction: 0.7,
        restitution: 0.05,
        chamfer: { radius: 5 },
      });
      this.crates.push(body);
      this.solid.push(body);
    }

    for (const enemy of this.level.enemies) {
      const body = Matter.Bodies.rectangle(
        enemy.x * T,
        enemy.y * T,
        0.9 * T,
        0.9 * T,
        {
          label: 'enemy',
          inertia: Infinity,
          friction: 0.02,
          frictionAir: 0,
          restitution: 0,
          chamfer: { radius: 5 },
        },
      );
      this.enemies.push({
        body,
        dir: 1,
        minX: enemy.minX * T,
        maxX: enemy.maxX * T,
      });
    }

    for (const star of this.level.stars) {
      const body = Matter.Bodies.circle(star.x * T, star.y * T, 0.28 * T, {
        isStatic: true,
        isSensor: true,
        label: 'star',
      });
      this.stars.push({ body, collected: false });
    }

    this.finish = Matter.Bodies.rectangle(
      this.level.finish.x * T,
      (this.level.finish.y - 1.2) * T,
      0.7 * T,
      2.4 * T,
      {
        isStatic: true,
        isSensor: true,
        label: 'finish',
      },
    );

    this.ball = Matter.Bodies.circle(
      this.level.spawn.x * T,
      this.level.spawn.y * T,
      0.45 * T,
      {
        label: 'player',
        density: 0.0016,
        friction: 0.7,
        frictionAir: 0.005,
        restitution: 0.22,
      },
    );

    Matter.Composite.add(this.world, [
      ...this.terrain,
      ...this.crates,
      ...this.enemies.map((enemy) => enemy.body),
      ...this.stars.map((star) => star.body),
      this.finish,
      this.ball,
    ]);

    Matter.Events.on(this.engine, 'collisionStart', this.onCollision);
    Matter.Events.on(this.engine, 'beforeUpdate', this.beforeUpdate);
  }

  private beforeUpdate = (): void => {
    for (const enemy of this.enemies) {
      if (!enemy.body) continue;
      const x = enemy.body.position.x;
      if (x <= enemy.minX && enemy.dir === -1) enemy.dir = 1;
      if (x >= enemy.maxX && enemy.dir === 1) enemy.dir = -1;
      Matter.Body.setVelocity(enemy.body, {
        x: enemy.dir * 2.65,
        y: enemy.body.velocity.y,
      });
    }

  };

  private onCollision = (event: Matter.IEventCollision<Matter.Engine>): void => {
    const now = performance.now();
    for (const pair of event.pairs) {
      const { bodyA, bodyB } = pair;
      const player = bodyA.label === 'player' ? bodyA : bodyB.label === 'player' ? bodyB : null;
      if (!player) continue;
      const other = player === bodyA ? bodyB : bodyA;

      if (
        (other.label === 'ground' || other.label === 'crate') &&
        this.lastVy > 3
      ) {
        const intensity = clamp(this.lastVy / 10, 0.2, 1.4);
        this.particles.emitDust(
          player.position.x,
          player.position.y + 0.45 * T,
          intensity,
        );
        this.squashX = 1 + Math.min(this.lastVy / 40, 0.2);
        this.squashY = 1 - Math.min(this.lastVy / 40, 0.2);
      }

      if (other.label === 'star') {
        const star = this.stars.find((item) => item.body === other);
        if (star && !star.collected) {
          star.collected = true;
          this.starCount += 1;
          this.sound.star();
          this.particles.emitStarSparks(other.position.x, other.position.y);
          this.callbacks.onHud(this.hud());
        }
      }

      if (other.label === 'finish' && !this.finished) {
        this.finished = true;
        this.elapsed = (now - this.startedAt) / 1000;
        this.sound.win();
        const total = this.level.stars.length;
        const stars =
          this.starCount >= total ? 3 : this.starCount >= Math.ceil(total / 2) ? 2 : 1;
        this.callbacks.onFinish(stars, total, this.elapsed);
      }

      if (other.label === 'enemy') {
        const enemy = this.enemies.find((item) => item.body === other);
        if (!enemy) continue;
        const stomp =
          this.ball.position.y < enemy.body.position.y - 0.3 * T &&
          this.lastVy >= -0.5;
        if (stomp) {
          this.enemies = this.enemies.filter((item) => item !== enemy);
          Matter.Composite.remove(this.world, enemy.body);
          this.particles.emitEnemyDebris(enemy.body.position.x, enemy.body.position.y);
          Matter.Body.setVelocity(this.ball, {
            x: this.ball.velocity.x,
            y: -8.5,
          });
          this.sound.jump();
        } else if (now > this.invulnerableUntil) {
          this.hearts = Math.max(0, this.hearts - 1);
          this.invulnerableUntil = now + 1500;
          this.sound.hurt();
          const dir =
            Math.sign(this.ball.position.x - enemy.body.position.x) || -enemy.dir;
          Matter.Body.setVelocity(this.ball, { x: dir * 6, y: -6.5 });
          this.particles.emitHurt(this.ball.position.x, this.ball.position.y);
          this.shakeTime = 0.2;
          this.shakePower = 8;
          this.loseLife();
        }
      }
    }
  };

  private loseLife(): void {
    if (this.gameOver || this.finished) return;
    this.hearts = Math.max(0, this.hearts - 1);
    if (this.hearts <= 0) {
      this.gameOver = true;
      this.finished = true;
      this.callbacks.onHud(this.hud());
      this.callbacks.onGameOver();
      return;
    }
    this.respawn();
  }

  private respawn(): void {
    Matter.Body.setPosition(this.ball, {
      x: this.level.spawn.x * T,
      y: this.level.spawn.y * T,
    });
    Matter.Body.setVelocity(this.ball, { x: 0, y: 0 });
    Matter.Body.setAngularVelocity(this.ball, 0);
    this.invulnerableUntil = performance.now() + 1500;
    this.callbacks.onHud(this.hud());
  }

  private bindInput(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.canvas.addEventListener('pointerdown', this.onCanvasPointer, { once: true });
  }

  private onCanvasPointer = (): void => {
    this.sound.unlock();
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)) {
      event.preventDefault();
    }
    if (key === 'r') {
      this.restart();
      return;
    }
    if (key === 'escape' || key === 'p') {
      this.togglePause();
      return;
    }
    this.keys.add(key);
    this.sound.unlock();
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.key.toLowerCase());
  };

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private loop = (time: number): void => {
    if (this.destroyed) return;
    const delta = Math.min(80, time - this.last);
    this.last = time;
    if (!this.paused && !this.finished) {
      this.accumulator += delta;
      let steps = 0;
      while (this.accumulator >= FIXED_STEP && steps < 5) {
        this.step();
        this.accumulator -= FIXED_STEP;
        steps += 1;
      }
    }
    this.updateVisual(delta / 1000);
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  private step(): void {
    const dt = FIXED_STEP / 1000;
    const grounded = this.isGrounded();
    this.coyote = grounded ? 0.12 : Math.max(0, this.coyote - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    const left = this.keys.has('arrowleft') || this.keys.has('a') || this.touch.left;
    const right =
      this.keys.has('arrowright') || this.keys.has('d') || this.touch.right;
    const jump =
      this.keys.has('arrowup') ||
      this.keys.has('w') ||
      this.keys.has(' ') ||
      this.touch.jump;

    if (jump && !this.previousJump) this.jumpBuffer = 0.12;
    this.previousJump = jump;

    if (this.jumpBuffer > 0 && (grounded || this.coyote > 0)) {
      Matter.Body.setVelocity(this.ball, {
        x: this.ball.velocity.x,
        y: -9.9,
      });
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.squashX = 0.84;
      this.squashY = 1.18;
      this.sound.jump();
    }

    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    const maxSpeed = 7;
    if (dir !== 0) {
      const target = dir * maxSpeed;
      const next = this.ball.velocity.x + (target - this.ball.velocity.x) * 0.18;
      Matter.Body.setVelocity(this.ball, { x: next, y: this.ball.velocity.y });
    } else {
      const damping = grounded ? 0.96 : 0.995;
      Matter.Body.setVelocity(this.ball, {
        x: this.ball.velocity.x * damping,
        y: this.ball.velocity.y,
      });
    }

    if (this.ball.position.y > this.level.height * T + 2 * T) {
      this.loseLife();
    }

    this.lastVy = this.ball.velocity.y;
    Matter.Engine.update(this.engine, FIXED_STEP);
  }

  private isGrounded(): boolean {
    const start = { x: this.ball.position.x, y: this.ball.position.y };
    const end = {
      x: this.ball.position.x,
      y: this.ball.position.y + 0.55 * T,
    };
    const hits = Matter.Query.ray(this.solid, start, end, 2);
    return hits.length > 0 && this.ball.velocity.y > -1.5;
  }

  private updateVisual(dt: number): void {
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      if (this.blinking) {
        this.blinking = false;
        this.blinkTimer = 2.5 + Math.random() * 3;
      } else {
        this.blinking = true;
        this.blinkTimer = 0.13;
      }
    }

    this.particles.update(dt);
    this.shakeTime = Math.max(0, this.shakeTime - dt);

    const { viewW, viewH } = this.viewport();
    const targetX = clamp(
      this.ball.position.x - viewW / 2 + clamp(this.ball.velocity.x * 8, -2 * T, 2 * T),
      0,
      Math.max(0, this.level.width * T - viewW),
    );
    const targetY = clamp(
      this.ball.position.y - viewH * 0.55,
      0,
      Math.max(0, this.level.height * T - viewH),
    );
    this.camX += (targetX - this.camX) * 0.1;
    this.camY += (targetY - this.camY) * 0.1;
  }

  private draw(): void {
    const ctx = this.ctx;
    const width = this.canvas.clientWidth || 800;
    const height = this.canvas.clientHeight || 500;
    const { scale } = this.viewport();

    ctx.clearRect(0, 0, width, height);
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#87CEEB');
    sky.addColorStop(1, '#E0F7FA');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    this.drawClouds(ctx, width, height);
    this.drawHills(ctx, width, height, this.camX * 0.25, height * 0.72, 50, 0.003, '#81C784');
    this.drawHills(ctx, width, height, this.camX * 0.5, height * 0.82, 35, 0.005, '#66BB6A');

    ctx.save();
    ctx.scale(scale, scale);
    const shakeX =
      this.shakeTime > 0 ? (Math.random() - 0.5) * 2 * this.shakePower : 0;
    const shakeY =
      this.shakeTime > 0 ? (Math.random() - 0.5) * 2 * this.shakePower : 0;
    ctx.translate(-this.camX + shakeX, -this.camY + shakeY);

    for (const body of this.terrain) this.drawGround(body);
    for (const crate of this.crates) this.drawCrate(crate);
    for (const star of this.stars) {
      if (!star.collected) this.drawStar(star.body.position.x, star.body.position.y);
    }
    for (const enemy of this.enemies) this.drawEnemy(enemy.body);
    this.drawFinish(this.finish.position.x, this.finish.position.y);
    this.drawBall();
    this.particles.draw(ctx);

    ctx.restore();
  }

  private drawClouds(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    const period = 420;
    const offset = -((this.camX * 0.15 + performance.now() * 0.012) % period);
    for (let x = offset - period; x < width + period; x += period) {
      this.cloud(ctx, x + 80, height * 0.18, 1);
      this.cloud(ctx, x + 280, height * 0.28, 0.75);
    }
  }

  private cloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.arc(24, -10, 32, 0, Math.PI * 2);
    ctx.arc(54, -4, 24, 0, Math.PI * 2);
    ctx.arc(28, 10, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawHills(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    scrollX: number,
    baseY: number,
    amplitude: number,
    freq: number,
    color: string,
  ): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 24) {
      const worldX = x + scrollX;
      const y =
        baseY +
        Math.sin(worldX * freq) * amplitude +
        Math.cos(worldX * freq * 0.5) * amplitude * 0.4;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }

  private drawGround(body: Matter.Body): void {
    const ctx = this.ctx;
    const bounds = body.bounds;
    const x = bounds.min.x;
    const y = bounds.min.y;
    const w = bounds.max.x - bounds.min.x;
    const h = bounds.max.y - bounds.min.y;
    ctx.fillStyle = '#795548';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.fillStyle = '#4CAF50';
    ctx.beginPath();
    ctx.roundRect(x, y, w, Math.min(0.28 * T, h), 8);
    ctx.fill();
    ctx.strokeStyle = '#2e7d32';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 1);
    ctx.lineTo(x + w, y + 1);
    ctx.stroke();
  }

  private drawCrate(body: Matter.Body): void {
    const ctx = this.ctx;
    const x = body.bounds.min.x;
    const y = body.bounds.min.y;
    const w = body.bounds.max.x - x;
    const h = body.bounds.max.y - y;
    ctx.fillStyle = '#a66b3d';
    ctx.strokeStyle = '#5d351b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 6);
    ctx.lineTo(x + w - 6, y + h - 6);
    ctx.moveTo(x + w - 6, y + 6);
    ctx.lineTo(x + 6, y + h - 6);
    ctx.stroke();
  }

  private drawStar(x: number, y: number): void {
    const ctx = this.ctx;
    const r = 0.3 * T;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.2);
    ctx.shadowColor = '#ffd54f';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffd54f';
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 === 0 ? r : r * 0.45;
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawEnemy(body: Matter.Body): void {
    const ctx = this.ctx;
    const x = body.bounds.min.x;
    const y = body.bounds.min.y;
    const w = body.bounds.max.x - x;
    const h = body.bounds.max.y - y;
    ctx.fillStyle = '#212121';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x + w * 0.32, y + h * 0.38, w * 0.1, 0, Math.PI * 2);
    ctx.arc(x + w * 0.68, y + h * 0.38, w * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#212121';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.2, y + h * 0.2);
    ctx.lineTo(x + w * 0.4, y + h * 0.3);
    ctx.moveTo(x + w * 0.8, y + h * 0.2);
    ctx.lineTo(x + w * 0.6, y + h * 0.3);
    ctx.stroke();
  }

  private drawFinish(x: number, y: number): void {
    const ctx = this.ctx;
    ctx.strokeStyle = '#f8f2df';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y + 1.2 * T);
    ctx.lineTo(x, y - 1.2 * T);
    ctx.stroke();
    ctx.fillStyle = '#e53935';
    ctx.beginPath();
    ctx.moveTo(x, y - 1.2 * T);
    ctx.lineTo(x + 1.2 * T, y - 0.8 * T);
    ctx.lineTo(x, y - 0.4 * T);
    ctx.closePath();
    ctx.fill();
  }

  private drawBall(): void {
    const ctx = this.ctx;
    const x = this.ball.position.x;
    const y = this.ball.position.y;
    const r = 0.45 * T;
    const now = performance.now();
    ctx.save();
    ctx.translate(x, y);
    if (now < this.invulnerableUntil) {
      ctx.globalAlpha = Math.sin(now * 0.025) > 0 ? 0.45 : 1;
    }
    ctx.translate(0, r * (1 - this.squashY));
    ctx.scale(this.squashX, this.squashY);
    const gradient = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    gradient.addColorStop(0, '#ff5252');
    gradient.addColorStop(0.7, '#e53935');
    gradient.addColorStop(1, '#b71c1c');
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = '#7f0000';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.save();
    ctx.rotate(this.ball.angle);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.35, -r * 0.35, r * 0.22, r * 0.12, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const tilt = clamp(this.ball.velocity.x * 0.03, -0.22, 0.22);
    ctx.rotate(tilt);
    const eyeX = r * 0.28;
    const eyeY = -r * 0.12;
    const eyeR = r * 0.2;
    const speed = Math.hypot(this.ball.velocity.x, this.ball.velocity.y);
    const lookX = speed > 0.2 ? (this.ball.velocity.x / Math.max(speed, 4)) * r * 0.14 : 0;
    const lookY = speed > 0.2 ? (this.ball.velocity.y / Math.max(speed, 4)) * r * 0.14 : 0;

    if (now < this.invulnerableUntil) {
      ctx.strokeStyle = '#212121';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-eyeX - 5, eyeY - 4);
      ctx.lineTo(-eyeX + 3, eyeY);
      ctx.lineTo(-eyeX - 5, eyeY + 4);
      ctx.moveTo(eyeX + 5, eyeY - 4);
      ctx.lineTo(eyeX - 3, eyeY);
      ctx.lineTo(eyeX + 5, eyeY + 4);
      ctx.stroke();
    } else {
      this.drawEye(-eyeX + lookX * 0.5, eyeY + lookY * 0.5, eyeR, lookX, lookY);
      this.drawEye(eyeX + lookX * 0.5, eyeY + lookY * 0.5, eyeR, lookX, lookY);
    }

    const mouthY = r * 0.28 + lookY * 0.4;
    ctx.strokeStyle = '#212121';
    ctx.fillStyle = '#4a0000';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    if (now < this.invulnerableUntil) {
      ctx.beginPath();
      ctx.arc(lookX * 0.5, mouthY + 6, r * 0.18, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (this.ball.velocity.y > 6) {
      ctx.beginPath();
      ctx.ellipse(lookX * 0.5, mouthY, r * 0.13, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(lookX * 0.5, mouthY - 4, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawEye(
    x: number,
    y: number,
    radius: number,
    lookX: number,
    lookY: number,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    if (this.blinking) ctx.scale(1, 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.strokeStyle = '#212121';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    if (!this.blinking) {
      ctx.beginPath();
      ctx.arc(lookX * 0.6, lookY * 0.6, radius * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = '#111';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lookX * 0.6 - radius * 0.16, lookY * 0.6 - radius * 0.16, radius * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
    ctx.restore();
  }

  private viewport(): { viewW: number; viewH: number; scale: number } {
    const width = this.canvas.clientWidth || 800;
    const height = this.canvas.clientHeight || 500;
    const portrait = width < height;
    const scale = portrait
      ? Math.min(width / (7 * T), height / (14 * T))
      : Math.min(width / (14 * T), height / (9 * T));
    return {
      viewW: Math.min(this.level.width * T, width / scale),
      viewH: height / scale,
      scale,
    };
  }

  private hud(): RedBallHud {
    return {
      hearts: this.hearts,
      stars: this.starCount,
      totalStars: this.level.stars.length,
      paused: this.paused,
      time: this.elapsed,
    };
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
