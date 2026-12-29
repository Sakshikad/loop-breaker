import { loadData, saveData } from '../lib/storage.ts';
import type { Settings } from '../lib/storage.ts';
import { AudioEngine } from './audio.ts';
import { STEP } from './config.ts';
import { LASERS_START } from './difficulty.ts';
import { createDemoGhosts } from './demo.ts';
import { Effects } from './effects.ts';
import { Input } from './input.ts';
import type { Point } from './path.ts';
import { COLORS, Renderer, ghostColor } from './renderer.ts';
import { Tutorial } from './tutorial.ts';
import type { TutorialStep } from './tutorial.ts';
import { World, arenaForAspect } from './world.ts';
import type { DeathCause, WorldEvent } from './world.ts';

/** 'ready' follows a finished tutorial. */
export type Phase = 'menu' | 'playing' | 'paused' | 'dying' | 'over' | 'ready';

export interface TutorialView {
  step: TutorialStep;
  hit: boolean;
}

/** What the interface needs to know. Replaced, never mutated, on change. */
export interface Snapshot {
  phase: Phase;
  score: number;
  best: number;
  isNewBest: boolean;
  ghosts: number;
  multiplier: number;
  /** Survival time in whole seconds, set when the run ends. */
  survived: number;
  cause: DeathCause | null;
  /** Set while the tutorial is running, also when it is paused. */
  tutorial: TutorialView | null;
  /** Whether to describe touch controls; follows the last input used. */
  touch: boolean;
  settings: Settings;
}

/** Longer frames than this slow the game down instead of skipping ahead. */
const MAX_FRAME = 0.1;
const DEATH_PAUSE = 0.65;
const RESUME_DELAY = 0.8;
/** Keep drawing this long after game over so the last particles settle. */
const SETTLE_TIME = 1.5;
/** A layout change this early refits the arena instead of letterboxing it. */
const REFIT_WINDOW = 0.3;
/** Beams carry a caption for this long after they first appear in a run. */
const BEAM_LABEL_TIME = 15;

/** Owns the loop and connects simulation, input, drawing, sound and storage. */
export class GameEngine {
  private snapshot: Snapshot;
  private readonly subscribers = new Set<() => void>();
  private readonly surface: HTMLElement;
  private readonly renderer: Renderer;
  private readonly input: Input;
  private readonly audio: AudioEngine;
  private readonly effects: Effects;
  private readonly resizeObserver: ResizeObserver;
  private readonly listeners = new AbortController();
  private readonly direction: Point = { x: 0, y: 0 };

  private world!: World;
  private tutorial: Tutorial | null = null;
  private tutorialSeen: boolean;
  private frameId = 0;
  private lastFrame = 0;
  private accumulator = 0;
  private phaseTime = 0;
  private holdTime = 0;
  private landscape = false;

  constructor(canvas: HTMLCanvasElement, surface: HTMLElement) {
    const { best, tutorialSeen, settings } = loadData();
    this.tutorialSeen = tutorialSeen;
    this.snapshot = {
      phase: 'menu',
      score: 0,
      best,
      isNewBest: false,
      ghosts: 0,
      multiplier: 1,
      survived: 0,
      cause: null,
      tutorial: null,
      touch: window.matchMedia('(pointer: coarse)').matches,
      settings,
    };
    this.surface = surface;
    this.renderer = new Renderer(canvas);
    this.input = new Input(surface);
    this.audio = new AudioEngine(settings);
    this.effects = new Effects(window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const { signal } = this.listeners;
    document.addEventListener('visibilitychange', () => document.hidden && this.pause(), { signal });
    window.addEventListener('blur', () => this.pause(), { signal });
    window.addEventListener('pagehide', () => this.pause(), { signal });
    // Audio can only start, or restart after an interruption, from a gesture.
    window.addEventListener('pointerup', () => this.audio.unlock(), { signal });
    window.addEventListener('keydown', () => this.audio.unlock(), { signal });
    window.addEventListener('pointerdown', (e) => this.noteInput(e.pointerType !== 'mouse'), { signal });
    window.addEventListener('keydown', () => this.noteInput(false), { signal });

    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.fitCanvas();
    this.showDemo();
    this.resizeObserver.observe(surface);
    this.run();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  };

  readonly getSnapshot = (): Snapshot => this.snapshot;

  /** The menu's Play button: newcomers get the tutorial first. */
  play(): void {
    if (this.tutorialSeen) this.start();
    else this.startTutorial();
  }

  /** Starts a real run, also when skipping the tutorial. */
  start(): void {
    this.tutorialSeen = true;
    this.save();
    this.begin(false);
  }

  startTutorial(): void {
    this.begin(true);
  }

  private begin(asTutorial: boolean): void {
    this.createWorld(asTutorial);
    this.effects.clear();
    this.input.stick.active = false;
    this.holdTime = 0;
    this.setPhase('playing', {
      tutorial: this.tutorialView(),
      score: 0,
      ghosts: 0,
      multiplier: 1,
      isNewBest: false,
      survived: 0,
      cause: null,
    });
  }

  private createWorld(asTutorial: boolean): void {
    this.world = new World(arenaForAspect(this.renderer.aspect));
    this.tutorial = asTutorial ? new Tutorial(this.world) : null;
  }

  private tutorialView(): TutorialView | null {
    return this.tutorial && { step: this.tutorial.step, hit: this.tutorial.showHit };
  }

  pause(): void {
    if (this.snapshot.phase !== 'playing') return;
    this.input.reset();
    this.setPhase('paused');
  }

  resume(): void {
    if (this.snapshot.phase !== 'paused') return;
    this.holdTime = RESUME_DELAY;
    this.setPhase('playing');
  }

  toMenu(): void {
    this.save();
    this.effects.clear();
    this.showDemo();
    this.setPhase('menu', { tutorial: null });
  }

  updateSettings(change: Partial<Settings>): void {
    const settings = { ...this.snapshot.settings, ...change };
    this.audio.apply(settings);
    this.publish({ settings });
    this.save();
  }

  click(): void {
    this.audio.unlock();
    this.audio.play('click');
  }

  destroy(): void {
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.listeners.abort();
    this.resizeObserver.disconnect();
    this.input.destroy();
    this.audio.destroy();
    this.subscribers.clear();
  }

  private noteInput(touch: boolean): void {
    if (this.snapshot.touch !== touch) this.publish({ touch });
  }

  private showDemo(): void {
    this.createWorld(false);
    this.world.ghosts.push(...createDemoGhosts(this.world));
    this.phaseTime = 0;
  }

  private setPhase(phase: Phase, change: Partial<Snapshot> = {}): void {
    this.phaseTime = 0;
    this.accumulator = 0;
    this.input.enabled = phase === 'playing';
    this.publish({ ...change, phase });
    this.run();
  }

  private publish(change: Partial<Snapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    for (const listener of this.subscribers) listener();
  }

  private run(): void {
    if (this.frameId) return;
    this.lastFrame = performance.now();
    this.frameId = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number): void => {
    this.frameId = 0;
    const dt = Math.min(MAX_FRAME, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.phaseTime += dt;

    if (this.snapshot.phase === 'playing') this.advance(dt);
    if (this.snapshot.phase !== 'paused') this.effects.update(dt);
    if (this.snapshot.phase === 'dying' && this.phaseTime >= DEATH_PAUSE) this.setPhase('over');
    this.draw(dt);

    const { phase } = this.snapshot;
    const ended = phase === 'over' || phase === 'ready';
    const idle = phase === 'paused' || (ended && this.phaseTime > SETTLE_TIME);
    // Publishing may already have scheduled the next frame through run().
    if (!idle && !this.frameId) this.frameId = requestAnimationFrame(this.frame);
  };

  private advance(dt: number): void {
    if (this.holdTime > 0) {
      this.holdTime -= dt;
      return;
    }
    const { world, direction } = this;
    this.input.read(direction);
    this.accumulator += dt;
    while (this.accumulator >= STEP && !world.dead) {
      this.accumulator -= STEP;
      world.step(direction.x, direction.y);
      this.tutorial?.update();
    }
    if (world.dead) this.accumulator = 0;
    this.effects.addTrail(world.player.x, world.player.y, dt);
    this.audio.tickMusic(world.ghosts.length);
    this.syncSnapshot();
    for (const event of world.events) this.react(event);
    world.events.length = 0;
    if (this.tutorial?.step === 'done') this.finishTutorial();
  }

  private finishTutorial(): void {
    this.tutorial = null;
    this.tutorialSeen = true;
    this.save();
    this.setPhase('ready', { tutorial: null });
  }

  private syncSnapshot(): void {
    const { score, multiplier, ghosts } = this.world;
    const s = this.snapshot;
    if (this.tutorial) {
      // Practice points never count towards the best score.
      const { step, showHit } = this.tutorial;
      if (s.tutorial?.step !== step || s.tutorial.hit !== showHit) {
        this.publish({ tutorial: this.tutorialView() });
      }
      return;
    }
    if (s.score === score && s.multiplier === multiplier && s.ghosts === ghosts.length) return;
    this.publish({
      score,
      multiplier,
      ghosts: ghosts.length,
      best: Math.max(s.best, score),
      isNewBest: s.isNewBest || score > s.best,
    });
  }

  private react(event: WorldEvent): void {
    const { effects, audio } = this;
    switch (event.type) {
      case 'collect':
        effects.burst(event.x, event.y, COLORS.fragment, 12, 220);
        effects.ring(event.x, event.y, COLORS.fragment, 34, 0.35);
        effects.label(event.x, event.y - 18, `+${event.points}`);
        audio.play('collect', event.multiplier);
        break;
      case 'ghostSpawn': {
        const color = ghostColor(this.world.ghosts[this.world.ghosts.length - 1].id);
        effects.burst(event.x, event.y, color, 16, 200);
        effects.ring(event.x, event.y, color, 60);
        audio.play('ghostSpawn');
        break;
      }
      case 'laserFire':
        effects.addShake(2.5);
        audio.play('laserFire');
        break;
      case 'hit':
        effects.burst(event.x, event.y, COLORS.hazard, 20, 260);
        effects.ring(event.x, event.y, COLORS.hazard, 70);
        effects.addShake(6);
        audio.play('hit');
        break;
      case 'death':
        effects.burst(event.x, event.y, COLORS.player, 46, 420);
        effects.burst(event.x, event.y, '#ffffff', 14, 260);
        effects.ring(event.x, event.y, COLORS.player, 130, 0.6);
        effects.addShake(14);
        audio.play('death');
        this.save();
        this.setPhase('dying', { survived: Math.floor(this.world.time), cause: event.cause });
        break;
      default:
        audio.play(event.type);
    }
  }

  private save(): void {
    const { best, settings } = this.snapshot;
    saveData({ best, tutorialSeen: this.tutorialSeen, settings });
  }

  private draw(dt: number): void {
    const { phase } = this.snapshot;
    const inMenu = phase === 'menu';
    const held = this.holdTime > 0;
    const hint = this.snapshot.touch ? 'Drag anywhere to move' : 'Move with WASD or arrows';
    this.renderer.draw(this.world, this.effects, dt, {
      ahead: inMenu ? this.phaseTime : this.accumulator,
      alpha: phase === 'playing' && !held ? this.accumulator / STEP : 1,
      showPlayer: !inMenu,
      stick: phase === 'playing' ? this.input.stick : null,
      hint: phase === 'playing' && !this.tutorial && this.world.time < 3.4 ? hint : null,
      beamLabel: this.world.time < LASERS_START + BEAM_LABEL_TIME ? 'Beam incoming' : null,
      ghostLabel: this.tutorial ? 'You, earlier' : null,
    });
  }

  private fitCanvas(): void {
    const { clientWidth, clientHeight } = this.surface;
    this.landscape = clientWidth > clientHeight;
    this.renderer.resize(clientWidth, clientHeight);
  }

  private onResize(): void {
    const wasLandscape = this.landscape;
    this.fitCanvas();
    // The arena keeps its shape during a run, since ghost paths depend on it.
    // Rotating shrinks it to fit, so give the player a moment to react.
    if (this.landscape !== wasLandscape) this.pause();
    const { phase } = this.snapshot;
    if (phase === 'menu') this.showDemo();
    // Entering or leaving the tutorial swaps the top bar and resizes the stage.
    else if (phase === 'playing' && this.world.time < REFIT_WINDOW) {
      this.createWorld(this.tutorial !== null);
    }
    this.draw(0);
  }
}
