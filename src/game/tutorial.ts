import type { World } from './world.ts';

export type TutorialStep =
  | 'move'
  | 'collect'
  | 'record'
  | 'arrival'
  | 'ghost'
  | 'spikes'
  | 'beams'
  | 'done';

const MOVE_DISTANCE = 260;
const FRAGMENTS_NEEDED = 2;
const GHOST_DODGE_TIME = 6;
const SPIKE_TIME = 6;
/** One beam each way, with time to read the explanation before the first. */
const BEAM_TIMES = [2, 5.5];
const BEAMS_END = 8.5;
const CLEAR_TIME = 2.5;
const HIT_MESSAGE_TIME = 2.2;

/**
 * Teaches the game inside a real World by switching its rules on one at a time.
 * The ghost is made by the normal recorder from the player's own movement; the
 * only difference from a real run is that hits do not end it.
 */
export class Tutorial {
  step: TutorialStep = 'move';
  private readonly world: World;
  private stepStart = 0;
  private travelled = 0;
  private collected = 0;
  private lastScore = 0;
  private beamsSent = 0;

  constructor(world: World) {
    this.world = world;
    Object.assign(world.rules, { recording: false, hazards: false, lethal: false, fragments: 0 });
    world.fragments.length = 0;
  }

  /** True for a moment after a hit, while its consequence is explained. */
  get showHit(): boolean {
    return this.world.time - this.world.lastHitAt < HIT_MESSAGE_TIME;
  }

  /** Call once after every world step. */
  update(): void {
    const { world } = this;
    const elapsed = world.time - this.stepStart;
    const sinceTrouble = world.time - Math.max(this.stepStart, world.lastHitAt);

    switch (this.step) {
      case 'move': {
        const p = world.player;
        this.travelled += Math.hypot(p.x - p.px, p.y - p.py);
        if (this.travelled >= MOVE_DISTANCE) {
          world.rules.fragments = 3;
          this.enter('collect');
        }
        break;
      }
      case 'collect':
        if (world.score !== this.lastScore) {
          this.lastScore = world.score;
          this.collected++;
        }
        if (this.collected >= FRAGMENTS_NEEDED) {
          world.startRecording();
          this.enter('record');
        }
        break;
      case 'record':
        if (world.ghostWarningProgress > 0) this.enter('arrival');
        break;
      case 'arrival':
        if (world.ghosts.length > 0) {
          world.rules.recording = false;
          this.enter('ghost');
        }
        break;
      case 'ghost':
        if (sinceTrouble >= GHOST_DODGE_TIME) {
          world.spawnDrifter();
          this.enter('spikes');
        }
        break;
      case 'spikes':
        if (elapsed >= SPIKE_TIME && sinceTrouble >= CLEAR_TIME) this.enter('beams');
        break;
      case 'beams':
        if (elapsed >= BEAM_TIMES[this.beamsSent]) {
          world.spawnLaser(this.beamsSent === 0 ? 'x' : 'y');
          world.events.push({ type: 'laserWarning' });
          this.beamsSent++;
        }
        if (elapsed >= BEAMS_END && sinceTrouble >= CLEAR_TIME) this.enter('done');
        break;
      case 'done':
        break;
    }
  }

  private enter(step: TutorialStep): void {
    this.step = step;
    this.stepStart = this.world.time;
  }
}
