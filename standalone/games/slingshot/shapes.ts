import * as THREE from 'three';
import { Kit, PALETTE } from '../../../src/world3d/kit';
import { pane, shape, type Shape } from './weld';
import type { Kind, RatKind, Thing } from './rules';

const made = new Map<string, Shape>();
const keep = (key: string, make: () => Shape): Shape => { let s = made.get(key); if (!s) made.set(key, s = make()); return s; };
const lying = (r: number, d: number, sides: number, top = r) => new THREE.CylinderGeometry(top, r, d, sides).rotateX(Math.PI / 2);
const turned = (angle: number, x: number, y: number, z = 0) => Kit.m(x, y, z, 0, 0, angle);

/** The picture of one physical thing, centred on its body. */
export function shapeOf(t: Thing): Shape {
  const { kind, w, h } = t;
  return keep(`${kind}/${w.toFixed(2)}/${h.toFixed(2)}`, () => {
    if (kind === 'glass' || kind === 'ice') return pane(w, h, kind === 'ice');
    return shape(k => DRAW[kind]?.(k, w, h));
  });
}
const DRAW: Partial<Record<Kind, (k: Kit, w: number, h: number) => void>> = {
  wood(k, w, h) {
    if (w > .8 && h > .8) {
      k.box('plank', '#d59d5e', w * .92, h * .92, .9, 0, -h * .46);
      for (const a of [-1, 1]) { k.box('plank', '#8c5535', .17, h, 1, a * (w / 2 - .085), -h / 2); k.box('plank', '#8c5535', w, .17, 1.01, 0, a * (h / 2 - .085) - .085); }
      k.box('plank', '#a5683f', .15, Math.hypot(w, h) * .74, .98, 0, -Math.hypot(w, h) * .37, 0, 0, 0, .78);
    } else {
      const tall = h > w;
      k.box('plank', tall ? '#b57a48' : '#c98f55', w, h, .8, 0, -h / 2);
      // Dark ends make a beam's length readable against the lit town.
      for (const a of [-1, 1]) if (tall) k.box('flat', '#6d4430', w + .06, .14, .86, 0, a * (h / 2 - .07) - .07); else k.box('flat', '#6d4430', .14, h + .04, .86, a * (w / 2 - .07), -h / 2 - .02);
    }
  },
  swing(k, w, h) { k.box('plank', '#d08a4e', w, h, 1, 0, -h / 2); for (const a of [-1, 1]) k.box('flat', '#b8473c', .16, h + .06, 1.06, a * (w / 2 - .15), -h / 2 - .03); },
  stone(k, w, h) {
    k.box('stone', '#8d88a0', w, h, .96, 0, -h / 2);
    k.box('stone', '#d8d4e2', w - .16, h - .16, 1.04, 0, -h / 2 + .08);
    if (w > .8 && h > .8) k.box('stone', '#aeaabc', w * .55, h * .55, 1.1, 0, -h * .275);
  },
  hay(k, w, h) {
    k.box('flat', '#b98d3a', w, h, .95, 0, -h / 2);
    for (let i = 0; i < 26; i++) k.box('flat', k.pick(['#dcb95e', '#9a7228', '#cda648', '#8a6424']), k.range(.2, .5), .05, .05, k.range(-w / 2 + .2, w / 2 - .2), k.range(-h / 2 + .03, h / 2 - .06), k.range(.44, .5), 0, 0, k.range(-.5, .5));
    for (const a of [-.24, .24]) k.box('flat', '#a5432f', .09, h + .04, 1.02, a * w, -h / 2 - .02);
  },
  barrel(k, w) {
    const r = w / 2;
    k.add('plank', lying(r * .94, .98, 14), '#a8683c');
    k.add('flat', lying(r, .2, 14), PALETTE.iron, Kit.m(0, 0, .34)); k.add('flat', lying(r, .2, 14), PALETTE.iron, Kit.m(0, 0, -.34));
    k.add('plank', lying(r * .84, .06, 14), '#d69a5c', Kit.m(0, 0, .5));
    k.box('flat', '#7a4a2e', r * 1.5, .1, .06, 0, -.05, .52); k.box('flat', '#7a4a2e', .1, r * 1.5, .05, 0, -r * .75, .52);
  },
  keg(k, w) {
    const r = w / 2;
    k.add('flat', lying(r * .95, .9, 14), '#c23a30');
    k.add('flat', lying(r, .16, 14), '#ffd45e', Kit.m(0, 0, .36)); k.add('flat', lying(r, .16, 14), '#ffd45e', Kit.m(0, 0, -.3));
    k.add('flat', lying(r * .82, .06, 14), '#e8574a', Kit.m(0, 0, .46));
    // A firework star on the lid.
    for (let i = 0; i < 4; i++) k.box('glow', '#ffe08a', r * 1.15, .085, .05, 0, -.042, .5, 0, 0, i * Math.PI / 4);
    k.box('flat', '#efe2c4', .06, .26, .06, 0, r * .9, .2);
  },
  lantern(k, w, h) {
    k.box('glow', '#ffd070', w * .74, h * .62, .4, 0, -h * .36);
    for (const a of [-1, 1]) k.box('flat', '#2b2130', .07, h * .72, .46, a * w * .4, -h * .4);
    k.box('flat', '#2b2130', w, .09, .5, 0, -h / 2); k.cone('flat', '#a8443a', w * .74, h * .3, 4, 0, h * .24, 0, Math.PI / 4);
  },
  bell(k, w, h) {
    const p = [[0, .5], [.18, .48], [.3, .36], [.34, .1], [.4, -.2], [.5, -.4], [.52, -.46], [.42, -.46]].map(([x, y]) => new THREE.Vector2(x * w, y * h));
    k.add('flat', new THREE.LatheGeometry(p, 14), '#e0a43a');
    k.cone('flat', '#fff0a8', .36 * w, .06, 14, 0, .02, 0, 0, .35 * w); k.cone('flat', '#8f5a20', .47 * w, .07, 14, 0, -.3 * h, 0, 0, .46 * w);
    k.ball('flat', '#6a4424', .14, 0, -.5 * h, 0, 1);
    k.box('flat', '#5a4038', .2, .2, .2, 0, h * .46);
  },
  icicle(k, w, h) {
    k.add('flat', new THREE.ConeGeometry(w * .75, h, 6).rotateX(Math.PI), '#a8dcff');
    k.add('glow', new THREE.ConeGeometry(w * .28, h * .8, 4).rotateX(Math.PI), '#c8ecff', Kit.m(-w * .16, h * .06, w * .42));
    k.box('flat', '#f2f8ff', w * 1.9, .14, .5, 0, h / 2 - .07);
  },
  paddle(k, w, h) { k.box('plank', '#b87c48', w, h, 1.2, 0, -h / 2); for (const a of [-1, 1]) k.box('flat', '#6d4430', .12, h + .08, 1.26, a * w * .42, -h / 2 - .04); },
  ramp(k, w, h) { k.box('plank', '#a87048', w, h, 1.3, 0, -h / 2); for (let i = 0; i < w / .6; i++) k.box('flat', '#7a4e34', .08, .05, 1.2, -w / 2 + .3 + i * .6, h / 2 - .02); },
  awning(k, w, h) {
    const n = Math.round(w / .34);
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? '#fff0d4' : '#d8413c';
      k.box('flat', c, w / n + .01, .1, 1.5, -w / 2 + (i + .5) * w / n, h / 2 - .1);
      k.box('flat', c, w / n + .01, .3, .06, -w / 2 + (i + .5) * w / n, h / 2 - .4, .75);
    }
    for (const a of [-1, 1]) k.box('flat', '#5a3a30', .1, .12, 1.4, a * w / 2, h / 2 - .2);
  },
};
/** A platform: a slab on brackets. Its legs are drawn apart, down to whatever is below. */
export const ledge = (w: number, h: number, place: number): Shape => keep(`ledge${w}/${h}/${place}`, () => shape(k => {
  if (place === 2 || place === 1) {
    k.box('stone', '#b9b0c0', w, h, 1.7, 0, -h / 2); k.box('stone', '#ded6de', w + .12, .16, 1.84, 0, h / 2 - .15);
    for (const a of [-1, 1]) k.box('stone', '#8a8294', .36, .5, 1.2, a * (w / 2 - .35), -h / 2 - .45);
  } else {
    k.box('plank', '#b5794a', w, .2, 1.8, 0, h / 2 - .2); k.box('plank', '#7a4e34', w - .1, h - .18, 1.4, 0, -h / 2);
    for (let i = 0; i < w - .4; i += .9) k.box('flat', '#8a5a3a', .1, .06, 1.84, -w / 2 + .5 + i, h / 2 - .05);
  }
}));
export const leg = (h: number, place: number): Shape => keep(`leg${h.toFixed(1)}/${place}`, () => shape(k => {
  if (place === 2 || place === 1) { k.box('stone', '#8a8294', .6, h, .6, 0, -h, -.55); k.box('stone', '#a49cac', .84, .3, .8, 0, -h, -.5); }
  else { k.box('plank', '#6a4430', .3, h, .3, 0, -h, -.6); if (h > 2) k.box('plank', '#5a3a2c', .16, 1.5, .16, .32, -1.5, -.6, 0, 0, -.5); }
}));
/** The gallows a rope hangs from, standing behind the action. */
export const hook = (h: number): Shape => keep(`hook${h.toFixed(1)}`, () => shape(k => {
  k.box('plank', '#54382e', .26, h + .3, .26, 0, -h, -1.1); k.box('plank', '#54382e', .24, .24, 1.4, 0, .06, -.5); k.box('plank', '#54382e', .16, 1, .16, 0, -.75, -.72, .7); k.box('flat', '#e0b458', .16, .16, .16, 0, 0, 0);
}));
export const rope = keep('rope', () => shape(k => { k.box('flat', '#f0d9a0', .1, 1, .1, 0, -.5); }));
export const chain = keep('chain', () => shape(k => { for (let i = 0; i < 5; i++) k.box('flat', i % 2 ? '#7a6a78' : '#a89aa8', .1, .22, .1, 0, -.5 + i * .2, 0, 0, i % 2 ? .8 : 0); }));
export const band = keep('band', () => shape(k => { k.box('flat', '#d8413c', 1, .2, .1, 0, -.1); k.box('flat', '#ffd98a', 1, .05, .12, 0, -.025); }));
export const pouch = keep('pouch', () => shape(k => { k.box('flat', '#a82f30', .22, .62, 1.05, 0, -.31); k.box('flat', '#ffd98a', .24, .08, 1.07, 0, -.04); }));
/** Two lamp posts with a strip of awning between them: the town's own idea of a slingshot. */
export const sling = keep('sling', () => shape(k => {
  k.box('stone', '#a69cae', 1.7, .3, 2, 0, 0); k.box('stone', '#c8bfca', 1.3, .18, 1.6, 0, .3);
  // The far post carries the lamp; the near one stops short, so the cat is never behind anything.
  for (const [z, h] of [[-.7, 2.1], [.62, 1.35]]) {
    k.box('plank', '#7a4e34', .24, h, .24, 0, .4, z);
    k.box('flat', '#e0b458', .34, .13, .34, 0, h - .05, z);
  }
  k.box('flat', '#2b2130', .4, .08, .4, 0, 2.5, -.7); k.box('glow', '#ffd070', .3, .4, .3, 0, 2.58, -.7); k.cone('flat', '#2b2130', .34, .24, 4, 0, 2.98, -.7, Math.PI / 4);
}));
export const wheel = (r: number, n: number): Shape => keep(`wheel${r}/${n}`, () => shape(k => {
  for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI; const len = 2 * r * Math.sin(Math.PI / n / 2) + .1; k.add('plank', new THREE.BoxGeometry(.24, len, .2), '#7a4e34', turned(a, Math.cos(a) * r * .86, Math.sin(a) * r * .86, -.85)); }
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; k.add('plank', new THREE.BoxGeometry(r, .18, .16), '#94603c', turned(a, Math.cos(a) * r / 2, Math.sin(a) * r / 2, -.8)); }
  k.add('flat', lying(.38, .7, 10), '#e0b458', Kit.m(0, 0, -.6));
}));
export const hat = (kind: RatKind): Shape => keep(`hat${kind}`, () => shape(k => {
  if (kind === 'king') { k.cone('flat', '#ffd04a', .32, .26, 8, 0, 0, 0, 0, .36); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; k.cone('flat', '#ffe08a', .1, .24, 4, Math.cos(a) * .3, .22, Math.sin(a) * .3); } k.ball('glow', '#ff5a6a', .08, 0, .14, .36); }
  else { k.cone('flat', '#9fb4c6', .36, .42, 9, 0, 0, 0, 0, .27); k.cone('flat', '#e6f2ff', .39, .08, 9, 0, 0, 0, 0, .39); }
}));
export const flame = keep('flame', () => shape(k => {
  k.add('glow', new THREE.ConeGeometry(.3, .95, 5), '#ff7a28', Kit.m(0, .42, .1)); k.add('glow', new THREE.ConeGeometry(.18, .62, 5), '#ffd25a', Kit.m(.02, .3, .3));
}));
/** The terrace itself: paving on a wall with lit cellar windows, w units wide. */
export const terrace = (w: number, place: number): Shape => keep(`terrace${w}/${place}`, () => shape(k => {
  const wall = ['#8d8096', '#97868e', '#8f90a6', '#857c86'][place];
  const paving = place === 0 ? 'plank' : 'stone';
  const D = 5.4;
  for (let x = 0; x < w; x += 2) k.box(paving, k.shade(['#b98a62', '#c2aca6', '#c9cad8', '#a89a94'][place], .025), Math.min(2, w - x) - .03, .3, D, -w / 2 + x + Math.min(2, w - x) / 2, -.3, -.1);
  k.box('stone', wall, w, 13, D - .5, 0, -13.3, -.1);
  k.box('stone', '#c9bfc8', w + .1, .22, .5, 0, -.52, D / 2 - .15);
  for (let x = -w / 2 + 1.5; x < w / 2 - 1; x += 5) {
    k.box('stone', '#a298a8', .9, 13, .5, x, -13.5, D / 2 - .25);
    // Cloth and ivy down the wall: on a tall screen it fills the lower third.
    if (k.rand() < .75) k.banner(x, -4.6, D / 2 + .06, k.pick(PALETTE.cloth), .9, 2.6);
    for (let i = 0; i < 16; i++) k.ball('flat', k.shade(place === 2 ? '#54706a' : place === 1 ? '#8a5a3c' : '#4d6b50', .06), k.range(.18, .36), x + k.range(1, 1.5) + (i % 2) * k.range(2, 2.8), -.7 - k.rand() * k.rand() * 3.2, D / 2 - .2);
    if (x + 2.5 > w / 2 - 1) continue;
    k.box('flat', '#2c2030', 1.7, 2.1, .1, x + 2.5, -4.6, D / 2 - .32);
    for (const a of [-1, 1]) for (const b of [0, 1]) k.box('glow', k.rand() < .7 ? k.pick(['#ffb14a', '#ffc870', '#f59a3c']) : '#4a3a58', .66, .84, .06, x + 2.5 + a * .38, -4.45 + b * .95, D / 2 - .26);
    k.box('stone', '#c9bfc8', 2.1, .24, .4, x + 2.5, -4.85, D / 2 - .2);
  }
}));
