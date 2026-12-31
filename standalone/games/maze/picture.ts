import * as THREE from 'three';
import { world3d, type FreeView, type Stage } from '../../../src/world3d/engine';
import { Quads, type Glyph } from './quads';
import { ball, bars, bellBody, bulldog, catBody, coat, collie, crown, fishBody, Flock, gooseBody, hound, leg, ratBody, sheetDown, sheetOn, sheetUp, actorPaint } from './models';
import { FANG, SILLY, WIND, type Breed, type Happening, type Round } from './rules';
import { buildStreet, type Street } from './street';
import type { Level } from './levels';
import { DX, DY, HOUSE, ROOF, type Dir } from './town';

interface Bit { glyph: Glyph; x: number; y: number; z: number; vx: number; vy: number; vz: number; fall: number; life: number; full: number; size: number; grow: number; color: string; spin: number; turn: number; shine: number }
const MIND = { hound: '#ffa02e', bulldog: '#ff5a48', collie: '#5fd8ff' } as const;
const TURN = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
const ease = (a: number, b: number, k: number) => a + (b - a) * k;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Everything seen. It reads the rules and never changes them. */
export class Picture {
  readonly view: FreeView = { kind: 'free', fov: 26, position: new THREE.Vector3(0, 10, 8), target: new THREE.Vector3() };
  private readonly actors = new THREE.Group();
  private readonly ground = new Quads(520, true);
  private readonly air = new Quads(320, false, .98);
  private readonly flocks = {
    hound: new Flock(hound(), 3), bulldog: new Flock(bulldog(), 3), collie: new Flock(collie(), 3), leg: new Flock(leg(), 32), ball: new Flock(ball(), 40),
    rat: new Flock(ratBody(), 12), crown: new Flock(crown(), 1), fish: new Flock(fishBody(), 12), goose: new Flock(gooseBody(), 4), up: new Flock(sheetUp(), 6), down: new Flock(sheetDown(), 6), on: new Flock(sheetOn(), 4), bars: new Flock(bars(), 6), bell: new Flock(bellBody(), 3),
  };
  private readonly cat: THREE.Mesh;
  private readonly coats = new Map<Breed, THREE.BufferGeometry>();
  private street!: Street;
  private round!: Round;
  private bits: Bit[] = [];
  private before: { cat: [number, number, number]; dogs: [number, number][]; rats: [number, number][] } = { cat: [0, 0, 0], dogs: [], rats: [] };
  private dogTurn: number[] = []; private ratTurn: number[] = [];
  private catTurn = 0; private catHigh = 0; private stride = 0; private squash = 0; private puff = 0; private puffed = 0;
  private shake = 0; private kick = 0; private punch = 0;
  private lampGlow: number[] = [];
  private bells: number[] = []; private gateDown: number[] = []; private sheetDrop: number[] = [];
  private look = new THREE.Vector3(); private near = 1; private clock = 0; private jolt = 0;
  private breed: Breed = 'wildcat'; private stage?: Stage;
  /** 0 = looking at the title, 1 = playing. */
  private down = 0;
  safeTop = 60;

  constructor(private readonly calm: boolean) {
    this.cat = new THREE.Mesh(this.coatOf('wildcat'), actorPaint());
    this.cat.frustumCulled = false; this.cat.renderOrder = 8; this.cat.userData.keep = true;
    this.actors.add(this.cat, this.ground.mesh, this.air.mesh, ...Object.values(this.flocks).map(f => f.mesh));
  }
  private coatOf(b: Breed): THREE.BufferGeometry { let g = this.coats.get(b); if (!g) this.coats.set(b, g = catBody(b)); return g; }

  /** Build the quarter for a level. The round itself can then start again and again in it. */
  build(round: Round, level: Level): Stage {
    this.street = buildStreet(round.town, level);
    this.street.group.add(this.actors);
    this.stage = {
      group: this.street.group, view: this.view, mood: this.street.mood, flames: this.street.flames, driven: true,
      shadow: { center: new THREE.Vector3(), size: Math.max(round.town.w, round.town.h) / 2 + 5 }, moon: { x: .8, y: .9 },
      dispose: () => { const s = this.stage; void s; },
    };
    const group = this.street.group;
    this.stage.dispose = () => group.traverse(o => { if (o.name === 'smoke') { const m = o as THREE.InstancedMesh; m.dispose(); (m.material as THREE.Material).dispose(); } });
    this.start(round);
    this.look.set(0, 0, 0);
    return this.stage;
  }
  start(round: Round): void {
    this.round = round; this.breed = round.breed; this.cat.geometry = this.coatOf(round.breed);
    this.bits.length = 0; this.shake = this.kick = this.punch = this.puff = this.jolt = 0; this.squash = 0; this.stride = 0; this.catHigh = 0;
    this.lampGlow = round.lamps.map(() => 1); this.bells = round.bells.map(() => 0); this.gateDown = round.gates.map(() => 0); this.sheetDrop = round.washing.map(() => 0);
    this.catTurn = TURN[round.cat.dir]; this.dogTurn = round.dogs.map(() => 0); this.ratTurn = round.rats.map(() => 0);
    this.remember();
  }
  remember(): void {
    const g = this.round, c = g.cat;
    this.before.cat = [g.px(c) + c.slipX, g.py(c) + c.slipY, 0];
    this.before.dogs = g.dogs.map(d => [g.px(d), g.py(d)]); this.before.rats = g.rats.map(r => [g.px(r), g.py(r)]);
  }
  private burst(glyph: Glyph, n: number, x: number, y: number, z: number, color: string, power = 3, size = .22, life = .6, fall = 7, shine = 1.2): void {
    if (this.calm) n = Math.ceil(n / 3);
    for (let i = 0; i < n && this.bits.length < 180; i++) {
      const a = Math.random() * 6.3, p = power * (.4 + Math.random() * .6);
      this.bits.push({ glyph, x, y, z, vx: Math.cos(a) * p, vz: Math.sin(a) * p * .8, vy: power * (.5 + Math.random() * .8), fall, life: life * (.6 + Math.random() * .6), full: life, size: size * (.7 + Math.random() * .7), grow: 0, color, spin: (Math.random() - .5) * 9, turn: Math.random() * 6, shine });
    }
  }
  private wave(x: number, z: number, color: string, size = 2, life = .45, glyph: Glyph = 'ring'): void { this.bits.push({ glyph, x, y: .3, z, vx: 0, vy: 0, vz: 0, fall: 0, life, full: life, size: .3, grow: size / life, color, spin: 0, turn: 0, shine: 1.5 }); }
  float(glyph: Glyph, x: number, y: number, z: number, color: string, size = .5): void { this.bits.push({ glyph, x, y, z, vx: 0, vy: 1.3, vz: 0, fall: 0, life: .9, full: .9, size, grow: 0, color, spin: 0, turn: 0, shine: 1.3 }); }

  happen(e: Happening): void {
    const X = e.x + this.street.ox, Z = e.y + this.street.oz;
    const shake = (n: number) => { if (!this.calm) this.shake = Math.max(this.shake, n); };
    switch (e.type) {
      case 'turn': this.squash = .5; this.burst('puff', 2, X, .1, Z, '#d8c8c0', .9, .2, .35, 0, .8); break;
      case 'leap': this.squash = -1; this.burst('puff', 4, X, .1, Z, '#e8dcd0', 1.4, .24, .4, 0, .9); break;
      case 'rat': this.squash = 1; this.punch = 1; shake(.12); this.wave(X, Z, '#fff0b0', 2.4); this.burst('star', 8 + Math.min(8, e.n), X, .5, Z, '#ffd84a', 3.4, .26); this.burst('puff', 5, X, .3, Z, '#f0e4da', 1.6, .3, .5, 0, .9); this.float('heart', X, 1.2, Z, '#ff7fa8'); break;
      case 'king': this.punch = 1.3; shake(.25); this.wave(X, Z, '#ffd84a', 3.4); this.burst('star', 16, X, .6, Z, '#ffcf3f', 4.4, .32, .8); break;
      case 'fish': this.squash = .8; this.wave(X, Z, '#9fe8ff', 1.5, .35); this.burst('dot', 7, X, .4, Z, '#9fe8ff', 2.4, .13); this.float('note', X, 1.1, Z, '#ffb0d0', .42); break;
      case 'near': this.float('note', X, 1.3, Z, '#ffd84a', .6); this.burst('star', 5, X, .5, Z, '#fff6c0', 2.4, .18); this.kick = .5; break;
      case 'lamp': this.burst('puff', 7, this.street.lampAt[e.n].x, 1.3, this.street.lampAt[e.n].z, '#8f8fb0', 1.2, .36, .7, -1.5, .8); break;
      case 'sheet': this.burst('dot', 5, X, 1, Z, '#fff4e2', 1.4, .1); break;
      case 'wrap': this.punch = .8; shake(.1); this.wave(X, Z, '#ff8a8a', 2); this.burst('star', 7, X, .8, Z, '#fff', 2.6, .22); break;
      case 'honk': shake(.2); this.burst('feather', 16, X, .6, Z, '#ffffff', 3.2, .3, 1.4, 2.4, 1); this.wave(X, Z, '#fff', 6, .7); break;
      case 'bell': shake(.12); this.wave(X, Z, '#ffd84a', 9, .9); this.wave(X, Z, '#ffd84a', 5, .9); break;
      case 'gate': shake(.16); this.burst('puff', 6, X, .1, Z, '#c8c8d8', 1.8, .28, .5, 0, .9); break;
      case 'clang': this.burst('star', 7, X, .5, Z, '#fff4c0', 2.8, .2); break;
      case 'bonk': shake(.32); this.kick = 1; this.wave(X, Z, '#fff', 2.4); this.burst('star', 12, X, .6, Z, '#ffe45c', 3.8, .3); this.burst('puff', 8, X, .2, Z, '#c8b8b0', 2.4, .4, .6, 0, .9); break;
      case 'charge': shake(.08); this.burst('puff', 6, X, .1, Z, '#e0c8b8', 2, .34, .5, 0, .9); break;
      case 'bop': case 'bowl': this.punch = 1; shake(.24); this.wave(X, Z, '#ffe45c', 3); this.burst('star', 14, X, .6, Z, '#fff0a0', 4.4, .32); break;
      case 'hiss': shake(.36); this.puff = 1; this.puffed = 0; this.kick = 1.4; this.wave(X, Z, '#e0b0ff', 13, .75); this.wave(X, Z, '#ffffff', 7, .5); this.burst('puff', 12, X, .4, Z, '#c8a0ff', 4, .4, .7, 0, 1); break;
      case 'saved': this.jolt = 1; break;
      case 'caught': shake(.4); this.kick = 1; this.burst('puff', 16, X, .4, Z, '#e8dce8', 2.8, .5, .8, 0, .9); this.burst('star', 8, X, .7, Z, '#ff9d8a', 3, .3, .9); break;
      case 'won': this.burst('heart', 14, X, .8, Z, '#ff8ab4', 3.6, .34, 1.4, 3); this.burst('star', 18, X, .6, Z, '#ffd84a', 5, .32, 1.2); break;
      case 'warp': this.wave(X, Z, '#58f0b0', 1.6); this.burst('dot', 6, X, .3, Z, '#8affd0', 2, .12); break;
      case 'land': this.squash = 1; this.burst('puff', 4, X, .1, Z, '#e8dcd0', 1.4, .26, .4, 0, .9); break;
      case 'stolen': this.float('bang', X, 1.1, Z, '#ff8a5c', .6); break;
      case 'eyes': this.float('bang', X, .9, Z, '#fff', .42); break;
      case 'pop': this.burst('puff', 5, X, .2, Z, '#d8c8c0', 1.4, .3, .5, 0, .9); break;
      case 'wake': case 'back': this.float('bang', X, 1.3, Z, '#ff8a5c', .6); break;
      case 'full': this.wave(X, Z, '#ffcf5a', 3); this.burst('note', 5, X, .8, Z, '#ffcf5a', 2, .34, 1, 1); break;
    }
  }

  // ── the picture ──
  frame(blend: number, delta: number, seconds: number, playing: boolean): void {
    const g = this.round, s = this.street, c = g.cat;
    const { ox, oz } = s;
    this.clock += delta;
    const t = this.clock;
    const F = this.flocks;
    for (const f of Object.values(F)) f.begin();
    this.ground.begin(); this.air.begin();
    const G = this.ground, A = this.air;

    // ── cat ──
    const cx = ease(this.before.cat[0], g.px(c) + c.slipX, blend) + ox, cz = ease(this.before.cat[1], g.py(c) + c.slipY, blend) + oz;
    const running = c.moving && !g.over && !c.warp;
    this.stride += running ? delta * (g.hiss ? 17 : 14) : 0;
    const here = g.type(c.tile), on = g.type(g.next(c.tile, c.dir));
    const roof = here === ROOF && on === ROOF ? 1 : here === ROOF ? 1 - Math.max(0, c.t - .35) / .65 : on === ROOF ? Math.min(1, c.t / .6) : 0;
    this.catHigh = ease(this.catHigh, roof * .5, Math.min(1, delta * 22));
    const leap = c.leap > 0 ? Math.sin(c.leap / 14 * Math.PI) : 0;
    const hop = here !== on && (here === ROOF || on === ROOF) ? Math.sin(c.t * Math.PI) * .22 : 0;
    this.catTurn += wrap(TURN[c.dir] - this.catTurn) * Math.min(1, delta * 26);
    this.squash *= Math.exp(-delta * 9); this.puff = g.hiss ? Math.min(1, this.puff + delta * 6) * (g.hiss < 50 ? .55 + .45 * Math.sin(g.hiss * .6) : 1) : this.puff * Math.exp(-delta * 8);
    const beat = Math.sin(this.stride * 2);
    const bob = running ? Math.abs(Math.sin(this.stride)) * .07 : Math.sin(t * 3) * .008;
    const size = 1.16 * (coat(this.breed).big ?? 1) * (1 + this.puff * .32) * (c.warp ? .001 + Math.abs(c.warp / 26 - .5) * .8 : 1);
    const y = this.catHigh + bob + leap * .34 + hop;
    const caught = g.over === 'caught';
    this.cat.position.set(cx, y, cz);
    this.cat.rotation.set(0, this.catTurn, leap ? .16 : running ? beat * .05 : 0, 'YXZ');
    this.cat.scale.set(size * (1 + leap * .22 - this.squash * .14), size * (caught ? .55 : 1 - leap * .12 + this.squash * .12 + this.puff * .12 * Math.sin(t * 40) * .3), size * (1 - leap * .1 + this.puff * .12 + (caught ? .2 : 0)));
    if (g.over === 'won') { this.cat.rotation.y = this.catTurn += delta * 7; this.cat.position.y += Math.abs(Math.sin(t * 9)) * .3; }
    const cs = Math.cos(this.catTurn), sn = -Math.sin(this.catTurn);
    const k = coat(this.breed);
    const put = (fx: number, side: number): [number, number] => [cx + (cs * fx - sn * side) * size, cz + (sn * fx + cs * side) * size];
    if (!c.warp) for (let i = 0; i < 4; i++) {
      const [lx, lz] = put(i < 2 ? .16 : -.24, i % 2 ? .1 : -.1);
      F.leg.add(lx, y + .27 * size, lz, this.catTurn, size * .9, size * (caught ? .4 : .95), size * .9, leap ? (i < 2 ? 1 : -1) : running ? Math.sin(this.stride + (i === 0 || i === 3 ? 0 : Math.PI)) * .85 : 0, 0, k.mark === 'points' || k.mark === 'plain' ? k.dark : k.mark === 'bib' || k.mark === 'ruff' ? k.light : k.fur);
    }
    if (!c.warp) for (let i = 0; i < 6; i++) {
      const [tx, tz] = put(-.36 - i * .055, Math.sin(t * (running ? 9 : 3) - i * .7) * i * .024);
      const r = (.105 + (this.breed === 'maine_coon' ? .05 : 0) + this.puff * .09) * (1 - i * .05) * size;
      F.ball.add(tx, y + (.36 + i * .085 + leap * -.05) * size, tz, 0, r * 1.15, r * 1.15, r * 1.15, 0, 0, i > 3 ? (k.mark === 'bib' ? k.light : k.dark) : i % 2 && (k.mark === 'stripes' || k.mark === 'spots') ? k.dark : k.fur);
    }
    const nearDog = Math.min(9, ...g.dogs.filter(d => FANG.has(d.state)).map(d => Math.hypot(g.px(d) + ox - cx, g.py(d) + oz - cz)));
    G.add('glow', cx, .05 + this.catHigh, cz, .95, '#0a0614', .55);
    if (!c.warp) G.add('ring', cx, .04 + this.catHigh, cz, 1.08 + Math.sin(t * 5) * .03, c.hidden ? '#7f9dff' : '#ffe9b0', c.hidden ? .5 : .75, 0, 1.08, 1.1);
    if (g.purr >= 1 && !g.over) { const q = (t * 1.6) % 1; G.add('ring', cx, .05 + this.catHigh, cz, 1 + q * 1.3, '#ffcf5a', .9 * (1 - q), 0, 1 + q * 1.3, 1.6); G.add('glow', cx, .045 + this.catHigh, cz, 2.6, '#ffb84a', .35 + .15 * Math.sin(t * 9), 0, 2.6, 1.3); }
    if (g.hiss || this.puff > .05) { // the monster the dogs see
      const m = this.puff;
      // Huge for a heartbeat, then thin enough to see the street through.
      const far = g.hiss ? Math.min(1, Math.max(.3, 1.35 - (this.puffed += delta) * 1.15)) : .3;
      const big = 6.2 * m * (1 + Math.sin(t * 30) * .012), my = 1.6, mz = Math.max(cz - 1.6, oz + 1.9), mx = Math.min(-ox - 1.6, Math.max(ox + 1.6, cx));
      A.add('glow', mx, my, mz, big * 1.7, '#a860ff', .7 * m * far, 0, big * 1.5, 1.5);
      A.add('monster', mx, my, mz, big, '#1a0838', .86 * m * far, 0, big);
      // Eyes sit in the holes of the head.
      A.add('eyes', mx + big * .286, my + big * .118 * Math.cos(.98), mz - big * .118 * Math.sin(.98), big * .3, '#f2ff62', m * Math.min(1, far + .25), 0, big * .15, 2);
      G.add('glow', cx, .045, cz, 5, '#b070ff', .4 * m, 0, 5, 1.3);
    }
    // Hidden in the dark: only her eyes give her away.
    if (c.hidden && !c.warp && !g.over) A.add('eyes', cx, y + .95 * size, cz + .15, .42, '#b9d4ff', .55 + .3 * Math.sin(t * 4), 0, .26, 1.4);
    s.catLight.position.set(cx, 1.05 + this.catHigh, cz + .1); s.catLight.power = c.hidden ? .42 : g.lamps.length ? .6 : .8;
    if (running && c.leap === 0 && Math.random() < delta * 9 && !this.calm) this.burst('puff', 1, cx - DX[c.dir] * .3, .06 + this.catHigh, cz - DY[c.dir] * .3, '#d8c8c0', .4, .17, .35, 0, .8);

    // ── dogs: body, mood and the path in their head ──
    g.dogs.forEach((d, i) => {
      if (d.state === 'away') {
        const f = 330 - d.timer;
        const hx = g.x(d.home) + ox, hz = g.y(d.home) + oz;
        if (f < 48) { const q = f / 48; F[d.kind].add(ease(d.fromX + ox, hx, q), Math.sin(q * Math.PI) * 4 + .1, ease(d.fromY + oz, hz, q), q * 14, 1.05, 1.05, 1.05, q * 12); A.add('star', ease(d.fromX + ox, hx, q), Math.sin(q * Math.PI) * 4 + .9, ease(d.fromY + oz, hz, q), .4, '#ffe45c', 1, q * 20); }
        else if (d.timer < 100) { const q = 1 - d.timer / 100; G.add('ring', hx, .05, hz, 1.9 - q, MIND[d.kind], q, 0, 1.9 - q, 1.4); G.add('paw', hx, .055, hz, .8, MIND[d.kind], q * (.6 + .4 * Math.sin(t * 16)), 0, .8, 1.3); }
        else { G.add('ring', hx, .05, hz, .8, MIND[d.kind], .3); }
        return;
      }
      const p = this.before.dogs[i] ?? [g.px(d), g.py(d)];
      const jump = Math.hypot(g.px(d) - p[0], g.py(d) - p[1]) > 1;
      const x = (jump ? g.px(d) : ease(p[0], g.px(d), blend)) + ox, z = (jump ? g.py(d) : ease(p[1], g.py(d), blend)) + oz;
      const col = MIND[d.kind];
      const bite = FANG.has(d.state);
      this.dogTurn[i] += wrap(TURN[d.dir] - this.dogTurn[i]) * Math.min(1, delta * 15);
      let turn = this.dogTurn[i];
      const wait = d.pause > 0 || d.state === 'lost' || !d.plan.length;
      const run = !wait && d.state !== 'sleep' && d.state !== 'wind' && d.state !== 'dizzy' && d.state !== 'howl' && !g.over;
      const gait = t * (d.state === 'charge' ? 30 : d.state === 'flee' ? 24 : 15) + i;
      let up = run ? Math.abs(Math.sin(gait)) * .08 : 0, sy = 1, sx = 1, tilt = 0;
      const shiver = d.state === 'wind' ? Math.sin(t * 90) * .025 : 0;
      if (d.state === 'sleep') { sy = .62 + Math.sin(t * 2.2) * .04; sx = 1.05; }
      if (d.state === 'wind') { const q = 1 - d.timer / WIND; sx = 1 - q * .22; sy = 1 - q * .12; tilt = -q * .14; }
      if (d.state === 'charge') { sx = 1.2; sy = .92; tilt = -.1; }
      if (d.state === 'dizzy') { turn += Math.sin(t * 5) * .5; sy = .85; }
      if (d.state === 'flee') { sy = .85; tilt = .06; }
      if (d.state === 'howl') { tilt = .55; up = .06; }
      if (d.state === 'wrap') turn += Math.sin(t * 8) * .4;
      const big = d.kind === 'bulldog' ? 1.18 : 1.08;
      F[d.kind].add(x + shiver, up, z, turn, big * sx, big * sy, big, tilt, 0, d.state === 'flee' ? '#cbb8ea' : '#ffffff');
      const fur = d.kind === 'hound' ? '#f4e4c4' : d.kind === 'bulldog' ? '#f1e8e2' : '#fff8ee';
      if (d.state !== 'sleep') for (let l = 0; l < 4; l++) {
        const fx = (l < 2 ? .2 : -.3) * big * sx, side = (l % 2 ? .14 : -.14) * big; const a = Math.cos(turn), b = -Math.sin(turn);
        F.leg.add(x + a * fx - b * side + shiver, up + .28 * big, z + b * fx + a * side, turn, 1.15, 1.1, 1.15, run ? Math.sin(gait + (l === 0 || l === 3 ? 0 : Math.PI)) * .9 : 0, 0, fur);
      }
      G.add('glow', x, .05, z, 1.1, '#0a0614', .55);
      if (bite) G.add('ring', x, .042, z, 1.16, col, .9, 0, 1.16, 1.3);
      if (SILLY.has(d.state)) G.add('ring', x, .042, z, 1.16 + Math.sin(t * 10) * .1, '#8affb0', .9, 0, 1.16, 1.3);
      if (d.state === 'wrap') F.on.add(x, .06 + up, z, turn, 1.1);
      // Over the head.
      const head = 1.25;
      if (d.state === 'sleep') for (let q = 0; q < 2; q++) { const w = (t * .5 + q * .5) % 1; A.add('zzz', x + .3 + w * .3, .8 + w * .8, z, .26 + w * .2, '#d8e4ff', Math.sin(w * Math.PI)); }
      if (d.state === 'lost') A.add('ask', x, head + .1 + Math.sin(t * 6) * .05, z, .66, '#ffe9a0');
      if (d.state === 'lure') A.add('bang', x, head + .1, z, .6, '#ffffff');
      if (d.state === 'wind') A.add('bang', x, head + .15, z, .7 + Math.sin(t * 30) * .12, '#ff5a3c', 1, 0, .7, 1.4);
      if (d.state === 'dizzy') for (let q = 0; q < 3; q++) { const a = t * 5 + q * 2.1; A.add('star', x + Math.cos(a) * .42, 1.05, z + Math.sin(a) * .22, .28, '#ffe45c', 1, a, .28, 1.3); }
      if (d.state === 'howl') { const w = (t * 1.5 + i * .3) % 1; A.add('note', x + .35, 1.1 + w * .7, z, .38, '#ffe9a0', 1 - w); }
      // Paw prints ahead: where it will go. The first is certain, the later ones fade.
      if (bite && d.state !== 'lost' && !g.over) {
        if (d.state === 'wind' || d.state === 'charge') {
          const q = d.state === 'wind' ? 1 - d.timer / WIND : 1;
          d.plan.forEach((n, m) => {
            if (m > q * 12) return;
            const X = g.x(n) + ox, Z = g.y(n) + oz;
            G.add('stripe', X, .035, Z, 1, '#ff2a1c', .28 + .2 * Math.sin(t * 20), d.dir % 2 ? 0 : Math.PI / 2, 1.33);
            G.add('arrow', X, .045, Z, .8, '#ffd0a0', .55 + .45 * Math.sin(t * 16 - m), [-Math.PI / 2, Math.PI, Math.PI / 2, 0][d.dir], .8, 1.3);
          });
        } else {
          let px = g.x(d.tile), py = g.y(d.tile); let sideways = 1;
          d.plan.forEach((n, m) => {
            const nx = g.x(n), ny = g.y(n);
            const a = [-Math.PI / 2, Math.PI, Math.PI / 2, 0][nx > px ? 0 : nx < px ? 2 : ny > py ? 1 : 3];
            for (const q of [.25, .75]) {
              sideways = -sideways;
              if (m === 0 && q < d.t + .1) continue;
              const step = m + q; const fade = (1 - step / (d.plan.length + .6)) * (.72 + .28 * Math.sin(t * 9 - step * 1.7));
              G.add('paw', px + (nx - px) * q + ox + (ny - py) * sideways * .13, .045, py + (ny - py) * q + oz + (nx - px) * sideways * .13, .36, col, Math.max(.16, fade), a, .36, 1.7);
            }
            px = nx; py = ny;
          });
          if (d.kind === 'collie' && d.plan.length > 1) { const n = d.plan[d.plan.length - 1]; G.add('ring', g.x(n) + ox, .045, g.y(n) + oz, .7 + Math.sin(t * 8) * .1, col, .8, 0, .7, 1.4); }
        }
      }
    });

    // ── prey and prizes ──
    g.rats.forEach((r, i) => {
      if (r.gone) return;
      if (r.warp) return;
      const p = this.before.rats[i] ?? [g.px(r), g.py(r)];
      const jump = Math.hypot(g.px(r) - p[0], g.py(r) - p[1]) > 1;
      let x = (jump ? g.px(r) : ease(p[0], g.px(r), blend)) + ox, z = (jump ? g.py(r) : ease(p[1], g.py(r), blend)) + oz, h = 0;
      const big = r.kind === 'king' ? 1.75 : r.kind === 'thief' ? 1.35 : 1.08;
      if (r.fly) { const q = 1 - r.fly / 50; h = Math.sin(q * Math.PI) * 3.4; x = ease(r.fromX + ox, x, q); z = ease(r.fromY + oz, z, q); }
      this.ratTurn[i] = (this.ratTurn[i] ?? 0) + wrap(TURN[r.dir] - (this.ratTurn[i] ?? 0)) * Math.min(1, delta * 20);
      const pop = r.pause > 30 ? .3 + (45 - r.pause) / 22 : 1;
      const run = r.pause ? 0 : r.scared ? 1 : .45;
      const tired = r.scared > 0 && r.breath <= 0;
      F.rat.add(x, h + Math.abs(Math.sin(t * 24 + i)) * .07 * run, z, this.ratTurn[i] + Math.sin(t * 26 + i) * .12 * run, big * pop, big * pop * (tired ? .85 : 1), big * pop, r.fly ? t * 9 : 0, 0, r.kind === 'thief' ? '#b79ae0' : r.kind === 'king' ? '#ffd2a8' : '#ffffff');
      if (r.kind === 'king') F.crown.add(x, h, z, this.ratTurn[i], big);
      if (r.loot || r.kind === 'thief') F.fish.add(x, h + .55, z, this.ratTurn[i] + 1.3, r.loot ? .8 : .001);
      G.add('glow', x, .046, z, 1.5 * big, '#ffe680', .34 + .1 * Math.sin(t * 6 + i), 0, 1.5 * big, 1.25);
      G.add('ring', x, .05, z, .78 * big, '#fff2a0', .85, 0, .78 * big, 1.25);
      if (tired) A.add('dot', x + .2, h + .75, z, .12, '#9fe8ff', .8);
    });
    for (const f of g.fish) {
      if (f.taken) continue;
      const x = g.x(f.tile) + ox, z = g.y(f.tile) + oz;
      F.fish.add(x, .36 + Math.sin(t * 3 + f.tile) * .06, z, t * 1.4 + f.tile, 1.15);
      G.add('glow', x, .046, z, 1.25, '#58ccff', .5, 0, 1.25, 1.2);
    }

    // ── things in the street ──
    // Cat's paws on the planks: this way is hers alone.
    g.town.cell.forEach((k, i) => { if (k === ROOF) for (const q of [-1, 1]) { const across = g.type(g.next(i, 0)) !== HOUSE || g.type(g.next(i, 2)) !== HOUSE; G.add('paw', g.x(i) + ox + (across ? q * .22 : q * .1), .5, g.y(i) + oz + (across ? q * .1 : q * .22), .3, '#fff0b8', .55 + .25 * Math.sin(t * 4 + q), across ? -Math.PI / 2 : 0, .3, 1.2); } });
    g.lamps.forEach((l, i) => {
      const at = s.lampAt[i]; const lit = l.out <= 0 ? 1 : l.out < 120 ? .12 + .12 * Math.sin(l.out * .5) : 0;
      this.lampGlow[i] = ease(this.lampGlow[i], lit, Math.min(1, delta * 12));
      const q = this.lampGlow[i];
      s.lampLights[i].power = 2.7 * q; s.lampLights[i].on = q > .01;
      F.ball.add(at.x, at.y, at.z, 0, .2, .24, .2, 0, 0, q > .3 ? '#ffd98a' : '#4a4660');
      if (q > .02) A.add('glow', at.x, at.y, at.z, 1.1 * q + .2, '#ffb84a', .8 * q, 0, 1.1 * q + .2, 1.3);
      G.add('glow', g.x(l.tile) + ox, .041, g.y(l.tile) + oz, 6.6, '#ff9c3c', .5 * q, 0, 6.6, 1.15);
    });
    g.washing.forEach((w, i) => {
      const x = g.x(w.tile) + ox, z = g.y(w.tile) + oz; const across = g.type(g.next(w.tile, 0)) !== HOUSE;
      this.sheetDrop[i] = ease(this.sheetDrop[i], w.state === 'up' ? 0 : 1, Math.min(1, delta * 9));
      const turn = across ? Math.PI / 2 : 0;
      if (w.state === 'up') F.up.add(x, 0, z, turn, 1, 1, 1 + Math.sin(t * 2.4 + i) * .1, 0, Math.sin(t * 2.1 + i * 2) * .07);
      if (w.state === 'down') { F.down.add(x, (1 - this.sheetDrop[i]) * .9, z, turn, 1.06); G.add('ring', x, .1, z, 1.2 + Math.sin(t * 7) * .06, '#8affb0', w.timer < 90 && w.timer % 16 < 8 ? .2 : .8, 0, 1.2, 1.3); }
    });
    g.geese.forEach((o, i) => {
      const x = g.x(o.tile) + ox, z = g.y(o.tile) + oz; const f = 900 - o.gone;
      if (o.gone && f < 70) F.goose.add(x + f * .06, .2 + f * .055, z - f * .05, .6, 1.25, 1.25 + Math.sin(t * 40) * .3, 1.25);
      else if (!o.gone) { F.goose.add(x, 0, z, .5 + i * 2, 1.2, .72 + Math.sin(t * 2 + i) * .03, 1.2); const w = (t * .4) % 1; A.add('zzz', x + .35 + w * .2, .75 + w * .6, z, .3, '#ffffff', Math.sin(w * Math.PI) * .9); G.add('ring', x, .045, z, 1, '#ffffff', .5); }
    });
    g.gates.forEach((o, i) => {
      this.gateDown[i] = ease(this.gateDown[i], o.shut ? 1 : 0, Math.min(1, delta * (o.shut ? 24 : 4)));
      const x = g.x(o.tile) + ox, z = g.y(o.tile) + oz; const across = g.type(g.next(o.tile, 0)) !== HOUSE;
      F.bars.add(x, .82 - this.gateDown[i] * .78, z, across ? 0 : Math.PI / 2, 1);
      if (o.shut) G.add('stripe', x, .046, z, across ? .22 : .9, '#ff6a5a', .5 + .3 * Math.sin(t * 8), 0, across ? 1.2 : .3);
      else G.add('arrow', x, .046, z, .5, '#d8e4ff', .5, across ? Math.PI / 2 : 0);
    });
    g.bells.forEach((b, i) => {
      this.bells[i] = b.rest > 750 ? 1 : this.bells[i] * Math.exp(-delta * 1.4);
      const x = g.x(b.tile) + ox, z = g.y(b.tile) + oz;
      F.bell.add(x, 1.32, z, 0, 1.35, 1.35, 1.35, Math.sin(t * 11) * this.bells[i] * .7, 0, b.rest ? '#a89878' : '#ffffff');
      G.add('ring', x, .046, z, 1.1, '#ffd84a', b.rest ? .15 : .7 + .2 * Math.sin(t * 5), 0, 1.1, 1.3);
      if (!b.rest) G.add('glow', x, .045, z, 1.5, '#ffd84a', .4, 0, 1.5, 1.2);
    });

    // ── sparks ──
    this.bits = this.bits.filter(b => {
      b.life -= delta; if (b.life <= 0) return false;
      b.vy -= b.fall * delta; b.x += b.vx * delta; b.y = Math.max(.05, b.y + b.vy * delta); b.z += b.vz * delta; b.turn += b.spin * delta; b.size += b.grow * delta;
      const a = Math.min(1, b.life / b.full * 2);
      (b.glyph === 'ring' ? G : A).add(b.glyph, b.x, b.glyph === 'ring' ? .06 : b.y, b.z, b.size, b.color, a * (b.glyph === 'puff' ? .6 : b.glyph === 'ring' && b.size > 3 ? .4 : 1), b.turn, b.size, b.shine);
      return true;
    });
    for (const f of Object.values(F)) f.end();
    G.end(); A.end();
    this.camera(cx, cz, delta, playing, nearDog, seconds);
  }

  /** The whole quarter where it fits; on small glass the camera leans after the cat. */
  private camera(cx: number, cz: number, delta: number, playing: boolean, nearDog: number, seconds: number): void {
    const { w: W, h: H } = this.round.town;
    const vw = innerWidth, vh = innerHeight;
    const tan = Math.tan(this.view.fov * Math.PI / 360);
    const steep = .98;
    // How far back, and looking where, until the first and last street are both on the glass, clear of the counters.
    const below = Math.sin(steep) / (tan * (1 - 16 / vh)) + Math.cos(steep);
    const above = Math.sin(steep) / (tan * (1 - 2 * (this.safeTop + 4) / vh)) - Math.cos(steep);
    const deep = H + 1.15;
    const middle = H / 2 + .5 - deep * above / (below + above);
    let back = Math.max(deep * above * below / (below + above), (W + 1.3) / (2 * tan * vw / vh) + H / 2 * Math.cos(steep));
    const px = Math.min(64, Math.max(30, Math.min(vw, vh) * .075));
    const limit = vh / (2 * tan * px);
    const seen = Math.min(1, limit / back);
    back = Math.min(back, limit);
    const lean = 1 - seen;
    const move = this.calm ? lean : Math.max(lean, .03);
    this.down = playing || this.down > .99 ? Math.min(1, this.down + delta * 1.7) : this.down;
    const q = this.down * this.down * (3 - 2 * this.down);
    // On the title the cat runs beside the words, not behind them.
    const wide = vw > vh;
    const goalX = ease(wide ? cx + 3.6 : cx, cx * move, q), goalZ = ease(wide ? cz - .6 : cz + .2, cz * move + middle, q);
    const quick = Math.min(1, delta * (q < .1 ? 2.2 : 5));
    if (this.look.lengthSq() === 0) this.look.set(goalX, 0, goalZ);
    this.look.x = ease(this.look.x, goalX, quick); this.look.z = ease(this.look.z, goalZ, quick);
    this.shake *= Math.exp(-delta * 9); this.kick *= Math.exp(-delta * 6); this.punch *= Math.exp(-delta * 5);
    this.near = ease(this.near, nearDog < 2.2 && playing && !this.calm ? .965 : 1, Math.min(1, delta * 4));
    const done = this.round.over ? .8 : 1;
    this.near = ease(this.near, this.round.over ? done : this.near, Math.min(1, delta * 3));
    const d = ease(wide ? 17 : 21, back, q) * this.near * (1 - (this.calm ? 0 : this.punch * .035 + this.kick * .03));
    const pitch = ease(.72, steep, q);
    const swing = (1 - q) * Math.sin(seconds * .13) * .25;
    const jx = this.shake ? Math.sin(this.clock * 71) * this.shake : 0, jz = this.shake ? Math.sin(this.clock * 57 + 1) * this.shake : 0;
    this.view.target.set(this.look.x + jx, 0, this.look.z + jz);
    if (this.round.over) { this.view.target.x = ease(this.view.target.x, cx, .4); this.view.target.z = ease(this.view.target.z, cz, .4); }
    this.view.position.set(this.view.target.x + Math.sin(swing) * d * Math.cos(pitch), d * Math.sin(pitch), this.view.target.z + Math.cos(swing) * d * Math.cos(pitch));
  }
  /** Straight to the playing view, as after a restart. */
  settle(): void { this.down = 1; }
  title(): void { this.down = 0; }
  aim(): THREE.Vector3 { return this.cat.position; }
  static show(stage: Stage): void { world3d.show(stage); }
}
export type { Dir };
