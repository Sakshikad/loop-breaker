import { DRIFTER, FRAGMENT, GHOST, LASER, PLAYER, RECORDING } from './config.ts';
import { LABEL_LIFE } from './effects.ts';
import type { Effects } from './effects.ts';
import type { Ghost } from './ghost.ts';
import { STICK_RADIUS } from './input.ts';
import type { Stick } from './input.ts';
import type { Point, RecordedPath } from './path.ts';
import type { World } from './world.ts';

export const COLORS = {
  background: '#0a0913',
  arena: '#100e1d',
  dot: '#26223f',
  border: '#2f2a4d',
  player: '#4df3ff',
  fragment: '#ffd84a',
  hazard: '#ff4b3e',
} as const;

const TAU = Math.PI * 2;
const CORNER = 18;
const PADDING = 10;
const MAX_PIXEL_RATIO = 2;
const GHOST_HUES = [275, 300, 255, 316, 288, 264];
const GHOST_TRAIL_SECONDS = 0.55;
const GHOST_TRAIL_STEPS = 12;

export const ghostColor = (id: number): string =>
  `hsl(${GHOST_HUES[id % GHOST_HUES.length]} 100% 72%)`;

export interface RenderOptions {
  /** How far to look past the last step, 0..1 of a step, in seconds. */
  ahead: number;
  alpha: number;
  showPlayer: boolean;
  stick: Stick | null;
  hint: string | null;
  /** Caption over each ghost, used by the tutorial. */
  ghostLabel: string | null;
  /** Caption on beams that are about to fire, while they are still new. */
  beamLabel: string | null;
}

/** Draws a World. It reads the simulation and never changes it. */
export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly glows = new Map<string, HTMLCanvasElement>();
  private backdrop: HTMLCanvasElement | null = null;
  private backdropKey = '';
  private cssWidth = 0;
  private cssHeight = 0;
  private pixelRatio = 1;
  private readonly point: Point = { x: 0, y: 0 };
  private clock = 0;
  /** CSS pixels per world unit in the current frame. */
  private scale = 1;
  private readonly trailX = new Float32Array(GHOST_TRAIL_STEPS + 1);
  private readonly trailY = new Float32Array(GHOST_TRAIL_STEPS + 1);

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
    this.canvas = canvas;
    this.ctx = ctx;
  }

  resize(cssWidth: number, cssHeight: number): void {
    this.cssWidth = cssWidth;
    this.cssHeight = cssHeight;
    this.pixelRatio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(cssWidth * this.pixelRatio));
    const height = Math.max(1, Math.round(cssHeight * this.pixelRatio));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  /** Aspect ratio available to the arena. */
  get aspect(): number {
    return Math.max(1, this.cssWidth - PADDING * 2) / Math.max(1, this.cssHeight - PADDING * 2);
  }

  draw(world: World, effects: Effects, dt: number, options: RenderOptions): void {
    const { ctx } = this;
    this.clock += dt;
    const scale = Math.max(
      0.01,
      Math.min(
        (this.cssWidth - PADDING * 2) / world.width,
        (this.cssHeight - PADDING * 2) / world.height,
      ),
    );
    this.scale = scale;
    const k = scale * this.pixelRatio;
    const shake = effects.shake * k;
    const left = (this.canvas.width - world.width * k) / 2 + (Math.random() - 0.5) * shake;
    const top = (this.canvas.height - world.height * k) / 2 + (Math.random() - 0.5) * shake;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.backdropFor(world, k), left, top);
    ctx.setTransform(k, 0, 0, k, left, top);

    const time = world.time + options.ahead;
    this.drawBorder(world, options);
    this.drawLaserWarnings(world);
    this.drawFragments(world);
    if (options.showPlayer) this.drawArrival(world);
    for (const ghost of world.ghosts) this.drawGhost(ghost, time);
    this.drawDrifters(world, options.alpha);
    this.drawLaserBeams(world);
    if (options.showPlayer && !world.dead) this.drawPlayer(world, effects, options);
    this.drawEffects(effects);
    if (options.beamLabel) this.drawBeamLabels(world, options.beamLabel);
    if (options.ghostLabel) this.drawGhostLabels(world, time, options.ghostLabel);

    if (options.stick?.active) this.drawStick(options.stick);
  }

  /** The static arena floor, drawn once per size. */
  private backdropFor(world: World, k: number): HTMLCanvasElement {
    const key = `${world.width}x${world.height}@${k}`;
    if (this.backdrop && this.backdropKey === key) return this.backdrop;
    const canvas = this.backdrop ?? document.createElement('canvas');
    canvas.width = Math.ceil(world.width * k);
    canvas.height = Math.ceil(world.height * k);
    const c = canvas.getContext('2d')!;
    c.scale(k, k);
    c.fillStyle = COLORS.arena;
    c.beginPath();
    c.roundRect(0, 0, world.width, world.height, CORNER);
    c.fill();
    c.fillStyle = COLORS.dot;
    const gap = 40;
    const offsetX = (world.width % gap) / 2 + gap / 2;
    const offsetY = (world.height % gap) / 2 + gap / 2;
    for (let x = offsetX; x < world.width; x += gap) {
      for (let y = offsetY; y < world.height; y += gap) {
        c.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    this.backdrop = canvas;
    this.backdropKey = key;
    return canvas;
  }

  /** The arena edge doubles as the recording timer: full circle, new ghost. */
  private drawBorder(world: World, options: RenderOptions): void {
    const { ctx } = this;
    const { width: w, height: h } = world;
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.border;
    this.traceBorder(w, h);
    ctx.stroke();
    if (!options.showPlayer) return;
    const length = 2 * (w + h) - 8 * CORNER + TAU * CORNER;
    const progress = Math.min(1, (world.segmentTime + options.ahead) / RECORDING.period);
    const warning = world.ghostWarningProgress > 0;
    ctx.strokeStyle = warning ? ghostColor(this.nextGhostId(world)) : COLORS.player;
    ctx.globalAlpha = warning ? 0.75 + 0.25 * Math.sin(this.clock * 16) : 0.6;
    ctx.setLineDash([length * progress, length]);
    this.traceBorder(w, h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  private traceBorder(w: number, h: number): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.arcTo(w, 0, w, h, CORNER);
    ctx.arcTo(w, h, 0, h, CORNER);
    ctx.arcTo(0, h, 0, 0, CORNER);
    ctx.arcTo(0, 0, w, 0, CORNER);
    ctx.closePath();
  }

  private nextGhostId(world: World): number {
    const last = world.ghosts[world.ghosts.length - 1];
    return last ? last.id + 1 : 0;
  }

  /** Shows where the next ghost will appear and which way it will go. */
  private drawArrival(world: World): void {
    const progress = world.ghostWarningProgress;
    if (progress > 0) {
      this.drawForming(world.recorder.current, ghostColor(this.nextGhostId(world)), progress);
    }
  }

  private drawForming(path: RecordedPath, color: string, progress: number): void {
    const { ctx, point } = this;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.45 * Math.min(1, progress * 3);
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 7]);
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      path.sample(i * 0.1, point);
      if (i === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    path.sample(0, point);
    ctx.globalAlpha = 0.35 + 0.55 * progress;
    ctx.beginPath();
    ctx.arc(point.x, point.y, GHOST.radius + 30 * (1 - progress), 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.3 * progress;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(point.x, point.y, GHOST.radius * progress, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private drawGhost(ghost: Ghost, time: number): void {
    const { ctx, point } = this;
    const color = ghostColor(ghost.id);
    if (!ghost.isSolid(time)) {
      this.drawForming(ghost.path, color, ghost.rewindProgress(time));
      return;
    }
    const t = ghost.cycleTime(time);
    this.drawGhostTrail(ghost.path, t, color);
    ctx.strokeStyle = color;
    ghost.path.sample(t, point);
    this.glow(point.x, point.y, color, 40, 0.4);
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(point.x, point.y, GHOST.radius, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(point.x, point.y, GHOST.radius - 1, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Keeps captions readable where the arena is scaled down. */
  private get captionSize(): number {
    return Math.max(17, 14 / this.scale);
  }

  private drawBeamLabels(world: World, label: string): void {
    for (const laser of world.lasers) {
      if (laser.age >= laser.warning) continue;
      const vertical = laser.axis === 'x';
      const x = vertical ? laser.pos : world.width / 2;
      const y = vertical ? 40 : laser.pos + (laser.pos < 60 ? 32 : -30);
      this.text(label, Math.min(world.width - 90, Math.max(90, x)), y, this.captionSize, '#ff9187');
    }
  }

  private drawGhostLabels(world: World, time: number, label: string): void {
    for (const ghost of world.ghosts) {
      const { x, y } = ghost.positionAt(time, this.point);
      const labelX = Math.min(world.width - 70, Math.max(70, x));
      this.text(label, labelX, y < 50 ? y + 32 : y - 30, this.captionSize, ghostColor(ghost.id));
    }
  }

  /** One tapered shape per ghost, following the path it has just replayed. */
  private drawGhostTrail(path: RecordedPath, t: number, color: string): void {
    const { ctx, point, trailX, trailY } = this;
    let n = 0;
    for (let i = 0; i <= GHOST_TRAIL_STEPS; i++) {
      const at = t - (i / GHOST_TRAIL_STEPS) * GHOST_TRAIL_SECONDS;
      if (at < 0) break;
      path.sample(at, point);
      // Skip points where the ghost stood still; they have no direction.
      if (n > 0 && Math.hypot(point.x - trailX[n - 1], point.y - trailY[n - 1]) < 1) continue;
      trailX[n] = point.x;
      trailY[n] = point.y;
      n++;
    }
    if (n < 2) return;
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = color;
    ctx.beginPath();
    // Down one side to the tip, then back up the other.
    for (let j = 0; j < n * 2 - 1; j++) {
      const i = j < n ? j : n * 2 - 2 - j;
      const side = j < n ? 1 : -1;
      const before = Math.max(0, i - 1);
      const after = Math.min(n - 1, i + 1);
      const dx = trailX[after] - trailX[before];
      const dy = trailY[after] - trailY[before];
      const half = (side * GHOST.radius * 0.8 * (1 - i / (n - 1))) / (Math.hypot(dx, dy) || 1);
      ctx.lineTo(trailX[i] - dy * half, trailY[i] + dx * half);
    }
    ctx.closePath();
    ctx.fill();
  }

  private drawPlayer(world: World, effects: Effects, options: RenderOptions): void {
    const { ctx } = this;
    const p = world.player;
    const x = p.px + (p.x - p.px) * options.alpha;
    const y = p.py + (p.y - p.py) * options.alpha;

    ctx.fillStyle = COLORS.player;
    effects.trail.forEach((t, i) => {
      const f = (i + 1) / effects.trail.length;
      ctx.globalAlpha = 0.16 * f;
      ctx.beginPath();
      ctx.arc(t.x, t.y, PLAYER.radius * (0.3 + 0.6 * f), 0, TAU);
      ctx.fill();
    });

    // Blinks while a tutorial hit is being forgiven.
    const hit = world.time - world.lastHitAt < PLAYER.hitGrace;
    const visible = hit && Math.sin(this.clock * 30) < 0 ? 0.3 : 1;
    this.glow(x, y, hit ? COLORS.hazard : COLORS.player, 58, 0.6);
    ctx.globalAlpha = visible;
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.arc(x, y, PLAYER.radius, 0, TAU);
    ctx.fill();
    // The white core leans towards the direction of travel.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + (p.vx / PLAYER.speed) * 4, y + (p.vy / PLAYER.speed) * 4, 6.5, 0, TAU);
    ctx.fill();

    ctx.globalAlpha = 1;

    if (world.chainLeft > 0 && world.multiplier > 1) {
      ctx.strokeStyle = COLORS.fragment;
      ctx.lineWidth = 2.5;
      const sweep = TAU * (world.chainLeft / FRAGMENT.chainWindow);
      ctx.beginPath();
      ctx.arc(x, y, PLAYER.radius + 7, -Math.PI / 2, -Math.PI / 2 + sweep);
      ctx.stroke();
    }
    if (options.hint) {
      ctx.globalAlpha = Math.min(1, Math.max(0, (3.4 - world.time) * 2)) * 0.9;
      const hintX = Math.min(world.width - 120, Math.max(120, x));
      const hintY = y + (y > world.height - 80 ? -48 : 48);
      this.text(options.hint, hintX, hintY, 17, '#e9e6ff');
      ctx.globalAlpha = 1;
    }
  }

  private drawFragments(world: World): void {
    const { ctx } = this;
    for (const f of world.fragments) {
      const grow = Math.min(1, f.age * 4);
      const pulse = 1 + 0.12 * Math.sin(this.clock * 5 + f.x);
      const bob = Math.sin(this.clock * 2.6 + f.y) * 3;
      const r = FRAGMENT.radius * grow * pulse;
      this.glow(f.x, f.y + bob, COLORS.fragment, 38 * grow, 0.45);
      ctx.save();
      ctx.translate(f.x, f.y + bob);
      ctx.rotate(Math.sin(this.clock * 1.7 + f.x) * 0.35);
      ctx.fillStyle = COLORS.fragment;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.35);
      ctx.lineTo(r * 0.9, 0);
      ctx.lineTo(0, r * 1.35);
      ctx.lineTo(-r * 0.9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff6cf';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.35);
      ctx.lineTo(r * 0.3, 0);
      ctx.lineTo(0, r * 1.35);
      ctx.lineTo(-r * 0.9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawDrifters(world: World, alpha: number): void {
    const { ctx } = this;
    for (const d of world.drifters) {
      const x = d.px + (d.x - d.px) * alpha;
      const y = d.py + (d.y - d.py) * alpha;
      const forming = Math.min(1, d.age / DRIFTER.warning);
      if (forming < 1) {
        ctx.strokeStyle = COLORS.hazard;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.35 + 0.5 * forming;
        ctx.beginPath();
        ctx.arc(x, y, DRIFTER.radius + 26 * (1 - forming), 0, TAU);
        ctx.stroke();
      } else {
        this.glow(x, y, COLORS.hazard, 42, 0.45);
      }
      ctx.globalAlpha = forming < 1 ? 0.25 + 0.3 * forming : 1;
      ctx.fillStyle = COLORS.hazard;
      ctx.beginPath();
      const points = 8;
      for (let i = 0; i < points * 2; i++) {
        const r = i % 2 === 0 ? DRIFTER.radius : DRIFTER.radius * 0.62;
        const angle = this.clock * 2.4 + (i * Math.PI) / points;
        ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COLORS.arena;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  private drawLaserWarnings(world: World): void {
    const { ctx } = this;
    for (const laser of world.lasers) {
      if (laser.age >= laser.warning) continue;
      const progress = laser.age / laser.warning;
      ctx.fillStyle = COLORS.hazard;
      ctx.globalAlpha = 0.06 + 0.12 * progress;
      this.fillBeam(world, laser.axis, laser.pos, LASER.halfWidth);
      ctx.globalAlpha = 0.35 + 0.5 * progress;
      // Two edges close in on the centre line as the beam charges.
      const gap = LASER.halfWidth * (1 - progress);
      this.fillBeam(world, laser.axis, laser.pos - gap, 1);
      this.fillBeam(world, laser.axis, laser.pos + gap, 1);
      ctx.globalAlpha = 1;
    }
  }

  private drawLaserBeams(world: World): void {
    const { ctx } = this;
    for (const laser of world.lasers) {
      if (laser.age < laser.warning) continue;
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = COLORS.hazard;
      this.fillBeam(world, laser.axis, laser.pos, LASER.halfWidth * 2);
      ctx.globalAlpha = 1;
      this.fillBeam(world, laser.axis, laser.pos, LASER.halfWidth);
      ctx.fillStyle = '#ffe1dc';
      this.fillBeam(world, laser.axis, laser.pos, LASER.halfWidth * 0.35);
    }
  }

  private fillBeam(world: World, axis: 'x' | 'y', pos: number, half: number): void {
    if (axis === 'x') this.ctx.fillRect(pos - half, 0, half * 2, world.height);
    else this.ctx.fillRect(0, pos - half, world.width, half * 2);
  }

  private drawEffects(effects: Effects): void {
    const { ctx } = this;
    for (const p of effects.particles) {
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    for (const r of effects.rings) {
      const f = 1 - r.life / r.maxLife;
      ctx.globalAlpha = 1 - f;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * (1 - f) + 0.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * (0.25 + 0.75 * f), 0, TAU);
      ctx.stroke();
    }
    for (const l of effects.labels) {
      ctx.globalAlpha = Math.min(1, (l.life / LABEL_LIFE) * 2);
      this.text(l.text, l.x, l.y, 19, COLORS.fragment);
    }
    ctx.globalAlpha = 1;
  }

  private drawStick(stick: Stick): void {
    const { ctx } = this;
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stick.baseX, stick.baseY, STICK_RADIUS, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.arc(stick.knobX, stick.knobY, 22, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private text(value: string, x: number, y: number, size: number, color: string): void {
    const { ctx } = this;
    ctx.font = `700 ${size}px "Chakra Petch", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  /** Pre-rendered glow sprites; canvas shadows are too slow on phones. */
  private glow(x: number, y: number, color: string, radius: number, alpha: number): void {
    let sprite = this.glows.get(color);
    if (!sprite) {
      const size = 128;
      sprite = document.createElement('canvas');
      sprite.width = size;
      sprite.height = size;
      const c = sprite.getContext('2d')!;
      // Tint an alpha gradient, which works for any CSS colour notation.
      const gradient = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      gradient.addColorStop(0, 'rgba(0,0,0,1)');
      gradient.addColorStop(0.35, 'rgba(0,0,0,0.42)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gradient;
      c.fillRect(0, 0, size, size);
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = color;
      c.fillRect(0, 0, size, size);
      this.glows.set(color, sprite);
    }
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    this.ctx.globalAlpha = 1;
  }
}
