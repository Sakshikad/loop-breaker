import type { Settings } from '../lib/storage.ts';

export type Sound =
  | 'collect'
  | 'ghostWarning'
  | 'ghostSpawn'
  | 'laserWarning'
  | 'laserFire'
  | 'hit'
  | 'death'
  | 'click';

const SCALE = [0, 3, 5, 7, 10, 12, 15];
const BASS = [0, 0, 0, 3, 0, 0, -2, -5];
const ARPEGGIO = [0, 7, 12, 7, 15, 12, 7, 10];
const SIXTEENTH = 60 / 112 / 4;
const LOOKAHEAD = 0.18;

const semitone = (base: number, n: number): number => base * 2 ** (n / 12);

interface Tone {
  type: OscillatorType;
  from: number;
  to?: number;
  length: number;
  gain: number;
  delay?: number;
}

/** Everything is synthesised, so there are no audio files to load or cache. */
export class AudioEngine {
  private context: AudioContext | null = null;
  private master!: GainNode;
  private effects!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private settings: Settings;
  private nextNoteAt = 0;
  private noteIndex = 0;

  constructor(settings: Settings) {
    this.settings = settings;
  }

  /** Must be called from a user gesture; also recovers after iOS interrupts. */
  unlock(): void {
    if (!this.context) {
      if (typeof AudioContext === 'undefined') return;
      const context = new AudioContext();
      const limiter = context.createDynamicsCompressor();
      limiter.connect(context.destination);
      this.master = context.createGain();
      this.master.connect(limiter);
      this.effects = context.createGain();
      this.effects.connect(this.master);
      this.music = context.createGain();
      this.music.connect(this.master);
      this.noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      this.context = context;
      this.apply(this.settings);
    }
    if (this.context.state !== 'running') this.context.resume().catch(() => {});
  }

  apply(settings: Settings): void {
    this.settings = settings;
    if (!this.context) return;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(settings.volume, now, 0.02);
    this.effects.gain.setTargetAtTime(settings.effects ? 1 : 0, now, 0.02);
    this.music.gain.setTargetAtTime(settings.music ? 1 : 0, now, 0.05);
  }

  play(sound: Sound, level = 1): void {
    if (!this.settings.effects || this.context?.state !== 'running') return;
    switch (sound) {
      case 'collect': {
        const note = semitone(523, SCALE[Math.min(level - 1, SCALE.length - 1)]);
        this.tone({ type: 'triangle', from: note, length: 0.12, gain: 0.3 });
        this.tone({ type: 'sine', from: note * 1.5, length: 0.22, gain: 0.22, delay: 0.06 });
        break;
      }
      case 'ghostWarning':
        this.tone({ type: 'sine', from: 294, length: 0.2, gain: 0.25 });
        this.tone({ type: 'sine', from: 294, length: 0.2, gain: 0.25, delay: 1 });
        break;
      case 'ghostSpawn':
        this.tone({ type: 'sawtooth', from: 440, to: 110, length: 0.45, gain: 0.12 });
        this.tone({ type: 'sine', from: 220, to: 440, length: 0.5, gain: 0.2 });
        break;
      case 'laserWarning':
        this.tone({ type: 'square', from: 880, length: 0.05, gain: 0.07 });
        this.tone({ type: 'square', from: 880, length: 0.05, gain: 0.07, delay: 0.12 });
        break;
      case 'laserFire':
        this.burst(2400, 500, 0.3, 0.22);
        break;
      case 'hit':
        this.tone({ type: 'sawtooth', from: 240, to: 80, length: 0.3, gain: 0.22 });
        break;
      case 'death':
        this.burst(1800, 90, 0.7, 0.6);
        this.tone({ type: 'sawtooth', from: 330, to: 40, length: 0.7, gain: 0.3 });
        break;
      case 'click':
        this.tone({ type: 'triangle', from: 660, length: 0.06, gain: 0.18 });
        break;
    }
  }

  /** Called every frame during play; queues notes slightly ahead of time. */
  tickMusic(ghosts: number): void {
    if (!this.settings.music || this.context?.state !== 'running') return;
    const now = this.context.currentTime;
    if (this.nextNoteAt < now) this.nextNoteAt = now + 0.05;
    while (this.nextNoteAt < now + LOOKAHEAD) {
      this.musicStep(this.noteIndex++, this.nextNoteAt - now, ghosts);
      this.nextNoteAt += SIXTEENTH;
    }
  }

  /** The arrangement fills out as ghosts accumulate. */
  private musicStep(index: number, delay: number, ghosts: number): void {
    const out = this.music;
    const root = BASS[Math.floor(index / 16) % BASS.length];
    if (index % 4 === 0) {
      this.tone({ type: 'sine', from: 105, to: 42, length: 0.16, gain: 0.32, delay }, out);
    }
    if (index % 4 === 2 || index % 16 === 15) {
      this.tone(
        { type: 'triangle', from: semitone(73.4, root), length: 0.2, gain: 0.26, delay },
        out,
      );
    }
    if (ghosts >= 1 && index % 2 === 0) {
      const note = root + ARPEGGIO[(index / 2) % ARPEGGIO.length];
      this.tone({ type: 'triangle', from: semitone(293.7, note), length: 0.13, gain: 0.06, delay }, out);
    }
    if (ghosts >= 3 && index % 4 === 2) this.burst(7000, 7000, 0.04, 0.05, delay, out);
    if (ghosts >= 6 && index % 8 === 4) this.burst(1900, 1200, 0.1, 0.1, delay, out);
  }

  destroy(): void {
    this.context?.close().catch(() => {});
    this.context = null;
  }

  private tone(t: Tone, out: AudioNode = this.effects): void {
    const context = this.context!;
    const start = context.currentTime + (t.delay ?? 0);
    const oscillator = context.createOscillator();
    oscillator.type = t.type;
    oscillator.frequency.setValueAtTime(t.from, start);
    if (t.to) oscillator.frequency.exponentialRampToValueAtTime(t.to, start + t.length);
    oscillator.connect(this.envelope(start, t.length, t.gain, out));
    oscillator.start(start);
    oscillator.stop(start + t.length + 0.05);
  }

  private burst(
    from: number,
    to: number,
    length: number,
    gain: number,
    delay = 0,
    out: AudioNode = this.effects,
  ): void {
    const context = this.context!;
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    source.connect(filter).connect(this.envelope(start, length, gain, out));
    source.start(start, Math.random() * 0.2, length + 0.05);
  }

  private envelope(start: number, length: number, peak: number, out: AudioNode): GainNode {
    const node = this.context!.createGain();
    node.gain.setValueAtTime(0.0001, start);
    node.gain.exponentialRampToValueAtTime(peak, start + 0.008);
    node.gain.exponentialRampToValueAtTime(0.0001, start + length);
    node.connect(out);
    return node;
  }
}
