/**
 * Players made of numbers. Run with
 *   node_modules/.bin/tsx standalone/games/slingshot/bots.ts <still|scan|play> [from] [to]
 */
import { LEVELS } from './levels';
import { GRAVITY, Round, SLING, TOP_SPEED, type Level } from './rules';
import { random, type Random } from '../../shell/random';

export interface Plan { angle: number; power: number; /** Steps after launch, or null for no tap in the air. */ tap: number | null; at?: { x: number; y: number }; /** Steps after landing. */ pounce: number | null }
const LIMIT = 900;

/** Play one cat. Returns the steps it took. */
export function shoot(r: Round, p: Plan): number {
  r.launch(Math.cos(p.angle) * p.power, Math.sin(p.angle) * p.power);
  let n = 0;
  while (r.phase !== 'aim' && r.phase !== 'won' && r.phase !== 'lost' && n < LIMIT) {
    const c = r.cats[0];
    if (p.tap !== null && n === p.tap && c?.state === 'air') r.tap(p.at?.x, p.at?.y);
    else if (p.pounce !== null && !r.tapped && c?.state === 'feet' && c.landed >= p.pounce) r.tap();
    r.step(); n++;
    r.events.length = 0;
  }
  return n;
}
/** Angles that hit a point at this speed: the flat one and the lob. */
function angles(x: number, y: number, v: number): number[] {
  const dx = x - SLING.x, dy = y - SLING.y;
  const q = v ** 4 - GRAVITY * (GRAVITY * dx * dx + 2 * dy * v * v);
  if (q < 0) return [];
  return [-1, 1].map(s => Math.atan2(v * v + s * Math.sqrt(q), GRAVITY * dx));
}
function targets(r: Round): { x: number; y: number }[] {
  const list: { x: number; y: number }[] = [];
  for (const t of r.things) {
    if (!t.alive) continue;
    if (t.kind === 'rat') list.push(t, t);
    if (['lantern', 'bell', 'keg', 'barrel', 'awning', 'glass'].includes(t.kind)) list.push(t);
  }
  for (const q of r.ropes) if (!q.cut) list.push({ x: q.ax, y: (q.ay + q.to.y) / 2 });
  return list;
}
/** A sensible idea: pick something worth hitting, a power, a flat or a high shot, and a moment to tap. */
function idea(r: Round, rand: Random): Plan {
  const goal = rand.pick(targets(r));
  for (let i = 0; i < 9; i++) {
    const power = rand() < .5 ? 1 : rand.range(.5, 1);
    const v = Round.speed(power);
    const list = angles(goal.x + rand.range(-.4, .4), goal.y + rand.range(-.4, .4), v);
    if (!list.length) continue;
    const angle = rand() < .7 ? list[0] : list[1];
    const reach = (goal.x - SLING.x) / (Math.cos(angle) * v) * 60;
    const rats = r.things.filter(t => t.kind === 'rat' && t.alive);
    return { angle, power, tap: rand() < .55 ? Math.round(reach * rand.range(.45, .98)) : null, at: rand.pick(rats), pounce: rand() < .85 ? Math.round(rand.range(12, 24)) : null };
  }
  return { angle: rand.range(0, 1.2), power: 1, tap: null, pounce: 15 };
}
interface Hand { ideas: number; angle: number; power: number; tap: number }
/** The good one thinks a little and has a fair eye; the careless one flings at whatever is nearest. */
export const HANDS: Record<string, Hand> = {
  good: { ideas: 14, angle: .022, power: .022, tap: 4 },
  casual: { ideas: 3, angle: .045, power: .05, tap: 8 },
  careless: { ideas: 1, angle: .08, power: .09, tap: 14 },
};
const bell = (r: Random) => (r() + r() + r() - 1.5) / .87;
function shaky(p: Plan, h: Hand, r: Random): Plan {
  return { ...p, angle: p.angle + bell(r) * h.angle, power: Math.min(1, Math.max(.15, p.power + bell(r) * h.power)), tap: p.tap === null ? null : Math.max(1, Math.round(p.tap + bell(r) * h.tap)), pounce: p.pounce === null ? null : Math.max(9, Math.round(p.pounce + bell(r) * h.tap)) };
}
function replay(level: Level, plans: Plan[]): Round { const r = new Round(level); for (const p of plans) shoot(r, p); return r; }
const worth = (r: Round, before: Round) => (before.rats - r.rats) * 10 + (r.phase === 'won' ? 30 : 0) + (before.things.filter(t => t.alive).length - r.things.filter(t => t.alive).length) * .4;
export function round(level: Level, hand: Hand, rand: Random): { won: boolean; used: number; steps: number; left: number; way: string } {
  const done: Plan[] = [];
  let r = new Round(level);
  let steps = 0;
  while (r.phase === 'aim' && done.length < 9) {
    let best = idea(r, rand);
    if (hand.ideas > 1) {
      let top = -1;
      for (let i = 0; i < hand.ideas; i++) {
        const p = idea(r, rand);
        const s = worth(replay(level, [...done, p]), r);
        if (s > top) { top = s; best = p; }
        if (s >= 30) break;
      }
    }
    const p = shaky(best, hand, rand);
    steps += shoot(r, p); done.push(p);
  }
  // Two wins count as different ways when their first flings differ clearly.
  const way = `${Math.round(done[0].angle * 5)}/${done[0].tap === null ? '-' : Math.round(done[0].tap / 12)}/${done.length}`;
  return { won: r.phase === 'won', used: done.length, steps, left: r.rats, way };
}

declare const process: { argv: string[] };
const [, , mode, from = '1', to = String(LEVELS.length), many = '12'] = process.argv;
const each = (f: (l: Level, n: number) => string) => { for (let i = Number(from) - 1; i < Number(to); i++) console.log(f(LEVELS[i], i + 1)); };
if (mode === 'still') each((l, n) => {
  const r = new Round(l);
  const at = new Map(r.things.map(t => [t.id, [t.x, t.y]]));
  const seen: string[] = [];
  (r as unknown as { calm: number }).calm = -900;
  for (let i = 0; i < 600; i++) { r.step(); for (const e of r.events) if (e.t !== 'hit') seen.push(e.t); r.events.length = 0; }
  let far = 0, who = '';
  for (const t of r.things) { const a = at.get(t.id)!; const d = Math.hypot(t.x - a[0], t.y - a[1]); if (d > far && t.kind !== 'paddle') { far = d; who = t.kind; } }
  return `${n} ${l.name}: ${r.total} rats, ${r.things.length} things, drift ${far.toFixed(2)} ${who} ${seen.slice(0, 5).join(' ')}${far > .3 || seen.length ? '  <<<' : ''}`;
});
if (mode === 'scan') each((l, n) => {
  // Every angle and power by itself, then many sensible ideas: how many first shots clear the level?
  let raw = 0, all = 0, wins = 0, best = 99;
  for (let a = -.1; a < 1.35; a += .09) for (const p of [.55, .75, 1]) { all++; const r = new Round(l); shoot(r, { angle: a, power: p, tap: null, pounce: null }); if (r.phase === 'won') raw++; }
  const rand = random(n * 31);
  const tries = Number(many);
  const ways = new Set<string>();
  for (let i = 0; i < tries; i++) {
    const r = new Round(l);
    const p = idea(r, rand);
    shoot(r, p); best = Math.min(best, r.rats);
    if (r.phase === 'won') { wins++; ways.add(`${Math.round(p.angle * 5)}/${p.tap === null ? '-' : Math.round(p.tap / 12)}`); }
  }
  return `${n} ${l.name}: par ${l.par}; no-tap one-shots ${raw}/${all}; ideas ${wins}/${tries} in ${ways.size} ways; fewest left ${best} of ${new Round(l).total}`;
});
if (mode === 'play') each((l, n) => {
  let out = `${n} ${l.name} (par ${l.par}/${l.cats.length})`;
  const ways = new Set<string>();
  for (const [name, hand] of Object.entries(HANDS)) {
    const rand = random(n * 97 + name.length);
    const stars = [0, 0, 0, 0];
    let time = 0;
    for (let i = 0; i < Number(many); i++) { const q = round(l, hand, rand); stars[q.won ? q.used <= l.par ? 3 : q.used === l.par + 1 ? 2 : 1 : 0]++; time += q.steps; if (q.won) ways.add(q.way); }
    out += ` | ${name} loss ${stars[0]} 1* ${stars[1]} 2* ${stars[2]} 3* ${stars[3]} ${(time / 60 / Number(many)).toFixed(0)}s`;
  }
  return `${out} | won in ${ways.size} ways`;
});
void TOP_SPEED;
