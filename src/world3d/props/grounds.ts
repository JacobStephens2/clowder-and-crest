import * as THREE from 'three';
import { UV_SCALE, type Surface } from '../materials';
import { Kit, PALETTE, SEASON_COLORS, type Tint } from '../kit';

/** Parts shared by the outdoor puzzle boards: gardens, churchyard and alleys. */

/** Kept lawns stay green all year; the season only cools or warms them. */
export const LAWN = { spring: '#5f9a5c', summer: '#528c50', autumn: '#5c8054', winter: '#6a8a7c' } as const;

/** Loose triangles with a dark foot and a light tip, so a patch reads as standing blades. */
export function tallGrass(kit: Kit, x: number, z: number, w: number, d: number, options: { blades?: number; height?: number; foot?: Tint; tip?: Tint; seeds?: boolean } = {}): void {
  const blades = options.blades ?? 90;
  const height = options.height ?? .8;
  const foot = new THREE.Color(options.foot ?? '#3f8a48');
  const tip = new THREE.Color(options.tip ?? '#e4ff8c');
  const at: number[] = [];
  const color: number[] = [];
  const normal: number[] = [];
  const blade = (bx: number, bz: number, h: number, half: number, lean: number, a: THREE.Color, b: THREE.Color) => {
    at.push(bx - half, 0, bz, bx + half, 0, bz, bx + lean, h, bz + .02);
    color.push(a.r, a.g, a.b, a.r, a.g, a.b, b.r, b.g, b.b);
    // Facing the viewer, not the sky: lying snow must not turn the blades white.
    for (let i = 0; i < 3; i++) normal.push(0, .28, .96);
  };
  for (let i = 0; i < blades; i++) {
    const row = i / blades;
    const h = height * kit.range(.55, 1);
    const top = tip.clone().offsetHSL(kit.range(-.03, .03), 0, kit.range(-.12, .05));
    blade(x + kit.range(-.47, .47) * w, z + (row - .5) * d * .94, h, kit.range(.035, .06), kit.range(-.16, .16), foot, top);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  kit.addColored('flat', g);
  if (options.seeds !== false) for (let i = 0; i < 5; i++) kit.ball('flat', '#f2e6a0', .05, x + kit.range(-.4, .4) * w, height * kit.range(.7, .95), z + kit.range(-.4, .4) * d);
}

/**
 * A box that snow will not settle on. Snow lands on faces that look at the sky,
 * so the top is told it leans towards the viewer; moonlight falls on it the same.
 * Boards use it in winter to keep floor and walls apart under one white blanket.
 */
export function swept(kit: Kit, surface: Surface, tint: Tint, w: number, h: number, d: number, x: number, y: number, z: number): void {
  if (kit.season !== 'winter') { kit.box(surface, tint, w, h, d, x, y, z); return; }
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y + h / 2, z);
  const c = new THREE.Color(tint);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const color = new Float32Array(p.count * 3);
  const uv = new Float32Array(p.count * 2);
  const q = UV_SCALE[surface] ?? .2;
  for (let i = 0; i < p.count; i++) {
    const up = n.getY(i) > .5;
    uv[i * 2] = (Math.abs(n.getX(i)) > .5 ? p.getZ(i) : p.getX(i)) * q;
    uv[i * 2 + 1] = (up ? p.getZ(i) : p.getY(i)) * q;
    if (up) n.setXYZ(i, 0, .29, .957);
    color.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  kit.addColored(surface, g);
}

const HEDGE = { spring: '#4a8f58', summer: '#43854f', autumn: '#4c8258', winter: '#4d7566' } as const;

/** Clipped hedge with a slightly lumpy top. */
export function hedge(kit: Kit, x: number, z: number, w: number, d: number, h = .55, y = 0, clear = false): void {
  const c = HEDGE[kit.season];
  if (clear) swept(kit, 'grass', kit.shade(c, .02), w, h, d, x, y, z); else kit.box('grass', kit.shade(c, .02), w, h, d, x, y, z);
  const n = Math.max(2, Math.round(w * d * 5));
  for (let i = 0; i < n; i++) kit.ball('grass', kit.shade(new THREE.Color(c).multiplyScalar(1.25), .04), kit.range(.13, .2), x + kit.range(-.42, .42) * w, y + h - .03, z + kit.range(-.42, .42) * d);
}

/** Cone and ball topiary in a stone pot. */
export function topiary(kit: Kit, x: number, z: number, s = 1): void {
  const c = HEDGE[kit.season];
  kit.put(x, 0, z, 0, () => {
    kit.cone('stone', PALETTE.stoneLight, .32, .42, 8, 0, 0, 0, 0, .44);
    kit.cone('grass', kit.shade(c, .03), .62, 1.3, 8, 0, .4, 0, 0, .1);
    kit.ball('grass', kit.shade(c, .03), .3, 0, 1.85, 0, 1);
  }, s);
}

/** Seated stone cat on a plinth. */
export function catStatue(kit: Kit, x: number, z: number, y = 0, s = 1): void {
  const c = '#c4bac2';
  kit.put(x, y, z, 0, () => {
    kit.box('stone', PALETTE.stoneLight, 1, .7, 1);
    kit.box('stone', PALETTE.stone, 1.2, .14, 1.2, 0, .7);
    kit.cone('flat', c, .4, .95, 8, 0, .84, 0, 0, .2);
    kit.ball('flat', c, .28, 0, 1.95, .08, 1);
    for (const a of [-1, 1]) {
      kit.cone('flat', c, .12, .26, 4, a * .17, 2.12, .06);
      kit.box('flat', c, .13, .5, .16, a * .14, .84, .3);
    }
    kit.box('flat', c, .1, .1, .55, .38, .84, .12, 0, .5);
  }, s);
}

/** Headstones, crosses and little tombs. `solid` fills a whole board tile. */
export function grave(kit: Kit, x: number, z: number, d: number, solid = false): void {
  const c = kit.shade('#a9a4b8', .04);
  const lean = kit.range(-.06, .06);
  if (solid) {
    // A chest tomb: broad, pale and clearly something you walk around.
    kit.box('stone', PALETTE.stoneDark, .92, .14, d * .92, x, 0, z);
    kit.box('stone', c, .74, .34, d * .7, x, .14, z);
    swept(kit, 'flat', kit.shade('#c6c0d0', .02), .86, .1, d * .82, x, .48, z);
    swept(kit, 'flat', '#8f889c', .1, .02, d * .5, x, .58, z + .02);
    swept(kit, 'flat', '#8f889c', .4, .02, .1, x, .58, z - d * .1);
    return;
  }
  const kind = Math.floor(kit.range(0, 3));
  if (kind === 0) {
    kit.box('flat', c, .62, .7, .16, x, 0, z, 0, 0, lean);
    kit.add('flat', new THREE.CylinderGeometry(.31, .31, .16, 10), c, Kit.m(x, .7, z, Math.PI / 2));
  } else if (kind === 1) {
    kit.box('flat', c, .18, 1.15, .16, x, 0, z, 0, 0, lean);
    kit.box('flat', c, .7, .18, .16, x, .68, z, 0, 0, lean);
  } else {
    kit.box('flat', c, .7, .62, .18, x, 0, z, 0, 0, lean);
    kit.box('flat', PALETTE.stoneDark, .86, .14, .3, x, 0, z);
  }
  kit.box('grass', SEASON_COLORS[kit.season].ground[0], .7, .1, .9, x, 0, z + .6);
}

/** Iron lantern with a warm glass that reads as a lamp from above. */
export function lantern(kit: Kit, x: number, y: number, z: number, s = 1, power = 1, radius = 4): void {
  kit.box('flat', PALETTE.iron, .34 * s, .07 * s, .34 * s, x, y, z);
  kit.box('glow', '#ffc55e', .22 * s, .3 * s, .22 * s, x, y + .07 * s, z);
  for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box('flat', PALETTE.iron, .05 * s, .3 * s, .05 * s, x + a * .13 * s, y + .07 * s, z + b * .13 * s);
  kit.cone('flat', PALETTE.iron, .2 * s, .14 * s, 4, x, y + .37 * s, z, Math.PI / 4);
  kit.light(x, y + .25 * s, z, power, radius);
}
