import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAX_FLAMES, UV_SCALE, seeded, shared, spriteMaterial, surfaces, type Surface } from './materials';
import type { Season } from './mood';

export type Tint = string | number | THREE.Color;

export const PALETTE = {
  timber: '#4a3230', timberDark: '#3b2c33', wood: '#8a6248', woodLight: '#a8784a', woodDark: '#5a4038',
  stone: '#978c9a', stoneLight: '#b5a8a8', stoneDark: '#6d6474', iron: '#2c2434', gold: '#e8c060',
  plaster: ['#ead3a8', '#e0c09a', '#d9c8b0', '#e6c8a0', '#cfae98', '#dcd0c0'],
  roof: ['#a8553f', '#8c4a48', '#7a5068', '#5f5a80', '#96604a', '#6a5575', '#b0673f'],
  cloth: ['#c0453a', '#3f6d9c', '#d99a30', '#5a8a50', '#a04a7c'],
  fruit: ['#d9482f', '#e8a030', '#7aa040', '#c86a8a', '#e8d070'],
};

export const SEASON_COLORS: Record<Season, { ground: string[]; leaves: string[] }> = {
  spring: { ground: ['#7fa35a', '#8fb565'], leaves: ['#f0a8c0', '#e88fb0', '#8fbf62', '#f6c6d4'] },
  summer: { ground: ['#5f8f4a', '#74a052'], leaves: ['#3f7a45', '#4f8f48', '#66a050', '#37694a'] },
  autumn: { ground: ['#8f8a4a', '#a08a45'], leaves: ['#d9762e', '#c4502c', '#e8a83a', '#a8432e'] },
  winter: { ground: ['#7c8a70', '#8a9078'], leaves: ['#5c5a66', '#6d6470', '#4d5a5c', '#6a6a70'] },
};

interface Lamp { x: number; y: number; z: number; power: number; radius: number; color: THREE.Color; ground: number }

/** A light that can move or be switched on and off after the stage is built. */
export interface Flame { position: THREE.Vector3; color: THREE.Color; power: number; radius: number; flicker: number; on: boolean }

/**
 * Builds a scene out of little parts and then welds everything that shares a
 * surface into one mesh, so a whole street costs about ten draw calls.
 *
 * Units: 1 is roughly a cat's length. Y is up, +Z is towards the viewer.
 */
export class Kit {
  readonly group = new THREE.Group();
  readonly flames: Flame[] = [];
  readonly rand: () => number;
  private readonly parts = new Map<Surface, THREE.BufferGeometry[]>();
  private readonly lamps: Lamp[] = [];
  private readonly smokeAt: THREE.Vector3[] = [];
  private readonly at = new THREE.Matrix4();
  private readonly stack: THREE.Matrix4[] = [];

  constructor(seed = 11, readonly season: Season = 'autumn') { this.rand = seeded(seed); }

  // ── randomness ──
  range(a: number, b: number): number { return a + (b - a) * this.rand(); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.rand() * list.length)]; }
  /** A slightly different shade of a colour, so repeats never look stamped. */
  shade(c: Tint, amount = .05): THREE.Color {
    return new THREE.Color(c).offsetHSL(this.range(-.015, .015), this.range(-.04, .04), this.range(-amount, amount));
  }

  // ── placement: everything drawn inside `put` is relative to that spot ──
  put(x: number, y: number, z: number, turn: number, draw: () => void, scale = 1): void {
    this.stack.push(this.at.clone());
    this.at.multiply(new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y, z));
    draw();
    this.at.copy(this.stack.pop()!);
  }

  // ── primitives. `y` is always the BOTTOM of the part ──
  add(surface: Surface, geometry: THREE.BufferGeometry, tint: Tint, m?: THREE.Matrix4, keepUv = false): void {
    let g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (m) g = g.applyMatrix4(m);
    if (!keepUv && surface !== 'window') {
      g.computeVertexNormals();
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const uv = new Float32Array(p.count * 2);
      const q = UV_SCALE[surface] ?? .2;
      for (let i = 0; i < p.count; i++) {
        const ax = Math.abs(n.getX(i));
        const ay = Math.abs(n.getY(i));
        const az = Math.abs(n.getZ(i));
        uv[i * 2] = (ay > .7 || az >= ax ? p.getX(i) : p.getZ(i)) * q;
        uv[i * 2 + 1] = (ay > .7 ? p.getZ(i) : p.getY(i)) * q;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    const c = new THREE.Color(tint);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) { colors[i] = c.r; colors[i + 1] = c.g; colors[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.push(surface, g);
  }
  /** Add geometry that already carries its own vertex colours. */
  addColored(surface: Surface, g: THREE.BufferGeometry): void { this.push(surface, g); }
  private push(surface: Surface, g: THREE.BufferGeometry): void {
    g.applyMatrix4(this.at);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!this.parts.has(surface)) this.parts.set(surface, []);
    this.parts.get(surface)!.push(g);
  }
  static m(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
    return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
  }
  box(surface: Surface, tint: Tint, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): void {
    this.add(surface, new THREE.BoxGeometry(w, h, d), tint, Kit.m(x, y + h / 2, z, rx, ry, rz));
  }
  /** Cylinder or cone: `r` at the bottom, `top` at the top. */
  cone(surface: Surface, tint: Tint, r: number, h: number, sides: number, x = 0, y = 0, z = 0, turn = 0, top = 0): void {
    this.add(surface, new THREE.CylinderGeometry(top, r, h, sides), tint, Kit.m(x, y + h / 2, z, 0, turn));
  }
  ball(surface: Surface, tint: Tint, r: number, x = 0, y = 0, z = 0, detail = 0): void {
    this.add(surface, new THREE.IcosahedronGeometry(r, detail), tint, Kit.m(x, y, z));
  }
  /** Flat ground patch with its corner lit by the baked lamps like anything else. */
  floor(surface: Surface, tint: Tint, w: number, d: number, x = 0, y = 0, z = 0): void {
    const g = new THREE.PlaneGeometry(w, d, Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(d / 2)));
    this.add(surface, g, tint, Kit.m(x, y, z, -Math.PI / 2));
  }
  /** Window pane. It glows once the evening passes `lightsAt` (0..1.2). */
  window(w: number, h: number, x: number, y: number, z: number, turn = 0, lightsAt = this.range(.25, 1.25), bars = true): void {
    this.add('window', new THREE.PlaneGeometry(w, h), new THREE.Color(lightsAt, this.rand(), bars ? 1 : 0), Kit.m(x, y + h / 2, z, 0, turn), true);
  }

  // ── light ──
  /** Fixed light, baked into the lamp map. Free at run time: use as many as you like. */
  light(x: number, y: number, z: number, power = 1, radius = 6, color: Tint = '#ffae5c'): void {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.at);
    const base = new THREE.Vector3(x, 0, z).applyMatrix4(this.at);
    this.lamps.push({ x: v.x, y: v.y, z: v.z, power, radius, color: new THREE.Color(color), ground: Math.max(0, base.y) });
  }
  /** Light that can move, flicker or go out. At most ten per stage. */
  flame(x: number, y: number, z: number, power = 1.4, radius = 5, color: Tint = '#ffae5c'): Flame {
    if (this.flames.length >= MAX_FLAMES) throw new Error('A stage can have at most ten moving lights');
    const f: Flame = { position: new THREE.Vector3(x, y, z).applyMatrix4(this.at), color: new THREE.Color(color), power, radius, flicker: .12, on: true };
    this.flames.push(f);
    return f;
  }

  // ── props ──
  lampPost(x: number, z: number, y = 0, height = 2.3): void {
    this.box('flat', PALETTE.iron, .14, height, .14, x, y, z);
    this.box('window', new THREE.Color(.3, .9, 0), .42, .5, .42, x, y + height, z);
    this.cone('flat', PALETTE.iron, .4, .3, 4, x, y + height + .5, z, Math.PI / 4);
    this.put(x, y, z, 0, () => this.light(0, height + .2, 0, 1, 7));
  }
  candle(x: number, y: number, z: number, height = .5, power = .6): void {
    this.cone('flat', '#efe2c4', .1, height, 6, x, y, z, 0, .09);
    this.add('glow', new THREE.ConeGeometry(.08, .26, 5), '#ffc860', Kit.m(x, y + height + .13, z));
    this.light(x, y + height + .2, z, power, 3.4);
  }
  wallTorch(x: number, y: number, z: number, turn = 0): void {
    this.put(x, y, z, turn, () => {
      this.box('flat', PALETTE.iron, .12, .5, .3, 0, 0, .15);
      this.add('glow', new THREE.ConeGeometry(.16, .5, 5), '#ffb040', Kit.m(0, .75, .3));
      this.light(0, .7, .4, .9, 5);
    });
  }
  barrel(x: number, z: number, y = 0, s = 1): void {
    this.cone('plank', this.shade(PALETTE.wood), .42 * s, .5 * s, 10, x, y, z, 0, .5 * s);
    this.cone('plank', this.shade(PALETTE.wood), .5 * s, .5 * s, 10, x, y + .5 * s, z, 0, .42 * s);
    this.cone('flat', PALETTE.iron, .5 * s, .08 * s, 10, x, y + .2 * s, z, 0, .5 * s);
    this.cone('flat', PALETTE.iron, .5 * s, .08 * s, 10, x, y + .74 * s, z, 0, .5 * s);
  }
  crate(x: number, z: number, y = 0, s = .85, turn = this.range(-.2, .2)): void {
    this.put(x, y, z, turn, () => {
      this.box('plank', this.shade(PALETTE.woodLight), s, s, s);
      const e = s * .12;
      for (const a of [-1, 1]) for (const b of [-1, 1]) this.box('flat', PALETTE.woodDark, e, s * 1.02, e, a * (s - e * .8) / 2, 0, b * (s - e * .8) / 2);
      for (const b of [-1, 1]) { this.box('flat', PALETTE.woodDark, s * 1.02, e, e, 0, s - e, b * (s - e * .8) / 2); this.box('flat', PALETTE.woodDark, e, e, s * 1.02, b * (s - e * .8) / 2, s - e, 0); }
    });
  }
  sack(x: number, z: number, y = 0, s = 1, tint: Tint = '#c9b08a'): void {
    const c = this.shade(tint);
    this.add('flat', new THREE.IcosahedronGeometry(.42 * s, 1), c, new THREE.Matrix4().makeScale(1, .95, .85).setPosition(x, y + .34 * s, z));
    this.cone('flat', c, .1 * s, .25 * s, 6, x, y + .68 * s, z, 0, .2 * s);
  }
  basket(x: number, z: number, y = 0, fill: Tint | null = null): void {
    this.cone('plank', this.shade('#b58a55'), .3, .32, 9, x, y, z, 0, .42);
    const c = fill ?? this.pick(PALETTE.fruit);
    for (let i = 0; i < 6; i++) this.ball('flat', this.shade(c), .15, x + this.range(-.22, .22), y + .36, z + this.range(-.22, .22));
  }
  stall(x: number, z: number, turn = 0, cloth: Tint = this.pick(PALETTE.cloth), y = 0): void {
    this.put(x, y, z, turn, () => {
      this.box('plank', PALETTE.wood, 2.4, .85, 1.2);
      for (const a of [-1, 1]) for (const b of [-1, 1]) this.box('flat', PALETTE.woodDark, .12, 2.2, .12, a * 1.15, 0, b * .75);
      for (let i = 0; i < 6; i++) for (const q of [1, -1]) this.add('flat', new THREE.BoxGeometry(.45, .1, 1.15), i % 2 ? cloth : '#f0e4cc', Kit.m(-1.12 + i * .45, 2.45, q * .5, q * .5));
      for (let i = 0; i < 9; i++) this.ball('flat', this.pick(PALETTE.fruit), .19, -1 + i * .25, .98, this.range(-.3, .45));
      this.box('window', new THREE.Color(.3, .8, 0), .28, .34, .28, 1, 1.75, .8);
      this.light(.8, 1.7, 1.3, .8, 5);
    }, 1.05);
  }
  tree(x: number, z: number, y = 0, s = 1, kind: 'leaf' | 'pine' = this.rand() < .4 ? 'pine' : 'leaf'): void {
    const leaves = SEASON_COLORS[this.season].leaves;
    this.put(x, y - .1, z, this.range(0, 6), () => {
      if (kind === 'pine') {
        const c = this.shade(this.season === 'autumn' ? '#4f6a4a' : '#3a6650', .03);
        this.box('flat', PALETTE.timber, .3, 1, .3);
        for (let i = 0; i < 3; i++) this.cone('flat', c, 1.4 - i * .35, 1.7, 7, 0, .8 + i * 1.05, 0, i);
        return;
      }
      this.box('flat', '#54383a', .35, 1.8, .35);
      if (this.season === 'winter') {
        for (let i = 0; i < 7; i++) this.box('flat', '#54383a', .13, 1.7, .13, this.range(-.3, .3), 1.4, this.range(-.3, .3), this.range(-.8, .8), 0, this.range(-.8, .8));
      } else {
        const c = this.pick(leaves);
        for (let i = 0; i < 5; i++) this.ball('flat', this.shade(c), this.range(.7, 1.1), this.range(-.7, .7), 2.2 + this.range(-.3, .9), this.range(-.7, .7), 1);
      }
    }, s);
  }
  bush(x: number, z: number, y = 0, s = 1): void {
    const c = this.season === 'winter' ? '#5f6a5c' : this.season === 'autumn' ? '#8a7a3c' : '#4f8f48';
    for (let i = 0; i < 4; i++) this.ball('flat', this.shade(c), this.range(.3, .5) * s, x + this.range(-.4, .4) * s, y + .3 * s, z + this.range(-.3, .3) * s, 1);
  }
  rock(x: number, z: number, y = 0, s = 1): void {
    this.add('flat', new THREE.DodecahedronGeometry(.45 * s, 0), this.shade(PALETTE.stone), Kit.m(x, y + .2 * s, z, this.range(0, 3), this.range(0, 3)));
  }
  fence(x0: number, z0: number, x1: number, z1: number, y = 0): void {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(length / 1.1));
    const turn = Math.atan2(-(z1 - z0), x1 - x0);
    this.put(x0, y, z0, turn, () => {
      for (let i = 0; i <= n; i++) this.box('flat', PALETTE.woodDark, .14, .95, .14, length * i / n, 0, 0);
      for (const h of [.35, .7]) this.box('plank', PALETTE.wood, length, .12, .07, length / 2, h, 0);
    });
  }
  /** Dressed stone wall with battlements, from one point to another. */
  rampart(x0: number, z0: number, x1: number, z1: number, height = 3.6, y = 0): void {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(length / 1.4));
    this.put(x0, y, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
      this.box('stone', PALETTE.stone, length, height + 1, 1.1, length / 2, -1, 0);
      for (let i = 0; i < n; i++) this.box('stone', this.shade('#a89ca6', .02), .75, .7, 1.25, length * (i + .5) / n, height, 0);
    });
  }
  tower(x: number, z: number, y = 0, radius = 2.1, height = 6, roof: Tint = this.pick(PALETTE.roof)): void {
    this.put(x, y, z, .3, () => {
      this.cone('stone', PALETTE.stone, radius, height + 2.5, 10, 0, -2.5, 0, 0, radius * .93);
      this.cone('stone', '#a89ca6', radius * 1.17, .9, 10, 0, height - .4, 0, 0, radius * 1.17);
      this.cone('roof', roof, radius * 1.33, radius * 2, 10, 0, height + .5, 0);
      this.box('flat', PALETTE.woodDark, .1, 1.8, .1, 0, height + radius * 2 + .3, 0);
      this.box('flat', '#d9a03c', .9, .5, .05, .5, height + radius * 2 + 1.4, 0);
      for (let a = 0; a < 5; a++) { const t = a * Math.PI / 2.5; this.window(.4, .9, Math.sin(t) * radius * .99, height * .55, Math.cos(t) * radius * .99, t, this.range(.3, .7), false); }
    });
  }
  /** Pitched roof with the ridge along X, sitting at height `y`. */
  gable(w: number, d: number, rise: number, y: number, roof: Tint, wall: Tint, overhang = .45): void {
    const a = Math.hypot(d / 2, rise);
    const slope = 1 + overhang / a;
    const hw = w / 2 + overhang;
    const dz = d / 2 * slope;
    const y0 = y + rise - rise * slope;
    const thick = .22;
    type P = [number, number, number];
    for (const side of [1, -1]) {
      const top: P[] = [[-hw, y0 + thick, side * dz], [hw, y0 + thick, side * dz], [hw, y + rise + thick, 0], [-hw, y + rise + thick, 0]];
      const under = top.map(q => [q[0], q[1] - thick, q[2]] as P);
      const quad = (p: P, q: P, r: P, s: P) => side > 0 ? [...p, ...q, ...r, ...p, ...r, ...s] : [...p, ...r, ...q, ...p, ...s, ...r];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(quad(top[0], top[1], top[2], top[3]), 3));
      const L = a * slope * .3;
      const W = w * .3;
      const o = this.rand();
      g.setAttribute('uv', new THREE.Float32BufferAttribute(side > 0 ? [o, 0, o + W, 0, o + W, L, o, 0, o + W, L, o, L] : [o, 0, o + W, L, o + W, 0, o, 0, o, L, o + W, L], 2));
      g.computeVertexNormals();
      this.add('roof', g, roof, undefined, true);
      const edge = new THREE.BufferGeometry();
      edge.setAttribute('position', new THREE.Float32BufferAttribute([...quad(under[0], under[1], top[1], top[0]), ...quad(under[1], under[2], top[2], top[1]), ...quad(under[3], under[0], top[0], top[3])], 3));
      this.add('flat', edge, PALETTE.timberDark);
    }
    this.box('flat', new THREE.Color(roof).multiplyScalar(.75), w + overhang * 2, .16, .3, 0, y + rise + .1, 0);
    const ends = new THREE.BufferGeometry();
    const X = w / 2;
    ends.setAttribute('position', new THREE.Float32BufferAttribute([X, y, d / 2, X, y, -d / 2, X, y + rise, 0, -X, y, -d / 2, -X, y, d / 2, -X, y + rise, 0], 3));
    this.add('plaster', ends, wall);
  }
  /**
   * Half-timbered house: stone ground floor, jettied upper floors, chimney.
   * Door and shop window face +Z. Returns the height of the ridge.
   */
  house(x: number, z: number, options: {
    y?: number; turn?: number; w?: number; d?: number; floors?: number; wall?: Tint; roof?: Tint; awning?: Tint | null; smoke?: boolean; door?: boolean;
  } = {}): number {
    const w = options.w ?? this.range(3.3, 4.3);
    const d = options.d ?? this.range(3.2, 3.9);
    const floors = options.floors ?? this.pick([2, 3, 3]);
    const wall = this.shade(options.wall ?? this.pick(PALETTE.plaster));
    const roof = this.shade(options.roof ?? this.pick(PALETTE.roof));
    const ground = 1.7;
    let top = 0;
    this.put(x, options.y ?? 0, z, options.turn ?? 0, () => {
      this.box('stone', this.shade('#9a8f96'), w, ground + 2, d, 0, -2, 0);
      let Y = ground;
      let W = w;
      let D = d;
      for (let f = 1; f < floors; f++) {
        W += .35; D += .35;
        const H = 1.65;
        this.box('plaster', wall, W, H, D, 0, Y, 0);
        for (let side = 0; side < 4; side++) {
          const L = side % 2 ? D : W;
          const out = (side % 2 ? W : D) / 2;
          const turn = new THREE.Matrix4().makeRotationY(side * Math.PI / 2);
          const beam = (bw: number, bh: number, px: number, py: number, rz = 0) =>
            this.add('flat', new THREE.BoxGeometry(bw, bh, .12), PALETTE.timber, turn.clone().multiply(Kit.m(px, Y + py, out + .03, 0, 0, rz)));
          beam(L + .12, .2, 0, .06); beam(L + .12, .17, 0, H - .08);
          const n = Math.max(2, Math.round(L / 1.25));
          for (let i = 0; i <= n; i++) beam(.17, H, -L / 2 + L * i / n, H / 2);
          for (let i = 0; i < n; i++) {
            const cx = -L / 2 + L * (i + .5) / n;
            if ((i + f + side) % 2 === 0 || n < 3) {
              this.add('window', new THREE.PlaneGeometry(.68, .92), new THREE.Color(this.range(.2, 1.2), this.rand(), 1), turn.clone().multiply(Kit.m(cx, Y + H * .54, out + .06)), true);
              beam(.86, .12, cx, H * .54 - .52);
            } else beam(.13, H * 1.08, cx, H / 2, (i % 2 ? 1 : -1) * .62);
          }
        }
        Y += H;
      }
      const rise = D * this.range(.72, .9);
      this.gable(W, D, rise, Y, roof, wall);
      for (const sg of [1, -1]) {
        for (const q of [-1, 1]) this.box('flat', PALETTE.timber, .1, .16, Math.hypot(D / 2, rise) * .98, sg * (W / 2 + .03), Y + rise / 2 - .12, q * D / 4, q * Math.atan2(rise, D / 2));
        this.box('flat', PALETTE.timber, .1, rise * .9, .16, sg * (W / 2 + .03), Y, 0);
        this.window(.6, .8, sg * (W / 2 + .1), Y + rise * .2, 0, sg * Math.PI / 2);
      }
      if (options.door !== false) {
        this.door(-w * .22, d / 2);
        this.window(1, .85, w * .2, .53, d / 2 + .05, 0, this.range(.2, .7));
        this.box('flat', PALETTE.timber, 1.25, .14, .3, w * .2, .41, d / 2);
        if (options.awning) this.box('flat', options.awning, 1.7, .1, .9, w * .2, 1.5, d / 2 + .4, .5);
      }
      const cx = this.range(-.3, .3) * w;
      this.box('stone', '#8a7078', .6, rise * .6 + 1, .6, cx, Y + rise * .45, -D * .2);
      this.box('flat', '#54424c', .78, .16, .78, cx, Y + rise * 1.05 + 1, -D * .2);
      if (options.smoke ?? this.rand() < .45) this.smoke(cx, Y + rise * 1.05 + 1.3, -D * .2);
      if (this.rand() < .3 && this.season !== 'winter') for (let i = 0; i < 7; i++) this.ball('flat', this.shade(this.pick(SEASON_COLORS[this.season].leaves)), this.range(.3, .5), -w / 2 + this.range(0, .8), this.range(.2, 2.6), d / 2 + .1);
      top = Y + rise;
    });
    return top;
  }
  door(x: number, z: number, y = 0, w = .95, h = 1.45, tint: Tint = '#7a4a30'): void {
    this.box('flat', '#38262a', w, h, .14, x, y, z);
    this.box('plank', tint, w * .74, h * .86, .2, x, y, z);
    this.box('flat', PALETTE.gold, .08, .08, .06, x + w * .22, y + h * .42, z + .12);
  }
  smoke(x: number, y: number, z: number): void { this.smokeAt.push(new THREE.Vector3(x, y, z).applyMatrix4(this.at)); }

  // ── interiors ──
  table(x: number, z: number, w = 2, d = 1, y = 0, h = .75): void {
    this.box('plank', PALETTE.wood, w, .12, d, x, y + h, z);
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.box('flat', PALETTE.woodDark, .14, h, .14, x + a * (w / 2 - .15), y, z + b * (d / 2 - .15));
  }
  bench(x: number, z: number, w = 1.8, turn = 0, y = 0): void {
    this.put(x, y, z, turn, () => { this.box('plank', PALETTE.woodLight, w, .1, .4, 0, .4, 0); for (const a of [-1, 1]) this.box('flat', PALETTE.woodDark, .12, .4, .34, a * (w / 2 - .15)); });
  }
  shelf(x: number, z: number, w = 2.4, turn = 0, y = 0, rows = 3): void {
    this.put(x, y, z, turn, () => {
      const h = rows * .8 + .1;
      this.box('plank', PALETTE.woodDark, w, h, .1, 0, 0, -.22);
      for (const a of [-1, 1]) this.box('plank', PALETTE.wood, .1, h, .5, a * w / 2);
      for (let r = 0; r <= rows; r++) this.box('plank', PALETTE.wood, w, .08, .5, 0, r * .8);
      for (let r = 0; r < rows; r++) for (let q = -w / 2 + .25; q < w / 2 - .15; q += this.range(.26, .5)) {
        const c = this.shade(this.pick([...PALETTE.cloth, '#c9b08a', '#7d8a90', '#d9c8b0']));
        if (this.rand() < .5) this.cone('flat', c, .12, this.range(.25, .45), 7, q, r * .8 + .08, 0, 0, .09); else this.box('flat', c, .16, this.range(.3, .5), .3, q, r * .8 + .08);
      }
    });
  }
  hearth(x: number, z: number, turn = 0, y = 0): void {
    this.put(x, y, z, turn, () => {
      for (const a of [-1, 1]) this.box('stone', PALETTE.stoneDark, .6, 1.7, 1, a * 1.1);
      this.box('stone', PALETTE.stoneDark, 2.8, .6, 1.05, 0, 1.7, 0);
      this.box('stone', PALETTE.stoneDark, 1.6, 3, .8, 0, 2.3, -.1);
      this.box('flat', '#1c1418', 1.6, 1.7, .1, 0, 0, -.4);
      for (const a of [-.3, .1, .35]) this.box('flat', '#4a2c22', .7, .16, .16, a * .5, .05, .1 + a * .2, 0, a * 2);
      for (let i = 0; i < 5; i++) this.add('glow', new THREE.ConeGeometry(.2, this.range(.5, .95), 5), i % 2 ? '#ffb040' : '#ff7a28', Kit.m(-.45 + i * .22, .5, .1 + (i % 2) * .12));
      this.light(0, .8, .9, 2, 8, '#ff8a34');
    });
  }
  rug(x: number, z: number, w = 3, d = 2, tint: Tint = '#8a3040', y = 0): void {
    this.box('flat', tint, w, .04, d, x, y, z);
    this.box('flat', PALETTE.gold, w * .88, .045, d * .84, x, y, z);
    this.box('flat', tint, w * .82, .05, d * .76, x, y, z);
  }
  banner(x: number, y: number, z: number, tint: Tint = '#a8323a', w = .9, h = 1.9): void {
    this.box('flat', PALETTE.woodDark, w + .3, .1, .1, x, y + h, z);
    this.box('flat', tint, w, h, .06, x, y, z);
    this.box('flat', PALETTE.gold, w * .4, w * .4, .08, x, y + h * .5, z, 0, 0, Math.PI / 4);
  }

  /** A pixel sprite standing upright in the world, anchored at its feet. */
  static sprite(url: string, w: number, h = w): THREE.Mesh {
    const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
    const mesh = new THREE.Mesh(g, spriteMaterial(url));
    mesh.castShadow = false;
    return mesh;
  }

  /** Weld the parts, bake the lamps and hand back a finished group. */
  finish(): THREE.Group {
    const library = surfaces();
    for (const [surface, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), library[surface]);
      mesh.name = surface;
      mesh.castShadow = surface !== 'window' && surface !== 'glow' && surface !== 'water';
      mesh.receiveShadow = true;
      this.group.add(mesh);
      for (const g of list) g.dispose();
    }
    this.parts.clear();
    if (this.smokeAt.length) this.group.add(this.buildSmoke());
    this.group.userData.glow = this.bakeLamps();
    return this.group;
  }

  private buildSmoke(): THREE.InstancedMesh {
    const each = 7;
    const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#b9a8c8', transparent: true, opacity: .06, depthWrite: false }), this.smokeAt.length * each);
    mesh.name = 'smoke';
    mesh.frustumCulled = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    mesh.userData.tick = (t: number) => {
      this.smokeAt.forEach((v, i) => {
        for (let k = 0; k < each; k++) {
          const a = ((k + (i * 3.7) % 1) / each + t * .06) % 1;
          const s = a > .95 ? 0 : .2 + a * .6;
          m.compose(new THREE.Vector3(v.x + a * a * 4 + Math.sin(a * 7 + t) * .2, v.y + a * 5, v.z - a), q, new THREE.Vector3(s, s, s));
          mesh.setMatrixAt(i * each + k, m);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    mesh.userData.tick(0);
    return mesh;
  }

  /** One small top-down picture of all lamp light: every surface samples it. */
  private bakeLamps(): { texture: THREE.DataTexture; rect: THREE.Vector4 } {
    const bounds = new THREE.Box3();
    for (const l of this.lamps) bounds.expandByPoint(new THREE.Vector3(l.x, 0, l.z)).expandByPoint(new THREE.Vector3(l.x - l.radius, 0, l.z - l.radius)).expandByPoint(new THREE.Vector3(l.x + l.radius, 0, l.z + l.radius));
    if (bounds.isEmpty()) bounds.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 0, 1));
    const N = 192;
    const w = bounds.max.x - bounds.min.x;
    const d = bounds.max.z - bounds.min.z;
    const sum = new Float32Array(N * N * 5);
    for (const l of this.lamps) {
      const x0 = Math.max(1, Math.floor((l.x - l.radius - bounds.min.x) / w * N));
      const x1 = Math.min(N - 2, Math.ceil((l.x + l.radius - bounds.min.x) / w * N));
      const z0 = Math.max(1, Math.floor((l.z - l.radius - bounds.min.z) / d * N));
      const z1 = Math.min(N - 2, Math.ceil((l.z + l.radius - bounds.min.z) / d * N));
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
        const r = Math.hypot(bounds.min.x + (i + .5) / N * w - l.x, bounds.min.z + (j + .5) / N * d - l.z) / l.radius;
        if (r >= 1) continue;
        const k = (1 - r) * (1 - r) * l.power * 1.5;
        const o = (j * N + i) * 5;
        sum[o] += l.color.r * k; sum[o + 1] += l.color.g * k; sum[o + 2] += l.color.b * k;
        sum[o + 3] += l.ground * k; sum[o + 4] += k;
      }
    }
    const data = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      const o = i * 5;
      for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.min(255, Math.sqrt(sum[o + c] / 4) * 255);
      data[i * 4 + 3] = sum[o + 4] ? Math.min(255, sum[o + 3] / sum[o + 4] / 32 * 255) : 0;
    }
    const texture = new THREE.DataTexture(data, N, N);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return { texture, rect: new THREE.Vector4(bounds.min.x, bounds.min.z, 1 / w, 1 / d) };
  }
}

export { shared };
