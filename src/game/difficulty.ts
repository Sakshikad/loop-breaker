/**
 * Difficulty as pure functions of survival time. Ghosts add pressure every ten
 * seconds on their own, so everything here ramps gently and levels off.
 */
const DRIFTER_TIMES = [1.5, 14, 34, 58, 88, 125, 170];

export function drifterCount(time: number): number {
  let n = 0;
  while (n < DRIFTER_TIMES.length && time >= DRIFTER_TIMES[n]) n++;
  return n;
}

/** Always well below the player's own speed, so drifters can be outrun. */
export function drifterSpeed(time: number): number {
  return 85 + 90 * (1 - Math.exp(-time / 90));
}

export const LASERS_START = 45;

export function laserInterval(time: number): number {
  return 4.5 + 4.5 * Math.exp(-Math.max(0, time - LASERS_START) / 70);
}

export function laserWarning(time: number): number {
  return 1.15 + 0.45 * Math.exp(-Math.max(0, time - LASERS_START) / 80);
}

/** From here on, some volleys cross a horizontal and a vertical beam. */
export const CROSSED_LASERS_START = 110;
