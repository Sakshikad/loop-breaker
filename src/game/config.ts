/**
 * All tuning values in one place.
 *
 * Distances are in world units, times in seconds. The arena always covers the
 * same area whatever the screen shape, so scores are comparable across devices.
 */
export const STEP = 1 / 120;

export const ARENA = {
  area: 640_000,
  minAspect: 0.47,
  maxAspect: 2.13,
} as const;

export const PLAYER = {
  radius: 13,
  /** Smaller than the drawn radius, so near misses go the player's way. */
  hitRadius: 9.5,
  speed: 265,
  /** How quickly velocity approaches the input direction (1/s). */
  response: 22,
  /** Grace after a hit when hits are not fatal (tutorial only). */
  hitGrace: 1.5,
} as const;

export const RECORDING = {
  /** Length of one recorded segment; a new ghost appears after each. */
  period: 10,
  /** Record every Nth simulation step (120 Hz / 2 = 60 samples per second). */
  stepsPerSample: 2,
} as const;

export const GHOST = {
  radius: 13,
  hitRadius: 9,
  /** Warning shown before a new ghost appears. */
  warning: 2,
  /** Harmless pause between the end of a replay and the start of the next. */
  rewind: 1,
  /** Oldest ghost retires past this, which bounds memory and draw cost. */
  maxActive: 20,
} as const;

export const FRAGMENT = {
  count: 3,
  radius: 9,
  pickupRadius: 17,
  points: 10,
  margin: 44,
  minPlayerDistance: 170,
  minSpacing: 130,
  chainWindow: 2,
  maxMultiplier: 5,
} as const;

export const DRIFTER = {
  radius: 15,
  hitRadius: 11.5,
  /** Drawn but harmless while it materialises. */
  warning: 1.4,
} as const;

export const LASER = {
  halfWidth: 11,
  active: 0.45,
} as const;
