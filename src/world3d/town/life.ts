import * as THREE from 'three';
import { Kit, PALETTE, SEASON_COLORS } from '../kit';
import { seeded } from '../materials';
import type { TownModel, TownStory } from './build';
import { SAILS } from './landmarks';
import type { Spot } from './nav';
import { PLACES, QUAY, place } from './plan';
import { dress, townSkins } from './skins';
import { floorAt, land } from './terrain';

/** Draw something small with the kit and hand it back as loose meshes. */
function piece(draw: (k: Kit) => void, seed = 5): THREE.Mesh[] {
  const k = new Kit(seed);
  draw(k);
  const g = k.finish();
  (g.userData.glow as { texture: THREE.Texture }).texture.dispose();
  dress(g);
  return g.children as THREE.Mesh[];
}

/** Everything that moves by itself. `still` keeps it all in place for people who asked for less motion. */
export class Life {
  readonly group = new THREE.Group();
  private readonly at = new THREE.Matrix4();
  private readonly spin = new THREE.Quaternion();
  private readonly size = new THREE.Vector3(1, 1, 1);
  private readonly point = new THREE.Vector3();
  private readonly euler = new THREE.Euler();
  private readonly rand = seeded(91);
  private readonly sails = new THREE.Group();
  private readonly ships: { group: THREE.Group; y: number; phase: number; turn: number }[] = [];
  private readonly rowboats: THREE.InstancedMesh;
  private readonly berths = [[-5.6, 18.8, 1.5], [.3, 19, 1.7], [6.6, 17.8, .2], [10.4, 20.2, 1.4], [-24.6, 19, .3], [24.6, 18.4, .4]];
  private readonly birds: THREE.InstancedMesh;
  private readonly leaves: THREE.InstancedMesh | null = null;
  private readonly folk: THREE.InstancedMesh[] = [];
  private readonly walkers: { x: number; z: number; way: Spot[]; rest: number; heading: number; pace: number }[] = [];

  constructor(private readonly town: TownModel, story: TownStory) {
    const mill = place('mill');
    this.sails.add(...piece(k => {
      for (let i = 0; i < 4; i++) k.put(0, 0, 0, 0, () => {
        const m = new THREE.Matrix4().makeRotationZ(i * Math.PI / 2);
        k.add('flat', new THREE.BoxGeometry(.2, 5.6, .14).applyMatrix4(Kit.m(0, 2.8, 0)), PALETTE.timber, m.clone());
        k.add('flat', new THREE.BoxGeometry(1.15, 4.2, .07).applyMatrix4(Kit.m(.6, 3.3, 0)), '#f4e6c8', m.clone());
        for (let q = 0; q < 4; q++) k.add('flat', new THREE.BoxGeometry(1.2, .1, .12).applyMatrix4(Kit.m(.6, 1.6 + q * 1.1, .02)), PALETTE.wood, m.clone());
      });
      k.ball('flat', PALETTE.timberDark, .38, 0, 0, .1, 1);
    }));
    for (const m of this.sails.children) (m as THREE.Mesh).castShadow = false;
    this.sails.position.set(mill.x, land(mill.door.x, mill.door.z) + SAILS.y, mill.z + SAILS.z);
    this.sails.rotation.y = .12;
    this.group.add(this.sails);

    for (const [x, z, turn, sail, size] of [[-14.4, 21.8, 1.42, '#e8d8b8', 1.25], [19.4, 21.6, 1.66, '#c8553f', 1.15]] as const) {
      const g = new THREE.Group();
      g.add(...piece(k => ship(k, sail)));
      g.position.set(x, .1, z);
      g.scale.setScalar(size);
      this.group.add(g);
      this.ships.push({ group: g, y: .1, phase: x, turn });
    }

    const row = piece(k => hull(k, 3.4, 1.35, '#8a5238'))[0];
    this.rowboats = new THREE.InstancedMesh(row.geometry, townSkins().flat, this.berths.length);
    this.rowboats.name = 'rowboats';

    const wings = new THREE.BufferGeometry();
    wings.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .12, 0, 0, -.1, -.5, .2, -.02, -.5, .2, -.02, -.42, .16, -.12, -.95, .12, .2, 0, 0, .12, .5, .2, -.02, 0, 0, -.1, .5, .2, -.02, .95, .12, .2, .42, .16, -.12], 3));
    wings.computeVertexNormals();
    this.birds = new THREE.InstancedMesh(wings, new THREE.MeshBasicMaterial({ color: '#d8d4dc', side: THREE.DoubleSide }), 6);
    this.birds.name = 'gulls';

    if (story.season !== 'winter') {
      const leaf = new THREE.PlaneGeometry(.2, .16);
      this.leaves = new THREE.InstancedMesh(leaf, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 46);
      this.leaves.name = 'leaves';
      const tints = story.season === 'autumn' ? SEASON_COLORS.autumn.leaves : story.season === 'spring' ? ['#f6c6d4', '#f0a8c0'] : ['#8fbf62', '#f0e6a0'];
      for (let i = 0; i < 46; i++) this.leaves.setColorAt(i, new THREE.Color(tints[i % tints.length]));
    }

    const people = story.plague ? 1 : story.buried ? 2 : 6;
    for (const draw of [goodwife, porter]) {
      const mesh = new THREE.InstancedMesh(piece(draw)[0].geometry, townSkins().flat, Math.ceil(people / 2));
      mesh.name = 'townsfolk';
      mesh.frustumCulled = false;
      this.folk.push(mesh);
      this.group.add(mesh);
    }
    for (let i = 0; i < this.folk[0].count * 2; i++) this.walkers.push({ ...this.errand(), way: [], rest: this.rand() * 4, heading: 0, pace: 1.5 + this.rand() * .7 });
    for (const m of [this.rowboats, this.birds, this.leaves]) if (m) { m.frustumCulled = false; this.group.add(m); }
    this.move(0, 0, { x: 0, z: 0 });
  }

  /** Townspeople go from door to door, never standing right on a doorstep. */
  private errand(): Spot {
    const p = PLACES[Math.floor(this.rand() * PLACES.length)];
    return this.town.nav.nearest(p.door.x + (this.rand() < .5 ? -1 : 1) * (2 + this.rand() * 3), p.door.z + 1.4 + this.rand() * 3);
  }

  private set(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx = 1, sy = sx, sz = sx): void {
    this.spin.setFromEuler(this.euler.set(rx, ry, rz));
    mesh.setMatrixAt(i, this.at.compose(this.point.set(x, y, z), this.spin, this.size.set(sx, sy, sz)));
  }

  move(t: number, delta: number, near: Spot): void {
    this.sails.rotation.z = t * .55;
    for (const s of this.ships) {
      s.group.position.y = s.y + Math.sin(t * 1.1 + s.phase) * .1;
      s.group.rotation.set(Math.sin(t * .9 + s.phase) * .035, s.turn, Math.sin(t * .7 + s.phase) * .03);
    }
    this.berths.forEach(([x, z, turn], i) => this.set(this.rowboats, i, x, .02 + Math.sin(t * 1.5 + i * 2) * .07, z, Math.sin(t * 1.2 + i) * .06, turn + Math.sin(t * .4 + i) * .05, 0));
    this.rowboats.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.birds.count; i++) {
      const a = t * (.16 + i % 3 * .03) + i * 1.9;
      const r = 9 + i % 4 * 3.4;
      const harbour = i % 3 > 0;
      const flap = Math.sin(t * 7 + i * 2) * Math.max(0, Math.sin(t * .8 + i)) * 1.3 + .7;
      this.set(this.birds, i, (harbour ? 2 : -15) + Math.cos(a) * r * 1.6, (harbour ? 10.5 : 18) + Math.sin(a * 2 + i) * 1.4, (harbour ? 15 : -18) + Math.sin(a) * r * .6, 0, -a, 0, 1, flap, 1);
    }
    this.birds.instanceMatrix.needsUpdate = true;
    if (this.leaves) {
      for (let i = 0; i < this.leaves.count; i++) {
        // Wrapped in a box round the cat, so there are always a few in view.
        const wrap = (v: number, size: number) => ((v % size) + size) % size - size / 2;
        const x = near.x + wrap(i * 7.31 + t * (.7 + i % 5 * .12) - near.x, 34);
        const z = near.z + wrap(i * 4.17 + t * .25 - near.z, 26) - 2;
        const fall = 1 - ((t * (.05 + i % 4 * .012) + i * .137) % 1);
        this.set(this.leaves, i, x + Math.sin(t * 1.3 + i) * .5, land(x, z) + .1 + fall * 6.5, z, t * 2 + i, i, t * 1.4 + i);
      }
      this.leaves.instanceMatrix.needsUpdate = true;
    }
    this.walkers.forEach((w, i) => {
      if (w.rest > 0) w.rest -= delta;
      else if (!w.way.length) w.way = this.town.nav.route(w, this.errand());
      let hop = 0;
      const next = w.rest > 0 ? undefined : w.way[0];
      if (next) {
        const dx = next.x - w.x;
        const dz = next.z - w.z;
        const d = Math.hypot(dx, dz);
        const step = Math.min(d, w.pace * delta);
        if (d > .01) { w.x += dx / d * step; w.z += dz / d * step; w.heading = Math.atan2(dx, dz); }
        if (d - step < .05) { w.way.shift(); if (!w.way.length) w.rest = 3 + this.rand() * 7; }
        hop = Math.abs(Math.sin(t * 7 + i)) * .09;
      }
      this.set(this.folk[i % 2], i >> 1, w.x, floorAt(w.x, w.z) + hop, w.z, 0, w.heading, hop ? Math.sin(t * 7 + i) * .05 : 0, 1.2);
    });
    for (const f of this.folk) f.instanceMatrix.needsUpdate = true;
  }

  get people(): Spot[] { return this.walkers; }
}

function goodwife(k: Kit): void {
  k.cone('flat', '#4a6a96', .42, .85, 8, 0, 0, 0, 0, .19);
  k.box('flat', '#f0e6d2', .3, .55, .1, 0, .12, .3, -.32);
  k.cone('flat', '#4a6a96', .24, .4, 7, 0, .78, 0, 0, .2);
  for (const s of [-1, 1]) k.box('flat', '#40608a', .12, .42, .14, s * .27, .72, .08, -.4, 0, s * .2);
  k.ball('flat', '#eabf98', .18, 0, 1.32, .03, 1);
  k.ball('flat', '#f0e6d2', .2, 0, 1.38, -.05, 1);
  k.cone('plank', '#b58a55', .16, .2, 7, .3, .55, .3, 0, .22);
}
function porter(k: Kit): void {
  for (const s of [-1, 1]) k.box('flat', '#54423c', .15, .45, .18, s * .11, 0, 0);
  k.cone('flat', '#a8503c', .29, .75, 8, 0, .38, 0, 0, .22);
  k.cone('flat', PALETTE.woodDark, .285, .09, 8, 0, .58, 0, 0, .28);
  for (const s of [-1, 1]) k.box('flat', '#94442f', .13, .46, .15, s * .3, .62, .04, -.25, 0, s * .15);
  k.ball('flat', '#e0ac84', .18, 0, 1.3, .03, 1);
  k.cone('flat', '#d8b468', .36, .07, 9, 0, 1.4, 0, 0, .33);
  k.cone('flat', '#d8b468', .2, .2, 8, 0, 1.46, 0, 0, .13);
}

function hull(k: Kit, long: number, wide: number, tint: string): void {
  const g = new THREE.BoxGeometry(long, .75, wide, 6, 1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = Math.abs(p.getX(i)) / (long / 2);
    p.setZ(i, p.getZ(i) * (1 - t ** 3 * .85) * (p.getY(i) < 0 ? .6 : 1));
    p.setY(i, p.getY(i) + t * t * .4);
  }
  k.add('flat', g, tint, Kit.m(0, .3, 0));
  k.box('flat', '#4a302a', long * .72, .06, wide * .66, 0, .66, 0);
  for (const s of [-1, 1]) k.box('flat', '#e0b070', long * .84, .1, .09, 0, .64, s * wide * .47);
  for (const x of [-.6, .5]) k.box('flat', '#b58a55', .28, .07, wide * .8, x, .7, 0);
}

function ship(k: Kit, sail: string): void {
  hull(k, 6, 2.2, '#7a4632');
  k.box('flat', '#6a4030', 1.5, .8, 1.6, -2, .7, 0);
  k.box('flat', PALETTE.timber, .2, 6.4, .2, .3, .6, 0);
  // The sail is half furled, so the quay behind it stays in view.
  const cloth = new THREE.PlaneGeometry(2.8, 1.5, 4, 3);
  const p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, .5 * Math.cos(p.getX(i)) * Math.cos(p.getY(i) * 1.4));
  k.add('flat', cloth, sail, Kit.m(.42, 5.5, 0, 0, Math.PI / 2));
  k.box('flat', PALETTE.timber, .14, .16, 3.2, .3, 6.2, 0);
  k.box('flat', sail, .05, .4, .8, .3, 7, .4);
  k.add('window', new THREE.BoxGeometry(.36, .42, .36), new THREE.Color(.45, .8, 0), Kit.m(-2.5, 1.8, 0));
  k.crate(1.5, 0, .66, .7); k.barrel(-.6, .3, .66, .7);
}

/** Lamp light that boats throw on the water. Drawn into the town's own light map. */
export const HARBOUR_LIGHTS: [number, number][] = [[-7.6, QUAY + 5], [15.8, QUAY + 5]];
