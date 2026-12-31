import * as THREE from 'three';
import { world3d, type FreeView, type Stage } from '../../../src/world3d/engine';
import { shared, spriteMaterial } from '../../../src/world3d/materials';
import type { Flame } from '../../../src/world3d/kit';
import { cat as makeCat, type Breed, type Cat as Puppet } from '../../shell/cat';
import ratUrl from '../../../public/assets/sprites/rat.png?inline';
import { CAT_R, Round, SLING, type Ev, type Thing } from './rules';
import { MOODS, MOONS, place } from './scene';
import * as S from './shapes';
import { Weld } from './weld';

const TAU = Math.PI * 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const TINT: Record<Breed, string> = { wildcat: '#ffb45e', russian_blue: '#8fc7ff', siamese: '#fff0c8', maine_coon: '#ff8a4a', tuxedo: '#e8a8ff', bengal: '#ffd83e' };

/** Splinters, sparks, dust and the dots of a flight path: one mesh for all of them. */
class Bits {
  readonly mesh: THREE.InstancedMesh;
  private readonly p: { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; life: number; age: number; g: number; spin: number; c: THREE.Color; long: number }[] = [];
  private next = 0; private used = 0;
  private readonly o = new THREE.Object3D();
  constructor(readonly size = 520, readonly loose = 340) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), size);
    this.mesh.setColorAt(0, new THREE.Color());
    this.mesh.frustumCulled = false; this.mesh.userData.keep = true;
    for (let i = 0; i < loose; i++) this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, life: 0, age: 1, g: 0, spin: 0, c: new THREE.Color(), long: 1 });
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, life: number, color: string, g = 14, long = 1): void {
    const q = this.p[this.next = (this.next + 1) % this.loose];
    q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.s = s; q.life = life; q.age = 0; q.g = g; q.spin = Math.random() * 12 - 6; q.c.set(color); q.long = long;
  }
  burst(x: number, y: number, n: number, speed: number, s: number, life: number, colors: string[], g = 14, long = 1): void {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = speed * (.35 + Math.random() * .65); this.add(x, y, .3 + Math.random() * .5, Math.cos(a) * v, Math.sin(a) * v + speed * .25, Math.random() * v * .5, s * (.6 + Math.random() * .8), life * (.6 + Math.random() * .6), colors[i % colors.length], g, long); }
  }
  begin(delta: number): void {
    this.used = 0;
    for (const q of this.p) {
      if (q.age >= q.life) continue;
      q.age += delta; q.vy -= q.g * delta; q.x += q.vx * delta; q.y += q.vy * delta; q.z += q.vz * delta;
      const k = 1 - q.age / q.life;
      if (k > 0) this.dot(q.x, q.y, q.z, q.s * Math.min(1, k * 2), q.c, q.age * q.spin, q.long);
    }
  }
  dot(x: number, y: number, z: number, s: number, c: THREE.Color, turn = 0, long = 1): void {
    if (this.used >= this.size) return;
    this.o.position.set(x, y, z); this.o.rotation.set(turn, turn * .7, turn); this.o.scale.set(s * long, s, s); this.o.updateMatrix();
    this.mesh.setMatrixAt(this.used, this.o.matrix); this.mesh.setColorAt(this.used++, c);
  }
  end(): void { this.mesh.count = this.used; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
}

/** Rats share one picture, given a pale edge so that they stand out from any wall. */
class Rats {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly at = new Float32Array(16 * 18); private readonly uv = new Float32Array(16 * 12); private used = 0;
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.at, 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2));
    const n = new Float32Array(16 * 18); for (let i = 2; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    this.mesh = new THREE.Mesh(g, spriteMaterial(ratUrl));
    this.mesh.frustumCulled = false; this.mesh.userData.keep = true;
    const image = new Image();
    image.onload = () => {
      const N = image.width, c = document.createElement('canvas'); c.width = c.height = N + 2;
      const d = c.getContext('2d')!;
      for (const [x, y] of [[0, 1], [2, 1], [1, 0], [1, 2]]) d.drawImage(image, x, y);
      d.globalCompositeOperation = 'source-in'; d.fillStyle = '#ffe9c4'; d.fillRect(0, 0, N + 2, N + 2);
      d.globalCompositeOperation = 'source-over'; d.filter = 'brightness(1.5) saturate(1.15)'; d.drawImage(image, 1, 1);
      this.mesh.material = spriteMaterial(c.toDataURL());
    };
    image.src = ratUrl;
  }
  begin(): void { this.used = 0; }
  /** How far the camera stands to the side: pictures turn half-way to meet it. */
  turn = 0;
  add(x: number, y: number, z: number, w: number, h: number, a: number, left: boolean): void {
    if (this.used >= 16) return;
    const tc = Math.cos(this.turn), ts = Math.sin(this.turn);
    const c = Math.cos(a), s = Math.sin(a), o = this.used++;
    [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => {
      const px = u * w / 2, py = v * h / 2, k = o * 18 + i * 3;
      const X = px * c - py * s;
      this.at[k] = x + X * tc; this.at[k + 1] = y + px * s + py * c; this.at[k + 2] = z - X * ts;
      this.uv[o * 12 + i * 2] = (left ? u : -u) * .5 + .5; this.uv[o * 12 + i * 2 + 1] = v * .5 + .5;
    });
  }
  end(): void { const g = this.mesh.geometry; g.setDrawRange(0, this.used * 6); g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true; }
}

interface Ghost { x: number; y: number; vx: number; vy: number; age: number; size: number; king: boolean }
export type Shot = 'title' | 'look' | 'aim' | 'fly' | 'win';

export class View {
  readonly stage: Stage;
  readonly bits = new Bits();
  private readonly lens: FreeView = { kind: 'free', fov: 26, position: new THREE.Vector3(), target: new THREE.Vector3() };
  private readonly weld = new Weld();
  /** What never moves during a round is stamped once, when the round begins. */
  private readonly fixed = new Weld();
  private readonly rats = new Rats();
  private readonly root = new THREE.Group();
  private readonly places: (THREE.Group | undefined)[] = [];
  private here = -1;
  private readonly flames: Flame[] = Array.from({ length: 8 }, () => ({ position: new THREE.Vector3(), color: new THREE.Color('#ff9a40'), power: 0, radius: 6, flicker: .25, on: false }));
  private readonly puppets = new Map<string, Puppet>();
  private ghosts: Ghost[] = [];
  private leavers: { breed: Breed; key: string; x: number; y: number; vx: number; vy: number; z: number; age: number }[] = [];
  private rings: { x: number; y: number; r: number; max: number; c: THREE.Color; age: number }[] = [];
  private flashes: { x: number; y: number; power: number; age: number; color: string }[] = [];
  private bounce = new Map<number, number>();
  trail: { x: number; y: number }[] = [];
  private old: { x: number; y: number }[] = [];
  private readonly cam = { x: 5, y: 3, h: 12, vx: 0, vy: 0, vh: 0 };
  private kick = 0; private clock = 0; private wide = 1.6;
  shot: Shot = 'title';
  /** Where the cat is held in the sling, and how the band shivers after a shot. */
  pull = { x: 0, y: 0 };
  private recoil = 0; private recoilX = 0; private recoilY = 0; private sprung = 0;
  path: { x: number; y: number }[] = [];
  focus: { x: number; y: number } | null = null;
  private readonly white = new THREE.Color('#fff6da');
  private readonly dim = new THREE.Color('#e8a860');
  private readonly dark = new THREE.Color('#2a1836');
  private readonly gold = new THREE.Color('#ffd35a');

  constructor(private readonly calm: boolean) {
    this.root.add(this.fixed.group, this.weld.group, this.rats.mesh, this.bits.mesh);
    this.stage = { group: this.root, view: this.lens, mood: MOODS[0], flames: this.flames, keep: true, moon: MOONS[0], shadow: { center: new THREE.Vector3(6, 3, 0), size: 13 } };
  }
  private puppet(key: string, breed: Breed, height: number): Puppet {
    let p = this.puppets.get(key);
    if (!p) { p = makeCat(breed, { height }); this.puppets.set(key, p); this.root.add(p.mesh); }
    p.mesh.visible = true;
    p.mesh.rotation.y = this.turn * .8;
    return p;
  }
  private readonly edged = new WeakSet<THREE.Texture>();
  /** Give a cat's picture a bright edge, once, so that dark fur reads against a dark town. */
  private edge(p: Puppet): void {
    const m = ((p.mesh.children[0].children[0] as THREE.Mesh).material as THREE.MeshLambertMaterial).map;
    const image = m?.image as HTMLImageElement | undefined;
    if (!m || this.edged.has(m) || !image?.width) return;
    this.edged.add(m);
    const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
    const d = c.getContext('2d')!;
    for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) d.drawImage(image, x, y);
    d.globalCompositeOperation = 'source-in'; d.fillStyle = '#ffeecb'; d.fillRect(0, 0, c.width, c.height);
    d.globalCompositeOperation = 'source-over'; d.filter = 'brightness(1.25) saturate(1.1)'; d.drawImage(image, 0, 0);
    m.image = c; m.needsUpdate = true;
  }
  resize(w: number, h: number): void { this.wide = w / h; }

  /** A new round begins. */
  show(round: Round): void {
    const n = round.level.place;
    if (n !== this.here) {
      if (this.here >= 0) this.root.remove(this.places[this.here]!);
      const g = this.places[n] ??= place(n);
      this.root.add(g);
      this.here = n;
      const glow = g.userData.glow as { texture: THREE.Texture; rect: THREE.Vector4 };
      this.root.userData.glow = glow;
      shared.glowMap.value = glow.texture; shared.glowRect.value.copy(glow.rect);
      this.stage.moon = MOONS[n];
      if (world3d.active === this.stage) world3d.setMood({ ...{ snow: 0, flakes: 0, fog: 0, rain: 0 }, ...MOODS[n] }); else this.stage.mood = MOODS[n];
    }
    this.ghosts = []; this.leavers = []; this.rings = []; this.flashes = []; this.trail = []; this.old = []; this.bounce.clear();
    this.focus = null; this.path = []; this.pull = { x: 0, y: 0 };
    this.build(round);
    world3d.refreshShadows();
  }
  jolt(k: number): void { if (!this.calm) this.kick = Math.min(1.1, this.kick + k); }
  /** Turn what happened into sparks. Sound and words are the caller's business. */
  tell(e: Ev, round: Round): void {
    const b = this.bits;
    if (e.t === 'launch') {
      this.old = this.trail; this.trail = [];
      this.recoil = 1; this.sprung = 0; this.recoilX = this.pull.x; this.recoilY = this.pull.y; this.pull = { x: 0, y: 0 }; this.path = [];
      b.burst(e.x, e.y, 9, 5 * e.power + 2, .13, .4, ['#ffe9b0', '#fff']); this.jolt(.12 * e.power);
    } else if (e.t === 'hit') {
      if (e.power > 5) b.burst(e.x, e.y, Math.min(9, 2 + e.power * .4), 1 + e.power * .16, .14, .45, ['#d8c8d8', '#a898b0'], 3);
      if (e.cat && e.power > 7) this.jolt(Math.min(.5, e.power * .018));
    } else if (e.t === 'break') {
      const area = Math.min(2.5, e.w * e.h);
      const C: Record<string, string[]> = { wood: ['#d59d5e', '#8c5535', '#f0c080'], glass: ['#c8f8ff', '#6ad0ea', '#fff'], ice: ['#e8f6ff', '#a8d4ff', '#fff'], hay: ['#f5d272', '#e0ad3e'], stone: ['#d8d4e2', '#8d88a0'], barrel: ['#a8683c', '#d69a5c'], lantern: ['#ffd070', '#ff8a30', '#fff0a0'], icicle: ['#d8f0ff', '#fff'] };
      const c = e.burnt ? ['#2a2028', '#ff8a30', '#4a3a40'] : C[e.kind] ?? ['#d8d4e2'];
      const n = Math.round(9 + area * 7);
      for (let i = 0; i < n; i++) {
        const u = (Math.random() - .5) * e.w, v = (Math.random() - .5) * e.h, q = Math.cos(e.a), s = Math.sin(e.a), k = Math.random() * TAU, sp = 2 + Math.random() * 5;
        b.add(e.x + u * q - v * s, e.y + u * s + v * q, .5, Math.cos(k) * sp, Math.sin(k) * sp + 2, Math.random() * 5, .1 + Math.random() * .16, .5 + Math.random() * .5, c[i % c.length], 15, e.kind === 'glass' ? 1.4 : 2.6);
      }
      this.jolt(.06 + area * .06);
      if (e.kind === 'lantern') this.flash(e.x, e.y, 3, '#ffb040');
    } else if (e.t === 'rat') {
      if (!e.splash) {
        this.ghosts.push({ x: e.x, y: e.y, vx: (Math.random() - .3) * 5, vy: 9, age: 0, size: e.rat === 'king' ? 2.3 : 1.45, king: e.rat === 'king' });
        b.burst(e.x, e.y, 16, 7, .2, .6, ['#fff3c0', '#ffd35a', '#ff9a5a'], 8);
        this.ring(e.x, e.y, 1.7, '#ffe08a');
      }
      this.jolt(e.rat === 'king' ? .7 : .2);
      this.focus = { x: e.x, y: Math.max(0, e.y) };
    } else if (e.t === 'clang') { b.burst(e.x, e.y + .4, 12, 6, .14, .4, ['#fff', '#bcd4ea', '#ffe08a']); this.jolt(.2); }
    else if (e.t === 'trick') { const c = TINT[e.breed]; b.burst(e.x, e.y, 18, 8, .17, .5, [c, '#fff'], 2); this.ring(e.x, e.y, e.breed === 'tuxedo' ? 3.6 : 1.6, c); this.flash(e.x, e.y, 2.4, c); this.jolt(e.breed === 'tuxedo' ? .5 : .2); }
    else if (e.t === 'land') b.burst(e.x, e.y, 7, 2.4, .13, .35, ['#e8dce8', '#b8a8c0'], 1);
    else if (e.t === 'pounce') { b.burst(e.x, e.y, e.perfect ? 20 : 8, e.perfect ? 8 : 4, .16, .5, e.perfect ? ['#fff', '#ffe36a'] : ['#e8dce8'], 4); if (e.perfect) { this.ring(e.x, e.y, 2.2, '#fff0a0'); this.flash(e.x, e.y, 2.2, '#ffe890'); this.jolt(.2); } }
    else if (e.t === 'bounce') { for (const t of round.things) if (t.kind === 'awning' && Math.hypot(t.x - e.x, t.y - e.y) < t.w) this.bounce.set(t.id, 1); b.burst(e.x, e.y - .3, 10, 5, .15, .4, ['#ff8a7a', '#fff0d4'], 6); this.jolt(.12); }
    else if (e.t === 'ring') { for (let i = 0; i < 3; i++) this.rings.push({ x: e.x, y: e.y, r: .4 - i * 1.1, max: 7.6, c: this.gold, age: 0 }); this.jolt(.5); }
    else if (e.t === 'cut') b.burst(e.x, e.y, 8, 4, .1, .4, ['#f0d9a0'], 9, 3);
    else if (e.t === 'crack') b.burst(e.x, e.y + .8, 8, 3, .12, .4, ['#fff', '#c8e8ff']);
    else if (e.t === 'boom') {
      const pal = [['#ff5a4a', '#ffd35a'], ['#6ae0ff', '#fff'], ['#ff8aea', '#ffe08a'], ['#9aff8a', '#fff6b0']][Math.floor(Math.random() * 4)];
      for (let i = 0; i < 44; i++) { const a = i / 44 * TAU, v = (i % 2 ? 13 : 8); b.add(e.x, e.y, .8, Math.cos(a) * v, Math.sin(a) * v + 2, Math.random() * 3, .22, .7 + Math.random() * .4, pal[i % 2], 9); }
      b.burst(e.x, e.y, 20, 5, .42, .6, ['#ffb04a', '#fff0b0', '#6a4a5a'], 1);
      this.ring(e.x, e.y, 3.4, pal[1]); this.flash(e.x, e.y, 6, '#ffc060'); this.jolt(.8);
    } else if (e.t === 'splash') {
      const c = round.level.place === 0 || round.level.place === 3 ? ['#bfe8ff', '#fff'] : ['#d8c8d8', '#a898b0'];
      for (let i = 0; i < 16; i++) b.add(e.x + Math.random() - .5, -8.6, .5, (Math.random() - .5) * 5, 6 + Math.random() * 9, Math.random() * 3, .2, .9, c[i % 2], 16);
    }
  }
  private ring(x: number, y: number, max: number, c: string): void { this.rings.push({ x, y, r: .3, max, c: new THREE.Color(c), age: 0 }); }
  private flash(x: number, y: number, power: number, color: string): void { this.flashes.push({ x, y, power, age: 0, color }); if (this.flashes.length > 4) this.flashes.shift(); }
  leave(breed: Breed, key: string, x: number, y: number): void { this.leavers.push({ breed, key, x, y, vx: -3.5, vy: 7.5, z: 0, age: 0 }); }

  // ── one frame ──
  frame(round: Round, k: number, delta: number, speed: number): void {
    this.clock += delta;
    const go = delta * speed;
    const w = this.weld;
    const t = this.clock;
    for (const p of this.puppets.values()) p.mesh.visible = false;
    this.rats.turn = this.turn * .8;
    w.begin(); this.rats.begin(); this.bits.begin(go);
    this.workings(round, k, go);
    const flying = round.cats.find(c => c.state !== 'gone')?.thing;
    let fire = 0;
    for (const f of this.flames) f.on = false;
    const light = (x: number, y: number, power: number, radius: number, color: string) => { const f = this.flames[fire++]; if (!f) return; f.on = true; f.position.set(x, y, 1.3); f.power = power; f.radius = radius; f.color.set(color); };
    for (const o of round.things) {
      if (!o.alive || o.kind === 'cat' || o.kind === 'ground' || o.kind === 'ledge') continue;
      const x = mix(o.px, o.x, k), y = mix(o.py, o.y, k), a = mix(o.pa, o.a, k);
      if (o.kind === 'rat') { this.rat(o, x, y, flying, t); continue; }
      let sy = 1, dy = 0;
      if (o.kind === 'awning') { const q = this.bounce.get(o.id) ?? 0; if (q > .02) { dy = -Math.sin(q * 9) * q * .5; sy = 1 + Math.sin(q * 9) * q * .8; this.bounce.set(o.id, q * Math.exp(-go * 5)); } }
      const heat = o.fire ? .35 + .65 * o.fire / o.burnFor : 1;
      w.stamp(S.shapeOf(o), x, y + dy, 0, a, 1, sy, heat);
      if (o.kind === 'lantern') light(x, y, 1.5, 5.5, '#ffb45a');
      if (o.fire) {
        const n = Math.max(1, Math.round(o.w * o.h * 2));
        for (let i = 0; i < n; i++) { const u = ((i * .618 + .3) % 1 - .5) * o.w, v = ((i * .37 + .5) % 1 - .5) * o.h; const s = (.75 + .4 * Math.sin(t * 13 + i * 2.4 + o.id)) * (o.kind === 'keg' ? .6 : 1.1); w.stamp(S.flame, x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a) - .1, .35, Math.sin(t * 7 + i) * .15, s, s); }
        if (fire < 6) light(x, y + .4, 1.7, 5, '#ff8a30');
        if (Math.random() < go * 9) this.bits.add(x + (Math.random() - .5) * o.w, y + .3, .5, Math.random() - .5, 2.5 + Math.random() * 2, 0, .1, .8, '#ffb050', -2);
      }
    }
    for (const f of round.flames) { for (let i = 0; i < 4; i++) { const s = .7 + .3 * Math.sin(t * 14 + i * 2); w.stamp(S.flame, f.x + (i - 1.5) * .28, f.y - .3, .3, 0, s, s); } light(f.x, f.y + .5, 2, 5, '#ff8a30'); }
    for (const f of this.flashes) { f.age += go; const q = 1 - f.age / .35; if (q > 0) light(f.x, f.y, f.power * q, 5 + f.power, f.color); }
    this.flashes = this.flashes.filter(f => f.age < .35);
    this.cats(round, k, go, t);
    for (const g of this.ghosts) {
      g.age += go; g.vy -= 22 * go; g.x += g.vx * go; g.y += g.vy * go;
      this.rats.add(g.x, g.y, 1 + g.age * 4, g.size, g.size, g.age * 9, true);
    }
    this.ghosts = this.ghosts.filter(g => g.age < 1.6);
    this.dots(round, go);
    w.end(); this.rats.end(); this.bits.end();
    this.camera(round, delta);
    if (round.moving || this.ghosts.length) world3d.refreshShadows();
  }
  private build(round: Round): void {
    const w = this.fixed, p = round.level.place;
    w.begin();
    for (const [a, b] of round.ground) {
      // The wall runs on past the edge of what physics needs, so no picture shows where it stops too soon.
      const left = a < -10 ? -26 : a;
      w.stamp(S.terrace(b - left, p), (left + b) / 2, 0, 0);
    }
    for (const q of round.level.parts ?? []) {
      if (q[0] === 'ledge') {
        const h = q[4] ?? .45;
        w.stamp(S.ledge(q[3], h, p), q[1], q[2] - h / 2);
        const legs = q[3] > 2.4 ? [-1, 1] : [0];
        for (const s of legs) w.stamp(S.leg(q[2] - h, p), q[1] + s * (q[3] / 2 - .4), q[2] - h, -.35);
      } else if (q[0] === 'ramp' || q[0] === 'awning') {
        const a = q[4] * Math.PI / 180;
        for (const s of [-1, 1]) { const x = q[1] + s * (q[3] / 2 - .25), y = q[2] + Math.sin(a) * s * (q[3] / 2 - .25) - .1; if (y > .1) w.stamp(S.leg(y, 0), x, y, -.35); }
      } else if (q[0] === 'lantern' || q[0] === 'load' || q[0] === 'bell') w.stamp(S.hook(q[2]), q[1], q[2]);
      else if (q[0] === 'swing') for (const s of [-1, 1]) w.stamp(S.hook(q[2]), q[1] + s * (q[4] / 2 - .15), q[2]);
      else if (q[0] === 'wheel') w.stamp(S.leg(q[2], 3), q[1], q[2], -1);
    }
    w.stamp(S.sling, SLING.x, 0);
    w.end();
  }
  private workings(round: Round, k: number, go: number): void {
    const w = this.weld;
    for (const q of round.wheels) w.stamp(S.wheel(q.r, q.paddles.length), q.x, q.y, 0, mix(q.pa, q.a, k));
    for (const r of round.ropes) {
      if (r.cut) { w.stamp(S.rope, r.ax, r.ay - .5, 0, Math.sin(this.clock * 5) * .12); continue; }
      const o = r.to, a = mix(o.pa, o.a, k), c = Math.cos(a), s = Math.sin(a);
      const bx = mix(o.px, o.x, k) + r.ox * c - r.oy * s, by = mix(o.py, o.y, k) + r.ox * s + r.oy * c;
      const dx = r.ax - bx, dy = r.ay - by, l = Math.hypot(dx, dy);
      w.stamp(r.chain ? S.chain : S.rope, (bx + r.ax) / 2, (by + r.ay) / 2, 0, Math.atan2(dy, dx) - Math.PI / 2, 1, l);
    }
    // The band around the waiting cat.
    let x = this.pull.x, y = this.pull.y;
    if (this.recoil > .02) { this.sprung += go; const q = Math.cos(this.sprung * 34) * this.recoil; x = this.recoilX * q; y = this.recoilY * q; this.recoil *= Math.exp(-go * 6); }
    const bx = SLING.x + x - .3, by = SLING.y + y - .1;
    const dx = SLING.x - bx, dy = 2.2 - by, l = Math.hypot(dx, dy);
    w.stamp(S.band, (bx + SLING.x) / 2, (by + 2.2) / 2, -.6, Math.atan2(dy, dx), l, 1);
    const ny = 1.5 - by; w.stamp(S.band, (bx + SLING.x) / 2, (by + 1.5) / 2, .5, Math.atan2(ny, dx), Math.hypot(dx, ny), 1);
    w.stamp(S.pouch, bx, by, 0, Math.atan2(dy, dx) * .6);
  }
  private rat(o: Thing, x: number, y: number, cat: Thing | undefined, t: number): void {
    const size = o.w > 1 ? 2.3 : 1.45;
    // They have seen what happens to rats: the closer the cat, the more they shake.
    const fear = cat ? clamp(1 - Math.hypot(cat.x - x, cat.y - y) / 6, 0, 1) : 0;
    const breath = Math.sin(t * 3 + o.id) * .03;
    const hop = Math.max(0, Math.sin(t * 1.7 + o.id * 2.1) - .93) * 1.6;
    const v = o.body.velocity;
    const spin = Math.abs(v.x) + Math.abs(v.y) > 1.5 ? -v.x * .12 : 0;
    const Y = y - o.h / 2 + size * .34 + hop;
    this.rats.add(x + Math.sin(t * 60 + o.id) * .05 * fear, Y, .5, size * (1 - breath), size * (1 + breath + fear * .08), spin, cat ? cat.x < x : Math.sin(t * .4 + o.id * 3) < .5);
    if (o.rat === 'bucket' || o.w > 1) this.weld.stamp(S.hat(o.rat!), x - (o.w > 1 ? .3 : .16), Y + size * (o.w > 1 ? .27 : .12), .62, spin + .1, o.w > 1 ? 1.2 : 1, o.w > 1 ? 1.2 : 1);
  }
  private cats(round: Round, k: number, go: number, t: number): void {
    const seen = new Set<Breed>();
    round.cats.forEach((c, i) => {
      if (c.state === 'gone') return;
      if (!i) seen.add(c.breed);
      const o = c.thing;
      const p = this.puppet(i ? `kit${i}` : c.breed, c.breed, c.small ? 1.15 : 1.72);
      const x = mix(o.px, o.x, k), y = mix(o.py, o.y, k);
      const v = o.body.velocity;
      const q = Math.hypot(v.x, v.y);
      const side = v.x < -.6 ? 'west' : 'east';
      const drift = Math.max(0, 1 - c.age / 7);
      if (c.state === 'feet') {
        const squash = c.landed < 14 && !this.calm ? 1 - .32 * Math.cos(c.landed / 14 * Math.PI / 2) : 1;
        p.mesh.position.set(x, y - o.h / 2 - .02, .3); p.mesh.scale.set(2 - squash, squash, 1); p.tilt(0); p.pose(q > 1 ? 'walk' : 'stand', side, go);
        if (!round.tapped) this.ready(x, y - o.h / 2, c.landed, t);
      } else {
        const stretch = this.calm ? 1 : 1 + Math.min(.3, q * .018);
        p.mesh.position.set(x + this.recoilX * drift * .5, y - .34 + this.recoilY * drift * .5, .3);
        p.mesh.scale.set(stretch, 2 - stretch, 1);
        const a = Math.atan2(-v.y, Math.abs(v.x) + .01);
        p.tilt(c.springs > 0 || c.slam ? (c.slam ? -Math.PI / 2 : -t * 16) : (side === 'west' ? -a : a) * .9);
        p.pose('walk', side, go, 8 + q);
        if (!i && go > 0 && (!this.trail.length || Math.hypot(this.trail[this.trail.length - 1].x - x, this.trail[this.trail.length - 1].y - y) > .55)) this.trail.push({ x, y });
        if (c.power > 1.3 && Math.random() < go * 60) this.bits.add(x, y + (Math.random() - .5) * .5, .1, -v.x * .2, 0, 0, .2, .35, TINT[c.breed], 0);
      }
    });
    // Those who wait: the next one in the sling, the rest beside it.
    if (round.phase !== 'won') round.queue.forEach((b, i) => {
      if (seen.has(b) || i > 4) return;
      const same = round.queue.slice(0, i).filter(q => q === b).length;
      const p = this.puppet(same ? `${b}${same}` : b, b, 1.72);
      p.mesh.scale.set(1, 1 + Math.sin(t * 2.6 + i) * .015, 1); p.tilt(0);
      const loaded = i === 0 && (round.phase === 'aim');
      if (loaded) {
        const held = Math.hypot(this.pull.x, this.pull.y);
        p.mesh.position.set(SLING.x + this.pull.x, SLING.y + this.pull.y - .5, .95);
        p.tilt(held > .1 ? Math.atan2(-this.pull.y, -this.pull.x) * .8 : 0); p.pose('stand', 'east', go);
        if (held > .9) p.mesh.position.x += Math.sin(t * 70) * .02;
      } else { p.mesh.position.set(-2.1 - i * 1.35, 0, .5); p.pose('sit', 'south', go); }
    });
    for (const p of this.puppets.values()) if (p.mesh.visible) this.edge(p);
    for (const l of this.leavers) {
      l.age += go; l.vy -= 20 * go; l.x += l.vx * go; l.y += l.vy * go; l.z += 9 * go;
      if (seen.has(l.breed) || round.queue.includes(l.breed)) { l.age = 9; continue; }
      const p = this.puppet(l.key, l.breed, l.key.startsWith('kit') ? 1.15 : 1.72);
      p.mesh.position.set(l.x, l.y, l.z); p.mesh.scale.set(1, 1, 1); p.tilt(-l.vy * .03); p.pose('walk', 'west', go);
    }
    this.leavers = this.leavers.filter(l => l.age < 1.3);
  }
  /** The closing ring under a landed cat: tap while it is gold. */
  private ready(x: number, y: number, landed: number, t: number): void {
    const early = landed <= 15;
    const r = early ? 1.5 - landed / 15 * .7 : .8 + Math.sin(t * 9) * .05;
    const n = 14;
    for (let i = 0; i < n; i++) { const a = i / n * TAU + t; this.bits.dot(x + Math.cos(a) * r, y + .5 + Math.sin(a) * r * .8, .5, early ? .17 : .1, early ? this.gold : this.white, a); }
  }
  private dots(round: Round, go: number): void {
    this.old.forEach((q, i) => { if (i % 2 === 0) this.bits.dot(q.x, q.y, -.3, .11, this.dim, .8); });
    this.trail.forEach(q => this.bits.dot(q.x, q.y, -.2, .12, this.white, .8));
    if (round.phase === 'aim') this.path.forEach((q, i) => {
      const s = .2 * (1 - i / (this.path.length + 10)) + .05;
      const roll = (this.clock * 5 + i) % 3 < 1 ? 1.25 : 1;
      this.bits.dot(q.x, q.y, .35, s * 1.55, this.dark, .78); this.bits.dot(q.x, q.y, .75, s * roll, i === this.path.length - 1 ? this.gold : this.white, .78);
    });
    for (const r of this.rings) {
      r.age += go; r.r += (r.max > 5 ? 14.4 : r.max * 3.2) * go;
      if (r.r <= .1 || r.r > r.max) continue;
      const fade = 1 - r.r / r.max, n = r.max > 5 ? 34 : 18;
      for (let i = 0; i < n; i++) { const a = i / n * TAU; this.bits.dot(r.x + Math.cos(a) * r.r, r.y + Math.sin(a) * r.r, .8, .05 + .22 * fade, r.c, a, 1); }
    }
    this.rings = this.rings.filter(r => r.r < r.max);
  }

  // ── the camera ──
  /** Width and height of what matters, in units: the level itself decides. */
  bounds(round: Round): { left: number; right: number; top: number } {
    let right = 9, top = 5.2;
    for (const t of round.things) if (t.alive && t.kind !== 'ground' && t.kind !== 'cat' && t.x < 20) { right = Math.max(right, t.x + t.w / 2); top = Math.max(top, t.y + t.h / 2); }
    return { left: -1.9, right: right + .7, top: top + .8 };
  }
  private want = { x: 5, y: 3, h: 12 };
  /** 0 on wide screens, 1 on tall ones. */
  private get tall(): number { return clamp((1.15 - this.wide) / .4, 0, 1); }
  /**
   * A tall screen looks along the terrace from beside the rats. The row is
   * foreshortened that way, so all of it can be drawn a good deal bigger.
   */
  private get turn(): number { return mix(.1, .56, this.tall); }
  private get fov(): number { return mix(26, 38, this.tall); }
  /** Aim the camera so that [l, r] just fills the width and `top` stays under the bar. */
  private fit(l: number, r: number, top: number, margin = .96): void {
    const v = Math.tan(this.fov * Math.PI / 360), q = v * this.wide * margin;
    const c = Math.cos(this.turn), s = Math.sin(this.turn);
    const A = q / (c - q * s), B = q / (c + q * s);
    const floor = mix(-.6, -.24, this.tall), roof = mix(.76, .62, this.tall);
    // Height is measured where the terrace comes nearest.
    const near = 1 - B * s * .8;
    const D = Math.max((r - l) / (A + B), top / (near * v * (roof - floor)));
    const spare = D * (A + B) - (r - l);
    this.want.x = l - spare * .4 + A * D;
    this.want.h = 2 * D * v;
    this.want.y = -floor * D * v;
  }
  private camera(round: Round, delta: number): void {
    const tall = this.tall > .5;
    const b = this.box ??= this.bounds(round);
    const at = this.want;
    const cat = round.cats.find(c => c.state !== 'gone')?.thing;
    if (this.shot === 'title') { this.fit(b.left - 1, b.right, b.top + (tall ? 0 : 2.5)); at.x += this.calm ? 0 : Math.sin(this.clock * .25) * .7; }
    else if (this.shot === 'look') { this.fit(Math.min(4.6, b.right - 7.5), b.right + .4, b.top); }
    else if (this.shot === 'win' && this.focus) { at.x = this.focus.x; at.y = this.focus.y + .6; at.h = tall ? 13 : 8; }
    else {
      this.fit(b.left + (tall ? .3 : 0), b.right, b.top);
      // A cat that has flown past the rats is let go: the town is where things still happen.
      if (this.shot === 'fly' && cat && cat.x > 2.5) {
        // Close in on the town as the cat arrives.
        const whole = { ...at };
        const l = Math.min(cat.x - 1.6, b.right - 6.2), top = clamp(cat.y + 1.2, b.top - .6, b.top + 2);
        this.fit(clamp(l, 0, 7), clamp(cat.x + 1.5, b.right, b.right + 1), top);
        const q = clamp((cat.x - 2.5) / 3.5, 0, 1);
        at.x = mix(whole.x, at.x, q); at.y = mix(whole.y, at.y, q); at.h = mix(whole.h, at.h, q);
      }
      if (this.shot === 'aim') { at.x += this.pull.x * .25; at.y += this.pull.y * .12; }
    }
    const c = this.cam;
    const stiff = this.shot === 'win' ? 7 : this.shot === 'fly' ? 4.2 : this.shot === 'title' ? 2 : 4.6;
    const n = Math.max(1, Math.ceil(delta / .017));
    for (let i = 0; i < n; i++) {
      const d = delta / n;
      for (const [p, v] of [['x', 'vx'], ['y', 'vy'], ['h', 'vh']] as const) { c[v] += ((at[p] - c[p]) * stiff * stiff - c[v] * 2 * stiff) * d; c[p] += c[v] * d; }
    }
    if (this.snap) { this.snap = false; Object.assign(c, at, { vx: 0, vy: 0, vh: 0 }); }
    this.kick *= Math.exp(-delta * 7);
    const s = this.kick * this.kick * .55, t = this.clock;
    const sx = Math.sin(t * 71) * s, sy = Math.sin(t * 83 + 1) * s;
    const turn = this.turn;
    this.lens.fov = this.fov;
    const dist = c.h / 2 / Math.tan(this.fov * Math.PI / 360);
    this.lens.target.set(c.x + sx, c.y + sy, 0);
    this.lens.position.set(c.x + sx + Math.sin(turn) * dist, c.y + sy + dist * mix(.085, .1, this.tall), Math.cos(turn) * dist);
  }
  private box: { left: number; right: number; top: number } | null = null;
  private snap = true;
  /** Measure the level anew, and jump there when the picture has just changed. */
  reframe(cut: boolean): void { this.box = null; this.snap = cut; }
  toWorld(x: number, y: number): { x: number; y: number } {
    const ray = world3d.ray(x, y).ray;
    const q = -ray.origin.z / ray.direction.z;
    return { x: ray.origin.x + ray.direction.x * q, y: ray.origin.y + ray.direction.y * q };
  }
}
export { CAT_R };
