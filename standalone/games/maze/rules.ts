import { buildTown, back, DX, DY, HOUSE, ROOF, SEWER, STREET, type Dir, type Spec, type Town } from './town';

/** The whole game as plain numbers. One `step` is 1/60 second. Lengths are in paving squares. */
export type Breed = 'wildcat' | 'russian_blue' | 'tuxedo' | 'maine_coon' | 'siamese' | 'bengal';
export type DogKind = 'hound' | 'bulldog' | 'collie';
export type DogState = 'sleep' | 'hunt' | 'lure' | 'lost' | 'wind' | 'charge' | 'dizzy' | 'wrap' | 'flee' | 'howl' | 'away';
export type RatKind = 'rat' | 'thief' | 'king';
export interface Press { turn?: Dir | null; held?: boolean; act?: boolean }
export interface Mover { tile: number; dir: Dir; t: number }
export interface Cat extends Mover {
  moving: boolean; want: Dir | null; wantAge: number; held: boolean; warp: number; leap: number; rest: number;
  /** Where the picture still is, away from where the rules are: it glides in after a cut corner. */
  slipX: number; slipY: number; hidden: boolean;
}
export interface Dog extends Mover {
  id: number; kind: DogKind; state: DogState; timer: number; pause: number; home: number;
  /** The squares it means to take next. Drawn on the ground, so nobody is caught by a surprise. */
  plan: number[]; goal: number; seen: number; close: boolean; quiet: number; fromX: number; fromY: number; awake: number;
}
export interface Rat extends Mover {
  id: number; kind: RatKind; gone: boolean; scared: number; breath: number; pause: number; warp: number; holeRest: number; bites: number; loot: number;
  fly: number; fromX: number; fromY: number;
}
export type Happening = { type: 'fish' | 'rat' | 'king' | 'near' | 'lamp' | 'relight' | 'sheet' | 'wrap' | 'honk' | 'bell' | 'gate' | 'clang' | 'bonk' | 'wind' | 'charge' | 'bop' | 'bowl' | 'hiss' | 'calm' | 'saved' | 'caught' | 'won' | 'turn' | 'leap' | 'warp' | 'roof' | 'land' | 'squeak' | 'stolen' | 'wake' | 'full' | 'lost' | 'back' | 'eyes' | 'pop'; x: number; y: number; n: number };

const S = 1 / 60;
export const CAT_SPEED = 4.5;
const EARLY = .45, LATE = .42;
export const LIT = 2.7;
export const WIND = 45;
const secs = (s: number) => Math.round(s * 60);
export const FANG = new Set<DogState>(['hunt', 'lure', 'lost', 'wind', 'charge']);
export const SILLY = new Set<DogState>(['dizzy', 'wrap', 'flee', 'howl']);

export class Round {
  readonly town: Town;
  readonly spec: Spec;
  readonly breed: Breed;
  time = 0;
  over: '' | 'won' | 'caught' = '';
  by = -1;
  cat: Cat;
  dogs: Dog[] = [];
  rats: Rat[] = [];
  fish: { tile: number; taken: boolean }[];
  lamps: { tile: number; out: number }[];
  washing: { tile: number; state: 'up' | 'down' | 'gone'; timer: number }[];
  geese: { tile: number; gone: number }[];
  gates: { tile: number; shut: number }[];
  bells: { tile: number; rest: number }[];
  scent: Int32Array;
  purr: number;
  hiss = 0;
  chain = 0;
  chainRest = 0;
  bestChain = 0;
  fishGot = 0;
  bops = 0;
  hisses = 0;
  saves = 0;
  nears = 0;
  /** Rats still inside the walls: a new one slips out for each that is caught. */
  waiting = 0;
  events: Happening[] = [];
  /** Dogs lose a little speed for somebody who keeps getting caught here. */
  ease: number;
  private seed: number;
  private catWay: Int16Array;
  private lastStreet: number;

  constructor(spec: Spec, breed: Breed, tall = false, ease = 0, town?: Town) {
    this.spec = spec; this.breed = breed; this.ease = ease;
    const t = this.town = town ?? buildTown(spec, tall);
    this.seed = spec.seed * 31 + 7;
    this.cat = { tile: t.start, dir: t.startDir, t: 0, moving: true, want: null, wantAge: 0, held: false, warp: 0, leap: 0, rest: 0, slipX: 0, slipY: 0, hidden: false };
    const kinds: DogKind[] = [...Array(spec.hounds).fill('hound'), ...Array(spec.bulldogs).fill('bulldog'), ...Array(spec.collies).fill('collie')];
    kinds.forEach((kind, i) => this.dogs.push({
      id: i, kind, tile: t.kennels[i], home: t.kennels[i], dir: 0, t: 0, state: 'sleep', timer: 0, awake: secs(1 + i * 2.6), pause: 0, plan: [], goal: t.start, seen: 0, close: false, quiet: 0, fromX: 0, fromY: 0,
    }));
    t.rats.forEach((tile, i) => this.rats.push(this.newRat(i, i < spec.king ? 'king' : i < spec.king + spec.thieves ? 'thief' : 'rat', tile)));
    this.waiting = spec.rats + spec.thieves + spec.king - this.rats.length;
    this.fish = t.fish.map(tile => ({ tile, taken: false }));
    this.lamps = t.lamps.map(tile => ({ tile, out: 0 }));
    this.washing = t.washing.map(tile => ({ tile, state: 'up', timer: 0 }));
    this.geese = t.geese.map(tile => ({ tile, gone: 0 }));
    this.gates = t.gates.map(tile => ({ tile, shut: 0 }));
    this.bells = t.bells.map(tile => ({ tile, rest: 0 }));
    this.scent = new Int32Array(t.cell.length).fill(-99999);
    this.purr = breed === 'tuxedo' ? .85 : .5;
    this.lastStreet = t.start;
    this.catWay = this.ways(t.start);
  }
  private newRat(id: number, kind: RatKind, tile: number): Rat {
    return { id, kind, tile, dir: Math.floor(this.rnd() * 4) as Dir, t: 0, gone: false, scared: 0, breath: secs(4), pause: secs(.4), warp: 0, holeRest: 0, bites: kind === 'king' ? 3 : 1, loot: 0, fly: 0, fromX: 0, fromY: 0 };
  }
  private rnd(): number { this.seed = (Math.imul(this.seed, 1103515245) + 12345) >>> 0; return (this.seed >>> 8) / 16777216; }

  // ── the map ──
  x(i: number): number { return i % this.town.w; }
  y(i: number): number { return Math.floor(i / this.town.w); }
  next(i: number, d: Dir): number {
    const x = this.x(i) + DX[d], y = this.y(i) + DY[d];
    return x < 0 || y < 0 || x >= this.town.w || y >= this.town.h ? -1 : y * this.town.w + x;
  }
  type(i: number): number { return i < 0 ? HOUSE : this.town.cell[i]; }
  shut(i: number): boolean { return this.gates.some(g => g.tile === i && g.shut > 0); }
  px(m: Mover): number { return this.x(m.tile) + DX[m.dir] * m.t; }
  py(m: Mover): number { return this.y(m.tile) + DY[m.dir] * m.t; }
  /** A cat slips between the bars of a shut gate; only dogs are too big. */
  private catOpen(i: number): boolean { return this.type(i) !== HOUSE; }
  private dogOpen(i: number): boolean { return this.type(i) === STREET && !this.shut(i); }
  /** Steps on foot from one square to every other, for dogs. -1 where there is no way. */
  ways(from: number, rats = false): Int16Array {
    const far = new Int16Array(this.town.cell.length).fill(-1);
    if (from < 0) return far;
    far[from] = 0;
    const q = [from];
    for (let k = 0; k < q.length; k++) for (let d = 0; d < 4; d++) {
      const n = this.next(q[k], d as Dir);
      if (n < 0 || far[n] >= 0 || !(rats ? this.type(n) === STREET : this.dogOpen(n))) continue;
      far[n] = far[q[k]] + 1; q.push(n);
    }
    return far;
  }
  lit(x: number, y: number): boolean {
    return !this.lamps.length || this.lamps.some(l => l.out <= 0 && Math.hypot(this.x(l.tile) - x, this.y(l.tile) - y) < LIT);
  }
  get ratsLeft(): number { return this.waiting + this.rats.filter(r => !r.gone).length; }
  private tell(type: Happening['type'], x: number, y: number, n = 0): void { this.events.push({ type, x, y, n }); }
  private please(amount: number): void {
    this.chain++; this.chainRest = secs(4); this.bestChain = Math.max(this.bestChain, this.chain);
    this.fill(amount * (1 + Math.min(10, this.chain - 1) * .08));
  }
  private fill(amount: number): void {
    if (this.hiss > 0 || this.purr >= 1) return;
    this.purr = Math.min(1, this.purr + amount);
    if (this.purr >= 1) this.tell('full', this.px(this.cat), this.py(this.cat));
  }

  // ── one sixtieth of a second ──
  step(press: Press = {}): void {
    this.events.length = 0;
    if (this.over) return;
    this.time++;
    const c = this.cat;
    if (press.held !== undefined) c.held = press.held;
    if (press.turn !== undefined && press.turn !== null) { c.want = press.turn; c.wantAge = 0; }
    if (press.act && this.purr >= 1 && !this.hiss) this.doHiss(false);
    this.timers();
    this.moveCat();
    for (const d of this.dogs) this.moveDog(d);
    for (const r of this.rats) if (!r.gone) this.moveRat(r);
    this.touch();
  }

  private timers(): void {
    if (this.hiss > 0 && --this.hiss === 0) this.tell('calm', 0, 0);
    if (this.chainRest > 0 && --this.chainRest === 0) this.chain = 0;
    for (const l of this.lamps) if (l.out > 0 && --l.out === 0) this.tell('relight', this.x(l.tile), this.y(l.tile), this.lamps.indexOf(l));
    for (const w of this.washing) if (w.timer > 0 && --w.timer === 0) {
      if (w.state === 'down') { w.state = 'gone'; w.timer = secs(5); } else w.state = 'up';
    }
    for (const g of this.geese) if (g.gone > 0) g.gone--;
    for (const b of this.bells) if (b.rest > 0) b.rest--;
    for (const g of this.gates) if (g.shut > 0) g.shut--;
  }

  private doHiss(saved: boolean): void {
    this.purr = 0; this.hisses++;
    this.hiss = secs(this.breed === 'maine_coon' ? 6.5 : 4.5);
    for (const d of this.dogs) if (FANG.has(d.state) || d.state === 'howl') {
      d.state = 'flee'; d.timer = this.hiss; d.pause = 14; d.close = false; d.plan = [];
    }
    const x = this.px(this.cat), y = this.py(this.cat);
    if (saved) { this.saves++; this.tell('saved', x, y); }
    this.tell('hiss', x, y);
  }

  // ── the cat: always running, turning where you asked ──
  private turnTo(tile: number, d: Dir, t: number): void {
    const c = this.cat;
    const x = this.px(c), y = this.py(c);
    if (tile !== c.tile) this.arrive(tile);
    if (c.warp) return;
    c.tile = tile; c.dir = d; c.t = t; c.moving = true; c.want = null; c.leap = 0;
    c.slipX += x - this.px(c); c.slipY += y - this.py(c);
    this.tell('turn', x, y);
  }
  private tryTurn(): void {
    const c = this.cat;
    const w = c.want;
    if (w === null) return;
    const ahead = this.next(c.tile, c.dir);
    if (c.t === 0) { if (w === c.dir && c.moving) { c.want = null; return; } if (this.catOpen(this.next(c.tile, w))) this.turnTo(c.tile, w, 0); return; }
    if (w === c.dir) { c.want = null; return; }
    if (w === back(c.dir)) {
      if (this.type(ahead) === SEWER && c.t > .5) return;
      const t = 1 - c.t;
      const from = c.tile;
      c.tile = ahead; c.dir = w; c.t = t; c.want = null; c.leap = 0; c.moving = true;
      if (!this.catOpen(from)) { c.tile = from; c.dir = back(w); c.t = 1 - t; c.moving = true; }
      this.tell('turn', this.px(c), this.py(c));
      return;
    }
    if (this.type(ahead) === SEWER || this.type(ahead) === ROOF && this.type(c.tile) === ROOF) return;
    if (1 - c.t <= EARLY && this.catOpen(this.next(ahead, w)) && this.type(ahead) === STREET) this.turnTo(ahead, w, 0);
    else if (c.t <= LATE && this.type(c.tile) === STREET && this.catOpen(this.next(c.tile, w))) this.turnTo(c.tile, w, c.t * .5);
  }
  private moveCat(): void {
    const c = this.cat;
    c.slipX *= .74; c.slipY *= .74;
    if (c.warp > 0) {
      if (--c.warp === 0) {
        const out = this.partner(c.tile);
        c.tile = out; c.dir = this.mouthDir(out); c.t = 0; c.moving = true; c.slipX = c.slipY = 0;
        this.tell('warp', this.x(out), this.y(out), 1);
      }
      return;
    }
    if (c.want !== null) {
      this.tryTurn();
      if (c.warp) return;
      // A wish is kept while the finger or key is down, and a good second after.
      if (c.want !== null && ++c.wantAge > (c.held ? 132 : 72)) c.want = null;
    }
    if (c.leap > 0) c.leap--; else if (c.rest > 0) c.rest--;
    if (!c.moving) { this.hide(); return; }
    // Seeing a rat right ahead, the cat springs by itself.
    if (!c.leap && !c.rest) {
      const reach = this.breed === 'wildcat' ? 2.5 : 1.9;
      const x = this.px(c), y = this.py(c);
      const prey = this.rats.find(r => {
        if (r.gone || r.warp || r.fly) return false;
        const ax = this.px(r) - x, ay = this.py(r) - y;
        const along = ax * DX[c.dir] + ay * DY[c.dir];
        return along > .7 && along < reach && Math.abs(ax * DY[c.dir]) + Math.abs(ay * DX[c.dir]) < .3 && this.clear(c.tile, r.tile);
      });
      if (prey) { c.leap = 14; c.rest = 45; this.tell('leap', x, y); }
    }
    const pace = CAT_SPEED * (this.breed === 'bengal' ? 1.07 : 1) * (this.hiss ? 1.14 : 1) * (c.leap ? 1.9 : 1);
    if (c.t === 0 && !this.catOpen(this.next(c.tile, c.dir))) { this.bend(); if (!c.moving) { this.hide(); return; } }
    c.t += pace * S;
    while (c.t >= 1 && c.moving) {
      const n = this.next(c.tile, c.dir);
      const over = c.t - 1;
      this.arrive(n);
      if (c.warp) return;
      c.tile = n; c.t = 0;
      if (c.want !== null) this.tryTurn();
      if (c.t === 0 && !this.catOpen(this.next(c.tile, c.dir))) this.bend();
      if (c.moving) c.t += Math.min(over, .3);
    }
    this.hide();
  }
  /** At a wall: follow the street round where there is only one way on, else stop and wait. */
  private bend(): void {
    const c = this.cat;
    const ways = ([0, 1, 2, 3] as Dir[]).filter(d => d !== back(c.dir) && this.type(this.next(c.tile, d)) === STREET);
    if (ways.length === 1 && this.type(c.tile) === STREET) { c.dir = ways[0]; return; }
    c.moving = false; c.t = 0;
  }
  private hide(): void { const c = this.cat; c.hidden = this.lamps.length > 0 && !this.lit(this.px(c), this.py(c)); }
  partner(mouth: number): number { const k = this.town.mouths.indexOf(mouth); return this.town.mouths[k ^ 1]; }
  mouthDir(mouth: number): Dir { return ([0, 1, 2, 3] as Dir[]).find(d => this.type(this.next(mouth, d)) === STREET) ?? 0; }

  /** Everything that happens because the cat sets foot on a square. */
  private arrive(tile: number): void {
    const c = this.cat;
    const X = this.x(tile), Y = this.y(tile);
    const from = c.tile;
    const kind = this.type(tile);
    const was = this.type(from);
    for (const g of this.gates) if (g.tile === from && !g.shut) {
      g.shut = secs(4.5);
      this.tell('gate', this.x(from), this.y(from));
      for (const d of this.dogs) if (d.state !== 'away' && d.t > 0 && this.next(d.tile, d.dir) === from) { d.tile = from; d.dir = back(d.dir); d.t = 1 - d.t; d.pause = 20; this.tell('clang', this.x(from), this.y(from)); }
    }
    if (kind === ROOF && was !== ROOF) this.tell('roof', X, Y);
    if (kind !== ROOF && was === ROOF) this.tell('land', X, Y);
    if (kind === SEWER) { c.tile = tile; c.t = 0; c.warp = 26; c.want = null; c.slipX = c.slipY = 0; this.tell('warp', X, Y, 0); return; }
    if (kind !== STREET) return;
    this.scent[tile] = this.time;
    this.lastStreet = tile;
    this.catWay = this.ways(tile, true);
    for (const f of this.fish) if (!f.taken && f.tile === tile) { f.taken = true; this.fishGot++; this.please(.2); this.tell('fish', X, Y, this.chain); }
    this.lamps.forEach((l, i) => { if (l.tile === tile && !l.out) { l.out = secs(13); this.please(.07); this.tell('lamp', X, Y, i); } });
    for (const w of this.washing) if (w.tile === tile && w.state === 'up') { w.state = 'down'; w.timer = secs(8); this.tell('sheet', X, Y); }
    for (const g of this.geese) if (g.tile === tile && !g.gone && this.breed !== 'russian_blue') {
      g.gone = secs(15); this.tell('honk', X, Y);
      for (const d of this.dogs) if (FANG.has(d.state) || d.state === 'sleep') { if (d.state === 'wind' || d.state === 'charge') continue; d.state = 'lure'; d.goal = tile; d.timer = secs(6); d.awake = 0; }
    }
    for (const b of this.bells) if (b.tile === tile && !b.rest) {
      b.rest = secs(16); this.please(.05); this.tell('bell', X, Y);
      for (const d of this.dogs) if (FANG.has(d.state)) { d.state = 'howl'; d.timer = secs(3.4); d.plan = []; d.close = false; }
    }
  }

  // ── the dogs: three minds, and each shows what it will do ──
  /** Straight clear street from a to b? */
  clear(a: number, b: number): boolean {
    const ax = this.x(a), ay = this.y(a), bx = this.x(b), by = this.y(b);
    if (ax !== bx && ay !== by) return false;
    const d = (ax < bx ? 0 : ax > bx ? 2 : ay < by ? 1 : 3) as Dir;
    for (let i = a, k = 0; k < 40; k++, i = this.next(i, d)) { if (i < 0 || i !== a && (!this.catOpen(i) || this.shut(i))) return false; if (i === b) return true; }
    return false;
  }
  private dirTo(a: number, b: number): Dir { return this.x(b) > this.x(a) ? 0 : this.x(b) < this.x(a) ? 2 : this.y(b) > this.y(a) ? 1 : 3; }
  speed(d: Dog): number {
    const hard = 1 - this.ease;
    switch (d.state) {
      case 'flee': return 2.9;
      case 'wrap': return 1.5;
      case 'charge': return 8.6;
      case 'lure': return 3.9 * hard;
    }
    // One dog at a time leads the chase. The others hang back a little, so that
    // the way out is not shut from both sides at once.
    const c = this.cat, mine = Math.hypot(this.px(d) - this.px(c), this.py(d) - this.py(c));
    const x = this.px(c), y = this.py(c);
    const lead = mine < 6 ? this.dogs.find(o => o !== d && FANG.has(o.state) && Math.hypot(this.px(o) - x, this.py(o) - y) < Math.min(3.5, mine)) : undefined;
    const pincer = lead && (this.px(lead) - x) * (this.px(d) - x) + (this.py(lead) - y) * (this.py(d) - y) < 0;
    return (pincer ? .52 : lead ? .74 : 1) * (d.kind === 'hound' ? 3.3 : d.kind === 'collie' ? 3.45 : 2.1) * hard * (this.spec.short > 9 ? 1.05 : 1);
  }
  private sees(d: Dog): boolean {
    const c = this.cat;
    if (c.warp || this.type(c.tile) !== STREET) return false;
    if (!c.hidden) return true;
    return Math.hypot(this.px(c) - this.px(d), this.py(c) - this.py(d)) < 2;
  }
  private follow(d: Dog, to: number, length = 6): number[] {
    const way = this.ways(to);
    const out: number[] = [];
    let at = d.tile;
    if (way[at] < 0) return out;
    while (way[at] > 0 && out.length < length) {
      let best = -1, score = 1e9;
      for (let k = 0; k < 4; k++) {
        const n = this.next(at, k as Dir);
        if (n < 0 || way[n] < 0) continue;
        // Two dogs do not run in each other's shadow, and none swings round without need.
        const s = way[n] + (this.dogs.some(o => o !== d && o.state !== 'away' && o.tile === n && way[n] > 0) ? 1.5 : 0) + (!out.length && k === d.dir ? -.1 : 0);
        if (s < score) { score = s; best = n; }
      }
      if (best < 0 || way[best] >= way[at]) break;
      out.push(best); at = best;
    }
    return out;
  }
  /** Follow the cat's own footsteps, freshest first. */
  private sniff(d: Dog): number[] {
    const out: number[] = [];
    let at = d.tile;
    let now = this.scent[at];
    while (out.length < 6) {
      let best = -1, fresh = now;
      for (let k = 0; k < 4; k++) { const n = this.next(at, k as Dir); if (n >= 0 && this.dogOpen(n) && this.scent[n] > fresh) { fresh = this.scent[n]; best = n; } }
      if (best < 0 || this.time - fresh > secs(9)) break;
      out.push(best); at = best; now = fresh;
    }
    return out;
  }
  /** Where the cat will be if it keeps going: the next crossing or a few squares on. */
  forecast(steps = 5): number {
    const c = this.cat;
    let at = this.lastStreet, dir = c.dir;
    if (!c.moving) return at;
    for (let k = 0; k < steps; k++) {
      let n = this.next(at, dir);
      if (this.type(n) !== STREET) {
        const ways = ([0, 1, 2, 3] as Dir[]).filter(d => d !== back(dir) && this.type(this.next(at, d)) === STREET);
        if (ways.length !== 1) break;
        dir = ways[0]; n = this.next(at, dir);
      }
      at = n;
    }
    return at;
  }
  private think(d: Dog): void {
    const here = d.tile;
    if (d.state === 'sleep' || d.state === 'away' || d.state === 'howl' || d.state === 'dizzy' || d.state === 'wind') return;
    if (d.state === 'charge') {
      const n = this.next(here, d.dir);
      if (!this.dogOpen(n)) { d.state = 'dizzy'; d.timer = secs(2.6); d.plan = []; d.close = false; this.tell('bonk', this.x(here) + DX[d.dir] * .4, this.y(here) + DY[d.dir] * .4); return; }
      d.plan = this.line(here, d.dir); return;
    }
    if (d.state === 'wrap' || d.state === 'flee') {
      const open = ([0, 1, 2, 3] as Dir[]).filter(k => this.dogOpen(this.next(here, k)));
      if (!open.length) { d.plan = []; return; }
      const score = (k: Dir) => d.state === 'wrap' ? this.rnd() : this.catWay[this.next(here, k)] + (k === back(d.dir) ? -.4 : 0) + this.rnd() * .3;
      const best = open.map(k => ({ k, s: score(k) })).sort((a, b) => b.s - a.s)[0].k;
      d.plan = [this.next(here, best)]; return;
    }
    const sees = this.sees(d);
    if (sees) { d.seen = this.time; d.goal = this.lastStreet; }
    if (d.state === 'lure') {
      d.plan = this.follow(d, d.goal);
      if (!d.plan.length) { d.state = 'lost'; d.timer = secs(1); }
      return;
    }
    if (d.kind === 'bulldog' && sees && this.type(this.cat.tile) === STREET) {
      const ct = this.cat.t > .5 ? this.next(this.cat.tile, this.cat.dir) : this.cat.tile;
      const span = Math.abs(this.x(ct) - this.x(here)) + Math.abs(this.y(ct) - this.y(here));
      if (span > 0 && span < 10 && this.clear(here, ct)) {
        d.state = 'wind'; d.timer = WIND; d.dir = this.dirTo(here, ct); d.plan = this.line(here, d.dir); d.t = 0;
        this.tell('wind', this.x(here), this.y(here), d.id); return;
      }
    }
    if (d.kind === 'hound') {
      const trail = this.sniff(d);
      if (trail.length) { d.state = 'hunt'; d.plan = trail; return; }
      if (this.scent[here] > this.time - secs(6) && this.lastStreet !== here || this.lastStreet === here && this.type(this.cat.tile) !== STREET) {
        if (d.state !== 'lost') { d.state = 'lost'; d.timer = secs(1.3); d.plan = []; this.tell('lost', this.x(here), this.y(here), d.id); this.scent.fill(-99999); this.scent[this.lastStreet] = this.time; return; }
      }
      d.plan = this.follow(d, this.lastStreet); return;
    }
    if (!sees && this.time - d.seen > 20) {
      // Out of sight: go and look where the cat was last seen, then wander.
      if (here === d.goal || !d.plan.length && d.state === 'hunt' && this.follow(d, d.goal, 1).length === 0) {
        if (d.state !== 'lost') { d.state = 'lost'; d.timer = secs(1.6); d.plan = []; this.tell('lost', this.x(here), this.y(here), d.id); return; }
        d.goal = this.somewhere();
      }
      d.state = 'hunt'; d.plan = this.follow(d, d.goal); return;
    }
    d.state = 'hunt';
    if (d.kind === 'collie') {
      const near = this.ways(this.lastStreet)[here];
      const goal = near >= 0 && near <= 3 ? this.lastStreet : this.forecast(6);
      d.plan = this.follow(d, goal, 9);
      if (!d.plan.length && here !== this.lastStreet) d.plan = near <= 4 ? this.follow(d, this.lastStreet) : [];
      return;
    }
    d.plan = this.follow(d, this.lastStreet);
  }
  private somewhere(): number { const road = this.town.kennels.concat(this.town.fish, this.town.rats); return road[Math.floor(this.rnd() * road.length)]; }
  private line(from: number, dir: Dir): number[] {
    const out: number[] = [];
    for (let n = this.next(from, dir); this.dogOpen(n); n = this.next(n, dir)) out.push(n);
    return out;
  }
  private moveDog(d: Dog): void {
    if (d.quiet > 0) d.quiet--;
    if (d.state === 'sleep') { if (--d.awake <= 0) { d.state = 'hunt'; this.tell('wake', this.x(d.tile), this.y(d.tile), d.id); } return; }
    if (d.state === 'away') {
      if (--d.timer <= 0) { d.state = 'hunt'; d.tile = d.home; d.t = 0; d.plan = []; d.pause = 40; d.close = false; this.tell('back', this.x(d.home), this.y(d.home), d.id); }
      return;
    }
    if (d.pause > 0) { d.pause--; return; }
    if (d.state === 'wind') { if (--d.timer <= 0) { d.state = 'charge'; this.tell('charge', this.px(d), this.py(d), d.id); } else return; }
    // Coming to their senses takes a moment, so the turn of the tables is seen, not felt.
    if (d.state === 'dizzy' || d.state === 'howl') { if (--d.timer <= 0) { d.state = 'hunt'; d.pause = 26; } return; }
    if (d.state === 'flee' && --d.timer <= 0) { d.state = 'hunt'; d.pause = 26; return; }
    if (d.state === 'wrap' && --d.timer <= 0) { d.state = 'hunt'; d.pause = 26; return; }
    if (d.state === 'lure' && --d.timer <= 0) d.state = 'hunt';
    if (d.state === 'lost') { if (--d.timer > 0) return; d.state = 'hunt'; d.plan = []; d.goal = this.somewhere(); }
    if (d.t === 0) {
      this.think(d);
      if (['wind', 'dizzy', 'lost'].includes(d.state) || !d.plan.length) return;
      const dir = this.dirTo(d.tile, d.plan[0]);
      if (dir === back(d.dir) && d.state === 'hunt') { d.dir = dir; d.pause = 13; return; }
      d.dir = dir;
    }
    const before = d.t;
    d.t += this.speed(d) * S;
    // A collie that has cut the cat off waits at the crossing; everybody else runs on.
    if (d.t < 1) return;
    const n = this.next(d.tile, d.dir);
    if (this.shut(n)) { d.t = Math.max(0, before - .02); d.dir = back(d.dir); d.tile = n; d.t = 1 - d.t; if (this.shut(d.tile)) { d.tile = this.next(n, d.dir); d.dir = back(d.dir); d.t = 0; } return; }
    d.tile = n; d.t = 0;
    for (const w of this.washing) if (w.tile === n && w.state === 'down' && d.state !== 'wrap') {
      w.state = 'gone'; w.timer = secs(10); d.state = 'wrap'; d.timer = secs(4.2); d.close = false; d.plan = [];
      this.please(.15); this.tell('wrap', this.x(n), this.y(n), d.id);
    }
    if (d.state === 'charge') { this.think(d); }
  }
  private sendHome(d: Dog, bowled: boolean): void {
    d.fromX = this.px(d); d.fromY = this.py(d); d.state = 'away'; d.timer = secs(5.5); d.plan = []; d.close = false;
    this.bops++; this.please(.2);
    this.tell(bowled ? 'bowl' : 'bop', d.fromX, d.fromY, this.chain);
  }

  // ── the prey: runs, hides behind dogs, and knows the sewers ──
  private moveRat(r: Rat): void {
    if (r.fly > 0) { r.fly--; return; }
    if (r.warp > 0) { if (--r.warp === 0) { r.tile = this.partner(r.tile); r.dir = this.mouthDir(r.tile); r.t = 0; this.tell('squeak', this.x(r.tile), this.y(r.tile)); } return; }
    if (r.holeRest > 0) r.holeRest--;
    if (r.pause > 0) { r.pause--; if (r.pause) return; }
    const c = this.cat;
    const away = this.catWay[r.tile];
    const shy = this.breed === 'russian_blue' ? 3 : 5;
    if (!c.warp && (away >= 0 && away <= shy || away >= 0 && away <= shy + 2 && this.clear(r.tile, this.lastStreet)) && this.type(r.tile) === STREET) {
      if (!r.scared) { this.tell('eyes', this.px(r), this.py(r), r.id); r.pause = 9; r.breath = secs(3.6); }
      r.scared = secs(1.6);
    } else if (r.scared > 0) r.scared--;
    if (r.scared) r.breath = Math.max(0, r.breath - 1); else r.breath = Math.min(secs(3.6), r.breath + 1);
    if (r.t === 0) {
      if (this.type(r.tile) === SEWER) r.dir = this.mouthDir(r.tile);
      else {
        const ways = ([0, 1, 2, 3] as Dir[]).filter(d => { const k = this.type(this.next(r.tile, d)); return k === STREET || k === SEWER && r.scared > 0 && !r.holeRest; });
        if (!ways.length) return;
        if (r.scared) r.dir = this.escape(r, ways);
        else {
          const prize = r.kind === 'thief' ? this.fish.filter(f => !f.taken) : [];
          const here = prize.find(f => f.tile === r.tile);
          if (here) { here.taken = true; r.loot++; r.pause = 40; this.tell('stolen', this.x(r.tile), this.y(r.tile)); return; }
          if (prize.length) {
            let best: Dir = ways[0], score = 1e9;
            for (const f of prize.slice(0, 4)) { const w = this.ways(f.tile, true); for (const d of ways) { const n = w[this.next(r.tile, d)]; if (n >= 0 && n < score) { score = n; best = d; } } }
            r.dir = best;
          } else {
            const on = ways.filter(d => d !== back(r.dir));
            r.dir = (on.length ? on : ways)[Math.floor(this.rnd() * (on.length || ways.length))];
            if (this.rnd() < .3) r.pause = 20 + Math.floor(this.rnd() * 50);
          }
        }
      }
    }
    const base = r.kind === 'king' ? 3.7 : r.kind === 'thief' ? 3.55 : 3.3;
    r.t += (r.scared ? r.breath > 0 ? base : base * .8 : r.kind === 'thief' ? 1.9 : 1.3) * S;
    if (r.t < 1) return;
    r.tile = this.next(r.tile, r.dir); r.t = 0;
    if (this.type(r.tile) === SEWER) { if (r.scared && !r.holeRest) { r.warp = 34; r.holeRest = secs(9); this.tell('squeak', this.x(r.tile), this.y(r.tile)); } else r.dir = this.mouthDir(r.tile); }
  }
  private escape(r: Rat, ways: Dir[]): Dir {
    const far = this.catWay;
    const look = (at: number, from: Dir, depth: number, steps: number): number => {
      if (this.type(at) === SEWER) return 9;
      const d = far[at] < 0 ? 12 : far[at];
      if (d <= steps * 1.25) return d - 8; // the cat would be there first
      if (!depth) return d;
      let best = -9;
      for (const k of [0, 1, 2, 3] as Dir[]) { if (k === back(from)) continue; const n = this.next(at, k); if (this.type(n) === STREET || this.type(n) === SEWER && !r.holeRest) best = Math.max(best, look(n, k, depth - 1, steps + 1)); }
      return best === -9 ? d - 4 : best;
    };
    let best = ways[0], score = -1e9;
    for (const d of ways) {
      const n = this.next(r.tile, d);
      let s = look(n, d, 4, 1) + (d === r.dir ? .35 : 0) + this.rnd() * .5;
      // The clever part: a dog between them is worth a detour.
      if (this.dogs.some(o => FANG.has(o.state) && Math.abs(this.x(o.tile) - this.x(n)) + Math.abs(this.y(o.tile) - this.y(n)) < 3)) s += .8;
      if (d === back(r.dir) && far[n] < far[r.tile]) s -= 3;
      if (s > score) { score = s; best = d; }
    }
    return best;
  }

  private slipOut(): void {
    this.waiting--;
    const road = [...this.town.cell.keys()].filter(i => this.type(i) === STREET && this.catWay[i] >= 6 && this.rats.every(r => r.gone || r.tile !== i));
    if (!road.length) road.push(this.town.kennels[0] ?? this.town.start);
    const tile = road[Math.floor(this.rnd() * road.length)];
    const r = this.newRat(this.rats.length, 'rat', tile);
    r.pause = 45;
    this.rats.push(r);
    this.tell('pop', this.x(tile), this.y(tile));
  }

  // ── who touches whom ──
  private touch(): void {
    const c = this.cat;
    if (c.warp) return;
    const x = this.px(c), y = this.py(c);
    const high = this.type(c.tile) === ROOF || this.type(this.next(c.tile, c.dir)) === ROOF && c.t > .5;
    for (const r of this.rats) {
      if (r.gone || r.warp || r.fly || high) continue;
      if (Math.hypot(this.px(r) - x, this.py(r) - y) > .66) continue;
      r.bites--;
      if (r.loot) { this.fishGot += r.loot; for (let k = 0; k < r.loot; k++) this.fill(.1); r.loot = 0; }
      if (r.bites > 0) {
        this.please(.25); this.tell('king', this.px(r), this.py(r), r.bites);
        r.fromX = this.px(r); r.fromY = this.py(r); r.fly = 50; r.t = 0; r.scared = 0; r.breath = secs(4);
        const road = [...this.town.cell.keys()].filter(i => this.type(i) === STREET && this.catWay[i] >= 7 && this.dogs.every(d => d.tile !== i));
        if (road.length) r.tile = road[Math.floor(this.rnd() * road.length)];
        continue;
      }
      r.gone = true;
      this.please(.26); this.tell('rat', x, y, this.chain);
      if (this.waiting > 0) this.slipOut();
    }
    if (!this.ratsLeft) { this.over = 'won'; this.tell('won', x, y); return; }
    for (const d of this.dogs) {
      if (d.state === 'away' || d.state === 'sleep') continue;
      const dx = this.px(d), dy = this.py(d);
      if (d.state === 'charge') for (const o of this.dogs) if (o !== d && o.state !== 'away' && o.state !== 'sleep' && Math.hypot(this.px(o) - dx, this.py(o) - dy) < .6) this.sendHome(o, true);
      const gap = Math.hypot(dx - x, dy - y);
      if (high) continue;
      if (SILLY.has(d.state)) { if (gap < .72) this.sendHome(d, false); continue; }
      if (!FANG.has(d.state)) continue;
      // A whisker of mercy: pictures overlap before teeth do.
      if (gap < (d.state === 'charge' ? .5 : .46)) {
        if (this.hiss) continue;
        if (this.purr >= 1) { this.doHiss(true); return; }
        this.over = 'caught'; this.by = d.id; this.tell('caught', x, y, d.id); return;
      }
      if (gap < 1.15 && !d.quiet) d.close = true;
      if (d.close && gap > 1.9) {
        d.close = false; d.quiet = secs(2.5); this.nears++;
        this.please(this.breed === 'siamese' ? .5 : .25); this.tell('near', x, y, this.chain);
      }
    }
  }
  /** An exact copy, for bots that ask "what if". */
  copy(): Round {
    const o = Object.create(Round.prototype) as Round;
    const plain = this as unknown as Record<string, unknown>;
    for (const k of Object.keys(plain)) (o as unknown as Record<string, unknown>)[k] = k === 'town' || k === 'spec' ? plain[k] : structuredClone(plain[k]);
    return o;
  }
}
