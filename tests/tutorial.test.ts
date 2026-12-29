import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RECORDING, STEP } from '../src/game/config.ts';
import { createRandom } from '../src/game/random.ts';
import { Tutorial } from '../src/game/tutorial.ts';
import type { TutorialStep } from '../src/game/tutorial.ts';
import { World, arenaForAspect } from '../src/game/world.ts';

function run(aspect: number, seed: number, idle = false) {
  const world = new World(arenaForAspect(aspect), createRandom(seed));
  const tutorial = new Tutorial(world);
  const steps: TutorialStep[] = [tutorial.step];
  let hits = 0;
  while (tutorial.step !== 'done' && world.time < 180) {
    const target = world.fragments[0] ?? { x: world.width - 40, y: 40 };
    const { x, y } = world.player;
    // Heads for fragments with no regard for danger, so it does get hit.
    if (idle) world.step(0, 0);
    else world.step((target.x - x) / 20, (target.y - y) / 20);
    tutorial.update();
    if (tutorial.step !== steps.at(-1)) steps.push(tutorial.step);
    hits += world.events.splice(0).filter((e) => e.type === 'hit').length;
  }
  return { world, steps, hits };
}

test('the tutorial teaches every step in order and always finishes', () => {
  let hits = 0;
  for (const aspect of [0.47, 1, 2.13]) {
    for (let seed = 0; seed < 15; seed++) {
      const result = run(aspect, seed);
      assert.deepEqual(result.steps, [
        'move',
        'collect',
        'record',
        'arrival',
        'ghost',
        'spikes',
        'beams',
        'done',
      ]);
      assert.equal(result.world.dead, false);
      assert.equal(result.world.ghosts.length, 1);
      assert.ok(result.world.time < 120, `took ${result.world.time} s`);
      hits += result.hits;
    }
  }
  assert.ok(hits > 0, 'the careless player should have been hit at least once');
});

test('the tutorial shows a vertical and a horizontal beam, each announced', () => {
  const world = new World(arenaForAspect(1), createRandom(2));
  const tutorial = new Tutorial(world);
  const axes = new Set<string>();
  let announced = 0;
  let fired = 0;
  while (tutorial.step !== 'done' && world.time < 180) {
    const target = world.fragments[0] ?? { x: 40, y: 40 };
    world.step((target.x - world.player.x) / 20, (target.y - world.player.y) / 20);
    tutorial.update();
    for (const laser of world.lasers) {
      assert.equal(tutorial.step, 'beams');
      axes.add(laser.axis);
    }
    for (const e of world.events.splice(0)) {
      if (e.type === 'laserWarning') announced++;
      if (e.type === 'laserFire') fired++;
    }
  }
  assert.deepEqual([...axes], ['x', 'y']);
  assert.deepEqual([announced, fired], [2, 2]);
});

test('the tutorial waits for a player who has not moved', () => {
  const { steps, world } = run(1, 1, true);
  assert.deepEqual(steps, ['move']);
  assert.equal(world.ghosts.length + world.drifters.length + world.fragments.length, 0);
});

test('the tutorial ghost replays what the player really did', () => {
  const world = new World(arenaForAspect(1), createRandom(4));
  for (let i = 0; i < 300; i++) world.step(1, 0);
  world.rules.lethal = false;
  world.startRecording();
  const seen = [{ x: world.player.x, y: world.player.y }];
  while (world.ghosts.length === 0) {
    world.step(Math.cos(world.time), Math.sin(world.time * 2));
    seen.push({ x: world.player.x, y: world.player.y });
  }
  const [ghost] = world.ghosts;
  assert.equal(seen.length - 1, Math.round(RECORDING.period / STEP));
  for (let i = 0; i < seen.length; i += 2) {
    const p = ghost.path.sample(i * STEP, { x: 0, y: 0 });
    assert.ok(Math.hypot(p.x - seen[i].x, p.y - seen[i].y) < 0.01);
  }
});
