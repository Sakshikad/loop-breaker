import { ARENA, DRIFTER, FRAGMENT, GHOST, LASER, PLAYER, RECORDING, STEP } from './config.ts';
import {
  CROSSED_LASERS_START,
  LASERS_START,
  drifterCount,
  drifterSpeed,
  laserInterval,
  laserWarning,
} from './difficulty.ts';
import { Ghost } from './ghost.ts';
import { PathRecorder } from './path.ts';
import type { Point } from './path.ts';
import type { Random } from './random.ts';

/** `px`/`py` hold the previous step's position for render interpolation. */
export interface Body extends Point {
  px: number;
  py: number;
}

export interface Fragment extends Point {
  age: number;
}

export interface Drifter extends Body {
  dx: number;
  dy: number;
  pace: number;
  age: number;
}

export interface Laser {
  /** 'x' is a vertical beam at x = pos, 'y' a horizontal beam at y = pos. */
  axis: 'x' | 'y';
  pos: number;
  age: number;
  warning: number;
}

export type DeathCause = 'ghost' | 'drifter' | 'laser';

export type WorldEvent =
  | { type: 'collect'; x: number; y: number; points: number; multiplier: number }
  | { type: 'ghostWarning' }
  | { type: 'ghostSpawn'; x: number; y: number }
  | { type: 'laserWarning' }
  | { type: 'laserFire' }
  | { type: 'hit'; x: number; y: number }
  | { type: 'death'; x: number; y: number; cause: DeathCause };

/** What is switched on. A normal run uses the defaults throughout. */
export interface WorldRules {
  recording: boolean;
  /** Whether drifters and lasers arrive on their own. */
  hazards: boolean;
  lethal: boolean;
  fragments: number;
}

export interface ArenaSize {
  width: number;
  height: number;
}

const STEPS_PER_SEGMENT = Math.round(RECORDING.period / STEP);
const SAMPLES_PER_SEGMENT = STEPS_PER_SEGMENT / RECORDING.stepsPerSample;
const WARNING_STEP = STEPS_PER_SEGMENT - Math.round(GHOST.warning / STEP);

/** Arena matching the screen's shape, with a constant area. */
export function arenaForAspect(aspect: number): ArenaSize {
  const a = Math.min(ARENA.maxAspect, Math.max(ARENA.minAspect, aspect || 1));
  return {
    width: Math.round(Math.sqrt(ARENA.area * a)),
    height: Math.round(Math.sqrt(ARENA.area / a)),
  };
}

const within = (ax: number, ay: number, bx: number, by: number, r: number): boolean =>
  (ax - bx) ** 2 + (ay - by) ** 2 < r * r;

/**
 * The whole simulation, with no DOM or timers. It advances only in fixed steps,
 * so the outcome does not depend on the display's frame rate.
 */
export class World {
  readonly width: number;
  readonly height: number;
  readonly player: Body & { vx: number; vy: number };
  readonly recorder = new PathRecorder(SAMPLES_PER_SEGMENT);
  readonly ghosts: Ghost[] = [];
  readonly drifters: Drifter[] = [];
  readonly fragments: Fragment[] = [];
  readonly lasers: Laser[] = [];
  /** Filled by `step`; the consumer empties it. */
  readonly events: WorldEvent[] = [];
  readonly rules: WorldRules = {
    recording: true,
    hazards: true,
    lethal: true,
    fragments: FRAGMENT.count,
  };

  score = 0;
  multiplier = 1;
  /** Seconds left to extend the chain. */
  chainLeft = 0;
  dead = false;
  lastHitAt = -Infinity;

  private stepCount = 0;
  private segmentStep = 0;
  private nextGhostId = 0;
  private nextLaserAt = LASERS_START;
  private readonly random: Random;
  private readonly scratch: Point = { x: 0, y: 0 };

  constructor(size: ArenaSize, random: Random = Math.random) {
    this.width = size.width;
    this.height = size.height;
    this.random = random;
    const x = size.width / 2;
    const y = size.height / 2;
    this.player = { x, y, px: x, py: y, vx: 0, vy: 0 };
    this.recorder.add(0, x, y);
    this.fillFragments();
  }

  get time(): number {
    return this.stepCount * STEP;
  }

  /** Time into the segment being recorded. */
  get segmentTime(): number {
    return this.segmentStep * STEP;
  }

  /** 0..1 while the next ghost's arrival is being announced, otherwise 0. */
  get ghostWarningProgress(): number {
    return Math.max(0, 1 - (RECORDING.period - this.segmentTime) / GHOST.warning);
  }

  /** Advances one fixed step. (inputX, inputY) is a vector of length <= 1. */
  step(inputX: number, inputY: number): void {
    if (this.dead) return;
    this.stepCount++;
    this.movePlayer(inputX, inputY);
    this.recordMovement();
    this.updateDrifters();
    this.updateLasers();
    this.updateFragments();
    this.checkDeath();
  }

  /** Begins a fresh segment from the player's current position. */
  startRecording(): void {
    this.recorder.finish(this.player.x, this.player.y);
    this.segmentStep = 0;
    this.rules.recording = true;
  }

  private movePlayer(inputX: number, inputY: number): void {
    const p = this.player;
    const length = Math.hypot(inputX, inputY);
    const scale = length > 1 ? 1 / length : 1;
    const blend = 1 - Math.exp(-PLAYER.response * STEP);
    p.vx += (inputX * scale * PLAYER.speed - p.vx) * blend;
    p.vy += (inputY * scale * PLAYER.speed - p.vy) * blend;
    p.px = p.x;
    p.py = p.y;
    const r = PLAYER.radius;
    p.x = Math.min(this.width - r, Math.max(r, p.x + p.vx * STEP));
    p.y = Math.min(this.height - r, Math.max(r, p.y + p.vy * STEP));
  }

  private recordMovement(): void {
    if (!this.rules.recording) return;
    const step = ++this.segmentStep;
    const { x, y } = this.player;
    if (step === STEPS_PER_SEGMENT) {
      this.segmentStep = 0;
      this.recorder.add(RECORDING.period, x, y);
      const path = this.recorder.finish(x, y);
      const ghost = new Ghost(this.nextGhostId++, path, this.time);
      this.ghosts.push(ghost);
      if (this.ghosts.length > GHOST.maxActive) this.ghosts.shift();
      this.events.push({ type: 'ghostSpawn', x: path.xs[0], y: path.ys[0] });
      return;
    }
    if (step % RECORDING.stepsPerSample === 0) this.recorder.add(step * STEP, x, y);
    if (step === WARNING_STEP) this.events.push({ type: 'ghostWarning' });
  }

  private updateDrifters(): void {
    if (this.rules.hazards && this.drifters.length < drifterCount(this.time)) this.spawnDrifter();
    const speed = drifterSpeed(this.time);
    const r = DRIFTER.radius;
    for (const d of this.drifters) {
      d.age += STEP;
      d.px = d.x;
      d.py = d.y;
      if (d.age < DRIFTER.warning) continue;
      d.x += d.dx * d.pace * speed * STEP;
      d.y += d.dy * d.pace * speed * STEP;
      if (d.x < r) {
        d.x = r;
        d.dx = Math.abs(d.dx);
      } else if (d.x > this.width - r) {
        d.x = this.width - r;
        d.dx = -Math.abs(d.dx);
      }
      if (d.y < r) {
        d.y = r;
        d.dy = Math.abs(d.dy);
      } else if (d.y > this.height - r) {
        d.y = this.height - r;
        d.dy = -Math.abs(d.dy);
      }
    }
  }

  /** Drifters enter from the corner farthest from the player. */
  spawnDrifter(): void {
    const left = this.player.x > this.width / 2;
    const top = this.player.y > this.height / 2;
    const inset = DRIFTER.radius * 2;
    const x = left ? inset : this.width - inset;
    const y = top ? inset : this.height - inset;
    const angle = ((25 + this.random() * 40) * Math.PI) / 180;
    this.drifters.push({
      x,
      y,
      px: x,
      py: y,
      dx: Math.cos(angle) * (left ? 1 : -1),
      dy: Math.sin(angle) * (top ? 1 : -1),
      pace: 0.85 + this.random() * 0.3,
      age: 0,
    });
  }

  private updateLasers(): void {
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const laser = this.lasers[i];
      const before = laser.age;
      laser.age += STEP;
      if (before < laser.warning && laser.age >= laser.warning) {
        this.events.push({ type: 'laserFire' });
      }
      if (laser.age >= laser.warning + LASER.active) this.lasers.splice(i, 1);
    }
    if (!this.rules.hazards || this.time < this.nextLaserAt) return;
    this.nextLaserAt = this.time + laserInterval(this.time);
    const vertical = this.random() < 0.5;
    this.spawnLaser(vertical ? 'x' : 'y');
    if (this.time >= CROSSED_LASERS_START && this.random() < 0.5) {
      this.spawnLaser(vertical ? 'y' : 'x');
    }
    this.events.push({ type: 'laserWarning' });
  }

  /** Aimed near the player, with enough warning to step out of the way. */
  spawnLaser(axis: 'x' | 'y'): void {
    const size = axis === 'x' ? this.width : this.height;
    const target = axis === 'x' ? this.player.x : this.player.y;
    const pos = target + (this.random() - 0.5) * 220;
    this.lasers.push({
      axis,
      pos: Math.min(size - 40, Math.max(40, pos)),
      age: 0,
      warning: laserWarning(this.time),
    });
  }

  private updateFragments(): void {
    if (this.chainLeft > 0) {
      this.chainLeft = Math.max(0, this.chainLeft - STEP);
      if (this.chainLeft === 0) this.multiplier = 1;
    }
    const reach = PLAYER.radius + FRAGMENT.pickupRadius;
    for (let i = this.fragments.length - 1; i >= 0; i--) {
      const f = this.fragments[i];
      f.age += STEP;
      if (!within(f.x, f.y, this.player.x, this.player.y, reach)) continue;
      if (this.chainLeft > 0) {
        this.multiplier = Math.min(FRAGMENT.maxMultiplier, this.multiplier + 1);
      }
      this.chainLeft = FRAGMENT.chainWindow;
      const points = FRAGMENT.points * this.multiplier;
      this.score += points;
      this.events.push({ type: 'collect', x: f.x, y: f.y, points, multiplier: this.multiplier });
      this.fragments.splice(i, 1);
    }
    this.fillFragments();
  }

  private fillFragments(): void {
    while (this.fragments.length < this.rules.fragments) this.spawnFragment();
  }

  private spawnFragment(): void {
    const { margin, minPlayerDistance, minSpacing } = FRAGMENT;
    let x = 0;
    let y = 0;
    for (let attempt = 0; attempt < 24; attempt++) {
      x = margin + this.random() * (this.width - margin * 2);
      y = margin + this.random() * (this.height - margin * 2);
      const clear =
        !within(x, y, this.player.x, this.player.y, minPlayerDistance) &&
        this.fragments.every((f) => !within(x, y, f.x, f.y, minSpacing));
      if (clear) break;
    }
    this.fragments.push({ x, y, age: 0 });
  }

  private checkDeath(): void {
    const cause = this.findHit();
    if (!cause) return;
    if (this.rules.lethal) {
      this.die(cause);
    } else if (this.time - this.lastHitAt >= PLAYER.hitGrace) {
      this.lastHitAt = this.time;
      this.events.push({ type: 'hit', x: this.player.x, y: this.player.y });
    }
  }

  private findHit(): DeathCause | null {
    const { x, y } = this.player;
    const time = this.time;
    for (const ghost of this.ghosts) {
      if (!ghost.isSolid(time)) continue;
      const g = ghost.positionAt(time, this.scratch);
      if (within(x, y, g.x, g.y, PLAYER.hitRadius + GHOST.hitRadius)) return 'ghost';
    }
    for (const d of this.drifters) {
      if (d.age < DRIFTER.warning) continue;
      if (within(x, y, d.x, d.y, PLAYER.hitRadius + DRIFTER.hitRadius)) return 'drifter';
    }
    for (const laser of this.lasers) {
      if (laser.age < laser.warning) continue;
      const distance = Math.abs((laser.axis === 'x' ? x : y) - laser.pos);
      if (distance < PLAYER.hitRadius + LASER.halfWidth) return 'laser';
    }
    return null;
  }

  private die(cause: DeathCause): void {
    this.dead = true;
    this.events.push({ type: 'death', x: this.player.x, y: this.player.y, cause });
  }
}
