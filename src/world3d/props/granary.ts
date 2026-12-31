import * as THREE from 'three';
import { Kit, PALETTE, type Tint } from '../kit';

/** Parts for the grain loft. */

/** A stuffed pillow: fat in the middle, pinched along the seams. */
function pillow(w: number, h: number, d: number, across = 5): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1, across, 2, 4).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // A stripe is a slice of the middle, so it keeps the full girth.
    const x = across > 1 ? p.getX(i) * 2 : 0;
    const y = p.getY(i) * 2;
    const z = p.getZ(i) * 2;
    const fat = Math.sqrt(Math.max(0, (1 - x * x * .86) * (1 - z * z * .86)));
    p.setXYZ(i, p.getX(i) * w * (1 - .1 * z * z), y * h / 2 * fat, z * d / 2 * (1 - .14 * x * x) * (1 + .1 * (1 - Math.abs(y))));
  }
  return g;
}

/** A full sack lying on its side, with a woven stripe round its middle. */
export function lyingSack(kit: Kit, x: number, y: number, z: number, turn = 0, s = 1, tint: Tint = '#b39c7c', stripe: Tint = kit.pick(['#8c4a48', '#4f6a90', '#8c4a48', '#7c7048'])): void {
  const c = kit.shade(tint, .03);
  kit.put(x, y, z, turn, () => {
    kit.add('grass', pillow(1.16, .62, .74), c, Kit.m(0, .25, 0));
    kit.add('flat', pillow(.16, .67, .77, 1), stripe, Kit.m(0, .25, 0));
  }, s);
}

/** Sacks piled on a pallet, `layers` high. */
export function sackPile(kit: Kit, x: number, z: number, w = 2, layers = 3, y = 0): void {
  kit.box('plank', PALETTE.woodDark, w + .2, .14, 1.5, x, y, z);
  for (let l = 0; l < layers; l++) {
    const n = Math.max(1, Math.round(w) - Math.floor(l / 2));
    for (let i = 0; i < n; i++) for (const row of l < 2 ? [-.36, .36] : [0]) {
      lyingSack(kit, x + (i - (n - 1) / 2) * 1.02 + (l % 2) * .15, y + .14 + l * .4, z + row, kit.range(-.12, .12) + (l % 2 ? Math.PI : 0), 1, kit.pick(['#b39c7c', '#a89070', '#bcaa8c']));
    }
  }
}

/** Open bin with a golden heap of grain. */
export function grainBin(kit: Kit, x: number, z: number, w = 2.4, d = 1.7): void {
  kit.box('plank', '#7a5238', w, .8, d, x, 0, z);
  for (const a of [-1, 1]) { kit.box('flat', PALETTE.woodDark, w + .12, .12, .14, x, .8, z + a * d / 2); kit.box('flat', PALETTE.woodDark, .14, .12, d + .12, x + a * w / 2, .8, z); }
  kit.add('grass', new THREE.IcosahedronGeometry(1, 2), '#f0c258', new THREE.Matrix4().makeScale(w * .46, .42, d * .44).setPosition(x, .78, z));
  kit.box('plank', PALETTE.woodLight, .12, .9, .1, x + w * .2, .95, z, .5, 0, -.5);
  for (let i = 0; i < 16; i++) kit.box('flat', kit.shade('#e8b84a'), .09, .04, .09, x + kit.range(-.7, .7) * w, 0, z + kit.range(.5, .8) * d);
}

export function hayBale(kit: Kit, x: number, z: number, y = 0, turn = 0): void {
  kit.put(x, y, z, turn, () => {
    kit.box('grass', kit.shade('#d8a848', .03), 1.3, .7, .8);
    for (const a of [-.35, .35]) kit.box('flat', '#8a5a30', .06, .72, .82, a);
  });
}

/** Square post on a stone foot, with the lantern hung on its near face. */
export function post(kit: Kit, x: number, z: number, h = 2.2): void {
  kit.box('stone', PALETTE.stone, .84, .28, .84, x, 0, z);
  kit.box('plank', '#6a4a40', .46, h, .46, x, .28, z);
  kit.box('plank', PALETTE.timberDark, .6, .16, .6, x, h + .2, z);
}

/**
 * The pushable crate as one mesh: warm boards, dark iron-bound frame and a heap
 * of golden grain, so it can never be mistaken for the pale sacks of the walls.
 */
export function crateGeometry(size: number, height: number): THREE.BufferGeometry {
  const kit = new Kit(5);
  const s = size;
  kit.box('plank', '#d8924c', s, height, s);
  const e = s * .13;
  const o = (s - e) / 2 + .015;
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) kit.box('plank', '#8a4c2c', e, height + .06, e, a * o, 0, b * o);
    for (const y of [0, height - e * .85]) { kit.box('plank', '#9c5a34', s, e * .9, e, 0, y, a * o); kit.box('plank', '#9c5a34', e, e * .9, s, a * o, y, 0); }
  }
  kit.box('plank', '#9c5a34', s * .95, e * .8, .05, 0, height * .42, s / 2 + .01, 0, 0, .5);
  const heap = new THREE.IcosahedronGeometry(1, 2);
  // One plain spot of the board texture, so the grain shows no plank lines.
  const uv = heap.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, .03, .06);
  kit.add('plank', heap, '#ffcf52', new THREE.Matrix4().makeScale(s * .41, .17, s * .41).setPosition(0, height - .02, 0), true);
  const group = kit.finish();
  (group.userData.glow as { texture: THREE.Texture }).texture.dispose();
  return (group.children[0] as THREE.Mesh).geometry;
}
