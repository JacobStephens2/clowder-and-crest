import { random } from '../../shell/random';
import { item, type Item, type Plan } from './rules';

/**
 * Every climb is stacked from hand-made pieces. A piece starts with its own wide
 * resting ledge at 0 and is `h` tall; the next piece rests on top of it. So each
 * piece can be proven on its own (see bots.ts), as made and mirrored.
 */
export interface Piece { h: number; hard: number; make: () => Item[] }
const L = (x: number, y: number, w: number) => item('ledge', x, y, w, .5);
const A = (x: number, y: number, w = 3) => item('awning', x, y, w, .5);
const R = (x: number, y: number, w: number) => item('line', x, y, w, .2);
const C = (x: number, y: number, w = 2.8) => item('crumble', x, y, w, .4);
const I = (x: number, y: number, w: number) => item('ice', x, y, w, .5);
const Z = (x: number, y: number, w: number, phase = 0) => item('iron', x, y, w, .4, phase);
const P = (x: number, y: number, rise: number, drift = 0) => item('pigeon', x, y, 2, .4, rise, drift);
const B = (x: number, top: number, w: number, h: number) => item('block', x, top, w, h);
const T = (x: number, y: number, w: number, h: number) => item('thorn', x, y, w, h);
const S = (x: number, y: number, h: number, w = 3) => item('smoke', x, y, w, h);
/** A bell hanging still at (x, y), swinging by `swing` radians on a rope of `rope`. */
const O = (x: number, y: number, swing = 0, rope = 3, phase = 0) => item('bell', x, y + rope, 0, 0, rope, swing, phase);
const D = (x: number, y: number, w: number, phase = 0) => item('dog', x, y, w, 1, phase);
const F = (x: number, y: number) => item('fish', x, y);
/** A clock wheel with `n` seats. */
const G = (x: number, y: number, r: number, n: number, speed: number, seat = 2) => [item('gear', x, y, r, 0, r, speed, n), ...Array.from({ length: n }, (_, k) => item('arm', x, y, seat, .3, r, speed, k / n))];
const piece = (h: number, hard: number, ...items: (Item | Item[])[]): Piece => ({ h, hard, make: () => items.flat().map(i => ({ ...i })) });

export const PIECES: Record<string, Piece> = {
  // ── ledges and walls ──
  steps: piece(12, 1, L(0, 0, 7), L(3.4, 3, 4.4), L(-3, 6, 4.6), L(2.6, 9, 4.4), F(0, 4.6), F(-3, 7.4), F(1, 11)),
  zigzag: piece(12, 1, L(0, 0, 6), L(-3.4, 3, 4), L(3.4, 6, 4), L(-3.4, 9, 4), F(-3.4, 4.4), F(0, 8.2), F(-3.4, 10.4)),
  corner: piece(13, 1, L(0, 0, 7), L(3.8, 2.8, 4), L(-1.6, 7, 5), L(3.4, 10, 4), F(5, 6.4), F(1.6, 8.4), F(-3, 8.2)),
  shaft: piece(15, 2, L(0, 0, 8), B(-2.7, 11.5, 1.6, 8.8), B(2.7, 13, 1.6, 10.3), F(0, 4.8), F(0, 7.8), F(0, 10.8)),
  tall: piece(17, 2, L(0, 0, 7), B(2.2, 13.6, 1.4, 10.2), L(-3.8, 3, 3.4), L(4.6, 3.2, 2.8), F(4.4, 5.8), F(4.4, 9.6), F(-3.8, 4.4), L(-3.4, 13.8, 3.6), F(-3.4, 15.2)),
  pillars: piece(13, 2, L(0, 0, 6), B(-3.4, 3.2, 1.8, 2.2), B(0, 6.2, 1.8, 2.2), B(3.4, 9.2, 1.8, 2.2), L(-2.6, 10.2, 3), F(-3.4, 4.6), F(0, 7.6), F(3.4, 10.6)),
  overhang: piece(14, 2, L(0, 0, 6), L(-4.2, 3, 3), B(-1.4, 10.4, 1.4, 5), L(3.6, 6.4, 3.6), L(-4, 11, 3.4), F(-4.4, 5.6), F(1.4, 9), F(3.6, 7.8)),
  // ── awnings ──
  cloth: piece(13, 1, L(0, 0, 6), A(3.6, 2.2, 3.4), L(-2.4, 7, 5), L(3.2, 10, 4), F(3.4, 6), F(1.4, 8.2), F(-3.6, 8.4)),
  cloths: piece(18, 2, L(0, 0, 6), A(-3.6, 2.4, 4), A(3.4, 6.8, 4), A(-3.4, 11.4, 4), L(2.8, 15.4, 4.4), F(-1, 7), F(1, 11.4), F(-1, 16)),
  tent: piece(15, 2, L(0, 0, 5), B(0, 5.4, 1.6, 2.6), A(0, 5.7, 2.6), L(-4, 2.6, 3), L(4, 2.6, 3), L(4.2, 10.6, 3.2), L(-4.2, 10.6, 3.2), F(0, 9), F(0, 12.2), F(4.4, 12)),
  // ── washing lines and crumbling tiles ──
  washing: piece(14.5, 2, L(0, 0, 6), R(1.6, 3, 6), R(-1.6, 7.2, 6), L(2.8, 11.2, 4.4), F(3.4, 5.4), F(-3.4, 9.6), F(0, 12.6)),
  lines: piece(17, 3, L(0, 0, 6), R(-3, 3, 4), R(3, 7, 4), R(-3, 11, 4), L(2.6, 14, 4), F(0, 6.4), F(0, 10.4), F(-3, 12.8)),
  tiles: piece(14, 2, L(0, 0, 6), L(3.6, 3, 3.4), C(-.4, 5.8), C(-4, 8.6), L(.6, 11.2, 4), F(1.4, 7), F(-2.4, 10), F(-4.4, 10)),
  bridge: piece(12, 3, L(0, 0, 5), L(-4.6, 3, 2.4), C(-1.4, 5.6, 2.6), C(2, 5.6, 2.6), L(4.6, 8.4, 2.6), F(-1.4, 7), F(2, 7), F(4.6, 9.8)),
  brittle: piece(16, 3, L(0, 0, 6), C(-3.6, 3), C(0, 5.8, 2.4), C(3.6, 8.6), B(5.3, 14, 1.4, 4), L(-1.4, 12.8, 4.4), F(0, 7.2), F(3.6, 10.2), F(0, 14.2)),
  // ── pigeons ──
  pigeon: piece(16, 2, L(0, 0, 6), P(3.4, 2.4, 8, 0), L(-2.4, 12.4, 5), F(3.4, 6), F(3.4, 9), F(.6, 13.6)),
  flight: piece(20, 3, L(0, 0, 6), P(-3.4, 2.4, 6.4, 1.4), P(3, 9.6, 6.4, .6), L(-2.6, 16.6, 4.6), F(-3, 6), F(.6, 11.4), F(3.4, 14)),
  // ── smoke and bells ──
  flue: piece(15, 2, L(0, 0, 6), B(3.4, 2, 2.2, 1.6), S(3.4, 2.2, 8), L(-2.4, 11, 5), F(3.4, 5), F(3.4, 8), F(1, 12.4)),
  flues: piece(23, 3, L(0, 0, 6), B(-3.4, 2, 2.2, 1.6), S(-3.4, 2.2, 7.4), L(1.6, 10, 3), B(4.4, 12, 2.2, 1.6), S(4.4, 12.2, 7), L(-1.6, 19.6, 5), F(-3.4, 6), F(1.6, 11.6), F(4.4, 16)),
  chimneypot: piece(18, 3, L(0, 0, 6), L(-3.6, 3, 4), S(.6, 3.2, 11.6, 3.8), L(4.6, 6, 2.6), T(5.7, 8.4, .7, 3), T(-5.7, 7, .7, 4), L(-3.8, 14.4, 3.6), L(3.8, 14.4, 3.6), F(.6, 7), F(.6, 10), F(3.8, 15.8)),
  bell: piece(14, 2, L(0, 0, 6), L(-3.6, 3, 4), O(0, 6.4), L(3.8, 9.4, 3.8), F(0, 8.4), F(1.8, 10.6), F(-4.4, 4.4)),
  chimes: piece(20, 3, L(0, 0, 6), L(-4.2, 3, 3), O(-1.4, 6.4), O(1.6, 10), O(4.4, 13.8), L(-1, 16.6, 5), F(0, 8.4), F(3, 12), F(4.6, 16)),
  swing: piece(17, 3, L(0, 0, 6), L(3.6, 3, 3.6), O(0, 6.6, .5, 4), L(-3.8, 10, 4), O(.6, 13.2), F(0, 9.4), F(-4, 11.4), F(.6, 15.4)),
  // ── ice and wind ──
  ice: piece(12, 2, L(0, 0, 6), I(3, 3, 5), I(-3, 6, 5), I(3, 9, 5), F(0, 5), F(0, 8), F(4, 10.4)),
  icicles: piece(16, 3, L(0, 0, 6), I(-3.6, 3, 4), B(1.4, 9.6, 1.4, 5), I(4.2, 7, 3), I(-2.4, 11, 4), I(3, 13.4, 3.6), F(-1, 5), F(4.4, 10), F(-3, 12.4)),
  frost: piece(18, 3, L(0, 0, 7), B(-2.8, 10, 1.6, 7), B(2.6, 13, 1.6, 10), I(-3.4, 13.4, 3.6), F(0, 5), F(0, 8.4), F(-4, 14.8)),
  gable: piece(13, 2, L(0, 0, 5), L(4.2, 3, 2.8), L(0, 5.8, 2.8), L(-4.2, 8.4, 2.8), L(.4, 10.6, 2.8), F(2, 7), F(-2, 9.6), F(-4.4, 9.8)),
  // ── clockwork, lightning, dogs, thorns ──
  wheel: piece(17, 3, L(0, 0, 6), G(0, 7, 3.4, 4, .09), L(3.8, 13.4, 3.6), F(0, 7), F(-3.6, 9.6), F(3.6, 14.8)),
  wheels: piece(23, 4, L(0, 0, 6), G(-2.2, 6.2, 2.8, 4, .085), G(2.2, 14, 2.8, 4, -.085), L(-2.8, 19.4, 4.4), F(-2.2, 6.4), F(2.2, 14), F(-2.8, 20.8)),
  rods: piece(14, 3, L(0, 0, 6), Z(3.2, 3, 4.8, 0), Z(-3, 6, 4.8, .5), Z(3, 9, 4.8, 0), L(-2, 11.8, 5), F(0, 5), F(-3.8, 7.4), F(4, 10.4)),
  storm: piece(17, 4, L(0, 0, 6), Z(-3.8, 3, 3.4, .3), B(-.6, 10.6, 1.4, 5.4), Z(3.8, 6.4, 3.4, .8), Z(-3.8, 11, 3.4, .3), L(2.4, 13.8, 4), F(-4.6, 6.4), F(3, 10), F(-3.8, 12.4)),
  watch: piece(13, 3, L(0, 0, 6), L(-2.6, 3, 6), D(-2.6, 3, 6), L(2.6, 6.4, 6), D(2.6, 6.4, 6, .4), L(-3, 9.6, 4), F(-4, 4.4), F(4, 7.8), F(0, 11)),
  briar: piece(16, 3, L(0, 0, 7), B(-2.8, 13, 1.6, 10), B(2.8, 13, 1.6, 10), T(-1.8, 6.2, .5, 1.4), T(1.8, 9.4, .5, 1.4), F(0, 5), F(0, 8.4), F(0, 11.6)),
  thorns: piece(14, 3, L(0, 0, 6), L(3.8, 3, 3.8), T(5.7, 4.6, .7, 4), L(-2.8, 6, 4), T(-5.7, 7, .7, 4), L(2, 9, 3), L(-2.6, 11.4, 3), F(3.8, 4.4), F(-3.8, 7.4), F(2, 10.4)),
  // ── everything at once ──
  market: piece(19, 3, L(0, 0, 6), A(-3.6, 2.4), O(0, 9.6), R(3, 12.6, 5), L(-3, 16, 4.4), F(-1.6, 7), F(1.6, 11.6), F(0, 15.4)),
  loft: piece(21, 4, L(0, 0, 6), P(3.6, 2.4, 6, -1), O(-1.4, 11.8), C(-4.4, 14.6), C(-.6, 17.2, 2.6), L(3.4, 18.6, 3.4), F(2.8, 7), F(-1.4, 14), F(-.6, 18.6)),
  works: piece(23, 4, L(0, 0, 6), G(1.6, 6, 2.8, 4, .085), S(-4, 9, 6.4, 3), L(1, 16.8, 4), L(-3.4, 19.8, 4), F(1.6, 6), F(-4, 13), F(1, 18.2), F(-3.4, 21.2)),
  belfry: piece(26, 4, L(0, 0, 6), O(-3.4, 4, .3, 3), O(0, 8, .3, 3, .25), O(3.4, 12, .3, 3, .5), L(-3.4, 14.6, 4), O(0, 18.2), L(3.6, 21.4, 4), F(-1.6, 6.6), F(1.8, 10.6), F(0, 21)),
};

export interface Chapter { name: string; /** Names of the climbs, and their pieces; a minus mirrors one. */ climbs: [name: string, pieces: string, flow: number, wind?: number][] }
export const CHAPTERS: Chapter[] = [
  { name: 'Market Row', climbs: [
    ['First paws', 'steps -steps', 0],
    ['Over the stalls', 'steps -zigzag corner', .45],
    ['Off the wall', 'corner -corner shaft', .5],
    ['Awnings', 'cloth -steps -cloth cloths', .55],
    ['The tall chimney', 'zigzag tall -cloths pillars', .6],
  ] },
  { name: 'Washing Lane', climbs: [
    ['Clean sheets', 'washing -corner -washing', .65],
    ['Loose tiles', 'tiles -cloth -tiles', .65],
    ['Pigeon post', 'pigeon -pillars -pigeon', .65],
    ['Mind the gap', 'bridge -lines -bridge shaft', .7],
    ['Up with the flock', 'flight -brittle tent -flight', .75],
  ] },
  { name: 'The Smoking Chimneys', climbs: [
    ['Warm air', 'flue -zigzag -flue', .7],
    ['Ding', 'bell -shaft -bell corner', .7],
    ['Two chimneys', 'flues -cloth bell', .75],
    ['Chimes', 'chimes -washing -chimes', .75],
    ['Soot and swing', 'swing -chimneypot -swing', .8],
  ] },
  { name: 'Snow on the Tiles', climbs: [
    ['Black ice', 'ice -corner -ice', .75],
    ['North wind', 'gable -steps -gable pillars', .75, 2],
    ['Icicles', 'icicles -bell -ice', .8],
    ['Frozen flue', 'frost -flue -icicles', .8],
    ['Blizzard', 'ice -gable frost -cloths', .85, 2],
  ] },
  { name: 'The Clockworks', climbs: [
    ['Round we go', 'wheel -cloth -wheel', .8],
    ['Watchdogs', 'watch -thorns -watch', .8],
    ['Lightning', 'rods -flue -rods', .8],
    ['Briar tower', 'briar -wheel thorns', .85],
    ['Storm clock', 'storm -wheels -rods', .9, 1.6],
  ] },
  { name: 'The Belfry', climbs: [
    ['Night market', 'market -briar loft', .85],
    ['Carillon', 'belfry -chimes', .85],
    ['The works', 'works -lines wheel', .9],
    ['Moonrise', 'loft -storm market', .95, 1.6],
    ['The great bell', 'belfry -works loft -belfry', .95],
  ] },
];
export const CLIMBS = CHAPTERS.flatMap((c, chapter) => c.climbs.map(([name, pieces, flow, wind = 0]) => ({ name, pieces, flow, wind, chapter })));
/** Seconds for the third star, measured by the bots (npx tsx bots.ts pars). */
export const PARS = [17, 25, 24, 29, 44, 25, 33, 31, 41, 36, 25, 36, 23, 26, 19, 26, 35, 33, 28, 44, 33, 27, 24, 37, 36, 32, 23, 41, 29, 55];

const place = (into: Item[], name: string, y: number, flip: boolean, first: boolean): number => {
  const p = PIECES[name];
  p.make().forEach((i, k) => {
    // The very first resting ledge is the street itself.
    if (k === 0 && first) { into.push(item('ledge', 0, y, 13, .5)); return; }
    i.y += y;
    if (flip) {
      i.x = -i.x;
      if (i.kind === 'pigeon') i.b = -i.b;
      if (i.kind === 'arm') { i.b = -i.b; i.c = -i.c; }
      if (i.kind === 'gear') i.b = -i.b;
      if (i.kind === 'bell') i.b = -i.b;
    }
    into.push(i);
  });
  return y + p.h;
};
/** The arch at the top: a wide sill with the great bell over it. */
const crown = (into: Item[], y: number): number => { into.push(item('ledge', 0, y, 8, .5), item('goal', 0, y + 4.6)); return y + 4.6; };

export function build(pieces: string, flow: number, wind = 0): Plan {
  const items: Item[] = [];
  let y = 0;
  pieces.split(' ').forEach((n, k) => { y = place(items, n.replace('-', ''), y, n[0] === '-', k === 0); });
  return { items, top: crown(items, y), flow, wind };
}
export const climb = (n: number): Plan => build(CLIMBS[n].pieces, CLIMBS[n].flow, CLIMBS[n].wind);

/** The night climb without an end. Call the returned function with the cat's height to add what comes next. */
export function endless(seed: number): { plan: Plan; more: (y: number) => boolean } {
  const r = random(seed);
  const plan: Plan = { items: [], top: 0, flow: .75, wind: 0 };
  let y = 0, count = 0;
  const recent: string[] = [];
  const more = (at: number): boolean => {
    let grew = false;
    while (y < at + 60) {
      const most = Math.min(4, 1 + Math.floor(count / 2.5));
      const least = Math.min(2, Math.floor(count / 6));
      const names = Object.keys(PIECES).filter(n => PIECES[n].hard <= most && PIECES[n].hard >= least && !recent.includes(n));
      const n = r.pick(names);
      recent.push(n); if (recent.length > 8) recent.shift();
      y = place(plan.items, n, y, r() < .5, count === 0);
      count++; grew = true;
    }
    plan.flow = Math.min(2.6, .75 + at / 330);
    return grew;
  };
  more(0);
  return { plan, more };
}
