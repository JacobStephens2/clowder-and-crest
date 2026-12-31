/** npx tsx standalone/games/maze/bots.ts [levels|swipe|search] [from] [to] */
import { random } from '../../shell/random';
import { CATS, LEVELS, starsFor, type Level } from './levels';
import { HANDS, Player } from './player';
import { Round, type Breed } from './rules';
import type { Dir } from './town';

declare const process: { argv: string[] };
const argv = process.argv.slice(2);
const mode = argv[0] ?? 'levels', from = Number(argv[1] ?? 1), to = Number(argv[2] ?? 40), tries = Number(argv[3] ?? 30);

export interface Tally { win: number; secs: number; stars: number; hiss: number; ready: number; near: number; bop: number; dull: number; unfair: number; chain: number; stall: number; by: Record<string, number> }
/** From here, could anybody have lived one more second? */
function escapable(r: Round): boolean {
  for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) {
    const g = r.copy();
    for (let k = 0; k < 75 && !g.over; k++) g.step(k === 0 && a < 4 ? { turn: a as Dir } : k === 20 && b < 4 ? { turn: b as Dir } : {});
    if (g.over !== 'caught') return true;
  }
  return false;
}
export function play(level: Level, hands: string, seed: number, breed: Breed = 'wildcat', tall = false, check = false) {
  const g = new Round(level, breed, tall);
  const rnd = random(seed * 977 + 3);
  const p = new Player(g, HANDS[hands], rnd);
  // Nobody starts at the same moment.
  const lag = Math.floor(rnd() * 20);
  const past: Round[] = [];
  let ready = 0, dull = 0, quiet = 0, maxChain = 0;
  while (!g.over && g.time < 60 * 150) {
    if (check && g.time % 12 === 0) { past.push(g.copy()); if (past.length > 6) past.shift(); }
    const press = p.step();
    g.step(g.time < lag ? {} : press);
    quiet = g.events.some(e => e.type !== 'turn') ? 0 : quiet + 1;
    if (quiet > dull) dull = quiet;
    if (g.events.some(e => e.type === 'full')) ready++;
    maxChain = Math.max(maxChain, g.chain);
  }
  // Fair: a second before the end there was still a way out.
  const unfair = check && g.over === 'caught' && !past.slice(0, 3).some(escapable);
  return { g, ready, dull: dull / 60, unfair, maxChain };
}
export function tally(level: Level, hands: string, n: number, check = false, breed: Breed = 'wildcat'): Tally {
  const t: Tally = { win: 0, secs: 0, stars: 0, hiss: 0, ready: 0, near: 0, bop: 0, dull: 0, unfair: 0, chain: 0, stall: 0, by: {} };
  const times: number[] = [];
  for (let i = 0; i < n; i++) {
    const { g, ready, dull, unfair, maxChain } = play(level, hands, i + 1, breed, i % 2 === 1, check);
    if (g.over === 'won') { t.win++; times.push(g.time / 60); t.stars += starsFor(g, level); }
    else if (!g.over) t.stall++;
    if (g.over === 'caught') { const d = g.dogs[g.by]; t.by[`${d.kind}/${d.state}`] = (t.by[`${d.kind}/${d.state}`] ?? 0) + 1; }
    t.hiss += g.hisses; t.ready += ready > 0 ? 1 : 0; t.near += g.nears; t.bop += g.bops; t.dull = Math.max(t.dull, dull); t.unfair += unfair ? 1 : 0; t.chain += maxChain;
  }
  times.sort((a, b) => a - b);
  t.secs = times[Math.floor(times.length / 2)] ?? 0; t.stars /= t.win || 1; t.win /= n;
  for (const k of ['hiss', 'ready', 'near', 'bop', 'chain'] as const) t[k] /= n;
  return t;
}
const pc = (v: number) => `${Math.round(v * 100)}%`.padStart(4);
if (mode === 'levels') {
  const sum = { deaths: 0, unfair: 0 };
  for (let i = from; i <= to; i++) {
    const L = LEVELS[i - 1];
    const [a, b, c] = ['good', 'usual', 'careless'].map(h => tally(L, h, tries, h !== 'good'));
    for (const t of [b, c]) { sum.deaths += (1 - t.win) * tries - t.stall; sum.unfair += t.unfair; }
    console.log(String(i).padStart(2), L.name.padEnd(20), 'win', pc(a.win), pc(b.win), pc(c.win), '| secs', a.secs.toFixed(0), b.secs.toFixed(0), c.secs.toFixed(0), '| stars', a.stars.toFixed(1), b.stars.toFixed(1), '| purr full', pc(b.ready), 'hiss', b.hiss.toFixed(1), 'near', b.near.toFixed(1), 'bop', b.bop.toFixed(1), 'chain', b.chain.toFixed(1), '| dull', b.dull.toFixed(0), 'stall', a.stall + b.stall + c.stall, 'unfair', b.unfair + c.unfair, JSON.stringify(b.by));
  }
  console.log(`caught ${sum.deaths.toFixed(0)} times, no way out a second before: ${sum.unfair}`);
}
if (mode === 'cats') for (const c of CATS) {
  let win = 0, secs = 0, near = 0;
  for (let i = 4; i < 40; i += 3) { const t = tally(LEVELS[i], 'usual', tries, false, c.id); win += t.win / 12; secs += t.secs / 12; near += t.near / 12; }
  console.log(c.name.padEnd(14), pc(win), secs.toFixed(1), near.toFixed(1));
}
/** Tries other street plans for each alley and prints the one that plays best. */
if (mode === 'search') for (let i = from; i <= to; i++) {
  let best = { score: -9, seed: 0, note: '' };
  // Wanted: a careful hand nearly always wins, a clumsy one gets there after a few tries.
  const want = i <= 4 ? [1, .97, .85] : i <= 10 ? [1, .85, .55] : i <= 30 ? [.95, .75, .4] : [.92, .68, .32];
  for (let k = 0; k < Number(argv[4] ?? 12); k++) {
    const L = { ...LEVELS[i - 1], seed: i + k * 100 };
    const a = tally(L, 'good', tries), b = tally(L, 'usual', tries, true), c = tally(L, 'careless', tries);
    const secs = b.secs || 60;
    const score = -Math.abs(a.win - want[0]) * 2 - Math.max(0, want[1] - b.win) * 3 - Math.max(0, b.win - want[1]) * .6 - Math.max(0, want[2] - c.win) * 1.5
      - b.unfair * .12 - (a.stall + b.stall + c.stall) * .15 - Math.max(0, 20 - secs) * .03 - Math.max(0, secs - 60) * .02 + Math.min(1, b.near) * .15 + Math.min(2, b.bop) * .1 + b.ready * .3 - Math.max(0, b.dull - 7) * .03;
    if (score > best.score) best = { score, seed: L.seed, note: `${pc(a.win)} ${pc(b.win)} ${pc(c.win)} secs ${secs.toFixed(0)} near ${b.near.toFixed(1)} bop ${b.bop.toFixed(1)}` };
  }
  console.log(i, best.seed, best.score.toFixed(2), best.note);
}
if (mode === 'par') for (let i = from; i <= to; i++) { const b = tally(LEVELS[i - 1], 'usual', tries), a = tally(LEVELS[i - 1], 'good', tries); console.log(i, Math.max(12, Math.round((b.secs + a.secs) / 2 * 1.08)), a.secs.toFixed(0), b.secs.toFixed(0)); }
