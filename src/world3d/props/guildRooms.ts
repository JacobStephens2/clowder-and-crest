import * as THREE from 'three';
import { Kit, PALETTE, type Tint } from '../kit';
import { blob, fire, flameTip, tube } from './furniture';

/**
 * The guild's rooms, after the painted ones (public/assets/sprites/scenes/
 * guild-*.webp): same furniture in the same places, but built and lit.
 *
 * Every room is drawn 10 wide with a back wall 3.3 high at z = 0, open towards
 * +Z, and then stretched to fit the view that wants it.
 */
export type RoomKind = 'shelter' | 'sleeping' | 'kitchen' | 'operations' | 'cellar';
export interface RoomShape {
  width: number;
  height: number;
  depth: number;
  /** False for a room the guild has not opened: dark, dusty and shuttered. */
  open: boolean;
  /** Hour outside the window, 0 day .. 1 night. */
  time: number;
  /** Leave the floor to the caller, who has a grid to show on it. */
  bareFloor?: boolean;
}

/** `put` with a different scale for each direction. */
export function stretch(kit: Kit, x: number, y: number, z: number, sx: number, sy: number, sz: number, draw: () => void): void {
  const inner = kit as unknown as { at: THREE.Matrix4 };
  const before = inner.at.clone();
  inner.at.multiply(new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z));
  draw();
  inner.at.copy(before);
}

export const FLOORS: Record<RoomKind, { surface: 'flat' | 'flag' | 'plank' | 'stone'; tints: string[] }> = {
  shelter: { surface: 'flat', tints: ['#6a5546', '#705a49', '#655142'] },
  sleeping: { surface: 'flag', tints: ['#8a6a92', '#80628a', '#8f7096'] },
  kitchen: { surface: 'flag', tints: ['#9c6452', '#a46c58', '#945c4c'] },
  operations: { surface: 'plank', tints: ['#4c5e8c', '#465684', '#526494'] },
  cellar: { surface: 'flag', tints: ['#5e5668', '#574f62', '#645b6e'] },
};
/** A stretch of masonry or flooring with smaller courses than a town wall has:
 *  these rooms are seen much closer than the streets are. */
export function slab(kit: Kit, surface: 'stone' | 'flag' | 'plank' | 'plaster', tint: Tint, w: number, h: number, x: number, y: number, z: number, flat = false, scale = .36): void {
  const g = new THREE.PlaneGeometry(w, h, Math.max(1, Math.round(w)), Math.max(1, Math.round(h))).toNonIndexed();
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + x) * scale, (p.getY(i) + y) * scale);
  kit.add(surface, g, tint, flat ? Kit.m(x, y, z + h / 2, -Math.PI / 2) : Kit.m(x, y + h / 2, z), true);
}
const WALLS: Record<RoomKind, string> = { shelter: '#97908c', sleeping: '#8f7ba6', kitchen: '#d8bca0', operations: '#5d6c9e', cellar: '#6c6478' };

/** An unlit picture plane painted top to bottom: the sky seen through a gap. */
function sky(kit: Kit, w: number, h: number, x: number, y: number, z: number, time: number): void {
  const tones = time < .3 ? ['#4f8ed0', '#93c0e6', '#dce8e0'] : time < .85 ? ['#4a3f86', '#a8629c', '#f09a78'] : ['#1a2258', '#39448c', '#6a6ab0'];
  for (let i = 0; i < 2; i++) {
    const g = new THREE.PlaneGeometry(w, h / 2).toNonIndexed();
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    for (let v = 0; v < p.count; v++) {
      const tone = new THREE.Color(tones[p.getY(v) > 0 ? i : i + 1]);
      tone.toArray(c, v * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    kit.addColored('glow', g.applyMatrix4(Kit.m(x, y + h * (.75 - i * .5), z)));
  }
}
/** Rooftops across the way, some with a light on. */
function roofline(kit: Kit, w: number, x: number, y: number, z: number, time: number): void {
  const tint = time < .3 ? '#7f9ab4' : time < .85 ? '#5c4478' : '#262a58';
  for (let q = -w / 2 + .16; q < w / 2 - .08; q += .3) {
    const h = kit.range(.12, .34);
    kit.box('glow', tint, .26, h, .01, x + q, y, z);
    kit.add('glow', new THREE.ConeGeometry(.2, .2, 4), tint, Kit.m(x + q, y + h + .08, z, 0, Math.PI / 4));
    if (time > .3 && kit.rand() < .75) kit.box('glow', '#ffc45a', .06, .08, .012, x + q, y + h * .45, z + .02);
  }
}
/** Pointed or round stone arch around an opening `w` wide, springing at `y`. */
function arch(kit: Kit, x: number, y: number, z: number, w: number, legs: number, tint: Tint, thick = .22, deep = .22, point = 1): void {
  const r = w / 2 + thick / 2;
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i + .5) / n * Math.PI;
    kit.box('flat', kit.shade(tint, .06), thick, Math.PI * r / n * .94, deep, x + Math.cos(a) * r, y + legs + Math.sin(a) * r * point - Math.PI * r / n * .47, z, 0, 0, a);
  }
  const rows = Math.max(1, Math.round(legs / .3));
  for (let i = 0; i < rows; i++) for (const s of [-1, 1]) kit.box('flat', kit.shade(tint, .06), thick * (i % 2 ? 1.15 : .95), legs / rows * .94, deep, x + s * r, y + legs * i / rows, z);
}
/** Leaded window with the sky behind it. */
function window(kit: Kit, x: number, y: number, w: number, legs: number, frame: Tint, time: number, open: boolean, glass?: string): void {
  const h = legs + w / 2;
  if (!open) {
    kit.box('flat', '#17131c', w, h * .95, .04, x, y, .03);
    for (let i = 0; i < 5; i++) kit.box('plank', kit.shade('#54464a'), w * 1.1, h / 5 * .82, .07, x, y + h * i / 5, .1, 0, 0, kit.range(-.05, .05));
    kit.box('plank', '#463a40', .14, h * 1.1, .07, x - w * .2, y - .04, .16, 0, 0, -.32);
    kit.box('glow', '#7a86a8', .035, h * .5, .02, x + w * .22, y + .2, .08);
  } else {
    if (glass) kit.box('glow', glass, w, h * .96, .02, x, y, .02);
    else {
      sky(kit, w, h * .98, x, y, .03, time);
      if (time > .5) kit.add('glow', new THREE.CircleGeometry(w * .14, 12), '#fff2cc', Kit.m(x - w * .12, y + h * .72, .05));
      roofline(kit, w, x, y, .05, time);
    }
    const lead = new THREE.Color(frame).multiplyScalar(.42);
    const n = 3;
    for (let i = -n; i <= n; i++) for (const s of [-1, 1]) {
      const cx = x + i * w / n * .62;
      if (Math.abs(cx - x) < w * .55) kit.box('flat', lead, .026, h * .8, .01, cx, y + h * .06, .062, 0, 0, s * .42);
    }
  }
  // Mask the square corners behind the curve of the arch.
  arch(kit, x, y, .1, w, legs, frame, .18, .24);
  kit.box('flat', kit.shade(frame), w + .7, .15, .42, x, y - .15, .14);
}
function wallCorners(kit: Kit, x: number, y: number, w: number, legs: number, tint: Tint): void {
  // Little steps of wall that turn the square opening into an arch.
  for (let i = 0; i < 4; i++) { const a = (i + .5) / 4; const cut = w / 2 * (1 - Math.sqrt(1 - a * a)); if (cut > .02) for (const s of [-1, 1]) kit.box('stone', tint, cut, w / 8, .1, x + s * (w / 2 - cut / 2), y + legs + w / 2 * i / 4, .06); }
}
function hangingLantern(kit: Kit, x: number, y: number, z: number, lit: boolean, power = 1.1, radius = 4.4): void {
  kit.box('flat', PALETTE.iron, .03, .3, .03, x, y + .42, z);
  kit.cone('flat', PALETTE.iron, .2, .15, 6, x, y + .32, z, 0, .05);
  kit.box('flat', PALETTE.iron, .27, .05, .27, x, y - .05, z);
  if (lit) { kit.box('glow', '#ffc050', .19, .32, .19, x, y, z); kit.box('glow', '#fff4c0', .08, .18, .2, x, y + .05, z + .01); kit.light(x, y + .2, z + .35, power, radius); }
  else kit.box('flat', '#565064', .19, .32, .19, x, y, z);
  for (const s of [-1, 1]) kit.box('flat', PALETTE.iron, .035, .35, .035, x + s * .11, y, z + .11);
}
function bracket(kit: Kit, x: number, y: number, lit: boolean, power?: number, radius?: number): void {
  kit.box('flat', PALETTE.iron, .07, .5, .06, x - .22, y + .5, .08);
  kit.box('flat', PALETTE.iron, .06, .06, .5, x - .22, y + .92, .3);
  kit.box('flat', PALETTE.iron, .28, .05, .05, x - .1, y + .92, .52);
  hangingLantern(kit, x, y + .16, .52, lit, power, radius);
}
function ivy(kit: Kit, x: number, top: number, w: number, drop: number, n: number, tint = '#5f8a48'): void {
  for (let i = 0; i < n; i++) {
    const a = kit.rand();
    blob(kit, kit.shade(tint, .08), x + kit.range(-w / 2, w / 2) * (1 - a * .5), top - a * a * drop, .1 + kit.range(0, .12), kit.range(.13, .24), kit.range(.12, .2), .1, 0, kit.range(-.6, .6));
  }
}
function cushion(kit: Kit, x: number, y: number, z: number, tint: Tint, tilt = 0, s = 1): void {
  kit.box('flat', tint, .44 * s, .36 * s, .15 * s, x, y + .03, z, -.18, 0, tilt);
  kit.box('flat', new THREE.Color(tint).multiplyScalar(1.15), .34 * s, .27 * s, .2 * s, x, y + .07, z, -.18, 0, tilt);
  for (const q of [-1, 1]) kit.box('flat', new THREE.Color(tint).multiplyScalar(.75), .07, .07, .1, x + q * .23 * s, y + .37 * s + q * tilt * .2, z - .03);
  kit.box('flat', new THREE.Color(tint).multiplyScalar(.6), .09, .09, .03, x, y + .16 * s, z + .11 * s, 0, 0, .78);
}
/** Checked blanket thrown over the edge of a bench. */
function checkedBlanket(kit: Kit, x: number, y: number, z: number, s = 1, turn = 0): void {
  const colors = ['#a84a5c', '#f0d8c0', '#5a62a0'];
  kit.put(x, y, z, turn, () => {
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const drape = j > 2;
      kit.box('flat', colors[(i + j) % 3], .2, drape ? .17 : .05, drape ? .05 : .17, (i - 2) * .2 + (drape ? (j - 2) * .05 : 0), drape ? .02 - (j - 2) * .16 : .05 + Math.sin(i * 1.4) * .025, drape ? .36 : -.2 + j * .18);
    }
    for (let i = 0; i < 9; i++) kit.box('flat', '#f0d8c0', .03, .09, .03, (i - 4) * .115 + .1, -.38, .36);
  }, s);
}
function jar(kit: Kit, x: number, y: number, z: number, tint: Tint, lid: Tint, s = 1): void {
  kit.cone('flat', tint, .13 * s, .25 * s, 7, x, y, z, 0, .14 * s);
  kit.cone('flat', lid, .13 * s, .08 * s, 7, x, y + .25 * s, z, 0, .11 * s);
}
function timber(kit: Kit, xs: number[], h: number, tint: Tint, braces = true): void {
  for (const x of xs) {
    kit.box('plank', kit.shade(tint, .02), .3, h, .22, x, 0, .08);
    if (!braces) continue;
    for (const s of [-1, 1]) if (Math.abs(x + s * .6) < 5) kit.box('plank', tint, .16, 1.05, .14, x + s * .42, h - .98, .12, 0, 0, -s * .75);
  }
  kit.box('plank', tint, 10, .26, .3, 0, h - .2, .1);
}
function cupboard(kit: Kit, x: number, w: number, tint: Tint, h = .95): void {
  kit.box('plank', tint, w, h, .55, x, 0, .3);
  kit.box('plank', new THREE.Color(tint).multiplyScalar(1.35), w + .12, .1, .68, x, h, .32);
  const n = Math.max(1, Math.round(w / .7));
  for (let i = 0; i < n; i++) {
    const cx = x - w / 2 + w * (i + .5) / n;
    kit.box('flat', new THREE.Color(tint).multiplyScalar(.62), w / n * .84, h * .72, .04, cx, h * .12, .58);
    kit.box('plank', new THREE.Color(tint).multiplyScalar(1.18), w / n * .7, h * .58, .05, cx, h * .19, .6);
    kit.box('flat', PALETTE.iron, .05, .16, .06, cx + (i % 2 ? -1 : 1) * w / n * .24, h * .4, .64);
  }
}
function bench(kit: Kit, x: number, w: number): void {
  kit.box('plank', '#7a4a44', w, .62, .6, x, 0, .34);
  kit.box('plank', '#a06a58', w + .1, .1, .72, x, .62, .36);
  const n = Math.round(w / .42);
  for (let i = 0; i < n; i++) {
    const cx = x - w / 2 + w * (i + .5) / n;
    kit.box('flat', '#4a2a34', w / n * .66, .3, .03, cx, .12, .64);
    kit.add('flat', new THREE.CylinderGeometry(w / n * .33, w / n * .33, .03, 8), '#4a2a34', Kit.m(cx, .42, .64, Math.PI / 2));
  }
}
/** Dust sheets, cobwebs and crates: nobody has been in here for years. */
function abandoned(kit: Kit): void {
  for (const s of [-1, 1]) for (let i = 1; i < 5; i++) kit.box('flat', '#8f8a9a', .014, i * .24, .014, s * (4.86 - i * .11), 3.2 - i * .24, .3 + i * .05, 0, 0, s * .75);
  kit.crate(3.9, 1, 0, .75, .2); kit.crate(4.2, .9, .75, .5, .5); kit.barrel(-4.35, 1.2, 0, .7);
  blob(kit, '#a49eae', 1.1, .35, .9, 1.7, .95, .8); blob(kit, '#8f8a9c', 1.6, .3, 1, .9, 1.1, .7);
  kit.light(-2, 1.5, 1.6, .5, 5, '#8c96d0'); kit.light(2.6, 1.5, 1.6, .5, 5, '#8c96d0');
  for (const x of [-3, -.6, 2.7]) kit.box('plank', '#5a4c52', 1, .06, .22, x, .02, kit.range(1.6, 2.8), 0, kit.range(-.6, .6));
}

function shelter(kit: Kit, open: boolean, time: number): void {
  // A gap at the right looks out over the fields to the mill.
  slab(kit, 'stone', WALLS.shelter, 6.4, 2.85, -1.8, 0, 0);
  slab(kit, 'stone', '#8a8480', 1.5, .7, 1.9, 0, .005);
  sky(kit, 4.6, 3.3, 3.2, 0, -.7, Math.max(.4, time));
  const far = time > .85 ? '#2a3058' : '#7a6a9c';
  for (let i = 0; i < 6; i++) kit.add('glow', new THREE.CircleGeometry(kit.range(.5, .9), 9), i % 2 ? far : new THREE.Color(far).multiplyScalar(.8), Kit.m(1.4 + i * .75, .75, -.66 + i * .003));
  kit.add('glow', new THREE.ConeGeometry(.2, .8, 6), '#4a3a68', Kit.m(4, 1.75, -.6));
  for (const a of [.5, 2.07]) kit.box('glow', '#3c2e58', .07, 1.1, .02, 4, 1.5, -.55, 0, 0, a);
  for (let i = 0; i < 6; i++) {
    const x = 1.9 + i * .58;
    kit.box('plank', kit.shade('#6a4c3e'), .15, 1.15 + (i % 2) * .1, .12, x, 0, .02, 0, 0, kit.range(-.05, .05));
  }
  for (const y of [.42, .85]) kit.box('plank', '#7a5846', 3.4, .13, .08, 3.4, y, .06, 0, 0, .02);
  ivy(kit, 3.6, .5, 3, .4, 16, '#48703c');
  ivy(kit, -2.7, 2.7, 1.2, 1.7, 30, '#54803e'); ivy(kit, .4, 2.6, .9, 2.1, 26, '#4c7a3c');
  // Tree-trunk posts lashed with rope, and the patched canvas they carry.
  for (const x of [-4.65, 1.75]) {
    kit.cone('flat', '#5c4034', .26, 3.2, 7, x, 0, .5, 0, .2);
    for (const y of [1.5, 1.62, 2.7, 2.82]) kit.cone('flat', '#c8a068', .27, .09, 7, x, y, .5, 0, .27);
  }
  kit.box('flat', '#54392f', 6.9, .2, .2, -1.45, 2.72, .55, 0, 0, -.05);
  kit.box('flat', '#54392f', 3.4, .18, .18, 3.3, 2.7, .55, 0, 0, .12);
  const cloth = ['#c29a58', '#b58c4c', '#cba562', '#ae8446'];
  for (let i = 0; i < 20; i++) {
    const x = -4.75 + i * .5;
    const sag = Math.sin(i / 19 * Math.PI * 2.6) * .1;
    kit.box('flat', i === 11 || i === 12 ? '#a84c3e' : cloth[i % 4], .52, .07, 1.5, x, 2.95 + sag, .35, .32, 0, sag * .4);
    kit.cone('flat', cloth[(i + 1) % 4], .24, .3 + (i * 7 % 5) * .07, 3, x, 2.42 + sag, 1.05, 0, 0);
    kit.box('flat', cloth[(i + 1) % 4], .5, .28, .05, x, 2.62 + sag, 1.06);
  }
  // Grain sacks, a straw nest, planks, a barrel and a crate.
  const canvas = '#cdb48c';
  kit.sack(-4, .62, 0, 1.25, canvas); kit.sack(-3.3, .95, 0, 1.05, canvas); kit.sack(-3.85, .5, .8, .95, canvas);
  kit.cone('flat', '#c0a47a', .26, .5, 8, -2.72, 0, 1.1, 0, .32);
  blob(kit, '#f0b840', -2.72, .52, 1.1, .56, .2, .5);
  for (let i = 0; i < 60; i++) { const a = kit.range(0, 6.28); const r = kit.range(.3, .56); kit.box('flat', kit.pick(['#f0c050', '#d89c3a', '#b87c30']), .4, .05, .05, -1.85 + Math.cos(a) * r, .06 + (1 - Math.abs(r - .45) * 3) * kit.range(.05, .42), 1.05 + Math.sin(a) * r * .7, 0, a + 1.57, kit.range(-.5, .5)); }
  blob(kit, '#8a3a52', -1.85, .3, 1.1, .75, .28, .5, 0, .1); kit.box('flat', '#d8a0a8', .3, .03, .3, -1.75, .43, 1.1, 0, .3);
  for (const [x, h, r] of [[-.95, 2.1, .1], [-.68, 1.9, .16], [-.4, 1.7, .22]]) kit.box('plank', kit.shade('#8a6248'), .24, h, .1, x, 0, .35, 0, 0, -r);
  kit.barrel(.95, .6, 0, 1.05); kit.crate(1.95, .95, 0, .8, .12);
  for (let i = 0; i < 26; i++) kit.box('flat', '#e0b050', .3, .02, .03, kit.range(-3, 1), .01, kit.range(1, 2.6), 0, kit.range(0, 3));
  tube(kit, PALETTE.iron, [[-4.55, 2.45, .7], [-4.2, 2.62, .8], [-3.9, 2.45, .8]], .035);
  hangingLantern(kit, -3.9, 1.75, .8, open, 1.6, 6.4);
  if (open) { kit.light(1.4, 1.4, 1.4, .8, 5); kit.light(4.2, 1, .8, .7, 3.4, '#e08ab0'); }
}

function sleeping(kit: Kit, open: boolean, time: number): void {
  const wall = open ? WALLS.sleeping : '#6f6878';
  const wood = open ? '#8a5442' : '#5c4a4c';
  slab(kit, 'stone', wall, 10, 3.3, 0, 0, 0);
  timber(kit, [-4.85, -.75, 1.75, 4.85], 3.3, wood);
  window(kit, -2.85, 1.02, 1.5, 1.05, open ? '#b7a4c4' : '#7c7486', time, open);
  wallCorners(kit, -2.85, 1.02, 1.5, 1.05, wall);
  if (!open) {
    kit.box('plank', '#4c3e44', 1.3, 2.1, .1, .5, 0, .08); arch(kit, .5, 0, .1, 1.3, 1.6, '#7c7486');
    for (const y of [.5, 1.3]) kit.box('plank', '#5e4e52', 1.9, .22, .08, .5, y, .2, 0, 0, y > 1 ? .2 : -.12);
    abandoned(kit); return;
  }
  // Curtains gathered with gold cords.
  kit.box('flat', '#5a3a30', 2.9, .08, .08, -2.85, 2.98, .3);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) { kit.box('flat', i % 2 ? '#a83a58' : '#8a2a48', .15, 1.15, .1 + (i % 2) * .04, -2.85 + s * (.88 + i * .13), 1.86, .3); kit.box('flat', i % 2 ? '#a83a58' : '#8a2a48', .12, .95, .1, -2.85 + s * (1.08 + i * .08), .95, .3, 0, 0, s * -.06); }
    kit.box('flat', '#ffcc58', .5, .1, .16, -2.85 + s * 1.12, 1.84, .33); kit.box('flat', '#ffcc58', .1, .36, .1, -2.85 + s * 1.02, 1.5, .4);
  }
  bench(kit, -2.85, 3.8); bench(kit, 3.35, 2.8);
  cushion(kit, -4.4, .72, .3, '#f0c8b0', .2); checkedBlanket(kit, -3.75, .75, .36, 1.05, .1);
  cushion(kit, -1.45, .72, .3, '#a83a5a', -.1); cushion(kit, -1.08, .72, .34, '#5a6ab0', -.25);
  // The wicker bed under the window.
  kit.cone('flat', '#a86a38', .42, .3, 10, -2.55, .72, .4, 0, .52);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; blob(kit, i % 2 ? '#e0a058' : '#b87840', -2.55 + Math.cos(a) * .5, 1.02, .4 + Math.sin(a) * .34, .3, .13, .16, -a + 1.57); }
  blob(kit, '#b84a70', -2.6, 1.04, .4, .75, .2, .45); blob(kit, '#ffe4cc', -2.38, 1.12, .4, .4, .22, .3);
  cushion(kit, 2.35, .72, .3, '#f4d0b0', .15); cushion(kit, 2.8, .72, .34, '#b04058', 0); cushion(kit, 3.22, .72, .3, '#5c66a8', -.15);
  checkedBlanket(kit, 4.1, .75, .36, 1, -.05);
  // Arched door with long iron hinges.
  kit.box('plank', '#9c5c3e', 1.4, 2.35, .1, .5, 0, .06);
  for (const x of [.05, .35, .65, .95]) kit.box('flat', '#5e3428', .035, 2.3, .03, x, 0, .12);
  wallCorners(kit, .5, 0, 1.44, 1.65, wall);
  arch(kit, .5, 0, .12, 1.4, 1.65, '#b7a4c4', .26, .3);
  for (const y of [.5, 1.5]) { kit.box('flat', '#382c44', 1, .1, .05, .32, y, .13); kit.ball('flat', '#382c44', .1, .84, y + .05, .13); }
  tube(kit, '#2c2434', [[.98, 1.15, .16], [1.06, 1.05, .2], [.98, .95, .2], [.9, 1.05, .18]], .03, true);
  bracket(kit, 2.32, 1.45, true, 1.15, 3.6);
  // A shelf of folded blankets with a trailing plant.
  kit.box('plank', '#9c6248', 2, .1, .44, 3.75, 1.95, .24);
  for (const x of [3, 4.5]) kit.box('plank', '#7a4a3a', .12, .3, .32, x, 1.67, .18);
  ['#4f629c', '#b04a5c', '#f0d8c8'].forEach((c, i) => { kit.box('flat', c, .95 - i * .06, .19, .36, 3.4, 2.05 + i * .2, .26); kit.box('flat', '#f8e8d8', .9 - i * .06, .03, .37, 3.4, 2.1 + i * .2, .265); });
  kit.cone('flat', '#c07048', .2, .32, 8, 4.38, 2.05, .3, 0, .28);
  ivy(kit, 4.4, 2.75, .9, .6, 18, '#74a04c'); ivy(kit, 4.6, 2.4, .5, 1.5, 16, '#649440');
  // Moonlight falls through the window; lamplight answers it.
  kit.light(-2.6, .3, 2.3, .9, 2.6, time > .5 ? '#8f9cff' : '#ffe8c0');
  kit.light(3.6, 1.2, 1.2, .45, 4, '#ffc8a0'); kit.light(.4, 1.5, 1.8, .42, 4, '#e8b4d8'); kit.light(-1.7, 1.2, 1.5, .4, 3.6, '#d8a0e8'); kit.light(-4, 1.2, 1.4, .4, 3.4, '#c8a4f0');
}

function kitchen(kit: Kit, open: boolean, time: number): void {
  const wood = open ? '#8a4630' : '#5a4848';
  const plaster = open ? WALLS.kitchen : '#7e747a';
  slab(kit, 'plaster', plaster, 10, 3.3, 0, 0, 0);
  timber(kit, [-4.85, -3.85, -.95, 1.7, 4.85], 3.3, wood);
  const stone = open ? '#c0a090' : '#7e7682';
  // The great hearth.
  kit.box('flat', stone, 2.6, 3.3, .3, -2.3, 0, .12); slab(kit, 'stone', stone, 2.6, 3.3, -2.3, 0, .28, false, .5);
  kit.box('flat', open ? '#5a2018' : '#1a161c', 1.7, 2, .06, -2.3, .12, .3);
  if (open) for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) kit.box('flat', kit.shade('#a03c24', .05), .3, .2, .05, -3.0 + c * .35 + (r % 2) * .1, .5 + r * .24, .33);
  arch(kit, -2.3, .1, .45, 1.8, 1.1, stone, .34, .5);
  kit.box('stone', new THREE.Color(stone).multiplyScalar(.85), 2.9, .16, .95, -2.3, 0, .55);
  if (!open) { window(kit, 1.05, 1.45, .75, .65, '#7e7682', time, false); cupboard(kit, .4, 1.9, wood); abandoned(kit); return; }
  kit.box('flat', '#2c2028', .05, 1.1, .05, -2.3, 1.45, .5);
  blob(kit, '#383040', -2.3, 1.22, .55, .86, .7, .6); kit.cone('flat', '#584c5c', .42, .08, 10, -2.3, 1.46, .55, 0, .42); kit.cone('flat', '#e8a050', .35, .03, 10, -2.3, 1.53, .55, 0, .35);
  tube(kit, '#383040', [[-2.7, 1.5, .55], [-2.5, 1.95, .55], [-2.1, 1.95, .55], [-1.9, 1.5, .55]], .03);
  kit.put(-2.3, .16, .55, 0, () => { for (const [x, t] of [[-.2, .3], [.2, -.4], [0, 1.4]]) kit.box('plank', '#6a3426', .95, .15, .16, x, .04, 0, 0, t); fire(kit, 0, .1, 0, 1.1); });
  for (const s of [-1, 1]) { kit.box('flat', '#2c2430', .08, .5, .08, -2.3 + s * .68, .16, .8); kit.ball('flat', '#584c5c', .08, -2.3 + s * .68, .7, .8); }
  for (let i = 0; i < 10; i++) { const row = i < 4 ? 0 : i < 7 ? 1 : i < 9 ? 2 : 3; const c = i - [0, 4, 7, 9][row]; kit.add('flat', new THREE.CylinderGeometry(.13, .13, .5, 8), '#6e3a28', Kit.m(-1.12 + c * .25 + row * .125 + .1, .14 + row * .22, .55, Math.PI / 2)); kit.add('flat', new THREE.CylinderGeometry(.095, .095, .02, 8), '#f0b878', Kit.m(-1.12 + c * .25 + row * .125 + .1, .14 + row * .22, .81, Math.PI / 2)); }
  // Counters, crockery and a towel.
  cupboard(kit, -4.3, 1.15, '#805040'); cupboard(kit, .85, 1.75, '#805040'); cupboard(kit, 3.05, 2.75, '#805040');
  jar(kit, -4.6, 1.05, .35, '#e8cda8', '#e8cda8', 1.4); jar(kit, -4.2, 1.05, .4, '#6a8a4c', '#54703c'); kit.cone('flat', '#c0b0b8', .1, .15, 7, -3.88, 1.05, .45, 0, .18);
  jar(kit, .35, 1.05, .4, '#c8643c', '#a84a2c', 1.2); jar(kit, .75, 1.05, .35, '#7a9c54', '#688a44', 1.1);
  for (const [x, a] of [[.68, .2], [.78, -.1], [.86, -.3]]) kit.box('flat', '#c89058', .04, .45, .04, x, 1.35, .35, 0, 0, a);
  kit.box('flat', '#fff0d8', .36, .5, .03, 1.25, .56, .68); kit.box('flat', '#e07a5a', .36, .05, .035, 1.25, .66, .685); kit.box('flat', '#fff0d8', .36, .03, .5, 1.25, 1.05, .44);
  // Drying herbs, garlic and copper pans.
  [['#6a9a44', -4.55], ['#9c7cc0', -4.25], ['#e0a040', -3.97], ['#fff0dc', -.72], ['#5c9040', -.42]].forEach(([c, x], i) => { blob(kit, c, x as number, 2.15, .28, .26, .62, .22); kit.cone('flat', c, .04, .3, 5, x as number, 2.4, .28, 0, .07); if (i === 3) for (let k = 0; k < 3; k++) kit.ball('flat', '#f4dcc8', .1, x as number, 1.92 + k * .2, .4); });
  kit.box('flat', PALETTE.iron, 1.15, .05, .08, .35, 2.72, .2);
  [[0, .2], [.42, .16], [.76, .13]].forEach(([x, r]) => { kit.box('flat', '#8a4428', .05, .5, .04, x, 2.24, .26); kit.add('flat', new THREE.CylinderGeometry(r as number, r as number, .07, 12), '#e8804a', Kit.m(x, 2.12, .28, Math.PI / 2)); kit.add('flat', new THREE.CylinderGeometry(r * .7, r * .7, .02, 12), '#ffb078', Kit.m(x, 2.12, .33, Math.PI / 2)); });
  window(kit, 1.28, 1.55, .56, .72, '#dcc0a4', time, true, time > .85 ? '#4a5a94' : '#b8c060');
  // The pantry: jars, bread and apples.
  kit.box('plank', '#5a2c24', 2.75, 2.15, .1, 3.05, 1.05, .08);
  for (const x of [1.72, 4.38]) kit.box('plank', '#9a5238', .12, 2.2, .5, x, 1.05, .26);
  for (const y of [1.68, 2.32, 2.96]) kit.box('plank', '#a85c3e', 2.75, .09, .52, 3.05, y, .27);
  for (let i = 0; i < 6; i++) jar(kit, 1.98 + i * .4, 2.41, .3, i % 3 ? '#e89a34' : '#e0b860', '#54708c', 1.15);
  for (let i = 0; i < 4; i++) jar(kit, 1.98 + i * .32, 1.77, .3, i % 2 ? '#d8743a' : '#e8a848', '#54708c');
  for (const [x, y, w] of [[3.5, 1.86, .55], [4.02, 1.86, .5], [3.05, 1.24, .6], [3.6, 1.24, .62], [4.1, 1.22, .5]]) { blob(kit, '#e09040', x, y, .34, w, .3, .36); for (const q of [-.1, .08]) kit.box('flat', '#ffd890', .03, .04, .22, x + q, y + .12, .36, 0, .5); }
  kit.cone('flat', '#a8683a', .28, .2, 9, 2.25, 1.06, .36, 0, .38); for (let i = 0; i < 7; i++) kit.ball('flat', kit.shade('#e03a30'), .11, 2.25 + kit.range(-.25, .25), 1.3 + kit.range(0, .06), .36 + kit.range(-.16, .16), 1);
  for (let i = 0; i < 9; i++) jar(kit, 1.95 + i * .27, 3.05, .3, '#b0644a', '#c87a58', .6);
  ivy(kit, 4.6, 3.1, .7, 1.7, 30, '#6c9440'); kit.barrel(4.6, 1, 0, .85);
  kit.light(.9, 2, 1.4, .6, 4, '#ffd0a0'); kit.light(3.2, 2, 1.4, .8, 4.4, '#ffd0a0'); kit.light(-4.4, 2, 1.4, .5, 3, '#ffc898');
}

function operations(kit: Kit, open: boolean, time: number): void {
  const wall = open ? WALLS.operations : '#646274';
  const wood = open ? '#7c5038' : '#54484c';
  slab(kit, 'stone', wall, 10, 3.3, 0, 0, 0);
  timber(kit, [-4.85, 4.85], 3.3, wood);
  timber(kit, [-1.95, 2.35], 3.3, wood, false);
  window(kit, -3.4, .8, 1.6, 1.3, open ? '#8c9ac4' : '#75758a', time, open);
  wallCorners(kit, -3.4, .8, 1.6, 1.3, wall);
  // The town map that every job starts from.
  kit.box('plank', wood, 3.7, 2, .12, .2, 1.1, .1);
  kit.box('flat', open ? '#f0cc88' : '#8a8078', 3.36, 1.7, .05, .2, 1.25, .17);
  if (!open) { kit.box('flat', '#a8a0ac', 2, 1.2, .06, -.3, 1.4, .2, 0, 0, .15); kit.table(.1, .9, 3, .7, 0, .6); abandoned(kit); return; }
  for (let i = 0; i < 26; i++) { const a = i / 25; kit.box('flat', '#5a9cb4', .2, .17, .02, -1.38 + a * 3.2, 1.98 + Math.sin(a * 7) * .28 - a * .2, .2, 0, 0, Math.cos(a * 7) * .7); }
  for (let i = 0; i < 26; i++) { const x = kit.range(-1.3, 1.7); const y = kit.range(1.32, 2.78); const a = (x + 1.38) / 3.2; if (Math.abs(y - (2.05 + Math.sin(a * 7) * .28 - a * .2)) < .2) continue; if (i % 4 === 0) { blob(kit, '#7a9c4c', x, y, .2, .36, .24, .03); continue; } kit.box('flat', '#c88450', .13, .09, .03, x, y, .21); kit.add('flat', new THREE.ConeGeometry(.1, .09, 4), '#a04a34', Kit.m(x, y + .13, .21, 0, .78)); }
  kit.box('flat', '#8a6a58', .16, .34, .04, .35, 2.38, .22); kit.add('flat', new THREE.ConeGeometry(.12, .24, 4), '#6a4a5c', Kit.m(.35, 2.84, .22, 0, .78)); kit.box('flat', '#8a6a58', .3, .2, .04, .52, 2.38, .22);
  for (const [x, y] of [[-.75, 2.55], [1.45, 1.6], [-.2, 1.55]]) { kit.ball('flat', '#ff3a30', .08, x, y, .28, 1); kit.box('flat', '#5a1a18', .02, .12, .02, x, y - .14, .26); }
  for (const x of [-1.6, 2]) for (const y of [1.15, 3]) kit.ball('flat', '#ffcc60', .07, x, y, .2);
  // Brass lamp over the map.
  tube(kit, '#c89040', [[.2, 3.25, .1], [.2, 3.3, .5], [.2, 3.12, .62]], .04);
  kit.cone('flat', '#c89040', .36, .2, 10, .2, 2.95, .62, 0, .12); kit.box('glow', '#fff0a8', .4, .05, .2, .2, 2.92, .62); kit.light(.2, 2.4, .9, 1.7, 4.2, '#ffc070');
  // Long desk: ledger, quill and a sealed scroll.
  kit.box('plank', '#9a6440', 3.5, .12, .75, .2, .62, .62);
  for (const x of [-1.3, 1.7]) kit.box('plank', '#7c4c34', .16, .62, .6, x, 0, .62);
  kit.box('plank', '#7c4c34', 2.9, .12, .12, .2, .22, .62);
  for (const s of [-1, 1]) { kit.box('flat', '#fff0d0', .4, .05, .42, -.55 + s * .2, .76, .66, 0, 0, s * .16); for (let i = 0; i < 3; i++) kit.box('flat', '#a88868', .26, .02, .03, -.55 + s * .2, .81, .55 + i * .1, 0, 0, s * .16); }
  kit.box('flat', '#8a3a30', .86, .03, .46, -.55, .74, .66);
  kit.cone('flat', '#3a3450', .1, .14, 7, .35, .74, .6, 0, .07); kit.box('flat', '#ffffff', .07, .52, .03, .43, .82, .6, 0, 0, -.4);
  kit.add('flat', new THREE.CylinderGeometry(.09, .09, .6, 8), '#f8dca8', Kit.m(1.1, .84, .66, 0, 0, Math.PI / 2)); kit.box('flat', '#d83a34', .1, .2, .2, 1.1, .74, .66);
  // Guild banner, reading lamp and scroll shelves.
  kit.box('flat', '#c8984c', .95, .07, .07, 3, 2.98, .2);
  kit.box('flat', '#2a7a80', .74, 1.4, .05, 3, 1.55, .18); for (const s of [-1, 1]) { kit.box('flat', '#e8b858', .05, 1.4, .06, 3 + s * .35, 1.55, .19); kit.box('flat', '#2a7a80', .38, .38, .05, 3 + s * .19, 1.38, .18, 0, 0, .78); }
  kit.box('flat', '#ffcc60', .3, .3, .06, 3, 2.2, .21, 0, 0, .78); kit.box('flat', '#2a7a80', .14, .14, .07, 3, 2.28, .22, 0, 0, .78);
  kit.box('plank', '#8a5a3c', .85, .09, .5, 3, .72, .5); for (const s of [-1, 1]) kit.box('plank', '#6c4230', .1, .72, .4, 3 + s * .32, 0, .5);
  hangingLantern(kit, 3, .88, .5, true, 1.5, 4.4);
  kit.box('plank', '#4c3434', .95, 2.3, .1, 4.2, 0, .1); for (const s of [-1, 1]) kit.box('plank', '#8a5a3c', .1, 2.35, .5, 4.2 + s * .5, 0, .3);
  for (const y of [.1, .85, 1.6, 2.3]) kit.box('plank', '#8a5a3c', 1.05, .09, .52, 4.2, y, .3);
  for (const y of [.19, .94, 1.69]) for (let i = 0; i < 5; i++) { const top = i > 2; kit.add('flat', new THREE.CylinderGeometry(.12, .12, .4, 8), '#f4dcae', Kit.m(3.94 + (top ? i - 2.5 : i) * .26, y + .12 + (top ? .21 : 0), .36, Math.PI / 2)); kit.add('flat', new THREE.CylinderGeometry(.045, .045, .02, 6), '#8a6048', Kit.m(3.94 + (top ? i - 2.5 : i) * .26, y + .12 + (top ? .21 : 0), .57, Math.PI / 2)); }
  ivy(kit, -4.7, 3.2, .7, 1.6, 26, '#4f8448'); ivy(kit, 4.6, 3.2, .7, .9, 18, '#4f8448');
  kit.light(-3.3, .3, 2, .9, 3, time > .5 ? '#7c94ff' : '#ffe8c0'); kit.light(.2, 1, 1.9, .7, 4.4);
}

/** Ribbed vault under the hall: the way down to the dungeon. */
function cellar(kit: Kit, open: boolean): void {
  slab(kit, 'stone', WALLS.cellar, 10, 3.3, 0, 0, 0);
  for (const x of [-3.4, 0, 3.4]) {
    kit.box('flat', '#120e18', 2.1, 2.4, .05, x, 0, .03);
    wallCorners(kit, x, 0, 2.16, 1.4, WALLS.cellar);
    arch(kit, x, 0, .14, 2.1, 1.4, '#8c8296', .3, .36);
  }
  for (const x of [-1.7, 1.7]) { kit.box('stone', '#847a90', .62, 3.3, .6, x, 0, .2); kit.box('stone', '#988ea2', .86, .2, .8, x, 1.45, .25); }
  for (let i = 0; i < 7; i++) kit.box('stone', kit.shade(['#a094ac', '#867a92', '#6c6278', '#544b5e', '#40394a', '#302a38', '#221d29'][i], .01), 1.9, .3, .2, 0, 1.05 - i * .16, .04 + .02 * (7 - i));
  kit.barrel(-3.9, .8, 0, .95); kit.barrel(-3, .9, 0, .95); kit.barrel(-3.45, .8, .95, .85);
  kit.crate(3.1, .8, 0, .8); kit.crate(3.95, .9, 0, .9); kit.sack(3.5, .85, .85, .9);
  if (open) for (const x of [-1.7, 1.7]) torch(kit, x, 1.7, .8);
}
export function torch(kit: Kit, x: number, y: number, z: number, power = 1.6, radius = 5.5): void {
  kit.box('flat', PALETTE.iron, .34, .08, .24, x, y, z);
  kit.cone('flat', '#5a3c30', .07, .55, 6, x, y - .22, z + .1, 0, .13);
  flameTip(kit, x, y + .3, z + .1, 2);
  kit.light(x, y + .4, z + .5, power, radius, '#ff9a44');
}

export function drawRoom(kit: Kit, kind: RoomKind, shape: RoomShape): void {
  const { width, height, depth, open, time } = shape;
  if (!shape.bareFloor) {
    const f = FLOORS[kind];
    if (f.surface === 'flat') kit.floor('flat', open ? f.tints[0] : '#4c4650', width, depth, 0, 0, depth / 2);
    else slab(kit, f.surface as 'flag', open ? f.tints[0] : '#4c4650', width, depth, 0, 0, 0, true, .34);
  }
  stretch(kit, 0, 0, 0, width / 10, height / 3.3, Math.min(1.2, height / 3.3), () => {
    if (kind === 'shelter') shelter(kit, open, time);
    else if (kind === 'sleeping') sleeping(kit, open, time);
    else if (kind === 'kitchen') kitchen(kit, open, time);
    else if (kind === 'operations') operations(kit, open, time);
    else cellar(kit, open);
  });
}
/** Where the kitchen fire burns, as a share of the room's width, for a live flame. */
export const HEARTH = { x: -.23, y: .9, z: 1.1 };
