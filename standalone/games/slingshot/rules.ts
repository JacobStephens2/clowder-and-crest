/**
 * The whole game without a picture. One `step` is 1/60 second, and the same
 * inputs at the same steps always give the same tumble. Lengths are in units of
 * one crate, up is positive; only this file knows that Matter counts pixels down.
 */
import Matter from 'matter-js';
import type { Breed } from '../../shell/cat';
import { random, type Random } from '../../shell/random';

const { Bodies, Body, Composite, Constraint, Engine, Events, Query } = Matter;
/** Matter pixels in one unit. */
const U = 40;
/** Units per second into Matter's pixels per step. */
const V = U / 60;
export const GRAVITY = 15;
const PULL = GRAVITY * U / 3600;
const HALF = 1000 / 120;
export const SLING = { x: 0, y: 1.75 };
export const TOP_SPEED = 18.5;
export const CAT_R = .4;
export const RAT_R = .36;
/** How long after touching down a tap still gives the big pounce, in steps. */
export const PERFECT = 15;
const FEET = 80;

export type Kind = 'wood' | 'stone' | 'glass' | 'ice' | 'hay' | 'barrel' | 'keg' | 'rat' | 'cat' | 'lantern' | 'bell' | 'icicle' | 'ledge' | 'ramp' | 'awning' | 'paddle' | 'ground' | 'swing';
export type RatKind = 'plain' | 'bucket' | 'king';
export interface Thing {
  id: number; kind: Kind; body: Matter.Body;
  /** Full size; round things have w = h = the diameter. */
  w: number; h: number; round: boolean;
  x: number; y: number; a: number; px: number; py: number; pa: number;
  hp: number; alive: boolean;
  /** Steps left to burn, or 0. */
  fire: number; burnFor: number;
  rat?: RatKind; heat: number; pause: number; swinging?: boolean;
}
export interface Cat {
  thing: Thing; breed: Breed; state: 'air' | 'feet' | 'gone'; small: boolean;
  landed: number; age: number; power: number; float: number; springs: number; slam: boolean; still: number; touched: boolean; aimed: boolean;
}
export interface Rope { ax: number; ay: number; to: Thing; ox: number; oy: number; link: Matter.Constraint; cut: boolean; chain: boolean }
export interface Wheel { x: number; y: number; r: number; speed: number; a: number; pa: number; paddles: Thing[] }
export interface Wave { x: number; y: number; r: number; max: number; hit: Set<number> }
export type Ev =
  | { t: 'launch'; x: number; y: number; power: number }
  | { t: 'hit'; kind: Kind; x: number; y: number; power: number; cat: boolean }
  | { t: 'break'; kind: Kind; x: number; y: number; w: number; h: number; a: number; burnt: boolean }
  | { t: 'rat'; x: number; y: number; rat: RatKind; left: number; combo: number; splash: boolean }
  | { t: 'clang'; x: number; y: number; rat: RatKind }
  | { t: 'trick'; breed: Breed; x: number; y: number }
  | { t: 'land'; x: number; y: number }
  | { t: 'pounce'; x: number; y: number; perfect: boolean }
  | { t: 'bounce' | 'ring' | 'cut' | 'ignite' | 'smash' | 'crack' | 'boom' | 'splash'; x: number; y: number; chain: number }
  | { t: 'ready'; breed: Breed } | { t: 'swap' } | { t: 'won'; stars: number; used: number } | { t: 'lost' };

/** Things a level is made of, besides its stacks. Positions are in units; y is height above the terrace. */
export type Part =
  | ['ledge', number, number, number, number?]   // middle x, top, width, thickness
  | ['ramp', number, number, number, number]     // middle x, y, length, degrees
  | ['awning', number, number, number, number]   // the same, but it throws things back
  | ['lantern', number, number, number]          // hook x, y, rope length
  | ['load', number, number, number, number, number, ('stone' | 'wood' | 'keg' | 'barrel')?] // hook x, y, rope, w, h
  | ['bell', number, number]                     // hook x, y
  | ['swing', number, number, number, number, string] // middle x, hook y, rope, plank width, what sits on it
  | ['icicle', number, number, number]           // x, top, length
  | ['wheel', number, number, number, number, number]; // hub x, y, radius, paddles, turns per minute
export interface Level {
  name: string; place: 0 | 1 | 2 | 3;
  /** One letter per cat: w b s m t g. */
  cats: string;
  /** Cats that may be used for three stars; one more still gives two. */
  par: number;
  /** Stacks: left edge x, height of the bottom row, and the picture. */
  stacks: [number, number, string[]][];
  parts?: Part[];
  ground?: [number, number][];
  hint?: string;
}
export const BREEDS: Record<string, Breed> = { w: 'wildcat', b: 'russian_blue', s: 'siamese', m: 'maine_coon', t: 'tuxedo', g: 'bengal' };

interface Stuff { density: number; friction: number; bounce: number; min: number; hp: number; burn: number; weight: number }
const STUFF: Partial<Record<Kind, Stuff>> = {
  wood: { density: 1, friction: .7, bounce: .05, min: 10, hp: 19, burn: 170, weight: 1 },
  swing: { density: 1, friction: .8, bounce: .05, min: 16, hp: 38, burn: 170, weight: 1 },
  stone: { density: 2.6, friction: .85, bounce: .02, min: 24, hp: 46, burn: 0, weight: 4 },
  glass: { density: .9, friction: .55, bounce: .05, min: 4.4, hp: .4, burn: 0, weight: .9 },
  ice: { density: 1, friction: .06, bounce: .03, min: 8.5, hp: 5.5, burn: 40, weight: 1 },
  hay: { density: .45, friction: .9, bounce: 0, min: 12, hp: 17, burn: 95, weight: .5 },
  barrel: { density: 1.3, friction: .5, bounce: .2, min: 16, hp: 28, burn: 170, weight: 1.6 },
  keg: { density: 1, friction: .6, bounce: .1, min: 8.5, hp: .5, burn: 26, weight: 1 },
  rat: { density: .7, friction: .75, bounce: .1, min: 5.6, hp: .8, burn: 22, weight: .45 },
  cat: { density: 3.4, friction: .5, bounce: .12, min: 1e9, hp: 1e9, burn: 0, weight: 1.35 },
  lantern: { density: 1.2, friction: .6, bounce: .1, min: 4, hp: .1, burn: 0, weight: .8 },
  bell: { density: 2, friction: .4, bounce: .3, min: 1e9, hp: 1e9, burn: 0, weight: 2.2 },
  icicle: { density: 2, friction: .4, bounce: 0, min: 3.5, hp: .1, burn: 0, weight: 1.6 },
};
const STILL: Kind[] = ['ledge', 'ramp', 'awning', 'paddle', 'ground'];
/** Matter can hand a moved body's speed on to whatever rides it; its type list does not know that yet. */
const CARRY = Body as unknown as { setPosition(b: Matter.Body, p: Matter.Vector, carry: boolean): void; setAngle(b: Matter.Body, a: number, carry: boolean): void };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class Round {
  readonly things: Thing[] = [];
  readonly ropes: Rope[] = [];
  readonly wheels: Wheel[] = [];
  readonly waves: Wave[] = [];
  readonly flames: { x: number; y: number; left: number }[] = [];
  cats: Cat[] = [];
  queue: Breed[];
  events: Ev[] = [];
  phase: 'aim' | 'fly' | 'rest' | 'won' | 'lost' = 'aim';
  rats = 0; readonly total: number;
  used = 0; tapped = false; chain = 0; combo = 0;
  time = 0;
  private readonly engine: Matter.Engine;
  private readonly by = new Map<number, Thing>();
  private readonly rand: Random;
  private readonly dead: Thing[] = [];
  private after: (() => void)[] = [];
  private live = false;
  private calm = 0; private waited = 0; private buffered = 0;
  /** While Matter reports a fresh contact its speeds still cover half a step. */
  private mid = 1;
  private nextId = 1;
  readonly right: number;
  readonly ground: [number, number][];

  constructor(readonly level: Level) {
    // Matter breaks ties by body number: start counting afresh so a level never depends on what was played before.
    (Matter.Common as unknown as { _nextId: number; _seed: number })._nextId = 0;
    (Matter.Common as unknown as { _seed: number })._seed = 0;
    this.rand = random(level.name.length * 7919 + level.cats.length);
    this.queue = [...level.cats].map(c => BREEDS[c]);
    this.engine = Engine.create({ positionIterations: 8, velocityIterations: 7, constraintIterations: 4 });
    this.engine.gravity.y = PULL / 277.7778 / .001;
    Events.on(this.engine, 'collisionStart', e => { this.mid = 2; for (const p of e.pairs) this.touch(p, true); this.mid = 1; });
    Events.on(this.engine, 'collisionActive', e => { for (const p of e.pairs) this.touch(p, false); });
    this.ground = level.ground ?? [[-14, 16.5]];
    this.right = Math.max(...this.ground.map(g => g[1]));
    for (const [a, b] of this.ground) this.still('ground', (a + b) / 2, -2, b - a, 4, 0);
    for (const p of level.parts ?? []) this.part(p);
    for (const [x, y, art] of level.stacks) this.stack(x, y, art);
    for (const p of level.parts ?? []) if (p[0] === 'swing') this.load(p);
    this.total = this.rats;
    // Let everything find its rest before anyone looks.
    for (let i = 0; i < 50; i++) this.advance();
    for (const t of this.things) if (!t.body.isStatic) { Body.setVelocity(t.body, { x: 0, y: 0 }); Body.setAngularVelocity(t.body, 0); }
    this.sync(); this.sync();
    this.live = true;
    this.events = [];
  }

  // ── building ──
  private make(kind: Kind, body: Matter.Body, w: number, h: number, round: boolean): Thing {
    const s = STUFF[kind];
    const t: Thing = { id: this.nextId++, kind, body, w, h, round, x: 0, y: 0, a: 0, px: 0, py: 0, pa: 0, hp: s?.hp ?? 1, alive: true, fire: 0, burnFor: s?.burn ?? 0, heat: 0, pause: 0 };
    if (w * h < .95 && kind === 'wood') t.hp *= .6;
    this.by.set(body.id, t);
    this.things.push(t);
    Composite.add(this.engine.world, body);
    this.place(t);
    t.px = t.x; t.py = t.y; t.pa = t.a;
    return t;
  }
  private still(kind: Kind, x: number, y: number, w: number, h: number, angle: number): Thing {
    return this.make(kind, Bodies.rectangle(x * U, -y * U, w * U, h * U, { isStatic: true, friction: .85, angle: -angle }), w, h, false);
  }
  /** A thing that can fall. (x, y) is its middle. */
  add(kind: Kind, x: number, y: number, w: number, h: number, round = false): Thing {
    const s = STUFF[kind]!;
    const o = { density: s.density * .001, friction: s.friction, frictionStatic: kind === 'ice' ? .1 : .9, frictionAir: kind === 'cat' ? 0 : .002, restitution: s.bounce, slop: .04 };
    const body = round ? Bodies.circle(x * U, -y * U, w / 2 * U, o, 20) : Bodies.rectangle(x * U, -y * U, w * U, h * U, o);
    if (kind === 'rat' || kind === 'cat') Body.setInertia(body, Infinity);
    return this.make(kind, body, w, h, round);
  }
  private rat(x: number, floor: number, rat: RatKind): Thing {
    const r = rat === 'king' ? .62 : RAT_R;
    const t = this.add('rat', x, floor + r, r * 2, r * 2, true);
    t.rat = rat; t.hp = rat === 'king' ? 3 : rat === 'bucket' ? 2 : 1;
    this.rats++;
    return t;
  }
  private part(p: Part): void {
    if (p[0] === 'ledge') this.still('ledge', p[1], p[2] - (p[4] ?? .45) / 2, p[3], p[4] ?? .45, 0);
    if (p[0] === 'ramp' || p[0] === 'awning') this.still(p[0], p[1], p[2], p[3], .26, p[4] * Math.PI / 180);
    if (p[0] === 'lantern') this.hang(this.add('lantern', p[1], p[2] - p[3] - .3, .5, .6), p[1], p[2], 0, .3, false);
    if (p[0] === 'load') {
      const kind = p[6] ?? 'stone';
      const round = kind === 'keg' || kind === 'barrel';
      this.hang(this.add(kind, p[1], p[2] - p[3] - p[5] / 2, p[4], p[5], round), p[1], p[2], 0, p[5] / 2, false);
    }
    if (p[0] === 'bell') this.hang(this.add('bell', p[1], p[2] - .85, 1.2, 1.3), p[1], p[2], 0, .6, true);
    if (p[0] === 'swing') {
      const plank = this.add('swing', p[1], p[2] - p[3], p[4], .26);
      for (const s of [-1, 1]) this.hang(plank, p[1] + s * (p[4] / 2 - .15), p[2], s * (p[4] / 2 - .15), .1, false);
    }
    if (p[0] === 'icicle') {
      const t = this.add('icicle', p[1], p[2] - p[3] / 2, .3, p[3]);
      Body.setStatic(t.body, true);
    }
    if (p[0] === 'wheel') {
      const paddles: Thing[] = [];
      for (let i = 0; i < p[4]; i++) paddles.push(this.still('paddle', p[1], p[2], 1.1, .24, 0));
      const w: Wheel = { x: p[1], y: p[2], r: p[3], speed: p[5] * Math.PI * 2 / 3600, a: 0, pa: 0, paddles };
      this.wheels.push(w);
      this.turn(w, 0);
    }
  }
  private load(p: Extract<Part, ['swing', ...unknown[]]>): void {
    const row = p[5];
    this.stack(p[1] - row.length / 2, p[2] - p[3], [row]);
  }
  private hang(t: Thing, ax: number, ay: number, ox: number, oy: number, chain: boolean): void {
    const link = Constraint.create({ pointA: { x: ax * U, y: -ay * U }, bodyB: t.body, pointB: { x: ox * U, y: -oy * U }, stiffness: .9, damping: .02 });
    link.length = Math.hypot(t.body.position.x + ox * U - ax * U, t.body.position.y - oy * U + ay * U);
    Composite.add(this.engine.world, link);
    t.swinging = true;
    this.ropes.push({ ax, ay, to: t, ox, oy, link, cut: false, chain });
  }
  /**
   * Stacks are drawn in letters, a unit to a letter. Every piece settles on what is
   * under it, so rows give the order from the ground up, not exact heights.
   *   # crate  S stone  G glass  I ice  H hay  o barrel  k keg
   *   | post   $ stone post  ! glass post   = plank  _ stone slab  ~ glass sheet  - ice sheet
   *   r rat   R rat in a bucket   K the rat king
   */
  private stack(left: number, bottom: number, art: string[]): void {
    const tops: { a: number; b: number; y: number }[] = [];
    for (const t of this.things) if (t.kind === 'ledge' || t.kind === 'swing') tops.push({ a: t.x - t.w / 2, b: t.x + t.w / 2, y: t.y + t.h / 2 });
    const floor = (a: number, b: number, limit: number) => {
      let y = bottom;
      for (const t of tops) if (t.b > a + .03 && t.a < b - .03 && t.y <= limit + .3) y = Math.max(y, t.y);
      return y;
    };
    const done = new Set<string>();
    const at = (r: number, c: number) => art[r]?.[c] ?? '.';
    for (let r = art.length - 1; r >= 0; r--) {
      const row = art.length - 1 - r;
      for (let c = 0; c < art[r].length; c++) {
        const ch = at(r, c);
        if (ch === '.' || ch === ' ' || done.has(`${r},${c}`)) continue;
        const x = left + c + .5;
        const put = (kind: Kind, w: number, h: number, mid = x) => {
          const y = floor(mid - w / 2, mid + w / 2, bottom + row);
          tops.push({ a: mid - w / 2, b: mid + w / 2, y: y + h });
          return this.add(kind, mid, y + h / 2, w, h);
        };
        const block = ({ '#': 'wood', S: 'stone', G: 'glass', I: 'ice', H: 'hay' } as Record<string, Kind>)[ch];
        const post = ({ '|': 'wood', $: 'stone', '!': 'glass' } as Record<string, Kind>)[ch];
        const beam = ({ '=': 'wood', _: 'stone', '~': 'glass', '-': 'ice' } as Record<string, Kind>)[ch];
        if (block) put(block, .98, .98);
        else if (post) {
          let n = 1;
          while (at(r - n, c) === ch) { done.add(`${r - n},${c}`); n++; }
          put(post, .36, n);
        } else if (beam) {
          let n = 1;
          while (at(r, c + n) === ch) { done.add(`${r},${c + n}`); n++; }
          put(beam, n - .02, .3, left + c + n / 2);
        } else if (ch === 'o' || ch === 'k') {
          const d = ch === 'o' ? .96 : .86;
          const y = floor(x - .3, x + .3, bottom + row);
          tops.push({ a: x - .4, b: x + .4, y: y + d });
          this.add(ch === 'o' ? 'barrel' : 'keg', x, y + d / 2, d, d, true);
        } else if (ch === 'r' || ch === 'R' || ch === 'K') this.rat(x, floor(x - .3, x + .3, bottom + row), ch === 'r' ? 'plain' : ch === 'R' ? 'bucket' : 'king');
        else throw new Error(`${this.level.name}: what is "${ch}"?`);
      }
    }
  }

  // ── what the player does ──
  /** Speed of a shot for a pull whose length is 0..1. */
  static speed(power: number): number { return TOP_SPEED * (.3 + .7 * clamp(power, 0, 1)); }
  /** Let go of the sling. (dx, dy) points where the cat will fly; its length is the power, 0..1. */
  launch(dx: number, dy: number): boolean {
    if (this.phase !== 'aim' || !this.queue.length) return false;
    const power = Math.hypot(dx, dy);
    if (power < .12) return false;
    const v = Round.speed(power) / power;
    const breed = this.queue.shift()!;
    this.cats = [this.cat(breed, SLING.x, SLING.y, dx * v, dy * v, false)];
    this.used++; this.tapped = false; this.combo = 0; this.chain = 0; this.waited = 0; this.calm = 0; this.buffered = 0;
    this.phase = 'fly';
    this.events.push({ t: 'launch', x: SLING.x, y: SLING.y, power: Math.min(1, power) });
    return true;
  }
  private cat(breed: Breed, x: number, y: number, vx: number, vy: number, small: boolean): Cat {
    const d = (small ? .29 : CAT_R) * 2;
    const thing = this.add('cat', x, y, d, d, true);
    thing.body.collisionFilter.group = -1;
    this.push(thing, vx, vy);
    return { thing, breed, state: 'air', small, landed: 0, age: 0, power: 1, float: 0, springs: 0, slam: false, still: 0, touched: false, aimed: false };
  }
  /** The one tap a cat has: its trick while it flies, or a pounce once it stands. */
  tap(x?: number, y?: number): boolean {
    if (this.phase !== 'fly' || this.tapped) return false;
    const c = this.cats[0];
    if (!c || c.state === 'gone') return false;
    if (c.state === 'feet') { this.pounce(c); return true; }
    // A tap a blink before the paws touch down was meant for the landing.
    if (this.nearFloor(c)) { this.buffered = 9; return true; }
    this.tapped = true;
    const t = c.thing;
    const v = this.speedOf(t);
    this.chain = 0;
    this.events.push({ t: 'trick', breed: c.breed, x: t.x, y: t.y });
    if (c.breed === 'wildcat') {
      const k = 25 / Math.max(1, Math.hypot(v.x, v.y));
      this.push(t, v.x * k, v.y * k); c.power = 2.1; c.float = 26;
    } else if (c.breed === 'russian_blue') {
      const k = Math.max(11, Math.hypot(v.x, v.y));
      const a = Math.atan2(v.y, v.x);
      for (const s of [-1, 1]) this.cats.push(this.cat(c.breed, t.x, t.y + s * .25, Math.cos(a + s * .2) * k, Math.sin(a + s * .2) * k, true));
      for (const o of this.cats) o.power = 1.15;
    } else if (c.breed === 'siamese') {
      const near = this.nearest(t.x, t.y, 99);
      const dx = (x ?? near?.x ?? t.x + 1) - t.x, dy = (y ?? near?.y ?? t.y) - t.y;
      const d = Math.hypot(dx, dy) || 1;
      this.push(t, dx / d * 19, dy / d * 19); c.power = 1.4; c.float = 30;
    } else if (c.breed === 'maine_coon') {
      this.push(t, v.x * .12, -25); c.power = 3; c.slam = true;
    } else if (c.breed === 'tuxedo') {
      this.blast(t.x, t.y, 3.3, 11, 18, true);
      this.push(t, v.x * .5, 6);
    } else {
      this.push(t, Math.sign(v.x || 1) * Math.max(Math.abs(v.x), 7.5), 10.5); c.springs = 3; c.power = 1.5;
    }
    return true;
  }
  private nearFloor(c: Cat): boolean {
    const v = this.speedOf(c.thing);
    if (v.y > 1) return false;
    const list = this.things.filter(t => t.alive && t.kind !== 'cat' && t.kind !== 'rat').map(t => t.body);
    for (let i = 1; i <= 6; i++) {
      const k = i / 60;
      if (Query.point(list, { x: (c.thing.x + v.x * k) * U, y: -(c.thing.y + v.y * k - CAT_R) * U }).length) return true;
    }
    return false;
  }
  private pounce(c: Cat): void {
    this.tapped = true;
    const t = c.thing;
    const perfect = c.landed <= PERFECT || this.buffered > 0;
    const top = perfect ? 15 : 10.5;
    const goal = this.nearest(t.x, t.y, 12);
    let vx = 5, vy = 7;
    if (goal) {
      const dx = goal.x - t.x, dy = goal.y - t.y;
      const time = clamp(Math.hypot(dx, dy) / (top * .85), .2, .75);
      vx = dx / time; vy = dy / time + GRAVITY * time / 2;
      const k = Math.min(1, top / Math.hypot(vx, vy));
      vx *= k; vy *= k;
    }
    this.push(t, vx, vy);
    Body.setPosition(t.body, { x: t.body.position.x, y: t.body.position.y - 2 });
    this.push(t, vx, vy);
    c.state = 'air'; c.power = perfect ? 1.9 : 1.2; c.touched = true; c.aimed = true; c.still = 0; c.landed = 0;
    this.events.push({ t: 'pounce', x: t.x, y: t.y, perfect });
  }
  /** Bring a waiting cat to the front. */
  swap(i: number): boolean {
    if (this.phase === 'won' || this.phase === 'lost' || i < 1 || i >= this.queue.length) return false;
    [this.queue[0], this.queue[i]] = [this.queue[i], this.queue[0]];
    this.events.push({ t: 'swap' });
    return true;
  }
  nearest(x: number, y: number, reach: number): Thing | null {
    let best: Thing | null = null;
    let d = reach;
    for (const t of this.things) if (t.kind === 'rat' && t.alive) { const q = Math.hypot(t.x - x, t.y - y); if (q < d) { d = q; best = t; } }
    return best;
  }
  /** Where a shot would fly, until it meets something. A point every second step. */
  path(dx: number, dy: number, steps = 54): { x: number; y: number }[] {
    const power = Math.hypot(dx, dy);
    if (power < .12) return [];
    const k = Round.speed(power) / power;
    const vx = dx * k / 60;
    let vy = dy * k / 60;
    let { x, y } = SLING;
    const out: { x: number; y: number }[] = [];
    const list = this.things.filter(t => t.alive && t.kind !== 'cat').map(t => t.body);
    for (let i = 0; i < steps * 2; i++) {
      vy -= GRAVITY / 14400 * 2; x += vx / 2; y += vy / 2;
      if (i % 4 !== 3) continue;
      const s = Math.hypot(vx, vy);
      if (Query.point(list, { x: (x + vx / s * CAT_R) * U, y: -(y + vy / s * CAT_R) * U }).length) { out.push({ x, y }); break; }
      out.push({ x, y });
    }
    return out;
  }

  // ── time ──
  get moving(): boolean { return this.phase !== 'aim' || this.wheels.length > 0 || this.calm < 30 || this.flames.length > 0 || this.waves.length > 0; }
  step(): void {
    this.time++;
    if (!this.moving) { for (const t of this.things) { t.px = t.x; t.py = t.y; t.pa = t.a; } return; }
    this.advance();
    this.mind();
  }
  private speedOf(t: Thing): { x: number; y: number } { const k = this.mid / V; return { x: t.body.velocity.x * k, y: -t.body.velocity.y * k }; }
  private push(t: Thing, vx: number, vy: number): void { Body.setVelocity(t.body, { x: vx * V, y: -vy * V }); }
  private place(t: Thing): void { t.x = t.body.position.x / U; t.y = -t.body.position.y / U; t.a = -t.body.angle; }
  private sync(): void { for (const t of this.things) { t.px = t.x; t.py = t.y; t.pa = t.a; this.place(t); } }
  private turn(w: Wheel, by: number): void {
    w.a += by;
    w.paddles.forEach((t, i) => {
      const a = w.a + i / w.paddles.length * Math.PI * 2;
      CARRY.setPosition(t.body, { x: (w.x + Math.cos(a) * w.r) * U, y: -(w.y + Math.sin(a) * w.r) * U }, true);
      CARRY.setAngle(t.body, -a, true);
    });
  }
  private advance(): void {
    for (const w of this.wheels) w.pa = w.a;
    for (let half = 0; half < 2; half++) {
      for (const w of this.wheels) this.turn(w, w.speed / 2);
      for (const c of this.cats) if (c.float > 0) c.thing.body.force.y -= c.thing.body.mass * this.engine.gravity.y * this.engine.gravity.scale;
      Engine.update(this.engine, HALF);
      if (this.after.length) { const jobs = this.after; this.after = []; for (const f of jobs) f(); }
      this.bury();
    }
    this.sync();
  }
  private bury(): void {
    for (const t of this.dead) {
      Composite.remove(this.engine.world, t.body);
      this.by.delete(t.body.id);
      for (const r of this.ropes) if (r.to === t && !r.cut) this.cut(r, false);
    }
    this.dead.length = 0;
  }
  private drop(t: Thing): void { if (t.alive) { t.alive = false; this.dead.push(t); } }

  /** Everything that is not plain physics. */
  private mind(): void {
    let quick = 0;
    for (const t of this.things) {
      if (!t.alive) continue;
      if (t.pause > 0) t.pause--;
      if (t.kind !== 'cat' && !t.body.isStatic) {
        // Swinging alone never holds up the next cat.
        if (!t.swinging) quick = Math.max(quick, t.body.speed / V, Math.abs(t.body.angularVelocity) * 30);
        if (t.y < -2.2 || Math.abs(t.x) > 40) {
          if (t.y > -14) this.events.push({ t: 'splash', x: t.x, y: t.y, chain: 0 });
          if (t.kind === 'rat') this.kill(t, true); else this.drop(t);
        }
      }
      if (t.fire > 0) this.burn(t);
      if (t.kind === 'icicle' && t.heat > 0 && --t.heat <= 0) this.loosen(t);
    }
    for (const f of this.flames) {
      if (--f.left < 0) continue;
      for (const t of this.things) if (t.alive && t.burnFor && !t.fire && this.gap(t, f.x, f.y) < .55) { t.heat += t.kind === 'hay' ? 4 : 1; if (t.heat > 30) this.ignite(t); }
    }
    for (let i = this.flames.length - 1; i >= 0; i--) if (this.flames[i].left < 0) this.flames.splice(i, 1);
    this.spread();
    this.swell();
    for (const r of this.ropes) if (!r.cut && !r.chain) this.tryCut(r);
    for (const c of this.cats) this.care(c);
    if (this.buffered > 0) this.buffered--;
    this.calm = quick < .7 && !this.flames.length && !this.waves.length && !this.things.some(t => t.alive && t.fire) ? this.calm + 1 : 0;
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (this.rats <= 0) {
      this.phase = 'won';
      const stars = this.used <= this.level.par ? 3 : this.used === this.level.par + 1 ? 2 : 1;
      this.events.push({ t: 'won', stars, used: this.used });
      return;
    }
    if (this.phase === 'fly' && this.cats.every(c => c.state === 'gone')) { this.phase = 'rest'; this.waited = 0; }
    if (this.phase === 'rest') {
      this.waited++;
      if (this.queue.length) {
        if (this.calm > 8 || this.waited > 110) { this.phase = 'aim'; this.events.push({ t: 'ready', breed: this.queue[0] }); }
      } else if (this.calm > 25 || this.waited > 480) { this.phase = 'lost'; this.events.push({ t: 'lost' }); }
    }
  }
  private care(c: Cat): void {
    if (c.state === 'gone') return;
    const t = c.thing;
    c.age++;
    if (c.float > 0) c.float--;
    const v = this.speedOf(t);
    const speed = Math.hypot(v.x, v.y);
    if (c.state === 'feet') {
      c.landed++;
      if (this.buffered && !this.tapped && c === this.cats[0]) this.pounce(c);
      // Paws brake: a landed cat stops where the player put it.
      else if (speed < 9) this.push(t, v.x * .93, v.y);
    }
    c.still = speed < .5 ? c.still + 1 : 0;
    const over = c.state === 'feet' && c.landed > (this.tapped ? 26 : FEET);
    if (over || c.still > 90 || c.age > 420 || t.y < -2 || t.x > this.right + 9 || t.x < -16) {
      c.state = 'gone';
      if (t.y < -2 && t.y > -14) this.events.push({ t: 'splash', x: t.x, y: t.y, chain: 0 });
      this.drop(t);
    }
  }
  private gap(t: Thing, x: number, y: number): number {
    if (t.round) return Math.hypot(t.x - x, t.y - y) - t.w / 2;
    const c = Math.cos(-t.a), s = Math.sin(-t.a);
    const dx = (x - t.x) * c - (y - t.y) * s, dy = (x - t.x) * s + (y - t.y) * c;
    return Math.hypot(Math.max(0, Math.abs(dx) - t.w / 2), Math.max(0, Math.abs(dy) - t.h / 2));
  }

  // ── chain reactions ──
  private link(t: 'bounce' | 'ring' | 'cut' | 'ignite' | 'smash' | 'crack' | 'boom', x: number, y: number): void {
    this.chain++;
    this.events.push({ t, x, y, chain: this.chain });
  }
  private cut(r: Rope, tell = true): void {
    if (r.cut) return;
    r.cut = true;
    Composite.remove(this.engine.world, r.link);
    if (!this.ropes.some(o => o.to === r.to && !o.cut)) r.to.swinging = false;
    if (tell) this.link('cut', r.ax, (r.ay + r.to.y) / 2);
  }
  private tryCut(r: Rope): void {
    const c = Math.cos(r.to.a), s = Math.sin(r.to.a);
    const bx = r.to.x + r.ox * c - r.oy * s, by = r.to.y + r.ox * s + r.oy * c;
    for (const cat of this.cats) {
      if (cat.state === 'gone') continue;
      const t = cat.thing;
      const dx = bx - r.ax, dy = by - r.ay;
      const k = clamp(((t.x - r.ax) * dx + (t.y - r.ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const near = Math.hypot(t.x - r.ax - dx * k, t.y - r.ay - dy * k);
      // Generous claws: a near miss still snips the rope.
      if (near < t.w / 2 + .22 && (k < .97 || Math.hypot(t.x - t.px, t.y - t.py) > .06)) { this.cut(r); return; }
    }
    for (const t of this.things) if (t.fire && this.gap(t, bx, by + .4) < .25) { this.cut(r); return; }
  }
  private ignite(t: Thing): void {
    if (t.fire || !t.alive || !t.burnFor) return;
    t.fire = t.burnFor;
    if (t.kind === 'hay' || t.kind === 'keg') this.link('ignite', t.x, t.y);
    else this.events.push({ t: 'ignite', x: t.x, y: t.y, chain: 0 });
  }
  private burn(t: Thing): void {
    if (--t.fire > 0) return;
    if (t.kind === 'rat') { t.hp = 0; this.kill(t, false); return; }
    if (t.kind === 'keg') { this.explode(t); return; }
    t.fire = 0;
    this.smash(t, true);
  }
  private spread(): void {
    if (this.time % 3) return;
    for (const a of this.things) {
      if (!a.fire || !a.alive || a.kind === 'rat') continue;
      for (const b of this.things) {
        if (b.fire || !b.alive || !b.burnFor || b === a) continue;
        const A = a.body.bounds, B = b.body.bounds;
        if (A.min.x > B.max.x + 9 || A.max.x < B.min.x - 9 || A.min.y > B.max.y + 14 || A.max.y < B.min.y - 5) continue;
        b.heat += b.kind === 'hay' || b.kind === 'keg' ? 9 : b.kind === 'rat' ? 5 : 2.2;
        if (b.heat > 60) this.ignite(b);
      }
      for (const b of this.things) if (b.alive && b.kind === 'icicle' && b.body.isStatic && Math.hypot(a.x - b.x, a.y - b.y) < 2) this.loosen(b);
    }
  }
  private explode(t: Thing): void {
    if (!t.alive) return;
    this.drop(t);
    this.link('boom', t.x, t.y);
    this.blast(t.x, t.y, 3.1, 13, 68, false);
  }
  /** Throw everything outwards. `harm` is what a thing at the middle suffers. */
  private blast(x: number, y: number, radius: number, kick: number, harm: number, gentle: boolean): void {
    for (const t of this.things) {
      if (!t.alive || t.kind === 'cat' && gentle) continue;
      const d = this.gap(t, x, y);
      if (d > radius) continue;
      const k = 1 - d / radius;
      if (t.kind === 'icicle' && t.body.isStatic) { this.loosen(t); continue; }
      if (STILL.includes(t.kind)) continue;
      const dx = t.x - x, dy = t.y - y + .35;
      const l = Math.hypot(dx, dy) || 1;
      const v = this.speedOf(t);
      const m = kick * (.35 + .65 * k) / Math.sqrt(STUFF[t.kind]!.weight * Math.max(.5, t.w * t.h));
      const s = clamp(m, 0, 15);
      this.push(t, v.x + dx / l * s, v.y + dy / l * s);
      Body.setAngularVelocity(t.body, t.body.angularVelocity + (this.rand() - .5) * .12 * k);
      if (t.kind === 'rat') { if (k > (gentle ? .3 : .2)) this.strike(t, gentle ? 11 : 24, true); }
      else if (t.kind === 'bell') this.ring(t);
      else if (t.kind !== 'cat') { this.strike(t, harm * k, true); if (!gentle && t.burnFor && t.kind !== 'wood' && t.kind !== 'ice' && t.alive) { t.heat += (t.kind === 'keg' ? 500 : 100) * k; if (t.heat > 40) this.ignite(t); } }
    }
  }
  private ring(t: Thing): void {
    if (t.pause) return;
    t.pause = 70;
    this.link('ring', t.x, t.y);
    this.waves.push({ x: t.x, y: t.y, r: .5, max: 7.5, hit: new Set() });
  }
  private loosen(t: Thing): void {
    if (!t.body.isStatic || t.pause) return;
    Body.setStatic(t.body, false);
    t.pause = 6;
    this.link('crack', t.x, t.y);
    // One falling icicle shakes the next: they go down the row like a run of notes.
    for (const o of this.things) if (o.alive && o.kind === 'icicle' && o.body.isStatic && Math.hypot(o.x - t.x, o.y - t.y) < 2.1) o.heat = 9;
  }
  private swell(): void {
    for (const w of this.waves) {
      w.r += .24;
      for (const t of this.things) {
        if (!t.alive || w.hit.has(t.id) || t.kind === 'cat' || t.kind === 'bell' || Math.hypot(t.x - w.x, t.y - w.y) > w.r) continue;
        w.hit.add(t.id);
        if (t.kind === 'glass') this.smash(t, false);
        else if (t.kind === 'icicle') this.loosen(t);
        else if (t.kind === 'rat') this.push(t, Math.sign(t.x - w.x || 1) * 2.6, 4.2);
        else if (!t.body.isStatic) {
          const v = this.speedOf(t);
          this.push(t, v.x + Math.sign(t.x - w.x || 1) * 1.1, v.y + 1.3);
          if (t.kind === 'ice') this.strike(t, 13, true);
        }
      }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) if (this.waves[i].r > this.waves[i].max) this.waves.splice(i, 1);
  }

  // ── blows ──
  private smash(t: Thing, burnt: boolean): void {
    if (!t.alive) return;
    this.drop(t);
    this.events.push({ t: 'break', kind: t.kind, x: t.x, y: t.y, w: t.w, h: t.h, a: t.a, burnt });
    if (t.kind === 'lantern') { this.link('smash', t.x, t.y); this.flames.push({ x: t.x, y: t.y, left: 75 }); }
  }
  /** Returns true when the blow removed the thing. */
  private strike(t: Thing, blow: number, wild = false): boolean {
    const s = STUFF[t.kind];
    if (!s || !t.alive || !this.live) return false;
    if (t.kind === 'rat') {
      if (blow < s.min || t.pause && t.rat !== 'plain') return false;
      if (t.rat === 'plain') { this.kill(t, false); return true; }
      if (t.rat === 'bucket' && blow < 8.5) return false;
      if (t.rat === 'king' && blow < 9.5) return false;
      t.hp -= wild && blow > 20 || blow > 19 ? 2 : 1;
      t.pause = 24;
      if (t.hp <= 0) { this.kill(t, false); return true; }
      if (t.rat === 'bucket') t.rat = 'plain';
      this.events.push({ t: 'clang', x: t.x, y: t.y, rat: t.hp === 1 && t.w < 1 ? 'bucket' : 'king' });
      return false;
    }
    if (blow < s.min) return false;
    t.hp -= blow - s.min + .5;
    if (t.hp > 0) return false;
    if (t.kind === 'keg') { if (!t.fire) { t.fire = 1; } return false; }
    this.smash(t, false);
    return true;
  }
  private kill(t: Thing, splash: boolean): void {
    if (!t.alive) return;
    this.drop(t);
    this.rats--; this.combo++;
    this.events.push({ t: 'rat', x: t.x, y: t.y, rat: t.w > 1 ? 'king' : t.rat ?? 'plain', left: this.rats, combo: this.combo, splash });
  }
  private touch(pair: Matter.Pair, first: boolean): void {
    if (!this.live) return;
    const a = this.by.get(pair.bodyA.id), b = this.by.get(pair.bodyB.id);
    if (!a || !b) return;
    if (!a.alive || !b.alive) { pair.isActive = false; return; }
    const cat = this.cats.find(c => c.thing === a || c.thing === b);
    const { x: nx, y: ny } = pair.collision.normal;
    const at = pair.collision.supports[0] ?? a.body.position;
    if (first) {
      const va = a.body.isStatic ? { x: 0, y: 0 } : a.body.velocity, vb = b.body.isStatic ? { x: 0, y: 0 } : b.body.velocity;
      const blow = Math.abs((va.x - vb.x) * nx + (va.y - vb.y) * ny) / V * this.mid;
      const px = at.x / U, py = -at.y / U;
      if (blow > 4.4) this.events.push({ t: 'hit', kind: cat ? (cat.thing === a ? b : a).kind : a.kind === 'ground' ? b.kind : a.kind, x: px, y: py, power: blow / 2, cat: !!cat });
      for (const [t, o] of [[a, b], [b, a]] as const) {
        if (o.kind === 'awning' && !t.body.isStatic) this.throwBack(t, o, pair);
        if (t.kind === 'bell' && blow > 4) this.after.push(() => this.ring(t));
        if (t.kind === 'icicle' && t.body.isStatic) { if (blow > 4) this.after.push(() => this.loosen(t)); continue; }
        if (STILL.includes(t.kind) || t.kind === 'cat') continue;
        if (t.kind === 'lantern' && t.swinging && o.kind !== 'cat') continue;
        const c = cat && cat.thing === o ? cat : null;
        if (c && t.kind === 'rat') {
          // Whatever a cat touches with any speed at all, a cat has caught.
          const v = Math.hypot(o.body.velocity.x - t.body.velocity.x, o.body.velocity.y - t.body.velocity.y) / V * this.mid;
          if (t.rat === 'plain' ? v > 1.6 : v > 5 && !t.pause) {
            if (this.strike(t, 18)) pair.isActive = false;
            else { const w = this.speedOf(o); this.after.push(() => { if (t.alive) this.push(t, clamp(w.x * .5, -6, 6), 4); }); }
          }
          continue;
        }
        const weight = o.body.isStatic ? 1 : Math.sqrt(STUFF[o.kind]!.weight * clamp(o.w * o.h, .5, 2.2));
        const force = blow * clamp(weight, .4, 3) * (c?.power ?? 1);
        if (this.strike(t, force)) {
          pair.isActive = false;
          if (c) { const v = c.thing.body.velocity; const k = c.power > 1.8 ? .86 : t.kind === 'glass' ? .82 : .6; const w = { x: v.x * k, y: v.y * k }; this.after.push(() => { if (c.thing.alive) Body.setVelocity(c.thing.body, w); }); }
        }
      }
    }
    if (cat && pair.isActive && cat.state === 'air') this.land(cat, cat.thing === a ? b : a, pair, at);
  }
  /** Awnings answer everything with a proper bounce, along their own slope. */
  private throwBack(t: Thing, awning: Thing, pair: Matter.Pair): void {
    const nx = -Math.sin(awning.a), ny = Math.cos(awning.a);
    const v = this.speedOf(t);
    const into = v.x * nx + v.y * ny;
    if (into > -1 || t.y < awning.y + (t.x - awning.x) * Math.tan(awning.a)) return;
    pair.isActive = false;
    const back = t.kind === 'cat' ? Math.max(11, -into * .95) : Math.max(5, -into * .8);
    const x = v.x - into * nx + back * nx, y = v.y - into * ny + back * ny;
    this.after.push(() => { if (t.alive) this.push(t, x, y); });
    this.link('bounce', t.x, t.y);
  }
  private land(c: Cat, on: Thing, pair: Matter.Pair, at: { x: number; y: number }): void {
    const t = c.thing;
    if (on.kind === 'cat' || on.kind === 'awning' || on.kind === 'rat') return;
    let ny = pair.collision.normal.y;
    if (ny * (t.body.position.y - at.y) < 0) ny = -ny;
    c.touched = true;
    if (c.slam) {
      c.slam = false;
      this.after.push(() => { this.blast(t.x, t.y - .4, 2.7, 7.5, 34, true); c.power = 1; });
      this.events.push({ t: 'hit', kind: 'stone', x: t.x, y: t.y - .4, power: 26, cat: true });
    }
    const v = this.speedOf(t);
    if (c.springs > 0) {
      c.springs--;
      let nx = pair.collision.normal.x;
      if (nx * (t.body.position.x - at.x) + ny * (t.body.position.y - at.y) < 0) nx = -nx;
      const into = v.x * nx - v.y * ny;
      if (into < -1) {
        const back = Math.max(9.5, -into * .95);
        const x = (v.x - into * nx + back * nx) * .96, y = v.y + into * ny - back * ny;
        this.after.push(() => { if (t.alive) this.push(t, x, y); });
        this.link('bounce', t.x, t.y);
        return;
      }
    }
    if (ny > -.45) return;
    // Cats land on their feet.
    if (v.y > 2.5) return;
    c.state = 'feet'; c.landed = 0; c.float = 0; c.power = 1;
    this.events.push({ t: 'land', x: t.x, y: t.y - t.h / 2 });
  }
}
