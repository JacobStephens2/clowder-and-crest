import { FANG, SILLY, type Press, type Round } from './rules';
import { back, DX, DY, SEWER, STREET, type Dir } from './town';

export interface Hands {
  /** Steps between seeing and doing. */
  slow: number;
  /** Spread of that delay, in steps. */
  shake: number;
  /** Chance that a turn goes the wrong way, or is never made. */
  slip: number; miss: number;
  /** Seconds of safety wanted on a street. */
  care: number;
  /** Goes for fish as well as rats; uses the hiss on purpose. */
  greedy: boolean; clever: boolean;
}
export const HANDS: Record<string, Hands> = {
  good: { slow: 13, shake: 3, slip: .01, miss: .01, care: .35, greedy: true, clever: true },
  usual: { slow: 16, shake: 6, slip: .03, miss: .05, care: .2, greedy: false, clever: true },
  careless: { slow: 20, shake: 9, slip: .07, miss: .1, care: .02, greedy: false, clever: false },
};

/** Plays like a person: sees the street a quarter second late and presses with unsteady timing. */
export class Player {
  private past: { x: number; y: number; tile: number; state: string; plan: number[]; kind: string }[][] = [];
  private prey: number[][] = [];
  private queue: { at: number; press: Press }[] = [];
  private asked = '';
  private askedAt = 0;
  constructor(readonly round: Round, readonly hands: Hands, private readonly rnd: () => number) {}

  step(): Press {
    const g = this.round, h = this.hands;
    this.past.push(g.dogs.map(d => ({ x: g.px(d), y: g.py(d), tile: d.t > .5 ? g.next(d.tile, d.dir) : d.tile, state: d.state, plan: d.plan.slice(), kind: d.kind })));
    this.prey.push(g.rats.filter(r => !r.gone && !r.warp && !r.fly).map(r => r.tile));
    if (this.past.length > h.slow) { this.past.shift(); this.prey.shift(); }
    if (g.time % 4 === 0) this.think();
    const now = this.queue.findIndex(q => q.at <= g.time);
    return now >= 0 ? this.queue.splice(now, 1)[0].press : {};
  }

  private think(): void {
    const g = this.round, h = this.hands, c = g.cat;
    if (c.warp) return;
    const dogs = this.past[0], prey = this.prey[0];
    const size = g.town.cell.length;
    // When could a dog be on each square?
    const danger = new Float32Array(size).fill(99);
    const soft = new Uint8Array(size);
    for (const d of dogs) {
      if (SILLY.has(d.state as never)) { soft[d.tile] = 1; continue; }
      if (!FANG.has(d.state as never)) continue;
      const pace = d.kind === 'bulldog' ? 2.3 : 3.6;
      const w = g.ways(d.tile);
      for (let i = 0; i < size; i++) if (w[i] >= 0) danger[i] = Math.min(danger[i], w[i] / pace);
      if ((d.state === 'wind' || d.state === 'charge') && h.care > .05) { danger[d.tile] = 0; d.plan.forEach((p, k) => { danger[p] = Math.min(danger[p], (d.state === 'wind' ? .4 : 0) + k / 8.6); }); }
    }
    const open = (i: number) => g.type(i) !== 0 && !g.shut(i);
    const at = c.t > .5 || !open(c.tile) ? g.next(c.tile, c.dir) : c.tile;
    const aim = new Set<number>(prey);
    if (h.greedy || !prey.length) for (const f of g.fish) if (!f.taken) aim.add(f.tile);
    for (let i = 0; i < size; i++) if (soft[i]) aim.add(i);
    if (h.clever && g.purr < 1) for (const f of g.fish) if (!f.taken) aim.add(f.tile);
    const full = g.purr >= 1 || g.hiss > 40;
    // Flood out from the cat, only over squares it reaches before a dog does.
    const best = { dir: null as Dir | null, score: -1e9 };
    const seen = new Float32Array(size).fill(99);
    const q: { i: number; t: number; first: Dir | null; steps: number }[] = [{ i: at, t: 0, first: null, steps: 0 }];
    seen[at] = 0;
    for (let k = 0; k < q.length; k++) {
      const { i, t, first, steps } = q[k];
      const spare = danger[i] - t;
      if (first !== null) {
        const score = aim.has(i) ? 60 - steps * 2.2 + Math.min(1, spare) * 2 + (first === c.dir ? .8 : 0) + (prey.includes(i) ? 2 : 0) : Math.min(4, spare) * 2 + Math.min(steps, 8) * .3 - 20 + (first === c.dir ? .8 : 0);
        if (score > best.score) { best.score = score; best.dir = first; }
      }
      for (const d of [0, 1, 2, 3] as Dir[]) {
        let n = g.next(i, d);
        if (n < 0 || !open(n)) continue;
        let cost = 1 / 4.5;
        if (g.type(n) === SEWER) { n = g.next(g.partner(n), g.mouthDir(g.partner(n))); cost += .9; }
        const when = t + cost;
        if (seen[n] <= when || !full && danger[n] < when + h.care) continue;
        // A turn needs time to reach the thumb.
        if (steps === 0 && d === back(c.dir) && c.moving && danger[n] > 2) { /* turning round is always possible */ }
        seen[n] = when;
        q.push({ i: n, t: when, first: first ?? d, steps: steps + 1 });
      }
    }
    const nearest = Math.min(...dogs.filter(d => FANG.has(d.state as never)).map(d => Math.hypot(d.x - g.px(c), d.y - g.py(c))), 99);
    if (h.clever && g.purr >= 1 && nearest < 2.6) this.press({ act: true }, 'act');
    if (best.dir === null) {
      // Cornered: run from the nearest.
      let far = -1;
      for (const d of [0, 1, 2, 3] as Dir[]) { const n = g.next(at, d); if (n >= 0 && open(n) && danger[n] > far) { far = danger[n]; best.dir = d; } }
    }
    if (best.dir === null || best.dir === c.dir && c.moving) { this.asked = ''; return; }
    this.press({ turn: best.dir, held: false }, `${at}:${best.dir}`);
  }
  private press(p: Press, name: string): void {
    if (this.asked === name && this.round.time - this.askedAt < 45 || this.queue.some(q => q.press.act && p.act)) return;
    this.asked = name; this.askedAt = this.round.time;
    if (this.rnd() < this.hands.miss) return;
    if (p.turn !== undefined && p.turn !== null && this.rnd() < this.hands.slip) p = { turn: ((p.turn + (this.rnd() < .5 ? 1 : 3)) % 4) as Dir, held: false };
    if (p.turn !== undefined) this.queue = this.queue.filter(q => q.press.act);
    this.queue.push({ at: this.round.time + Math.max(0, Math.round((this.rnd() - .5) * 2 * this.hands.shake)), press: p });
  }
}
void DX; void DY; void STREET;
