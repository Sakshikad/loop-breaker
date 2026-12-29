import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRIFTER, GHOST, LASER, PLAYER, RECORDING, STEP } from '../src/game/config.ts';
import { drifterCount, drifterSpeed, laserInterval, laserWarning } from '../src/game/difficulty.ts';
import { RecordedPath } from '../src/game/path.ts';
import { createRandom } from '../src/game/random.ts';
import { World, arenaForAspect } from '../src/game/world.ts';

const STEPS = Math.round(RECORDING.period / STEP);

/** A world whose player cannot die, for observing long stretches of play. */
function safeWorld(aspect = 1): World {
  const world = new World(arenaForAspect(aspect), createRandom(7));
  Object.defineProperty(world, 'checkDeath', { value: () => {} });
  return world;
}

/** Wandering input that changes direction often. */
const steer = (i: number): [number, number] => [
  Math.cos(i * 0.013) * Math.sign(Math.sin(i * 0.002) || 1),
  Math.sin(i * 0.021),
];

test('path sampling interpolates by timestamp and clamps at both ends', () => {
  const path = new RecordedPath(4);
  path.add(0, 0, 0);
  path.add(1, 10, 0);
  path.add(3, 10, 40);
  const out = { x: 0, y: 0 };
  assert.deepEqual({ ...path.sample(0.5, out) }, { x: 5, y: 0 });
  assert.deepEqual({ ...path.sample(2, out) }, { x: 10, y: 20 });
  assert.deepEqual({ ...path.sample(-1, out) }, { x: 0, y: 0 });
  assert.deepEqual({ ...path.sample(9, out) }, { x: 10, y: 40 });
});

test('each ghost retraces its own segment, on every loop', () => {
  const world = safeWorld();
  const history: [number, number][] = [[world.player.x, world.player.y]];
  for (let i = 1; i <= STEPS * 3; i++) {
    world.step(...steer(i));
    history.push([world.player.x, world.player.y]);
    if (i === STEPS - 1) assert.equal(world.ghosts.length, 0);
    if (i === STEPS) assert.equal(world.ghosts.length, 1);
  }
  assert.equal(world.ghosts.length, 3);

  const cycle = RECORDING.period + GHOST.rewind;
  const out = { x: 0, y: 0 };
  let worstAtSample = 0;
  let worstBetween = 0;
  world.ghosts.forEach((ghost, n) => {
    for (const loop of [0, 1, 5]) {
      for (let s = 0; s < STEPS; s++) {
        ghost.positionAt(ghost.bornAt + loop * cycle + s * STEP, out);
        const [x, y] = history[n * STEPS + s];
        const error = Math.hypot(out.x - x, out.y - y);
        if (s % RECORDING.stepsPerSample === 0) worstAtSample = Math.max(worstAtSample, error);
        else worstBetween = Math.max(worstBetween, error);
      }
    }
  });
  assert.ok(worstAtSample < 0.01, `off by ${worstAtSample} units at a recorded sample`);
  assert.ok(worstBetween < 0.5, `off by ${worstBetween} units between samples`);
});

test('a ghost is harmless while rewinding and reappears at its start', () => {
  const world = safeWorld();
  for (let i = 1; i <= STEPS; i++) world.step(...steer(i));
  const ghost = world.ghosts[0];
  const end = ghost.bornAt + RECORDING.period;
  assert.equal(ghost.isSolid(end - 0.01), true);
  assert.equal(ghost.isSolid(end + GHOST.rewind / 2), false);
  const p = ghost.positionAt(end + GHOST.rewind / 2, { x: 0, y: 0 });
  assert.equal(p.x, ghost.path.xs[0]);
});

test('a ghost is announced before it appears', () => {
  const world = safeWorld();
  let warnedAt = 0;
  let spawnedAt = 0;
  for (let i = 1; i <= STEPS; i++) {
    world.step(0, 0);
    for (const e of world.events.splice(0)) {
      if (e.type === 'ghostWarning') warnedAt = world.time;
      if (e.type === 'ghostSpawn') spawnedAt = world.time;
    }
  }
  assert.ok(Math.abs(spawnedAt - warnedAt - GHOST.warning) < 1e-6);
});

test('touching a ghost ends the game', () => {
  const world = new World(arenaForAspect(1), createRandom(3));
  world.drifters.length = 0;
  Object.defineProperty(world, 'updateDrifters', { value: () => {} });
  for (let i = 1; i <= STEPS + 1 && !world.dead; i++) world.step(0, 0);
  assert.equal(world.dead, true);
  assert.ok(Math.abs(world.time - RECORDING.period) < 0.02);
  const death = world.events.find((e) => e.type === 'death');
  assert.equal(death?.type === 'death' && death.cause, 'ghost');
});

test('drifters and lasers are harmless in warning, deadly after', () => {
  const world = new World(arenaForAspect(1), createRandom(3));
  const { x, y } = world.player;
  world.drifters.push({ x, y, px: x, py: y, dx: 0, dy: 0, pace: 1, age: 0 });
  while (!world.dead && world.time < 5) world.step(0, 0);
  assert.ok(Math.abs(world.time - DRIFTER.warning) < 0.02);

  const beam = new World(arenaForAspect(1), createRandom(3));
  beam.lasers.push({ axis: 'x', pos: beam.player.x, age: 0, warning: 1.2 });
  while (!beam.dead && beam.time < 5) beam.step(0, 0);
  assert.ok(Math.abs(beam.time - 1.2) < 0.02);
});

test('nothing can pass through the player between two steps', () => {
  const closing = (PLAYER.speed + drifterSpeed(1e6) * 1.15) * STEP;
  assert.ok(closing < PLAYER.hitRadius + DRIFTER.hitRadius);
  assert.ok(2 * PLAYER.speed * STEP < PLAYER.hitRadius + GHOST.hitRadius);
});

test('diagonal movement is no faster than straight movement', () => {
  const run = (x: number, y: number): number => {
    const world = safeWorld();
    const { x: sx, y: sy } = world.player;
    for (let i = 0; i < 60; i++) world.step(x, y);
    return Math.hypot(world.player.x - sx, world.player.y - sy);
  };
  assert.ok(Math.abs(run(1, 0) - run(1, 1)) < 0.01);
});

test('collecting scores, chains, and respawns the fragment', () => {
  const world = safeWorld();
  const take = () => {
    world.fragments[0].x = world.player.x;
    world.fragments[0].y = world.player.y;
    world.step(0, 0);
  };
  take();
  assert.equal(world.score, 10);
  take();
  assert.equal(world.score, 30);
  assert.equal(world.fragments.length, 3);
  for (let i = 0; i < 2.1 / STEP; i++) world.step(0, 0);
  assert.equal(world.multiplier, 1);
});

test('ghosts and history stay bounded in very long runs', () => {
  const world = safeWorld();
  for (let i = 1; i <= STEPS * (GHOST.maxActive + 5); i++) {
    world.step(...steer(i));
    world.events.length = 0;
  }
  assert.equal(world.ghosts.length, GHOST.maxActive);
  assert.equal(world.ghosts[0].id, 5);
  assert.ok(world.ghosts.every((g) => g.path.count === g.path.times.length));
  assert.ok(world.lasers.length <= 4);
});

test('difficulty only ever rises, without jumps', () => {
  for (let t = 1; t < 600; t++) {
    assert.ok(drifterCount(t) - drifterCount(t - 1) <= 1);
    const faster = drifterSpeed(t) - drifterSpeed(t - 1);
    assert.ok(faster >= 0 && faster < 1.1);
    assert.ok(laserInterval(t) <= laserInterval(t - 1));
    // Time to leave the beam from dead centre, against the warning given.
    const escape = (LASER.halfWidth + PLAYER.hitRadius) / PLAYER.speed;
    assert.ok(laserWarning(t) > escape * 6);
  }
});

test('the arena keeps its area on every screen shape', () => {
  for (const aspect of [0.3, 0.56, 1, 1.78, 3, NaN]) {
    const { width, height } = arenaForAspect(aspect);
    assert.ok(Math.abs(width * height - 640_000) < 2000);
  }
});
