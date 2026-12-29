export interface Point {
  x: number;
  y: number;
}

/** A stretch of movement stored as timestamped positions in typed arrays. */
export class RecordedPath {
  readonly times: Float32Array;
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  count = 0;

  constructor(capacity: number) {
    this.times = new Float32Array(capacity);
    this.xs = new Float32Array(capacity);
    this.ys = new Float32Array(capacity);
  }

  get duration(): number {
    return this.count > 0 ? this.times[this.count - 1] : 0;
  }

  add(time: number, x: number, y: number): void {
    if (this.count >= this.times.length) return;
    this.times[this.count] = time;
    this.xs[this.count] = x;
    this.ys[this.count] = y;
    this.count++;
  }

  /** Writes the interpolated position at `time` into `out` (no allocation). */
  sample(time: number, out: Point): Point {
    const { times, xs, ys, count } = this;
    if (count === 0) return out;
    const last = count - 1;
    if (time <= 0 || last === 0) {
      out.x = xs[0];
      out.y = ys[0];
      return out;
    }
    if (time >= times[last]) {
      out.x = xs[last];
      out.y = ys[last];
      return out;
    }
    // Samples are almost evenly spaced, so a proportional guess lands on or
    // next to the right one; the timestamps then settle it exactly.
    let i = Math.min(last - 1, Math.floor((time / times[last]) * last));
    while (i > 0 && times[i] > time) i--;
    while (i < last - 1 && times[i + 1] <= time) i++;
    const f = (time - times[i]) / (times[i + 1] - times[i]);
    out.x = xs[i] + (xs[i + 1] - xs[i]) * f;
    out.y = ys[i] + (ys[i + 1] - ys[i]) * f;
    return out;
  }
}

/**
 * Records the segment in progress. Only one segment is ever held here; finished
 * ones are handed to their ghost, so history never grows past the live ghosts.
 */
export class PathRecorder {
  current: RecordedPath;
  private readonly capacity: number;

  constructor(samplesPerSegment: number) {
    this.capacity = samplesPerSegment + 1;
    this.current = new RecordedPath(this.capacity);
  }

  add(time: number, x: number, y: number): void {
    this.current.add(time, x, y);
  }

  /** Returns the finished segment and starts the next at the same position. */
  finish(x: number, y: number): RecordedPath {
    const done = this.current;
    this.current = new RecordedPath(this.capacity);
    this.current.add(0, x, y);
    return done;
  }
}
