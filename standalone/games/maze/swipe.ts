import type { Dir } from './town';

/**
 * Reads turns from a thumb. There is no stick: the zero point travels with the
 * finger, so a thumb that has wandered to the edge of the glass still turns as
 * easily as at the start, and nothing drags the cat into a corner.
 */
export class Swipe {
  private ax = 0; private ay = 0;
  private last: Dir | null = null;
  private lastAt = 0;
  private startAt = 0;
  private seenAt = 0;
  private moved = 0;
  /** `unit` is about a millimetre-and-a-half on the glass. */
  constructor(private readonly unit = 9) {}
  down(x: number, y: number, now: number): void { this.ax = x; this.ay = y; this.last = null; this.startAt = this.lastAt = this.seenAt = now; this.moved = 0; }
  move(x: number, y: number, now: number): Dir | null {
    // The zero point creeps after the finger, so slow drifting never adds up to a turn.
    const creep = this.last === null ? 0 : 1 - Math.exp(-Math.min(200, now - this.seenAt) / 210);
    this.seenAt = now;
    this.ax += (x - this.ax) * creep; this.ay += (y - this.ay) * creep;
    const dx = x - this.ax, dy = y - this.ay;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    const far = Math.max(ax, ay);
    this.moved = Math.max(this.moved, far);
    const dir: Dir = ax > ay ? dx > 0 ? 0 : 2 : dy > 0 ? 1 : 3;
    if (dir === this.last) {
      // Same way still: carry the zero point along, but forget sideways drift slowly.
      this.ax = x; this.ay += (y - this.ay) * .35;
      if (dir % 2) { this.ay = y; this.ax = x - dx * .65; }
      this.lastAt = now;
      return null;
    }
    // The first turn is quick. A second one in the same touch must be meant:
    // thumbs move in arcs, and the tail of a swipe is not a turn.
    const fresh = this.last === null;
    const soon = now - this.lastAt < 90;
    const need = this.unit * (fresh ? 1.35 : soon ? 3.4 : 1.7);
    const clear = fresh ? far > this.unit * 3 ? 1.05 : 1.45 : soon ? 1.7 : 1.3;
    if (far < need || far < Math.min(ax, ay) * clear) return null;
    this.last = dir; this.lastAt = now; this.ax = x; this.ay = y;
    return dir;
  }
  /** Was it a tap? */
  up(now: number): boolean { return this.last === null && this.moved < this.unit * 1.35 && now - this.startAt < 400; }
}
