import * as THREE from 'three';
import { spriteMaterial } from '../materials';

/** A solid thing on the floor, seen from above. */
export interface Block { x0: number; x1: number; z0: number; z1: number }
export interface Spot2 { x: number; z: number }

const CELL = .4;
const PAD = .32;

/** Where paws can go. Furniture is a handful of rectangles; the rest is floor. */
export class Ground {
  private readonly cols: number;
  private readonly rows: number;
  private readonly free: Uint8Array;
  constructor(readonly w: number, readonly d: number, private readonly blocks: Block[]) {
    this.cols = Math.floor(w / CELL);
    this.rows = Math.floor(d / CELL);
    this.free = new Uint8Array(this.cols * this.rows);
    for (let i = 0; i < this.free.length; i++) { const p = this.middle(i); this.free[i] = this.open(p.x, p.z) ? 1 : 0; }
  }
  open(x: number, z: number): boolean {
    if (Math.abs(x) > this.w / 2 - .5 || z < -this.d / 2 + .35 || z > this.d / 2 - .25) return false;
    return !this.blocks.some(b => x > b.x0 - PAD && x < b.x1 + PAD && z > b.z0 - PAD * .7 && z < b.z1 + PAD);
  }
  private middle(i: number): Spot2 { return { x: (i % this.cols + .5) * CELL - this.w / 2, z: (Math.floor(i / this.cols) + .5) * CELL - this.d / 2 }; }
  private nearest(x: number, z: number): number {
    let best = -1;
    let score = Infinity;
    for (let i = 0; i < this.free.length; i++) {
      if (!this.free[i]) continue;
      const p = this.middle(i);
      const far = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (far < score) { score = far; best = i; }
    }
    return best;
  }
  private clear(a: Spot2, b: Spot2): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .15);
    for (let i = 1; i < n; i++) if (!this.open(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
    return true;
  }
  /** Shortest way round the furniture, with the needless corners taken out. */
  path(from: Spot2, to: Spot2): Spot2[] {
    const goal = this.open(to.x, to.z) ? to : null;
    const start = this.nearest(from.x, from.z);
    const end = this.nearest(to.x, to.z);
    if (start < 0 || end < 0) return [];
    const last = goal ?? this.middle(end);
    if (this.clear(from, last)) return [last];
    // Spread out from the end, so the answer reads forwards from the cat.
    const cost = new Float32Array(this.free.length).fill(Infinity);
    const next = new Int32Array(this.free.length).fill(-1);
    cost[end] = 0;
    const queue = [end];
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head];
      const c = i % this.cols;
      const r = Math.floor(i / this.cols);
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const C = c + dc;
        const R = r + dr;
        if ((!dc && !dr) || C < 0 || R < 0 || C >= this.cols || R >= this.rows) continue;
        const j = R * this.cols + C;
        if (!this.free[j] || (dc && dr && !(this.free[r * this.cols + C] && this.free[R * this.cols + c]))) continue;
        const total = cost[i] + (dc && dr ? 1.414 : 1);
        if (total < cost[j] - .001) { cost[j] = total; next[j] = i; queue.push(j); }
      }
    }
    if (cost[start] === Infinity) return [];
    const steps: Spot2[] = [];
    for (let i = start; i !== -1; i = next[i]) steps.push(this.middle(i));
    steps[steps.length - 1] = last;
    const out: Spot2[] = [];
    let at = from;
    for (let i = 0; i < steps.length;) {
      let far = i;
      for (let j = steps.length - 1; j > i; j--) if (this.clear(at, steps[j])) { far = j; break; }
      out.push(steps[far]);
      at = steps[far];
      i = far + 1;
    }
    return out;
  }
}

export type Pose = 'stand' | 'sit' | 'sleep' | 'eat' | 'scratch';
type Way = 'north' | 'south' | 'east' | 'west';
const FRAMES = { sit: 8, sleep: 10, eat: 7, scratch: 12 };
/** Sprite width in the room, and how much taller to draw it: the camera looks down, which squashes upright things. */
const SIZE = 3.4;
const STRETCH = 1.3;
/** The painted paws stand this far up the 68 pixel picture. */
const PAWS = 20 / 68;

/** One of the game's own pixel cats, standing in the room. */
export class RoomCat {
  readonly root = new THREE.Group();
  readonly picture: THREE.Mesh;
  x = 0; z = 0;
  /** Height of whatever the cat is sitting on. */
  perch = 0;
  private lift = 0;
  private way: Way = 'south';
  private pose: Pose = 'stand';
  private age = 0;
  private walked = 0;
  walking = false;

  constructor(readonly breed: string, shade: THREE.Material) {
    const h = SIZE * STRETCH;
    this.picture = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, h).translate(0, h / 2 - h * PAWS, 0), this.frame('south'));
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(.72, 14).rotateX(-Math.PI / 2).scale(1, 1, .55), shade);
    shadow.position.y = .03;
    this.root.add(this.picture, shadow);
    // Ask for every picture now: a frame that is still loading would make the cat blink out.
    for (const way of ['north', 'south', 'east', 'west'] as const) { this.frame(way); for (let i = 0; i < 6; i++) this.frame(`walk/${way}/frame_00${i}`); }
    for (const [name, n] of Object.entries(FRAMES)) for (let i = 0; i < n; i++) this.frame(`interact/${name}/frame_${String(i).padStart(3, '0')}`);
  }
  private frame(name: string): THREE.Material { return spriteMaterial(`assets/sprites/${this.breed}/${name}.png`); }

  place(x: number, z: number, perch = 0): void { this.x = x; this.z = z; this.perch = this.lift = perch; }
  strike(pose: Pose): void { if (pose !== this.pose) { this.pose = pose; this.age = 0; } }
  get resting(): boolean { return this.pose !== 'stand'; }
  face(dx: number, dz: number): void {
    if (Math.abs(dx) > Math.abs(dz) * .8) this.way = dx > 0 ? 'east' : 'west';
    else if (dz) this.way = dz > 0 ? 'south' : 'north';
  }
  update(dt: number): void {
    this.age += dt;
    this.lift += (this.perch - this.lift) * Math.min(1, dt * 9);
    if (this.walking) {
      this.walked += dt;
      this.picture.material = this.frame(`walk/${this.way}/frame_00${Math.floor(this.walked * 10) % 6}`);
    } else if (this.pose === 'stand') this.picture.material = this.frame(this.way);
    else {
      const n = FRAMES[this.pose];
      const f = Math.floor(this.age * (this.pose === 'sleep' ? 3 : 7));
      // Sitting down happens once; sleeping, eating and scratching carry on.
      this.picture.material = this.frame(`interact/${this.pose}/frame_${String(this.pose === 'sit' ? Math.min(f, n - 1) : f % n).padStart(3, '0')}`);
    }
    this.root.position.set(this.x, this.lift, this.z);
  }
}
