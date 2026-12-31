import * as THREE from 'three';
import { Kit, type Tint } from '../kit';
import type { Surface } from '../materials';

/**
 * The fifteen things the guild can buy, as small models. Each keeps the
 * silhouette and colours of its old sprite, so a player who knows the shop
 * picture knows the object. All stand on y = 0, face +Z, and fit a tile about
 * 1.4 wide.
 */
type Draw = (kit: Kit) => void;

/** A tube bent along points: rims, hooks, ropes, tails. */
export function tube(kit: Kit, tint: Tint, points: [number, number, number][], r: number, closed = false, surface: Surface = 'flat'): void {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  kit.add(surface, new THREE.TubeGeometry(curve, points.length * 3, r, 5, closed), tint);
}
/** A ball squashed into a cushion, loaf or fish. */
export function blob(kit: Kit, tint: Tint, x: number, y: number, z: number, w: number, h: number, d: number, turn = 0, tilt = 0): void {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, tilt)), new THREE.Vector3(w / 2, h / 2, d / 2));
  kit.add('flat', new THREE.IcosahedronGeometry(1, 1), tint, m);
}
export function flameTip(kit: Kit, x: number, y: number, z: number, s = 1): void {
  kit.add('glow', new THREE.ConeGeometry(.11 * s, .34 * s, 6), '#ff8a30', Kit.m(x, y + .17 * s, z));
  kit.add('glow', new THREE.ConeGeometry(.06 * s, .22 * s, 6), '#fff0a0', Kit.m(x, y + .12 * s, z + .06 * s));
}

const IRON = '#3d3248';
const BARK = '#6e4034';

const MODELS: Record<string, Draw> = {
  straw_bed(kit) {
    for (const x of [-.6, .6]) {
      kit.box('flat', '#4a3140', .13, .95, .13, x, 0, -.52);
      kit.box('flat', '#4a3140', .13, .4, .13, x, 0, .56);
      kit.box('plank', '#7a4c34', .09, .22, 1.1, x, .1, 0);
    }
    kit.box('plank', '#7a4c34', 1.2, .3, .09, 0, .45, -.54);
    kit.box('plank', '#7a4c34', 1.2, .22, .09, 0, .08, .56);
    kit.box('flat', '#d99c46', 1.12, .3, 1.04, 0, .1, 0);
    for (let i = 0; i < 34; i++) kit.box('flat', kit.pick(['#f2c869', '#e0a94c', '#c98a3a', '#f7dc8c']), kit.range(.25, .5), .05, .05, kit.range(-.45, .45), .39 + kit.range(0, .05), kit.range(-.42, .48), 0, kit.range(0, 3.1), kit.range(-.15, .15));
    blob(kit, '#fff0c4', .02, .55, -.2, .66, .28, .46, .35);
  },
  woolen_blanket(kit) {
    // Folded over a low rail, so the fringe hangs where a cat can see it.
    for (const x of [-.55, .55]) { kit.box('flat', BARK, .1, .8, .1, x, 0, -.1); kit.box('flat', BARK, .1, .08, .6, x, 0, 0); }
    kit.box('flat', BARK, 1.2, .1, .1, 0, .78, -.1);
    kit.box('flat', '#6d2a78', 1.04, .7, .14, 0, .2, .06, -.16);
    kit.box('flat', '#8a3a94', .36, .74, .1, -.2, .2, .13, -.16);
    kit.box('flat', '#7a2f86', 1.05, .16, .4, 0, .8, -.08);
    for (const y of [.3, .44]) kit.box('flat', '#d8a8dc', 1.05, .035, .15, 0, y, .1 - y * .05, -.16);
    for (let i = 0; i < 11; i++) kit.box('flat', i % 2 ? '#8a3a94' : '#5a2064', .05, .17, .05, -.48 + i * .096, .04, .15);
  },
  lantern(kit) {
    kit.box('flat', IRON, .72, .1, .6, 0, 0, 0);
    kit.box('flat', '#5a4a66', .58, .1, .48, 0, .1, 0);
    kit.box('glow', '#ffb23c', .4, .56, .3, 0, .22, 0);
    kit.box('glow', '#fff2b0', .16, .3, .32, 0, .26, 0);
    for (const x of [-.24, .24]) for (const z of [-.18, .18]) kit.box('flat', IRON, .08, .62, .08, x, .2, z);
    kit.box('flat', '#5a4a66', .64, .09, .54, 0, .8, 0);
    kit.cone('flat', IRON, .42, .28, 4, 0, .89, 0, Math.PI / 4, .14);
    kit.cone('flat', '#5a4a66', .13, .14, 6, 0, 1.17, 0, 0, .1);
    tube(kit, IRON, [[0, 1.3, 0], [.13, 1.4, 0], [0, 1.55, 0], [-.13, 1.42, 0]], .035);
  },
  fish_bone_mobile(kit) {
    kit.cone('flat', BARK, .34, .1, 8, 0, 0, -.1, 0, .28);
    tube(kit, BARK, [[-.52, .05, -.1], [-.58, 1, -.1], [-.45, 1.62, -.1], [0, 1.78, -.1]], .05);
    kit.box('flat', BARK, .62, .08, .12, -.28, .03, -.1);
    kit.box('flat', '#d8c8b8', .025, .2, .025, 0, 1.58, -.1);
    blob(kit, '#fff0dc', .02, 1.36, -.06, .74, .4, .26);
    blob(kit, '#f0693c', -.26, 1.36, -.05, .34, .38, .3);
    kit.box('flat', '#e0482c', .24, .2, .07, .02, 1.54, -.06, 0, 0, .35);
    for (const s of [-1, 1]) kit.box('flat', '#e0482c', .32, .12, .07, .5, 1.3 + s * .1, -.06, 0, 0, s * .7);
    kit.box('flat', '#241820', .06, .06, .06, -.32, 1.38, .09);
    [[-.28, .74], [.02, .44], [.32, .78]].forEach(([x, y]) => {
      kit.box('flat', '#d8c8b8', .025, 1.2 - y, .025, x, y + .2, -.06);
      kit.box('flat', '#fff6e0', .06, .24, .06, x, y, -.06);
      for (const q of [0, .2]) kit.box('flat', '#fff6e0', .15, .06, .07, x, y + q, -.06);
    });
  },
  scratching_post(kit) {
    kit.box('plank', '#8f4a3c', .92, .13, .74, 0, 0, 0);
    kit.box('flat', '#74362e', .6, .1, .5, 0, .13, 0);
    kit.box('flat', '#8a4a40', .38, 1.1, .34, 0, .22, 0);
    for (let i = 0; i < 6; i++) kit.box('flat', i % 2 ? '#b08460' : '#94644a', .43, .1, .39, 0, .42 + i * .1, 0);
    kit.box('flat', '#9a584a', .56, .26, .5, 0, 1.28, 0);
    kit.box('flat', '#b87864', .44, .06, .38, 0, 1.53, 0);
    for (const x of [-.08, .02, .12]) kit.box('flat', '#5a2824', .025, .5, .02, x, .5, .2, 0, 0, .12);
  },
  candle_stand(kit) {
    kit.cone('flat', IRON, .4, .1, 8, 0, 0, 0, 0, .32);
    kit.cone('flat', '#5a4a66', .26, .12, 8, 0, .1, 0, 0, .1);
    kit.box('flat', IRON, .1, .7, .1, 0, .2, 0);
    for (const y of [.32, .56, .78]) kit.ball('flat', '#5a4a66', .11, 0, y, 0);
    kit.cone('flat', IRON, .12, .14, 8, 0, .86, 0, 0, .28);
    kit.cone('flat', '#ffe0a0', .13, .58, 7, 0, 1, 0, 0, .12);
    kit.box('flat', '#fff4d0', .05, .3, .05, -.1, 1.25, .08);
    flameTip(kit, 0, 1.6, 0, 1.1);
  },
  potted_catnip(kit) {
    kit.cone('flat', '#9c6048', .26, .44, 9, 0, 0, 0, 0, .4);
    kit.cone('flat', '#c07c5c', .45, .13, 9, 0, .42, 0, 0, .45);
    kit.cone('flat', '#38241f', .37, .03, 9, 0, .54, 0, 0, .36);
    kit.box('flat', '#5a8238', .07, .85, .07, 0, .54, 0);
    const leaf = (turn: number, y: number, reach: number, lift: number, tint: string) => kit.put(0, y, 0, turn, () => {
      kit.box('flat', '#5a8238', reach, .04, .05, reach / 2, 0, 0, 0, 0, lift);
      blob(kit, tint, reach * .95, reach * Math.sin(lift) + .02, 0, .5, .13, .34, 0, lift - .35);
    });
    [[.2, .85, .42, .55], [2.8, .8, .42, .5], [1.4, .7, .34, .4], [4.4, .95, .3, .6], [-.35, 1.18, .34, .5], [3.5, 1.2, .34, .55], [5.5, .72, .36, .3], [2.2, 1.32, .18, .8]].forEach(([a, y, r, l], i) => leaf(a, y, r, l, i % 2 ? '#98b83e' : '#b8cf54'));
  },
  cushioned_basket(kit) {
    kit.cone('flat', '#7a2a3a', .52, .34, 14, 0, .02, 0, 0, .64);
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2;
      blob(kit, i % 2 ? '#c08848' : '#7a2c38', Math.cos(a) * .62, .38, Math.sin(a) * .62, .24, .2, .2, -a + Math.PI / 2, .4);
      kit.box('flat', i % 2 ? '#c88040' : '#8a3a38', .15, .13, .06, Math.cos(a) * .59, .12, Math.sin(a) * .59, 0, -a + Math.PI / 2);
    }
    blob(kit, '#f3dcae', 0, .36, 0, 1.08, .26, 1.08);
    for (const [x, z, t] of [[-.2, .1, .4], [.18, -.12, -.6], [.1, .24, .1]]) kit.box('flat', '#cfae7c', .28, .03, .035, x, .47, z, 0, t);
  },
  fish_barrel(kit) {
    kit.cone('plank', '#94604a', .5, .36, 12, 0, 0, 0, 0, .57);
    kit.cone('plank', '#a86e54', .57, .36, 12, 0, .36, 0, 0, .54);
    for (const y of [.12, .52]) kit.cone('flat', '#4a3440', .58, .08, 12, 0, y, 0, 0, .59);
    kit.cone('flat', '#c98c6c', .57, .07, 12, 0, .7, 0, 0, .57);
    kit.cone('flat', '#2a5878', .48, .03, 12, 0, .75, 0, 0, .48);
    const fish = (x: number, z: number, turn: number, tilt: number, tint: string) => kit.put(x, .84, z, turn, () => {
      blob(kit, tint, 0, .05, 0, .66, .24, .22, 0, tilt);
      blob(kit, '#c8f0fa', .02, 0, .04, .5, .16, .18, 0, tilt);
      const e = .36;
      for (const s of [-1, 1]) kit.box('flat', '#1f5f94', .26, .09, .06, Math.cos(tilt) * e + .04, Math.sin(tilt) * e + s * .07, 0, 0, 0, tilt + s * .7);
      kit.box('flat', '#12202c', .06, .06, .06, -.22, .06 - Math.sin(tilt) * .2, .1);
    });
    fish(-.08, -.16, .5, .55, '#3f9ccc'); fish(.08, .1, -.3, .2, '#6cc4e4'); fish(.2, -.1, 2.6, .5, '#4aa8d8'); fish(-.18, .2, 3.4, .25, '#58b8dc');
  },
  herb_rack(kit) {
    for (const x of [-.64, .64]) { kit.box('plank', '#7a4038', .12, 1.5, .14, x, 0, 0); kit.box('flat', '#5a2c2c', .14, .1, .5, x, 0, 0); }
    kit.box('plank', '#94544a', 1.5, .14, .18, 0, 1.46, 0);
    kit.box('flat', '#5a2c2c', 1.3, .07, .08, 0, .5, -.08);
    ['#5a9a44', '#3f7a3c', '#76b04c', '#4c8a40', '#a08acc', '#4a8a3e', '#8abb50'].forEach((c, i) => {
      const x = -.5 + i * .167;
      const long = .66 + (i * 37 % 5) * .06;
      kit.box('flat', '#d8c08a', .07, .07, .1, x, 1.34, .08);
      kit.cone('flat', c, .035, long, 5, x, 1.36 - long, .09, i, .1);
      blob(kit, c, x, 1.3 - long * .55, .1, .21, long * .7, .2);
      blob(kit, new THREE.Color(c).multiplyScalar(1.3), x - .03, 1.32 - long * .4, .16, .1, long * .4, .1);
    });
  },
  rug_wool(kit) {
    const layer = (tint: string, s: number, y: number) => kit.box('flat', tint, s, .03, s, 0, y, 0);
    layer('#a87434', 1.36, 0); layer('#6a1826', 1.26, .01); layer('#c08a3c', 1.02, .02); layer('#8c2430', .94, .03); layer('#c08a3c', .72, .04); layer('#5a1422', .65, .05);
    for (let i = 0; i < 4; i++) kit.box('flat', i % 2 ? '#e05a40' : '#f0a050', .5, .03, .07, 0, .07 + i * .004, 0, 0, i * Math.PI / 4);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { kit.box('flat', '#e8c070', .05, .03, .1, -.6 + i * .15, .01, s * .72); if (i % 2) kit.box('flat', '#d8583c', .07, .03, .07, -.6 + i * .15, .045, s * .56, 0, .78); }
  },
  notice_board(kit) {
    for (const x of [-.58, .58]) { kit.box('plank', '#8a5a48', .13, 1.6, .13, x, 0, 0); kit.box('flat', '#54343a', .13, .09, .5, x, 0, 0); }
    kit.box('plank', '#a06a52', 1.42, .13, .17, 0, 1.5, 0);
    kit.box('plank', '#7a4c40', 1.1, 1.06, .07, 0, .4, -.02);
    kit.box('flat', '#f0c890', .8, .92, .04, -.02, .47, .05);
    kit.box('flat', '#e0a868', .86, .08, .08, -.02, .44, .06); kit.box('flat', '#e0a868', .86, .08, .08, -.02, 1.34, .06);
    for (let i = 0; i < 4; i++) kit.box('flat', '#8a5a40', .5 - (i % 2) * .14, .035, .02, -.07, 1.16 - i * .12, .08);
    kit.box('flat', '#c0342c', .13, .13, .04, .2, .6, .09, 0, 0, .78);
  },
  bookshelf(kit) {
    kit.box('plank', '#54323a', 1.2, 1.74, .1, 0, 0, -.24);
    for (const x of [-.6, .6]) kit.box('plank', '#7a4844', .12, 1.74, .56, x, 0, 0);
    kit.box('plank', '#94605a', 1.42, .12, .68, 0, 1.72, 0);
    kit.box('flat', '#54323a', 1.32, .08, .62, 0, 0, 0);
    const rows = [['#c03a40', '#d8584c', '#8a2838'], ['#d8a848', '#e8c878', '#a8743a'], ['#a83048', '#d04838', '#e0a050'], ['#3f6d9c', '#5a8ab8', '#d8c8a0']];
    rows.forEach((colors, r) => {
      const y = .08 + r * .42;
      kit.box('plank', '#94605a', 1.12, .05, .5, 0, y - .03, 0);
      for (let x = -.49; x < .5; x += .09) {
        const tall = kit.range(.24, .33);
        kit.box('flat', kit.shade(kit.pick(colors), .05), .078, tall, .3, x, y + .02, .06, 0, 0, kit.rand() < .1 ? .16 : 0);
      }
    });
  },
  stone_hearth(kit) {
    kit.cone('stone', '#7a7078', .72, .12, 12, 0, 0, 0, 0, .7);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      blob(kit, kit.shade(i % 3 ? '#c8b8a4' : '#9c9098', .05), Math.cos(a) * .58, .24, Math.sin(a) * .52, .36, .34, .3, -a);
    }
    kit.cone('flat', '#2a1a1c', .5, .05, 12, 0, .13, 0, 0, .5);
    for (const [x, z, t] of [[-.1, .1, .5], [.12, .06, -.6], [0, -.08, 1.6]]) kit.box('plank', '#7a4430', .8, .14, .15, x, .24, z, 0, t);
    fire(kit, 0, .3, 0, 1);
  },
  saints_icon(kit) {
    // A painted panel on a little altar: halo, red robe, blue cloak.
    kit.box('plank', '#6e4438', .96, .34, .5, 0, 0, 0);
    kit.box('flat', '#e8c060', 1.02, .06, .55, 0, .34, 0);
    kit.box('plank', '#7a4a34', 1, 1.2, .1, 0, .4, -.08);
    kit.box('flat', '#e0b458', .86, 1.08, .04, 0, .45, 0);
    kit.box('flat', '#b8863c', .74, .96, .03, 0, .5, .02);
    kit.add('flat', new THREE.CylinderGeometry(.33, .33, .05, 14), '#d84a48', Kit.m(0, 1.18, .05, Math.PI / 2));
    kit.add('flat', new THREE.CylinderGeometry(.27, .27, .06, 14), '#ffe27a', Kit.m(0, 1.18, .06, Math.PI / 2));
    blob(kit, '#4a2a20', 0, 1.18, .1, .32, .4, .12);
    blob(kit, '#f0c090', 0, 1.17, .15, .2, .28, .1);
    kit.box('flat', '#4a2a20', .12, .08, .06, 0, 1, .16);
    kit.box('flat', '#d8383a', .36, .5, .08, -.16, .5, .08); kit.box('flat', '#34507c', .36, .5, .08, .17, .5, .08);
    blob(kit, '#d8383a', -.18, .95, .1, .36, .24, .12); blob(kit, '#34507c', .18, .95, .1, .36, .24, .12);
    kit.box('flat', '#f0c090', .1, .18, .06, .02, .68, .16, 0, 0, -.4);
    for (const x of [-.4, .4]) { kit.cone('flat', '#ffe8b8', .05, .2, 5, x, .4, .18, 0, .05); flameTip(kit, x, .6, .18, .6); }
  },
};

/** Tongues of fire that stay put; the light that falls on the room flickers. */
export function fire(kit: Kit, x: number, y: number, z: number, s = 1): void {
  const tongues: [number, number, number, string][] = [[-.24, .5, .02, '#e8502a'], [.24, .55, 0, '#e8502a'], [-.1, .85, -.02, '#ff7a28'], [.1, .78, .04, '#ff8a30'], [0, .62, .12, '#ffc04a'], [-.13, .4, .16, '#ffd868'], [.14, .36, .16, '#ffe890']];
  for (const [dx, h, dz, tint] of tongues) kit.add('glow', new THREE.ConeGeometry(.17 * s, h * s, 5), tint, Kit.m(x + dx * s, y + h * s / 2, z + dz * s, 0, dx * 9));
}

/** Where a piece gives off light: height, strength, reach. */
export const GLOWS: Record<string, { y: number; power: number; radius: number }> = {
  lantern: { y: .6, power: 1.5, radius: 4.6 },
  candle_stand: { y: 1.7, power: 1.3, radius: 4.4 },
  stone_hearth: { y: .7, power: 2.2, radius: 6.5 },
  saints_icon: { y: .8, power: .8, radius: 2.6 },
};
/** Low things sit in the middle of their tile; tall ones stand at its near edge. */
export const LOW = new Set(['rug_wool', 'straw_bed', 'cushioned_basket']);

export function drawFurniture(kit: Kit, id: string): void {
  const draw = MODELS[id];
  if (draw) draw(kit);
  else kit.crate(0, 0, 0, .9, 0);
}

/** A kit that remembers which corners belong to which piece, so that one piece
 *  can slide about while the whole set still costs a handful of draw calls. */
export class FurnitureSet extends Kit {
  private readonly counts = new Map<Surface, number>();
  private readonly spans: Map<Surface, [number, number]>[] = [];
  private readonly spot: { x: number; z: number }[] = [];

  override add(surface: Surface, geometry: THREE.BufferGeometry, tint: Tint, m?: THREE.Matrix4, keepUv = false): void {
    const n = geometry.index ? geometry.index.count : geometry.attributes.position.count;
    super.add(surface, geometry, tint, m, keepUv);
    this.counts.set(surface, (this.counts.get(surface) ?? 0) + n);
  }
  piece(id: string, x: number, z: number, scale = 1): number {
    const before = new Map(this.counts);
    this.put(x, 0, z, 0, () => drawFurniture(this, id), scale);
    const span = new Map<Surface, [number, number]>();
    for (const [surface, end] of this.counts) { const start = before.get(surface) ?? 0; if (end > start) span.set(surface, [start, end]); }
    this.spans.push(span);
    return this.spot.push({ x, z }) - 1;
  }
  move(index: number, x: number, z: number): void {
    const from = this.spot[index];
    if (!from) return;
    const dx = x - from.x;
    const dz = z - from.z;
    if (!dx && !dz) return;
    this.spot[index] = { x, z };
    for (const [surface, [start, end]] of this.spans[index]) {
      const mesh = this.group.getObjectByName(surface) as THREE.Mesh | undefined;
      const p = mesh?.geometry.attributes.position;
      if (!p) continue;
      for (let i = start; i < end; i++) p.setXYZ(i, p.getX(i) + dx, p.getY(i), p.getZ(i) + dz);
      p.needsUpdate = true;
      mesh!.geometry.boundingSphere = null;
    }
  }
}
