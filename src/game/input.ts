import type { Point } from './path.ts';

const KEY_DIRECTIONS: Record<string, readonly [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export const STICK_RADIUS = 52;
const DEAD_ZONE = 0.14;
/** Full speed is reached before the rim, so the thumb travels less. */
const FULL_TILT = 0.7;

export interface Stick {
  active: boolean;
  baseX: number;
  baseY: number;
  knobX: number;
  knobY: number;
}

/** Keyboard plus a floating joystick that appears wherever the thumb lands. */
export class Input {
  /** While false, touches and key defaults are left to the page. */
  enabled = false;
  /** Joystick geometry in CSS pixels relative to the surface, for drawing. */
  readonly stick: Stick = { active: false, baseX: 0, baseY: 0, knobX: 0, knobY: 0 };

  private readonly surface: HTMLElement;
  private readonly held = new Set<string>();
  private readonly listeners = new AbortController();
  private pointerId: number | null = null;

  constructor(surface: HTMLElement) {
    this.surface = surface;
    const { signal } = this.listeners;
    window.addEventListener('keydown', this.onKeyDown, { signal });
    window.addEventListener('keyup', (e) => this.held.delete(e.code), { signal });
    window.addEventListener('blur', () => this.reset(), { signal });
    surface.addEventListener('pointerdown', this.onPointerDown, { signal });
    surface.addEventListener('pointermove', this.onPointerMove, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      surface.addEventListener(type, this.onPointerEnd, { signal });
    }
    // iOS needs these cancelled outright to stop scrolling, zoom and selection.
    for (const type of ['touchstart', 'touchmove'] as const) {
      surface.addEventListener(type, this.blockDefault, { signal, passive: false });
    }
    surface.addEventListener('contextmenu', this.blockDefault, { signal });
  }

  /** Writes the current direction, length 0..1, into `out`. */
  read(out: Point): Point {
    out.x = 0;
    out.y = 0;
    if (this.stick.active) {
      const dx = (this.stick.knobX - this.stick.baseX) / STICK_RADIUS;
      const dy = (this.stick.knobY - this.stick.baseY) / STICK_RADIUS;
      const tilt = Math.hypot(dx, dy);
      if (tilt > DEAD_ZONE) {
        const strength = Math.min(1, (tilt - DEAD_ZONE) / (FULL_TILT - DEAD_ZONE));
        out.x = (dx / tilt) * strength;
        out.y = (dy / tilt) * strength;
      }
      return out;
    }
    for (const code of this.held) {
      out.x += KEY_DIRECTIONS[code][0];
      out.y += KEY_DIRECTIONS[code][1];
    }
    // W and Up held together still count as one direction.
    out.x = Math.sign(out.x);
    out.y = Math.sign(out.y);
    const length = Math.hypot(out.x, out.y);
    if (length > 1) {
      out.x /= length;
      out.y /= length;
    }
    return out;
  }

  reset(): void {
    this.held.clear();
    this.stick.active = false;
    this.pointerId = null;
  }

  destroy(): void {
    this.listeners.abort();
    this.reset();
  }

  private readonly blockDefault = (e: Event): void => {
    if (this.enabled && e.cancelable) e.preventDefault();
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.enabled && e.code === 'Space') e.preventDefault();
    if (!(e.code in KEY_DIRECTIONS)) return;
    if (this.enabled) e.preventDefault();
    // Leave arrow keys to the volume slider when it has focus.
    if (e.target instanceof HTMLInputElement) return;
    this.held.add(e.code);
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.enabled || e.pointerType === 'mouse' || this.pointerId !== null) return;
    this.pointerId = e.pointerId;
    try {
      this.surface.setPointerCapture(e.pointerId);
    } catch {
      // The pointer may already be gone; the end events still reset us.
    }
    const { x, y } = this.toSurface(e);
    Object.assign(this.stick, { active: true, baseX: x, baseY: y, knobX: x, knobY: y });
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    const { x, y } = this.toSurface(e);
    const s = this.stick;
    s.knobX = x;
    s.knobY = y;
    // The base trails a thumb that drifts past the rim, so reversing is instant.
    const dx = x - s.baseX;
    const dy = y - s.baseY;
    const distance = Math.hypot(dx, dy);
    if (distance > STICK_RADIUS) {
      const excess = 1 - STICK_RADIUS / distance;
      s.baseX += dx * excess;
      s.baseY += dy * excess;
    }
  };

  private readonly onPointerEnd = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.stick.active = false;
  };

  private toSurface(e: PointerEvent): Point {
    const rect = this.surface.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
}
