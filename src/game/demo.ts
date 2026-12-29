import { GHOST, RECORDING } from './config.ts';
import { Ghost } from './ghost.ts';
import { RecordedPath } from './path.ts';
import type { ArenaSize } from './world.ts';

/** Ghosts on smooth looping curves, used as the living menu background. */
export function createDemoGhosts(size: ArenaSize): Ghost[] {
  const curves = [
    { fx: 1, fy: 2, phase: 0 },
    { fx: 2, fy: 1, phase: 1.1 },
    { fx: 2, fy: 3, phase: 2.3 },
    { fx: 1, fy: 1, phase: 4 },
  ];
  const samples = 240;
  return curves.map(({ fx, fy, phase }, id) => {
    const path = new RecordedPath(samples + 1);
    for (let i = 0; i <= samples; i++) {
      const a = (i / samples) * Math.PI * 2;
      path.add(
        (i / samples) * RECORDING.period,
        size.width * (0.5 + 0.42 * Math.sin(a * fx + phase)),
        size.height * (0.5 + 0.42 * Math.sin(a * fy + phase * 2)),
      );
    }
    // Staggered births so they never all rewind at once.
    return new Ghost(id, path, -id * (RECORDING.period + GHOST.rewind) * 0.25);
  });
}
