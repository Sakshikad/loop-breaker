import { GHOST } from './config.ts';
import type { Point, RecordedPath } from './path.ts';

/**
 * Replays one recorded segment forever: the full path at its original speed,
 * then a short harmless rewind while it re-forms at the start. Without the
 * rewind it would teleport from the end to the start and could kill unseen.
 */
export class Ghost {
  readonly id: number;
  readonly path: RecordedPath;
  readonly bornAt: number;

  constructor(id: number, path: RecordedPath, bornAt: number) {
    this.id = id;
    this.path = path;
    this.bornAt = bornAt;
  }

  /** Seconds into the current cycle; past `path.duration` means rewinding. */
  cycleTime(worldTime: number): number {
    const cycle = this.path.duration + GHOST.rewind;
    return Math.max(0, worldTime - this.bornAt) % cycle;
  }

  isSolid(worldTime: number): boolean {
    return this.cycleTime(worldTime) <= this.path.duration;
  }

  /** 0 at the start of the rewind, 1 when about to reappear. */
  rewindProgress(worldTime: number): number {
    return Math.max(0, (this.cycleTime(worldTime) - this.path.duration) / GHOST.rewind);
  }

  /** Current position, or the start position while rewinding. */
  positionAt(worldTime: number, out: Point): Point {
    const t = this.cycleTime(worldTime);
    return this.path.sample(t <= this.path.duration ? t : 0, out);
  }
}
