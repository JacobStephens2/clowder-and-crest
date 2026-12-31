/**
 * The whole climb as pure code: no picture, no clock, no Math.random.
 * One `step` is 1/60 second. Units: the cat is about 1 tall; the field is 12 wide.
 *
 * The cat runs by itself and turns at walls and at the edge of a ledge.
 * There is one control, the leap. Every press becomes a leap: from the ground,
 * from a wall, or once in the air. A press that comes a little early waits for
 * the landing; a press that comes a little late still counts from the edge.
 */
export const FIELD = 6;
export const STEPS = 60;
/** Half the cat's width and its height. */
export const BODY = .42;
export const TALL = 1;

export const RUN = 6.2;
const RISE = 42;
const FALL = 46;
const TERMINAL = 19;
const LEAP = 18;
const HOP = 13.4;
const KICK = 16.6;
const SLIDE = 2.2;
/** Late hands: this long after the edge, the wall or the ground is gone, a press still counts (steps). */
const PAUSE = 8;
const GRACE = 8;
const COYOTE = 10;
const WALL_COYOTE = 11;
/** Early hands: a press waits this long for something to leap from. */
export const BUFFER = 13;

export type Breed = 'wildcat' | 'russian_blue' | 'tuxedo' | 'maine_coon' | 'siamese' | 'bengal';
export interface Trait { name: string; gift: string; price: number; leap: number; slide: number; glide: number; hops: number; lives: number }
const plain = { leap: 1, slide: 1, glide: TERMINAL, hops: 1, lives: 0 };
export const CATS: Record<Breed, Trait> = {
  wildcat: { name: 'Bramble', gift: 'Good at everything', price: 0, ...plain },
  russian_blue: { name: 'Mist', gift: 'Clings to walls for longer', price: 15, ...plain, slide: .35 },
  siamese: { name: 'Feather', gift: 'Hold to float down', price: 40, ...plain, glide: 7 },
  maine_coon: { name: 'Barley', gift: 'Leaps a little higher', price: 75, ...plain, leap: 1.06 },
  tuxedo: { name: 'Lucky', gift: 'Survives one splash', price: 115, ...plain, lives: 1 },
  bengal: { name: 'Ember', gift: 'Leaps twice in the air', price: 160, ...plain, hops: 2 },
};
export const BREEDS = Object.keys(CATS) as Breed[];

export type Kind =
  | 'ledge' | 'awning' | 'line' | 'crumble' | 'ice' | 'iron' | 'pigeon' | 'arm' // things to stand on
  | 'block' | 'thorn' | 'smoke' | 'bell' | 'dog' | 'fish' | 'goal' | 'gear';
/**
 * x is always the middle. For things to stand on and blocks, y is the top; for smoke and thorns the bottom.
 * a, b, c mean: bell rope length, swing, phase · pigeon rise, drift · arm radius, turns per second, phase (x,y is the hub) · dog phase.
 */
export interface Item { kind: Kind; x: number; y: number; w: number; h: number; a: number; b: number; c: number }
export const item = (kind: Kind, x: number, y: number, w = 0, h = 0, a = 0, b = 0, c = 0): Item => ({ kind, x, y, w, h, a, b, c });
const STAND = new Set<Kind>(['ledge', 'awning', 'line', 'crumble', 'ice', 'iron', 'pigeon', 'arm', 'block']);
const SEAT = new Set<Kind>(['pigeon', 'arm']);

export interface Plan {
  items: Item[];
  /** Height of the great bell, or 0 when the climb never ends. */
  top: number;
  /** Speed of the flood, units a second. 0 = dry. */
  flow: number;
  /** Push of the gusts, units a second. */
  wind: number;
}
export type Happening = 'leap' | 'kick' | 'hop' | 'land' | 'grab' | 'bounce' | 'super' | 'ring' | 'fish' | 'bump' | 'crack' | 'fall' | 'board' | 'zap' | 'splash' | 'saved' | 'won' | 'turn' | 'puff' | 'flail';
export interface Event { type: Happening; x: number; y: number; id: number }

export interface Body {
  x: number; y: number; vx: number; vy: number;
  /** Which way it runs: 1 or -1. */
  dir: number;
  /** What it stands on, or -1. */
  on: number;
  /** The side it clings to: 1, -1, or 0. */
  wall: number;
  face: number;
  /** Counters, all in steps. */
  edge: number; turned: number; late: number; lateWall: number; lateSide: number; buffer: number;
  grip: number; hops: number; dazed: number; safe: number; air: number; cut: number; lives: number;
}

const PIGEON_WAIT = 14, PIGEON_SPEED = 5.4, PIGEON_HOVER = 90, PIGEON_AWAY = 100;
export const CRACK = 54, CRACK_AWAY = 140;
export const ZAP_EVERY = 210, ZAP_WARN = 75, ZAP_LAST = 14;
export const GUST = 300;
const ROW = 4;

export class Climb {
  t = 0;
  state: 'play' | 'won' | 'lost' = 'play';
  started = false;
  water = -9;
  best = 0;
  caught = 0;
  /** Per item: the step when it was set off, or 0. */
  mark = new Int32Array(64);
  events: Event[] = [];
  cat: Body;
  private rows: number[][] = [];

  constructor(readonly plan: Plan, readonly breed: Breed = 'wildcat', readonly trait: Trait = CATS[breed]) {
    this.cat = {
      x: -2, y: 0, vx: 0, vy: 0, dir: 1, on: 0, wall: 0, face: -1, edge: 0, turned: 0, late: 0, lateWall: 0, lateSide: 0,
      buffer: 0, grip: 0, hops: trait.hops, dazed: 0, safe: 0, air: 0, cut: 0, lives: trait.lives,
    };
    this.grow();
  }
  private grown = 0;
  /** Index items that were added to the plan since last time (the endless climb adds more as you go). */
  grow(): void {
    const { items } = this.plan;
    if (this.mark.length < items.length) { const m = new Int32Array(items.length * 2); m.set(this.mark); this.mark = m; }
    for (; this.grown < items.length; this.grown++) {
      const i = items[this.grown];
      let lo = i.y - 1.5, hi = i.y + 1.5;
      if (i.kind === 'block') lo = i.y - i.h - 1.2;
      else if (i.kind === 'smoke' || i.kind === 'thorn') { lo = i.y - 1; hi = i.y + i.h + 1; }
      else if (i.kind === 'pigeon') hi = i.y + i.a + 1.5;
      else if (i.kind === 'arm') { lo = i.y - i.a - 1; hi = i.y + i.a + 1; }
      else if (i.kind === 'bell') { lo = i.y - i.a - 2.5; hi = i.y; }
      else if (i.kind === 'goal') { lo = i.y - 3; hi = i.y + 3; }
      for (let r = Math.floor(lo / ROW); r <= Math.floor(hi / ROW); r++) (this.rows[Math.max(0, r)] ??= []).push(this.grown);
    }
  }
  private near(y: number): readonly number[] { return this.rows[Math.max(0, Math.floor(y / ROW))] ?? NONE; }

  /** A copy that can run ahead without touching the real thing. Bots use it to think. */
  clone(): Climb {
    const c = Object.create(Climb.prototype) as Climb;
    Object.assign(c, this);
    c.cat = { ...this.cat };
    c.mark = this.mark.slice();
    c.events = [];
    return c;
  }

  // ── where moving things are, always worked out from the time ──
  x(id: number): number {
    const i = this.plan.items[id];
    if (i.kind === 'pigeon') return i.x + i.b * this.flight(id);
    if (i.kind === 'arm') return i.x + Math.sin((this.t / STEPS * i.b + i.c) * Math.PI * 2) * i.a;
    if (i.kind === 'bell') return i.x + Math.sin(this.swing(id)) * i.a;
    if (i.kind === 'dog') { const span = i.w / 2 - .7; const p = ((this.t / STEPS * 2.4 + i.a) / (span * 2)) % 2; return i.x - span + (p < 1 ? p : 2 - p) * span * 2; }
    return i.x;
  }
  y(id: number): number {
    const i = this.plan.items[id];
    if (i.kind === 'pigeon') return i.y + i.a * this.flight(id);
    if (i.kind === 'arm') return i.y + Math.cos((this.t / STEPS * i.b + i.c) * Math.PI * 2) * i.a;
    if (i.kind === 'bell') return i.y - Math.cos(this.swing(id)) * i.a;
    return i.y;
  }
  swing(id: number): number {
    const i = this.plan.items[id];
    return i.b * Math.sin((this.t / 150 + i.c) * Math.PI * 2);
  }
  /** 0 at home, 1 at the top of the ride. */
  private flight(id: number): number {
    const m = this.mark[id];
    if (!m) return 0;
    const up = this.plan.items[id].a / PIGEON_SPEED * STEPS;
    const age = this.t - m - PIGEON_WAIT;
    if (age < 0) return 0;
    if (age < up + PIGEON_HOVER) { const f = Math.min(1, age / up); return f * f * (3 - 2 * f); }
    return 0;
  }
  /** Does it hold a cat right now? */
  firm(id: number): boolean {
    const i = this.plan.items[id];
    const age = this.t - this.mark[id];
    if (i.kind === 'crumble') return !this.mark[id] || age < CRACK;
    if (i.kind === 'pigeon') return !this.mark[id] || age < PIGEON_WAIT + i.a / PIGEON_SPEED * STEPS + PIGEON_HOVER;
    return true;
  }
  /** Lightning: 0 = quiet, up to 1 while it gathers, 2 = striking. */
  charge(id: number): number {
    const p = (this.t + Math.floor(this.plan.items[id].a * ZAP_EVERY)) % ZAP_EVERY;
    if (p >= ZAP_EVERY - ZAP_LAST) return 2;
    return Math.max(0, (p - (ZAP_EVERY - ZAP_LAST - ZAP_WARN)) / ZAP_WARN);
  }
  /** Sideways push of the air right now. */
  gust(): number {
    if (!this.plan.wind) return 0;
    const p = this.t / GUST;
    const f = p % 1;
    const s = f < .5 ? 0 : Math.sin((f - .5) * 2 * Math.PI);
    return this.plan.wind * s * (Math.floor(p) % 2 ? -1 : 1);
  }

  private tell(type: Happening, id = -1, x = this.cat.x, y = this.cat.y): void { this.events.push({ type, x, y, id }); }

  // ── the one control ──
  step(press: boolean, hold: boolean): void {
    this.t++;
    const c = this.cat;
    if (this.state !== 'play') {
      // The bell has rung: come down on the sill and sit.
      if (this.state === 'won' && c.on < 0) { c.wall = 0; c.dazed = 0; this.fly(false); }
      return;
    }
    if (press) { c.buffer = BUFFER; this.started = true; }
    else if (c.buffer > 0 && !c.dazed && --c.buffer === 0) this.tell('flail');
    if (c.dazed > 0) c.dazed--;
    if (c.safe > 0) c.safe--;
    if (c.turned > 0) c.turned--;
    if (c.late > 0) c.late--;
    if (c.lateWall > 0) c.lateWall--;
    if (c.buffer > 0 && !c.dazed) this.leap();
    if (c.on >= 0) this.run(); else if (c.wall) this.cling(); else this.fly(hold);
    this.touch();
    if (c.y > this.best) this.best = c.y;
    this.flood();
  }

  private leap(): void {
    const c = this.cat;
    const power = LEAP * this.trait.leap;
    if (c.on >= 0) {
      // Just turned round? The press was meant for the edge that is now behind.
      if (c.turned > 0) c.dir = -c.dir;
      const line = this.plan.items[c.on].kind === 'line';
      this.off(power * (line ? 1.16 : 1), 'leap', line ? c.on : -1);
    } else if (c.wall || c.lateWall > 0) {
      c.dir = -(c.wall || c.lateSide);
      this.off(KICK * this.trait.leap, 'kick');
    } else if (c.late > 0) this.off(power, 'leap');
    else if (c.hops > 0 && !this.soon()) { c.hops--; this.off(HOP * this.trait.leap, 'hop'); }
  }
  private off(power: number, type: Happening, id = -1): void {
    const c = this.cat;
    c.vy = power; c.vx = c.dir * RUN; c.on = -1; c.wall = 0; c.buffer = c.late = c.lateWall = c.edge = c.turned = 0;
    c.cut = 1; c.air = 0;
    this.tell(type, id);
  }
  /** Will the cat touch something to leap from before the waiting press runs out? */
  private soon(): boolean {
    const c = this.cat;
    let { x, y, vy } = c;
    const vx = c.dir * RUN / STEPS;
    for (let n = 1; n < c.buffer; n++) {
      vy = Math.max(vy - (vy > 0 ? RISE : FALL) / STEPS, -TERMINAL);
      const was = y;
      y += vy / STEPS; x += vx;
      if (Math.abs(x) >= FIELD - BODY) return true;
      if (this.side(x, y, c.dir) !== null) return true;
      if (vy < 0 && this.floor(x, was, y) >= 0) return true;
    }
    return false;
  }

  /** The thing whose top is crossed on the way down from `y0` to `y1`. */
  private floor(x: number, y0: number, y1: number): number {
    let found = -1, top = -Infinity;
    for (const id of this.near(y1)) {
      const i = this.plan.items[id];
      if (!STAND.has(i.kind) || !this.firm(id)) continue;
      const y = this.y(id);
      const slack = SEAT.has(i.kind) ? .28 : .02;
      if (y0 < y - slack || y1 > y || y <= top) continue;
      if (Math.abs(x - this.x(id)) > i.w / 2 + BODY * .8) continue;
      found = id; top = y;
    }
    return found;
  }
  /** A block's flank against the cat, going `dir`: where the cat must stop. */
  private side(x: number, y: number, dir: number): { id: number; x: number } | null {
    for (const id of this.near(y + .5)) {
      const i = this.plan.items[id];
      if (i.kind !== 'block') continue;
      if (y > i.y - .06 || y + TALL * .8 < i.y - i.h) continue;
      const reach = i.w / 2 + BODY;
      const d = (x - i.x) * dir;
      if (d > -reach && d < -reach + .5) return { id, x: i.x - dir * reach };
    }
    return null;
  }

  private run(): void {
    const c = this.cat;
    const id = c.on;
    const i = this.plan.items[id];
    c.air = 0; c.hops = this.trait.hops; c.vy = 0;
    if (!this.firm(id)) { c.on = -1; c.late = COYOTE; c.vx = c.dir * RUN * .5; this.tell('fall', id); return; }
    c.y = this.y(id);
    if (i.kind === 'iron' && this.charge(id) === 2) { this.tell('zap', id); this.bump(-c.dir); return; }
    if (c.dazed) { c.vx = 0; return; }
    if (SEAT.has(i.kind)) {
      // Riding: sit still and look towards the open side.
      c.x = this.x(id); c.vx = 0;
      if (Math.abs(c.x) > .5) c.dir = c.x > 0 ? -1 : 1;
      return;
    }
    if (c.edge > 0) { c.vx = 0; if (--c.edge === 0) { c.dir = -c.dir; c.turned = GRACE; this.tell('turn'); } return; }
    c.vx = c.dir * RUN * (i.kind === 'ice' ? 1.2 : 1);
    c.x += c.vx / STEPS;
    const hit = this.side(c.x, c.y, c.dir);
    if (hit || c.x * c.dir > FIELD - BODY) {
      c.x = hit ? hit.x : c.dir * (FIELD - BODY);
      c.dir = -c.dir; c.turned = GRACE;
      return;
    }
    const end = i.w / 2 - .12;
    if ((c.x - i.x) * c.dir > end) {
      if (i.kind === 'ice') { if ((c.x - i.x) * c.dir > i.w / 2 + BODY * .5) { c.on = -1; c.late = COYOTE; } }
      else { c.x = i.x + c.dir * end; c.edge = PAUSE; }
    }
  }

  private cling(): void {
    const c = this.cat;
    c.hops = this.trait.hops;
    if (c.vy > 0) c.vy -= RISE / STEPS;
    else if (c.grip > 0) { c.grip--; c.vy = 0; }
    else c.vy = Math.max(c.vy - 30 / STEPS, -SLIDE * this.trait.slide);
    const was = c.y;
    c.y += c.vy / STEPS;
    const block = c.face >= 0 ? this.plan.items[c.face] : null;
    if (block) {
      if (c.y > block.y - .3) { // over the top: a last pull and up
        c.wall = 0; c.vy = Math.max(c.vy, 5.5); c.vx = c.dir * RUN; c.cut = 0; return;
      }
      if (c.y + TALL * .7 < block.y - block.h) { this.slip(); return; }
    }
    if (c.vy <= 0) {
      const f = this.floor(c.x, was + .01, c.y);
      if (f >= 0) { c.dir = -c.wall; this.land(f); }
    }
  }
  private slip(): void {
    const c = this.cat;
    c.lateWall = WALL_COYOTE; c.lateSide = c.wall; c.dir = -c.wall; c.wall = 0; c.vx = 0; c.cut = 0;
  }

  private fly(hold: boolean): void {
    const c = this.cat;
    c.air++;
    // A short press makes a short leap, but never shorter than a real one.
    if (c.cut && !hold && c.air > 5 && c.vy > 0) { c.vy *= .45; c.cut = 0; }
    if (c.vy <= 0) c.cut = 0;
    c.vy -= (c.vy > 0 ? RISE : FALL) / STEPS;
    c.vy = Math.max(c.vy, hold && this.trait.glide < TERMINAL ? -this.trait.glide : -TERMINAL);
    let speed = this.state === 'won' ? 0 : c.dazed ? 3 : RUN;
    for (const id of this.near(c.y)) {
      const i = this.plan.items[id];
      if (i.kind !== 'smoke' || Math.abs(c.x - i.x) > i.w / 2 || c.y < i.y - .5 || c.y > i.y + i.h) continue;
      if (!this.mark[id] || this.t - this.mark[id] > 40) this.tell('puff', id);
      this.mark[id] = this.t;
      c.vy = Math.min(8.5, c.vy + 75 / STEPS); c.hops = this.trait.hops; c.cut = 0;
      speed *= .42;
    }
    const want = c.dir * speed;
    c.vx += (want - c.vx) * (c.lateWall > 0 ? .08 : .35);
    const was = c.y;
    c.x += (c.vx + this.gust()) / STEPS;
    c.y += c.vy / STEPS;
    // ── flanks ──
    const wide = FIELD - BODY;
    const going = c.dir;
    const hit = this.side(c.x, c.y, going);
    if (hit || c.x * going > wide) {
      const block = hit ? this.plan.items[hit.id] : null;
      c.x = hit ? hit.x : going * wide;
      if (c.dazed) { c.dir = -c.dir; c.vx = 0; }
      else if (block && c.y > block.y - .75) c.vy = Math.max(c.vy, 8); // nearly over: help it up
      else { c.wall = going; c.face = hit ? hit.id : -1; c.grip = 11; c.cut = 0; if (c.vy < 0) c.vy = Math.max(c.vy * .25, -SLIDE); c.vx = 0; this.tell('grab'); return; }
    } else if (c.x * -going > wide) c.x = -going * wide;
    // ── a head under a block slides to the nearer side ──
    if (c.vy > 0) for (const id of this.near(c.y + TALL)) {
      const i = this.plan.items[id];
      if (i.kind !== 'block') continue;
      const under = i.y - i.h;
      if (c.y + TALL < under || c.y > under || Math.abs(c.x - i.x) > i.w / 2 + BODY - .02) continue;
      const out = Math.sign(c.x - i.x) || c.dir;
      if (Math.abs(c.x - i.x) > i.w / 2 - .35) c.x = i.x + out * (i.w / 2 + BODY);
      else { c.vy = 0; c.y = under - TALL; }
    }
    // ── tops ──
    if (c.vy <= 0) {
      const f = this.floor(c.x, was, c.y);
      if (f >= 0) this.land(f);
    }
    if (c.on < 0 && c.vy < 3) for (const id of this.near(c.y)) {
      // Paws a finger short of the ledge: pull it up.
      const i = this.plan.items[id];
      if (!STAND.has(i.kind) || i.kind === 'awning' || SEAT.has(i.kind) || !this.firm(id)) continue;
      const gap = i.y - c.y;
      if (gap > 0 && gap < .42 && Math.abs(c.x - i.x) < i.w / 2 + BODY * .5) { this.land(id); break; }
    }
  }

  private land(id: number): void {
    const c = this.cat;
    const i = this.plan.items[id];
    c.y = this.y(id);
    c.wall = 0;
    if (i.kind === 'awning') {
      // A press just before the cloth makes it a great bounce.
      const great = c.buffer > 0;
      c.vy = great ? 25.5 : 21.5; c.buffer = 0; c.hops = this.trait.hops; c.cut = 0; c.air = 0; c.on = -1;
      this.mark[id] = this.t;
      this.tell(great ? 'super' : 'bounce', id);
      return;
    }
    c.on = id; c.vy = 0; c.edge = 0; c.turned = 0; c.air = 0; c.hops = this.trait.hops;
    if (!SEAT.has(i.kind)) c.x = Math.max(i.x - i.w / 2 + .12, Math.min(i.x + i.w / 2 - .12, c.x));
    if (i.kind === 'crumble' && !this.mark[id]) { this.mark[id] = this.t; this.tell('crack', id); }
    if (i.kind === 'pigeon' && !this.mark[id]) { this.mark[id] = this.t; this.tell('board', id); }
    this.tell('land', id);
  }

  private bump(dir: number): void {
    const c = this.cat;
    if (c.safe) return;
    c.vy = 11; c.dir = dir; c.vx = dir * 3; c.on = -1; c.wall = 0; c.dazed = 26; c.safe = 80; c.cut = 0; c.late = c.lateWall = c.edge = c.turned = 0;
    this.tell('bump');
  }

  /** Fish, bells, thorns, dogs, and things that mend themselves. */
  private touch(): void {
    const c = this.cat;
    const cy = c.y + .5;
    const { items } = this.plan;
    for (const id of this.near(c.y)) {
      const i = items[id];
      switch (i.kind) {
        case 'fish':
          if (!this.mark[id] && Math.hypot(c.x - i.x, cy - i.y) < 1.15) { this.mark[id] = this.t; this.caught++; this.tell('fish', id, i.x, i.y); }
          break;
        case 'bell':
          if (this.t - this.mark[id] > 24 && !c.dazed && Math.hypot(c.x - this.x(id), cy - this.y(id)) < 1.35) {
            this.mark[id] = this.t;
            c.vy = 20; c.on = -1; c.wall = 0; c.hops = this.trait.hops; c.cut = 0; c.air = 0; c.vx = c.dir * RUN;
            this.tell('ring', id);
          }
          break;
        case 'thorn':
          if (Math.abs(c.x - i.x) < i.w / 2 + BODY * .55 && c.y < i.y + i.h - .1 && c.y + TALL * .8 > i.y) this.bump(c.x > i.x ? 1 : -1);
          break;
        case 'dog':
          if (Math.abs(c.x - this.x(id)) < .85 && c.y < i.y + .75 && c.y > i.y - .6) this.bump(c.x > this.x(id) ? 1 : -1);
          break;
        case 'goal':
          if (Math.hypot(c.x - i.x, cy - i.y) < 2) { this.state = 'won'; this.tell('won', id, i.x, i.y); }
          break;
        case 'crumble': if (this.mark[id] && this.t - this.mark[id] > CRACK + CRACK_AWAY) this.mark[id] = 0; break;
        case 'pigeon': if (this.mark[id] && this.t - this.mark[id] > PIGEON_WAIT + i.a / PIGEON_SPEED * STEPS + PIGEON_HOVER + PIGEON_AWAY) this.mark[id] = 0; break;
        default:
      }
    }
  }

  private flood(): void {
    const { flow } = this.plan;
    if (!flow || !this.started) return;
    const c = this.cat;
    // Never far behind, never unfair: it hurries only when it is out of sight.
    const gap = c.y - this.water;
    this.water += flow * (gap > 15 ? 1 + (gap - 15) * .16 : 1) / STEPS;
    if (c.y + .35 > this.water) return;
    if (c.lives > 0) {
      c.lives--; c.vy = 27; c.on = -1; c.wall = 0; c.hops = this.trait.hops; c.cut = 0; c.safe = 60;
      this.water -= 3;
      this.tell('saved');
      return;
    }
    this.state = 'lost';
    this.tell('splash');
  }
}
const NONE: readonly number[] = [];
