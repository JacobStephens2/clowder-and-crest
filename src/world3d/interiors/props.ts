import * as THREE from 'three';
import { Kit, PALETTE, type Tint } from '../kit';
import { ROOM, type RoomKit } from './room';

/** Small furnishings that several rooms share. Everything stands on `y`. */

export function stool(k: Kit, x: number, z: number, y = 0, h = .6, tint: Tint = PALETTE.woodLight): void {
  k.cone('plank', k.shade(tint), .36, .12, 9, x, y + h, z, 0, .36);
  for (let i = 0; i < 3; i++) { const a = i * 2.1; k.box('flat', PALETTE.woodDark, .1, h, .1, x + Math.sin(a) * .22, y, z + Math.cos(a) * .22); }
}
export function mug(k: Kit, x: number, y: number, z: number, tint: Tint = '#b58a55', froth = true): void {
  k.cone('flat', tint, .12, .26, 7, x, y, z, 0, .12);
  if (froth) k.cone('flat', '#f4ead0', .13, .07, 7, x, y + .25, z, 0, .1);
  k.box('flat', PALETTE.woodDark, .1, .14, .05, x + .16, y + .06, z);
}
export function plate(k: Kit, x: number, y: number, z: number, food: Tint = '#c98a48'): void {
  k.cone('flat', '#d8d0d4', .24, .05, 9, x, y, z, 0, .28);
  k.ball('flat', k.shade(food), .15, x, y + .12, z);
}
export function bottle(k: Kit, x: number, y: number, z: number, tint: Tint = '#4f7a5a'): void {
  k.cone('flat', tint, .1, .3, 7, x, y, z, 0, .1);
  k.cone('flat', tint, .09, .22, 7, x, y + .3, z, 0, .04);
}
export function fish(k: Kit, x: number, y: number, z: number, turn = 0, tint: Tint = '#8fb0cc', s = 1): void {
  k.put(x, y, z, turn, () => {
    k.add('flat', new THREE.IcosahedronGeometry(.2, 1), k.shade(tint), new THREE.Matrix4().makeScale(1.7, .5, .8).setPosition(0, .08, 0));
    k.add('flat', new THREE.ConeGeometry(.16, .26, 3), tint, Kit.m(-.42, .08, 0, 0, 0, -Math.PI / 2));
    k.box('flat', '#241820', .05, .05, .05, .24, .12, .08);
  }, s);
}
export function ladder(k: Kit, x: number, z: number, height: number, lean = .22, turn = 0, y = 0, w = .7): void {
  k.put(x, y, z, turn, () => {
    for (const a of [-1, 1]) k.box('flat', PALETTE.wood, .12, height, .12, a * w / 2, 0, 0, -lean);
    for (let h = .4; h < height - .2; h += .5) k.box('flat', PALETTE.woodLight, w, .1, .1, 0, h, (height / 2 - h) * Math.tan(lean));
  });
}
export function coil(k: Kit, x: number, y: number, z: number, r = .4, tint: Tint = '#c0a070'): void {
  for (let i = 0; i < 3; i++) k.add('flat', new THREE.TorusGeometry(r - i * .05, .08, 5, 12).rotateX(Math.PI / 2), k.shade(tint), Kit.m(x, y + .08 + i * .12, z));
}
/** Rope or beam between two points. */
export function bar(k: Kit, tint: Tint, a: [number, number, number], b: [number, number, number], thick = .06, surface: 'flat' | 'plank' = 'flat'): void {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const way = B.clone().sub(A);
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).setPosition(A.add(B).multiplyScalar(.5));
  k.add(surface, new THREE.BoxGeometry(thick, way.length(), thick), tint, m);
}
export function wheel(k: Kit, x: number, y: number, z: number, r: number, turn = 0, spokes = 8, tint: Tint = PALETTE.wood): void {
  k.put(x, y, z, turn, () => {
    k.add('flat', new THREE.TorusGeometry(r, r * .1, 5, 18), tint);
    k.cone('flat', PALETTE.iron, r * .18, r * .1, 8, 0, -r * .05, 0, 0, r * .18);
    for (let i = 0; i < spokes / 2; i++) k.add('flat', new THREE.BoxGeometry(r * 2, r * .1, r * .1), PALETTE.woodLight, Kit.m(0, 0, 0, 0, 0, i / spokes * Math.PI * 2));
  });
}
export function pot(k: Kit, x: number, y: number, z: number, r = .4, tint: Tint = PALETTE.iron, fill: Tint = '#c0703a'): void {
  k.cone('flat', tint, r * .7, r * .9, 9, x, y, z, 0, r);
  k.cone('flat', fill, r * .85, .04, 9, x, y + r * .84, z, 0, r * .85);
  k.add('flat', new THREE.TorusGeometry(r, r * .12, 4, 12).rotateX(Math.PI / 2), tint, Kit.m(x, y + r * .9, z));
}
export function book(k: Kit, x: number, y: number, z: number, tint: Tint, turn = 0): void {
  k.box('flat', tint, .5, .12, .36, x, y, z, 0, turn); k.box('flat', '#efe4c8', .46, .07, .34, x + .02, y + .03, z + .02, 0, turn);
}
export function herbs(k: Kit, x: number, y: number, z: number, tint: Tint = '#7f8f4a'): void {
  k.box('flat', '#c0a070', .04, .3, .04, x, y, z);
  k.cone('flat', k.shade(tint), .2, .55, 6, x, y - .5, z, 0, .05);
}
/** Timber posts, braces and rails pressed against a wall that faces +Z. */
export function timbering(k: Kit, z: number, y0: number, y1: number, posts: number[], tint: Tint = PALETTE.timber): void {
  for (const x of posts) k.box('flat', tint, .28, y1 - y0, .22, x, y0, z);
  for (const y of [y0, y1 - .26]) k.box('flat', tint, ROOM.w, .26, .26, 0, y, z);
}
/** The same along both side walls. */
export function sideTimbering(k: Kit, y0: number, y1: number, posts: number[], tint: Tint = PALETTE.timber): void {
  for (const a of [-1, 1]) {
    for (const z of posts) k.box('flat', tint, .22, y1 - y0, .28, a * (ROOM.w / 2 - .08), y0, z);
    for (const y of [y0, y1 - .26]) k.box('flat', tint, .24, .26, ROOM.d, a * (ROOM.w / 2 - .08), y, 0);
  }
}
/** Bed for a guest: only ever seen in neighbouring rooms. */
export function bed(k: Kit, x: number, z: number, quilt: Tint, turn = 0): void {
  k.put(x, 0, z, turn, () => {
    k.box('plank', PALETTE.wood, 1.9, .5, 3.1); k.box('plank', PALETTE.woodDark, 1.9, 1.5, .16, 0, 0, -1.55);
    k.box('flat', '#efe4d0', 1.7, .2, 2.9, 0, .5, 0); k.box('flat', quilt, 1.8, .24, 2, 0, .52, .5);
    k.box('flat', '#fff4e0', 1.1, .24, .55, 0, .7, -1.05);
    for (let i = 0; i < 6; i++) k.box('flat', k.shade(k.pick(PALETTE.cloth), .08), .5, .03, .5, -.6 + (i % 3) * .6, .765, .1 + Math.floor(i / 3) * .8);
  });
}
/** Snow, leaves and a lamp on whatever street runs past the front door. */
export function doorstep(r: RoomKit): void {
  for (const x of [-15.5, -6.6, 12.5]) r.lampPost(x, 8.9, -.3, 1.7);
  r.barrel(6.4, 8.8, -.3, .9);
  r.crate(7.6, 9.1, -.3, .8);
  if (r.snowy) for (let i = 0; i < 16; i++) {
    const s = r.range(.5, 1.1);
    r.add('flat', new THREE.IcosahedronGeometry(1, 1), '#c4d0e8', new THREE.Matrix4().makeScale(s, s * .28, s * .55).setPosition((i % 2 ? 1 : -1) * r.range(2.8, 15), -.32, r.range(7.7, 10)));
  }
}
