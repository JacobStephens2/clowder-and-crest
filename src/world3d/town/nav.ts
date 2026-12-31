import { WALLS } from './plan';
import { onPier } from './terrain';

export interface Spot { x: number; z: number }

const CELL = .5;
const X0 = -30;
const Z0 = -17;
const COLS = 125;
const ROWS = 85;
/** Half a cat, so whiskers never go through a wall. */
const GIRTH = .42;

/**
 * Finds ways round the town. The ground is a grid of half-unit squares, and
 * only squares that can be reached from the square count as walkable: a cat
 * can therefore never be sent, or walk by itself, into a corner it can't leave.
 */
export class Nav {
  private readonly open = new Uint8Array(COLS * ROWS);
  private readonly cost = new Float32Array(COLS * ROWS);
  private readonly from = new Int32Array(COLS * ROWS);
  private readonly shut = new Uint8Array(COLS * ROWS);

  constructor() {
    for (let i = 0; i < this.open.length; i++) {
      const p = this.spot(i);
      this.open[i] = (p.z < 14.9 && p.z > -16.6 && inside(p.x, p.z)) || onPier(p.x, p.z) ? 1 : 0;
    }
  }

  private spot(i: number): Spot { return { x: X0 + (i % COLS + .5) * CELL, z: Z0 + (Math.floor(i / COLS) + .5) * CELL }; }
  private cell(x: number, z: number): number {
    const c = Math.floor((x - X0) / CELL);
    const r = Math.floor((z - Z0) / CELL);
    return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c;
  }

  /** Something solid with a rectangular foot. */
  block(x: number, z: number, w: number, d: number, turn = 0): void {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    this.fill(x, z, Math.hypot(w, d) / 2 + GIRTH, (dx, dz) => Math.abs(dx * cos - dz * sin) < w / 2 + GIRTH && Math.abs(dx * sin + dz * cos) < d / 2 + GIRTH);
  }
  /** Something solid and round: a tree, a lamp post, a barrel. */
  post(x: number, z: number, r = .2): void { this.fill(x, z, r + GIRTH, (dx, dz) => Math.hypot(dx, dz) < r + GIRTH * .8); }
  private fill(x: number, z: number, reach: number, hit: (dx: number, dz: number) => boolean): void {
    for (let gz = z - reach - CELL; gz <= z + reach + CELL; gz += CELL) for (let gx = x - reach - CELL; gx <= x + reach + CELL; gx += CELL) {
      const i = this.cell(gx, gz);
      if (i < 0) continue;
      const p = this.spot(i);
      if (hit(p.x - x, p.z - z)) this.open[i] = 0;
    }
  }

  /** Forget every pocket that has no way back to `start`. Call once, when all is built. */
  seal(start: Spot): void {
    const first = this.cell(start.x, start.z);
    this.open[first] = 1;
    const seen = new Uint8Array(this.open.length);
    const queue = [first];
    seen[first] = 1;
    while (queue.length) {
      const i = queue.pop()!;
      for (const step of [1, -1, COLS, -COLS]) {
        const j = i + step;
        if (j < 0 || j >= seen.length || seen[j] || !this.open[j] || (Math.abs(step) === 1 && Math.floor(i / COLS) !== Math.floor(j / COLS))) continue;
        seen[j] = 1;
        queue.push(j);
      }
    }
    this.open.set(seen);
  }

  free(x: number, z: number): boolean { const i = this.cell(x, z); return i >= 0 && this.open[i] === 1; }

  /** The closest place a cat can stand. */
  nearest(x: number, z: number): Spot {
    if (this.free(x, z)) return { x, z };
    let best = 0;
    let least = Infinity;
    for (let i = 0; i < this.open.length; i++) {
      if (!this.open[i]) continue;
      const p = this.spot(i);
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < least) { least = d; best = i; }
    }
    return this.spot(best);
  }

  /** Can a cat walk straight from a to b? */
  clear(a: Spot, b: Spot): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL * .4));
    for (let i = 1; i <= n; i++) if (!this.free(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
    return true;
  }

  /** Corner points of the shortest way, without the start. Never empty. */
  route(start: Spot, goal: Spot): Spot[] {
    const a = this.nearest(start.x, start.z);
    const b = this.nearest(goal.x, goal.z);
    if (this.clear(a, b)) return [b];
    const first = this.cell(a.x, a.z);
    const last = this.cell(b.x, b.z);
    const { open, cost, from, shut } = this;
    cost.fill(Infinity);
    shut.fill(0);
    cost[first] = 0;
    from[first] = -1;
    // A plain binary heap of [score, cell].
    const heap: [number, number][] = [[0, first]];
    const push = (item: [number, number]) => {
      let i = heap.push(item) - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0];
      const end = heap.pop()!;
      if (heap.length) {
        heap[0] = end;
        for (let i = 0; ;) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[i], heap[c]] = [heap[c], heap[i]]; i = c;
        }
      }
      return top;
    };
    while (heap.length) {
      const [, i] = pop();
      if (i === last) break;
      if (shut[i]) continue;
      shut[i] = 1;
      const c = i % COLS;
      const r = Math.floor(i / COLS);
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if ((!dr && !dc) || c + dc < 0 || c + dc >= COLS || r + dr < 0 || r + dr >= ROWS) continue;
        const j = i + dr * COLS + dc;
        // No squeezing diagonally between two corners.
        if (!open[j] || shut[j] || (dr && dc && (!open[i + dc] || !open[i + dr * COLS]))) continue;
        const g = cost[i] + (dr && dc ? 1.414 : 1);
        if (g >= cost[j]) continue;
        cost[j] = g;
        from[j] = i;
        push([g + Math.hypot(j % COLS - last % COLS, Math.floor(j / COLS) - Math.floor(last / COLS)), j]);
      }
    }
    if (cost[last] === Infinity) return [b];
    const steps: Spot[] = [b];
    for (let i = from[last]; i >= 0; i = from[i]) steps.push(this.spot(i));
    steps.reverse();
    // Pull the string tight: skip every corner the cat can see past.
    const way: Spot[] = [];
    let at = a;
    for (let i = 0; i < steps.length;) {
      let far = i;
      for (let k = Math.min(steps.length - 1, i + 60); k > i; k--) if (this.clear(at, steps[k])) { far = k; break; }
      way.push(steps[far]);
      at = steps[far];
      i = far + 1;
    }
    return way;
  }
}

function inside(x: number, z: number): boolean {
  let within = false;
  for (let i = 0, j = WALLS.length - 1; i < WALLS.length; j = i++) {
    const [ax, az] = WALLS[i];
    const [bx, bz] = WALLS[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) within = !within;
  }
  return within && x > -28.4 && x < 30;
}
