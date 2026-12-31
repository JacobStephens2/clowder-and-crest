/**
 * Bots with human hands. Run: npx tsx bots.ts pieces|fish|climbs|hands|cats|endless|pars
 *   pieces  every piece, as made and mirrored, must be climbable with wide windows
 *   climbs  every climb, played by a good, an ordinary and a careless player
 *   hands   late and early presses: is a leap ever lost?
 */
import { random, type Random } from '../../shell/random';
import { BREEDS, Climb, item, type Breed, type Item, type Plan } from './rules';
import { build, CLIMBS, climb, endless, PIECES } from './climbs';
import { play, settled, think, type Move } from './think';

declare const process: { argv: string[] };
/** How many milliseconds of early or late a planned press may be off and still end in the same place. */
function windows(start: Climb, path: Move[]): number[] {
  const out: number[] = [];
  let c = start;
  for (const m of path) {
    const want = play(c, m);
    const same = (d: number) => { const e = play(c, { ...m, wait: m.wait + d }); return m.wait + d >= 0 && (e.state === 'won' || (e.state === want.state && e.cat.y > want.cat.y - 1)); };
    let lo = 0, hi = 0;
    while (lo < 40 && same(-lo - 1)) lo++;
    while (hi < 40 && same(hi + 1)) hi++;
    out.push(Math.round((lo + hi + 1) * 1000 / 60));
    c = want;
  }
  return out;
}

/** Someone real: sees, needs time, aims at the middle, misses a little, and saves a bad leap with a second one. */
interface Hands { react: number; shake: number; budget: number; doze: number }
const HANDS: Record<string, Hands> = { good: { react: 12, shake: 2.5, budget: 10, doze: 0 }, ordinary: { react: 16, shake: 5, budget: 6, doze: .12 }, careless: { react: 19, shake: 8, budget: 3, doze: .3 }, newcomer: { react: 27, shake: 9, budget: 2, doze: .55 } };
function run(c: Climb, h: Hands, r: Random, seconds = 200, more?: (y: number) => void): { c: Climb; presses: number; time: number; close: number } {
  let presses = 0, close = 99;
  const bell = () => (r() + r() + r() - 1.5) * h.shake * 1.4;
  while (c.state === 'play' && c.t < seconds * 60) {
    more?.(c.cat.y);
    if (!settled(c)) { c.step(false, false); continue; }
    if (r() < h.doze) for (let n = 0; n < 30 && c.state === 'play'; n++) c.step(false, false);
    // Plan from where the cat will be once the hand is ready.
    const seen = c.clone();
    for (let n = 0; n < h.react; n++) seen.step(false, false);
    const plan = think(settled(seen) && seen.state === 'play' ? seen : c, h.budget, x => x.state === 'won', r);
    const m = plan.path[0] ?? { wait: 0, hold: 26, hop: -1 };
    const wait = Math.max(0, Math.round(h.react + m.wait + bell()));
    for (let n = 0; n < wait && c.state === 'play'; n++) c.step(false, false);
    presses++;
    const hold = Math.max(3, Math.round(m.hold + bell()));
    const hop = m.hop > 0 ? Math.max(8, Math.round(m.hop + bell())) : -1;
    c.step(true, true);
    let flown = 0;
    for (let n = 1; n < 220 && c.state === 'play'; n++) {
      c.step(n === hop, hop > 0 && n >= hop ? n < hop + 14 : n < hold);
      close = Math.min(close, c.cat.y - c.water);
      if (n === hop) presses++;
      if (c.cat.on < 0 && !c.cat.wall) flown++; else if (flown > 2 && settled(c)) break;
    }
    c.events.length = 0;
  }
  return { c, presses, time: c.t / 60, close };
}

const mode = process.argv[2] ?? 'pieces';
const only = process.argv[3];
if (mode === 'pieces') {
  let bad = 0;
  for (const n of Object.keys(PIECES)) for (const flip of ['', '-']) {
    if (only && only !== n) continue;
    const c = new Climb(build(flip + n, 0));
    // Let the clockwork run a while first, so that no piece relies on its first second.
    for (let k = 0; k < 137; k++) c.step(false, false);
    const top = PIECES[n].h;
    const got = think(c, 160, x => x.state === 'won' || (x.cat.on >= 0 && x.cat.y >= top - .1));
    const w = windows(c, got.path);
    const min = w.length ? Math.min(...w) : 0;
    if (!got.done || min < 100) bad++;
    console.log(got.done ? min < 100 ? 'TIGHT' : 'ok   ' : 'STUCK', (flip + n).padEnd(12), `${got.path.length} leaps`, `reached ${got.best.cat.y.toFixed(1)}/${top}`, `time ${((got.best.t - 137) / 60).toFixed(1)}`, `windows ${w.join(' ')}`);
  }
  console.log(bad ? `${bad} to look at` : 'all fine');
}
if (mode === 'climbs' || mode === 'pars') {
  const pars: number[] = [];
  CLIMBS.forEach((k, i) => {
    if (only && Number(only) !== i + 1 && !(only.includes('-') && i + 1 >= Number(only.split('-')[0]) && i + 1 <= Number(only.split('-')[1]))) return;
    const row: string[] = [];
    for (const [who, h] of Object.entries(HANDS)) {
      const runs = Array.from({ length: Number(process.argv[4] ?? 4) }, (_, s) => run(new Climb(climb(i)), h, random(s * 97 + i + 5)));
      const won = runs.filter(x => x.c.state === 'won');
      const mean = won.reduce((a, x) => a + x.time, 0) / (won.length || 1);
      const fish = runs.reduce((a, x) => a + x.c.caught, 0) / runs.length;
      if (who === 'ordinary') pars.push(Math.ceil(mean * 1.3));
      row.push(`${who} ${won.length}/${runs.length} ${mean.toFixed(0)}s near ${Math.min(...won.map(x => x.close), 99).toFixed(0)} fish ${fish.toFixed(1)}${won.length < runs.length ? ' lost at ' + runs.filter(x => x.c.state !== 'won').map(x => x.c.cat.y.toFixed(0)).join(',') : ''}`);
    }
    console.log(String(i + 1).padStart(2), k.name.padEnd(18), `${climb(i).top.toFixed(0)}u`, row.join(' | '));
  });
  if (mode === 'pars') console.log('PARS', JSON.stringify(pars));
}
if (mode === 'fish') {
  // Can every single fish be had?
  let bad = 0;
  for (const n of Object.keys(PIECES)) for (const flip of ['', '-']) {
    const plan = build(flip + n, 0);
    plan.items.forEach((i, id) => {
      if (i.kind !== 'fish') return;
      const got = think(new Climb(plan), 60, c => c.mark[id] > 0, undefined, i.y + 1);
      if (!got.done) { bad++; console.log('out of reach:', flip + n, i.x, i.y); }
    });
  }
  console.log(bad ? `${bad} fish to move` : 'every fish can be caught');
}
if (mode === 'hands') {
  // Press a little early and a little late at each kind of moment, and count leaps that never came.
  const alone = (i: Item): Plan => ({ items: [item('ledge', 0, 0, 13), i], top: 0, flow: 0, wind: 0 });
  const cases: [string, () => Climb, (c: Climb) => boolean][] = [
    ['edge of a ledge', () => { const c = new Climb(build('steps', 0)); c.cat.y = 3; c.cat.x = 3; c.cat.on = 1; c.cat.dir = -1; return c; }, c => c.cat.edge > 0],
    ['landing', () => { const c = new Climb(build('steps', 0)); c.step(true, true); c.cat.hops = 0; for (let i = 0; i < 20; i++) c.step(false, true); return c; }, c => c.cat.on >= 0],
    ['landing, hop unspent', () => { const c = new Climb(build('steps', 0)); c.step(true, true); for (let i = 0; i < 20; i++) c.step(false, true); return c; }, c => c.cat.on >= 0],
    ['reaching a wall', () => { const c = new Climb(build('corner', 0)); c.cat.x = 3; c.step(true, true); for (let i = 0; i < 4; i++) c.step(false, true); return c; }, c => c.cat.wall !== 0],
    ['sliding off a wall', () => { const c = new Climb(alone(item('block', 3, 9, 1.6, 6))); Object.assign(c.cat, { y: 3.4, x: 3 - .8 - .42, on: -1, wall: 1, dir: 1, face: 1, vy: -2 }); return c; }, c => c.cat.lateWall > 0],
    ['running off ice', () => { const c = new Climb(build('ice', 0)); Object.assign(c.cat, { y: 3, x: 3, on: 1, dir: -1 }); return c; }, c => c.cat.on < 0],
    ['tiles giving way', () => { const c = new Climb(alone(item('crumble', 3, 6, 3, .4))); Object.assign(c.cat, { y: 6, x: 3, on: 1, dir: 1 }); c.mark[1] = 1; return c; }, c => c.cat.on < 0],
  ];
  for (const [what, make, moment] of cases) {
    const probe = make();
    let at = 0;
    while (!moment(probe) && at < 400) { probe.step(false, false); at++; }
    const line: string[] = [];
    let first = 999, last = -999;
    for (let d = -13; d <= 24; d++) {
      const c = make();
      if (at + d < 0) continue;
      for (let i = 0; i < at + d; i++) c.step(false, false);
      c.events.length = 0;
      const dir = probe.cat.dir;
      c.step(true, true);
      for (let i = 0; i < 14; i++) c.step(false, true);
      const got = c.events.find(e => e.type === 'leap' || e.type === 'kick' || e.type === 'hop');
      const right = got && got.type !== 'hop' && (what !== 'edge of a ledge' || c.cat.dir === dir);
      if (right) { first = Math.min(first, d); last = Math.max(last, d); }
      line.push(!got ? '.' : got.type === 'hop' ? 'h' : right ? (got.type === 'kick' ? 'K' : 'L') : 'r');
    }
    console.log(what.padEnd(22), line.join(''), `good from ${(first * 16.7).toFixed(0)} to +${(last * 16.7).toFixed(0)} ms`);
  }
}
if (mode === 'cats') for (const b of BREEDS) {
  const won = CLIMBS.map((_, i) => run(new Climb(climb(i), b as Breed), HANDS.good, random(i + 3))).map((x, i) => x.c.state === 'won' ? 0 : i + 1).filter(Boolean);
  console.log(b, won.length ? `lost ${won.join(' ')}` : 'climbs everything');
}
if (mode === 'endless') for (const [who, h] of Object.entries(HANDS)) {
  const highs = Array.from({ length: 5 }, (_, s) => { const e = endless(s + 1); const c = new Climb(e.plan); const x = run(c, h, random(s + 9), 400, y => { if (e.more(y)) c.grow(); }); return `${c.best.toFixed(0)}@${x.time.toFixed(0)}s`; });
  console.log(who, highs.join(' '));
}
