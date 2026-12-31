/** How a test player finds its way: it tries leaps on copies of the climb. Not part of the game. */
import type { Random } from '../../shell/random';
import type { Climb } from './rules';

export type Move = { wait: number; hold: number; hop: number };
const MOVES: Move[] = [];
for (let wait = 0; wait <= 84; wait += 6) for (const [hold, hop] of [[26, -1], [5, -1], [26, 30], [26, 42]]) MOVES.push({ wait, hold, hop });
export const settled = (c: Climb) => c.cat.on >= 0 && !c.cat.dazed || c.cat.wall !== 0;
const name = (c: Climb) => c.cat.wall ? `w${c.cat.wall}:${c.cat.face}:${Math.floor(c.cat.y / 1.2)}` : `${c.cat.on}:${c.cat.dir}`;

/** Do one move and go on until the cat has settled again (or something ends). */
export function play(from: Climb, m: Move, limit = 200): Climb {
  const c = from.clone();
  for (let n = 0; n < m.wait; n++) { c.step(false, false); if (c.state !== 'play') return c; }
  let flown = 0;
  c.step(true, true);
  for (let n = 1; n < limit && c.state === 'play'; n++) {
    const hop = n === m.hop;
    c.step(hop, m.hop > 0 && n >= m.hop ? n < m.hop + 14 : n < m.hold);
    if (c.cat.on < 0 && !c.cat.wall) flown++;
    else if (flown > 2 && settled(c)) break;
  }
  return c;
}
const worth = (c: Climb) => c.state === 'won' ? 1e6 : c.state === 'lost' ? -1e6 : c.cat.y - (c.cat.wall ? 1.5 : 0) - c.t * .012;

/** Look for a way up from here. Returns the first move of the best way found, and whether it reached the goal. */
export function think(from: Climb, budget: number, goal: (c: Climb) => boolean, r?: Random, below = Infinity): { path: Move[]; done: boolean; best: Climb } {
  interface Node { c: Climb; path: Move[]; v: number }
  const open: Node[] = [{ c: from, path: [], v: worth(from) }];
  const seen = new Map<string, number>();
  let best = open[0];
  for (let n = 0; n < budget && open.length; n++) {
    let k = 0;
    for (let j = 1; j < open.length; j++) if (open[j].v > open[k].v) k = j;
    const at = open.splice(k, 1)[0];
    // Group moves by where they end; the middle of the widest group is what a person would aim for.
    const ends = MOVES.map(m => play(at.c, m));
    for (let a = 0; a < 4; a++) {
      let run: number[] = [];
      const flush = () => {
        if (run.length) {
          const mid = run[Math.floor(run.length / 2)];
          const c = ends[mid];
          const v = worth(c) - [0, 5, 1.5][run.length > 2 ? 0 : run.length] + (r ? r() * .3 : 0);
          const node = { c, path: [...at.path, MOVES[mid]], v };
          if (goal(c)) { best = node; return true; }
          const key = name(c) + (at.path.length > 40 ? 'x' : '');
          if (c.state === 'play' && settled(c) && c.cat.y < below && (seen.get(key) ?? 9) > 1) {
            seen.set(key, (seen.get(key) ?? 4) - 1);
            open.push(node);
            if (v > best.v) best = node;
          }
        }
        run = [];
        return false;
      };
      for (let j = a; j < MOVES.length; j += 4) {
        if (run.length && (name(ends[j]) !== name(ends[run[run.length - 1]]) || ends[j].state !== ends[run[run.length - 1]].state)) if (flush()) return { ...best, done: true, best: best.c };
        run.push(j);
      }
      if (flush()) return { ...best, done: true, best: best.c };
    }
  }
  return { path: best.path, done: false, best: best.c };
}
