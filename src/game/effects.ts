import type { Point } from './path.ts';

interface Particle extends Point {
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Ring extends Point {
  life: number;
  maxLife: number;
  radius: number;
  color: string;
}

interface Label extends Point {
  life: number;
  text: string;
}

const MAX_PARTICLES = 220;
const TRAIL_INTERVAL = 1 / 60;
const TRAIL_LENGTH = 16;
export const LABEL_LIFE = 0.8;

/** Purely cosmetic state. Nothing here can influence the simulation. */
export class Effects {
  readonly particles: Particle[] = [];
  readonly rings: Ring[] = [];
  readonly labels: Label[] = [];
  readonly trail: Point[] = [];
  shake = 0;
  private trailClock = 0;
  private readonly reducedMotion: boolean;

  constructor(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  clear(): void {
    this.particles.length = 0;
    this.rings.length = 0;
    this.labels.length = 0;
    this.trail.length = 0;
    this.shake = 0;
  }

  burst(x: number, y: number, color: string, count: number, speed: number): void {
    const n = this.reducedMotion ? Math.ceil(count / 3) : count;
    for (let i = 0; i < n && this.particles.length < MAX_PARTICLES; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.25 + Math.random() * 0.75);
      const maxLife = 0.35 + Math.random() * 0.45;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: maxLife,
        maxLife,
        size: 1.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  ring(x: number, y: number, color: string, radius: number, maxLife = 0.45): void {
    this.rings.push({ x, y, color, radius, life: maxLife, maxLife });
  }

  label(x: number, y: number, text: string): void {
    this.labels.push({ x, y, text, life: LABEL_LIFE });
  }

  addShake(amount: number): void {
    if (!this.reducedMotion) this.shake = Math.min(14, this.shake + amount);
  }

  addTrail(x: number, y: number, dt: number): void {
    this.trailClock += dt;
    if (this.trailClock < TRAIL_INTERVAL) return;
    this.trailClock %= TRAIL_INTERVAL;
    const point = this.trail.length >= TRAIL_LENGTH ? this.trail.shift()! : { x: 0, y: 0 };
    point.x = x;
    point.y = y;
    this.trail.push(point);
  }

  update(dt: number): void {
    const drag = Math.exp(-3.5 * dt);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy *= drag;
    }
    for (const l of this.labels) l.y -= 34 * dt;
    expire(this.particles, dt);
    expire(this.rings, dt);
    expire(this.labels, dt);
    this.shake *= Math.exp(-7 * dt);
    if (this.shake < 0.1) this.shake = 0;
  }
}

function expire(items: { life: number }[], dt: number): void {
  let kept = 0;
  for (const item of items) {
    item.life -= dt;
    if (item.life > 0) items[kept++] = item;
  }
  items.length = kept;
}
