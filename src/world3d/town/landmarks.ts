import * as THREE from 'three';
import { Kit, PALETTE, type Tint } from '../kit';

/**
 * The nine places a cat can go into. Each is drawn round its own middle with
 * the front towards +Z, and each has a shape no other building in town has.
 */

const LIT = -.2; // lit at every hour, so a doorway always looks open

/** An open, warmly lit doorway with a step and a lantern on each side. */
export function doorway(k: Kit, x: number, z: number, w = 1.5, h = 2.1, frame: Tint = PALETTE.stoneLight, arch = false): void {
  k.box('stone', frame, w + .6, h + .3, .3, x, 0, z);
  k.add('window', new THREE.PlaneGeometry(w, h), new THREE.Color(LIT, .1, 0), Kit.m(x, h / 2 + .08, z + .17), true);
  if (arch) {
    k.add('stone', new THREE.CylinderGeometry(w / 2 + .32, w / 2 + .32, .3, 12, 1, false, 0, Math.PI), frame, Kit.m(x, h + .06, z, Math.PI / 2, Math.PI / 2, 0));
    k.add('window', new THREE.CircleGeometry(w / 2, 10, 0, Math.PI), new THREE.Color(LIT, .1, 0), Kit.m(x, h + .08, z + .17), true);
  }
  // One leaf is shut and the other stands open, so it reads as a door.
  k.box('plank', '#7a4a30', w * .46, h * .97, .1, x - w * .26, .06, z + .22);
  for (const y of [.3, .72]) k.box('flat', PALETTE.iron, w * .4, .07, .06, x - w * .28, h * y, z + .28);
  k.box('flat', PALETTE.gold, .1, .1, .1, x - w * .08, h * .48, z + .3);
  k.box('plank', '#8a5638', .1, h * .97, w * .46, x + w / 2 - .02, .06, z + .17 + w * .23, 0, -.3);
  k.box('stone', PALETTE.stoneLight, w + 1, .22, 1, x, -.08, z + .5);
  for (const s of [-1, 1]) {
    k.box('flat', PALETTE.iron, .1, .1, .4, x + s * (w / 2 + .62), h * .95, z + .2);
    k.box('window', new THREE.Color(LIT, .8, 0), .3, .4, .3, x + s * (w / 2 + .62), h * .72, z + .38);
    k.cone('flat', PALETTE.iron, .28, .2, 4, x + s * (w / 2 + .62), h * .72 + .4, z + .38, Math.PI / 4);
  }
  k.light(x, 1.2, z + 1.4, 1.35, 5.4);
}

function cathedral(k: Kit): void {
  const wall = '#b8acb4';
  const trim = '#cfc4c4';
  const dark = '#8f8496';
  const roof = '#4f5a94';
  k.put(0, 0, 0, 0, () => {
    // Nave and its aisles.
    k.box('stone', wall, 15, 7.5, 6, 2, -2, 0);
    k.put(2, 0, 0, 0, () => k.gable(15, 6, 5, 5.5, roof, wall));
    k.box('stone', dark, 16, 4.4, 9.5, 2, -2, 0);
    for (const s of [1, -1]) k.add('roof', new THREE.BoxGeometry(16.2, .2, 2.3), roof, Kit.m(2, 2.5, s * 4, s * .5));
    for (let i = 0; i < 6; i++) {
      const x = -4.4 + i * 2.6;
      if (Math.abs(x - 3.5) < 2.6) continue;
      k.window(.6, 1.6, x, 3.3, 3.06, 0, .3);
      k.window(.6, 1.2, x, .6, 4.8, 0, .4);
      k.box('stone', trim, .45, 4, .9, x + 1.25, -1.6, 5);
    }
    for (let i = 0; i < 3; i++) k.window(.8, 2.6 - (i - 1) ** 2 * .5, 9.56, 2.8, (i - 1) * 1.3, Math.PI / 2, .3);
  });
  // The arm with the great door and the rose window.
  k.put(3.5, 0, 0, Math.PI / 2, () => { k.box('stone', wall, 13.4, 7.4, 4.8, 0, -2, 0); k.gable(13.4, 4.8, 4.6, 5.4, roof, wall); });
  k.add('stone', new THREE.CylinderGeometry(1.5, 1.5, .24, 14), trim, Kit.m(3.5, 5.5, 6.72, Math.PI / 2));
  k.add('window', new THREE.CircleGeometry(1.2, 14), new THREE.Color(.1, .9, 0), Kit.m(3.5, 5.5, 6.86), true);
  for (let i = 0; i < 4; i++) k.box('stone', dark, .1, 2.4, .06, 3.5, 4.3, 6.88, 0, 0, i * Math.PI / 4);
  for (const s of [-1, 1]) {
    k.box('stone', trim, .8, 8.6, .9, 3.5 + s * 2.5, -2, 6.6);
    k.cone('roof', roof, .72, 1.8, 4, 3.5 + s * 2.5, 6.6, 6.6, Math.PI / 4);
    k.window(.5, 1.7, 3.5 + s * 1.55, 1.9, 6.76, 0, .2, false);
  }
  k.put(3.5, .1, 0, 0, () => doorway(k, 0, 6.8, 1.7, 2, trim, true));
  // Bell tower.
  const x = -7.4;
  k.box('stone', wall, 5, 15, 5, x, -2, 0);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    k.box('stone', dark, 1, 15.8, 1, x + a * 2.4, -2, b * 2.4);
    k.cone('flat', roof, .75, 2.4, 4, x + a * 2.4, 13.8, b * 2.4, Math.PI / 4);
  }
  for (const y of [4, 8.6, 12.4]) k.box('stone', trim, 5.7, .3, 5.7, x, y, 0);
  k.cone('roof', roof, 3.5, 8, 4, x, 13, 0, Math.PI / 4);
  k.box('flat', PALETTE.gold, .16, 1.8, .16, x, 20.8, 0);
  k.box('flat', PALETTE.gold, .9, .16, .16, x, 21.8, 0);
  for (const turn of [0, Math.PI / 2]) {
    const ox = turn ? 2.56 : 0;
    const oz = turn ? 0 : 2.56;
    for (const q of [-.8, .8]) k.window(.8, 2.3, x + ox + (turn ? 0 : q), 9.5, oz - (turn ? q : 0), turn, .28);
    k.window(.7, 1.7, x + ox, 5.7, oz, turn, .6);
  }
  k.add('flat', new THREE.CylinderGeometry(.95, .95, .1, 14), '#efe2c4', Kit.m(x, 2.7, 2.56, Math.PI / 2));
  k.box('flat', PALETTE.iron, .1, .8, .06, x, 2.7, 2.64);
  k.box('flat', PALETTE.iron, .55, .1, .06, x + .24, 2.7, 2.64);
  k.light(3.5, 5, 9, 1.1, 8, '#ffc070');
  k.light(x, 9, 5, .9, 7);
}

function castle(k: Kit): void {
  const roof = '#8f3f46';
  k.box('stone', '#9b90a0', 8, 13, 7, 0, -2, -2.5);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box('stone', '#b0a4ae', .8, .8, .6, -3.6 + i * 1.44, 11, -2.5 + s * 3.4);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box('stone', '#b0a4ae', .6, .8, .8, s * 3.8, 11, -4.8 + i * 1.5);
  for (let i = 0; i < 3; i++) { k.window(.7, 1.6, -2.2 + i * 2.2, 7.4, 1.06, 0, .25 + i * .12); k.window(.6, 1.2, -2.2 + i * 2.2, 4.6, 1.06, 0, .5); }
  k.tower(-4.4, 1.2, 0, 1.5, 10.5, roof);
  k.tower(4.4, 1.2, 0, 1.5, 12.5, roof);
  k.tower(4.2, -6, 0, 1.4, 11.5, roof);
  // Outer wall and the twin-towered gate.
  k.rampart(-8, 5.6, -2.6, 5.6, 3.8);
  k.rampart(2.6, 5.6, 8, 5.6, 3.8);
  k.rampart(-8, -6, -8, 5.6, 3.8);
  k.rampart(8, 5.6, 8, -6, 3.8);
  k.tower(-8, 5.6, 0, 1.3, 5, roof);
  k.tower(8, 5.6, 0, 1.3, 5, roof);
  for (const s of [-1, 1]) {
    k.cone('stone', '#a297a6', 1.35, 8, 10, s * 2.3, -2, 5.9, 0, 1.25);
    k.cone('stone', '#b8acb4', 1.5, .8, 10, s * 2.3, 5.8, 5.9, 0, 1.5);
    for (let i = 0; i < 6; i++) k.box('stone', '#b8acb4', .45, .55, .4, s * 2.3 + Math.sin(i * 1.047) * 1.25, 6.6, 5.9 + Math.cos(i * 1.047) * 1.25, 0, i * 1.047);
    k.window(.35, .9, s * 2.3, 3.6, 7.22, 0, .3, false);
    k.banner(s * 2.3, 1.1, 7.4, '#a8323a', .8, 2);
  }
  k.box('stone', '#a297a6', 3.4, 3.2, 2, 0, 3, 5.9);
  for (let i = 0; i < 3; i++) k.box('stone', '#b8acb4', .7, .7, 2.1, -1.1 + i * 1.1, 6.2, 5.9);
  k.box('flat', '#2a2028', 2.2, 3.2, .3, 0, 0, 5.2);
  k.add('window', new THREE.PlaneGeometry(2.1, 2.9), new THREE.Color(LIT, .1, 0), Kit.m(0, 1.45, 5.4), true);
  for (let i = 0; i < 4; i++) k.box('flat', PALETTE.iron, .12, 1.3, .12, -.75 + i * .5, 1.9, 6.2);
  k.box('flat', PALETTE.iron, 2.1, .12, .12, 0, 2.5, 6.2);
  k.wallTorch(-1.35, 1.6, 6.9);
  k.wallTorch(1.35, 1.6, 6.9);
  k.light(0, 1.4, 7.6, 1.5, 6.5);
}

/** `tier` 0 is the lean-to behind the grain market, 1 the first real house, 2 the full hall. */
function guildhall(k: Kit, tier: number): void {
  const red = '#a8323a';
  if (tier === 0) {
    k.box('stone', '#9a8f96', 6, 3, 4, -.4, -2, .6);
    k.box('plank', '#8a6248', 6.1, 1.6, 4.1, -.4, 1, .6);
    k.put(-.4, 0, .6, 0, () => k.gable(6.2, 4.2, 2, 2.6, '#9a7a4a', '#a8855c', .6));
    k.window(.9, .8, 1.5, 1.2, 2.68, 0, .1);
    k.put(-.6, 0, 0, 0, () => doorway(k, 0, 2.7, 1.2, 1.8, PALETTE.wood));
    k.banner(-2.6, .9, 2.76, red, .8, 1.5);
    // The hall that will be: posts, planks and a ladder.
    scaffold(k, 4.2, .4, 2.6, 5);
    k.crate(3.4, 3.1); k.crate(4.3, 3.3, 0, .7);
    for (let i = 0; i < 4; i++) k.box('plank', PALETTE.woodLight, 2.6, .12, .3, 3.2, .05 + i * .12, 2.2 + (i % 2) * .1, 0, .1 * i);
    k.sack(-3.9, 2.9); k.sack(-4.3, 2.4);
    return;
  }
  const w = tier === 2 ? 9 : 6.6;
  const d = tier === 2 ? 5.4 : 4.8;
  k.box('stone', '#a89ca6', w, 4.4, d, 0, -2, 0);
  k.box('stone', '#bdb0b2', w + .3, .3, d + .3, 0, 2.3, 0);
  let y = 2.5;
  for (let f = 0; f < tier; f++) {
    const W = w + .4 + f * .3;
    const D = d + .4 + f * .3;
    k.box('plaster', '#ead3a8', W, 2, D, 0, y, 0);
    for (const s of [-1, 1]) {
      for (const h of [.02, 1.8]) k.box('flat', PALETTE.timber, W + .1, .22, .14, 0, y + h, s * (D / 2 + .02));
      for (const h of [.02, 1.8]) k.box('flat', PALETTE.timber, .14, .22, D + .1, s * (W / 2 + .02), y + h, 0);
      const n = Math.round(W / 1.5);
      for (let i = 0; i <= n; i++) k.box('flat', PALETTE.timber, .2, 2, .14, -W / 2 + W * i / n, y, s * (D / 2 + .02));
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + W * (i + .5) / n;
        if (i % 2 === f % 2) k.window(.85, 1.15, x, y + .5, s * (D / 2 + .08), 0, k.range(.1, .5));
        else for (const q of [-1, 1]) k.box('flat', PALETTE.timber, .13, 1.9, .12, x, y + .05, s * (D / 2 + .02), 0, 0, q * .55);
      }
      k.window(.85, 1.15, s * (W / 2 + .08), y + .5, 0, Math.PI / 2, .3);
    }
    y += 2;
  }
  const W = w + .4 + (tier - 1) * .3;
  const D = d + .4 + (tier - 1) * .3;
  const roof = '#a2493f';
  k.gable(W, D, 3.4, y, roof, '#ead3a8', .55);
  // A tall front gable over the door, so the hall reads as a hall.
  const gw = tier === 2 ? 3.6 : 3;
  k.put(0, 0, D / 2 - 1.1, Math.PI / 2, () => {
    k.box('plaster', '#f0dcb4', 3, y - 2.3, gw, -.35, 2.4, 0);
    k.put(-.35, 0, 0, 0, () => k.gable(3, gw, 2.9, y + .1, roof, '#f0dcb4', .4));
  });
  const front = D / 2 + .78;
  for (const s of [-1, 1]) {
    k.box('flat', PALETTE.timber, .24, y - 2.3, .16, s * gw / 2, 2.4, front);
    k.box('flat', PALETTE.timber, .18, 3.1, .14, s * gw / 4, y - .05, front, 0, 0, s * .56);
  }
  k.box('flat', PALETTE.timber, gw, .24, .18, 0, y, front);
  k.window(1.1, .9, 0, y + .5, front + .05, 0, .1);
  // Timbers frame the guild's crest on the tall front.
  for (const s of [-1, 1]) {
    k.box('flat', PALETTE.timber, .16, y - 2.6, .14, s * gw * .29, 2.7, front);
    k.window(gw * .15, .9, s * gw * .39, y - 1.35, front + .03, 0, .1, false);
    k.window(gw * .15, .9, s * gw * .39, 3.1, front + .03, 0, .4, false);
    k.box('flat', PALETTE.timber, gw * .2, .14, .14, s * gw * .39, y - 1.55, front);
  }
  for (const s of [-1, 1]) k.banner(s * (gw / 2 + .9), 2.1, D / 2 + .35, red, .95, tier === 2 ? 3 : 2);
  k.box('stone', '#8a7078', .8, 4, .8, -W * .32, y + .6, -D * .2);
  k.smoke(-W * .32, y + 4.9, -D * .2);
  if (tier === 2) {
    // Bell turret with a golden cat on the weather vane.
    k.box('plaster', '#ead3a8', 1.6, 1.9, 1.6, W * .27, y + 2.7, 0);
    k.window(.6, .9, W * .27, y + 3.2, .84, 0, .2);
    k.cone('roof', '#4f5a94', 1.5, 2.4, 4, W * .27, y + 4.6, 0, Math.PI / 4);
    k.box('flat', PALETTE.gold, .1, 1, .1, W * .27, y + 6.9, 0);
    k.box('flat', PALETTE.gold, .8, .35, .08, W * .27, y + 7.6, 0);
    k.box('flat', PALETTE.gold, .32, .32, .08, W * .27 + .45, y + 7.85, 0);
    for (const q of [-.1, .1]) k.cone('flat', PALETTE.gold, .09, .18, 3, W * .27 + .45 + q, y + 8.15, 0);
    k.box('flat', PALETTE.gold, .08, .5, .08, W * .27 - .42, y + 7.85, 0, 0, 0, .4);
  } else scaffold(k, 4.4, 0, 2, 4.6);
  k.put(0, 0, 0, 0, () => doorway(k, 0, front - .1, 1.8, 2, PALETTE.stoneLight));
  k.box('flat', red, gw + .2, .12, 1, 0, 2.62, front + .4, .3);
  k.barrel(-3.4, d / 2 + .9); k.crate(3.3, d / 2 + .8);
}

function scaffold(k: Kit, x: number, z: number, w: number, h: number): void {
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('flat', '#a8784a', .14, h, .14, x + a * w / 2, 0, z + b * 1.2);
  for (const y of [1.7, 3.4]) k.box('plank', PALETTE.woodLight, w + .4, .12, 2.6, x, y, z);
  for (const s of [-1, 1]) k.box('flat', '#8a6248', .1, w * 1.35, .1, x, .2, z + s * 1.22, 0, 0, s * .85);
  k.box('flat', PALETTE.woodLight, .1, 4, .1, x - .4, 0, z + 1.6, -.22);
  k.box('flat', PALETTE.woodLight, .1, 4, .1, x + .2, 0, z + 1.6, -.22);
  for (let i = 0; i < 7; i++) k.box('flat', PALETTE.woodLight, .6, .08, .08, x - .1, .4 + i * .5, z + 2 - i * .11);
}

function tavern(k: Kit): void {
  const roof = '#7f4a3a';
  k.box('stone', '#a08a80', 6.4, 3.9, 4.2, 0, -2, 0);
  k.box('plaster', '#e0b880', 6.9, 1.8, 4.7, 0, 1.9, 0);
  for (const s of [-1, 1]) {
    for (const h of [1.92, 3.55]) k.box('flat', PALETTE.timber, 7, .2, .14, 0, h, s * 2.37);
    for (const h of [1.92, 3.55]) k.box('flat', PALETTE.timber, .14, .2, 4.8, s * 3.47, h, 0);
    for (let i = 0; i <= 5; i++) k.box('flat', PALETTE.timber, .18, 1.8, .14, -3.45 + i * 1.38, 1.9, s * 2.37);
    for (const i of [0, 2, 4]) k.window(.85, 1, -2.76 + i * 1.38, 2.35, s * 2.44, 0, i === 2 ? .6 : .1);
    for (const i of [1, 3]) k.box('flat', PALETTE.timber, .13, 1.9, .12, -2.76 + i * 1.38, 1.85, s * 2.37, 0, 0, s * .62);
    k.window(.9, 1, s * 3.55, 2.35, 0, Math.PI / 2, .2);
  }
  k.gable(6.9, 4.7, 3.1, 3.7, roof, '#e0b880', .55);
  for (const x of [-1.9, 1.9]) {
    k.box('plaster', '#e0b880', 1.2, 1.1, 1.2, x, 4.5, 1.2);
    k.window(.7, .75, x, 4.7, 1.83, 0, .3);
    k.put(x, 0, 1, Math.PI / 2, () => k.gable(1.5, 1.4, .7, 5.55, roof, '#e0b880', .2));
  }
  k.box('stone', '#8a7078', 1.1, 7, 1.1, 2.9, 0, -1.2);
  k.box('flat', '#54424c', 1.3, .2, 1.3, 2.9, 7, -1.2);
  k.smoke(2.9, 7.4, -1.2);
  doorway(k, -.8, 2.2, 1.4, 1.75, PALETTE.wood);
  k.window(1.5, .95, 1.6, .55, 2.16, 0, LIT);
  // The sign: a foaming mug as big as a cat.
  k.box('flat', PALETTE.iron, .12, .12, 1.7, 3.1, 3, 3);
  k.put(3.1, 1.55, 3.4, Math.PI / 2, () => {
    k.cone('plank', '#c98a3a', .42, .95, 10, 0, 0, 0, 0, .46);
    for (const y of [.12, .65]) k.cone('flat', PALETTE.gold, .48, .1, 10, 0, y, 0, 0, .48);
    k.add('flat', new THREE.TorusGeometry(.28, .08, 5, 8), PALETTE.gold, Kit.m(.52, .48, 0));
    for (let i = 0; i < 5; i++) k.ball('flat', '#fff4da', .2, Math.sin(i * 1.26) * .25, 1.02, Math.cos(i * 1.26) * .25);
  });
  // Great cask on its side and tables outside.
  k.add('plank', new THREE.CylinderGeometry(.85, .85, 1.5, 12), '#9c6a40', Kit.m(-3.2, .9, 3.1, Math.PI / 2));
  for (const z of [2.7, 3.5]) k.add('flat', new THREE.CylinderGeometry(.9, .9, .1, 12), PALETTE.iron, Kit.m(-3.2, .9, z, Math.PI / 2));
}

function market(k: Kit): void {
  // An open market hall: heavy posts, no walls, and a great tiled hat.
  for (const x of [-3.6, -1.2, 1.2, 3.6]) for (const z of [-2, 2]) {
    k.box('stone', PALETTE.stoneLight, .62, 2.6, .62, x, -2, z);
    k.box('flat', PALETTE.timber, .36, 2.4, .36, x, .6, z);
    for (const s of [-1, 1]) if (Math.abs(x + s * .5) < 3.7) k.box('flat', PALETTE.timber, .18, 1.2, .18, x + s * .42, 1.9, z, 0, 0, s * -.78);
  }
  k.box('flat', PALETTE.timber, 8, .34, .4, 0, 2.9, 2);
  k.box('flat', PALETTE.timber, 8, .34, .4, 0, 2.9, -2);
  k.box('flag', '#a89aa0', 8, 1.6, 4.6, 0, -1.52, 0);
  k.gable(7.6, 4.4, 2.4, 3.1, '#c07a3a', '#e6c8a0', .9);
  k.box('plaster', '#ead3a8', 1.5, 1.3, 1.5, 0, 5.2, 0);
  for (const t of [0, Math.PI / 2]) k.window(.7, .7, t ? .78 : 0, 5.5, t ? 0 : .78, t, .15);
  k.cone('roof', '#5a8a68', 1.5, 1.5, 4, 0, 6.5, 0, Math.PI / 4);
  k.box('flat', PALETTE.gold, .1, .8, .1, 0, 7.9, 0);
  // Counters heaped with goods inside.
  for (const [x, c] of [[-2.4, 0], [0, 1], [2.4, 2]] as const) {
    k.box('plank', PALETTE.wood, 1.9, .8, .9, x, .08, .4);
    for (let i = 0; i < 9; i++) k.ball('flat', k.shade(PALETTE.fruit[(c * 2 + i % 2) % 5]), .19, x - .8 + i * .2, .98, .4 + k.range(-.25, .25));
    k.box('window', new THREE.Color(LIT, .8, 0), .32, .4, .32, x, 2.2, .4);
    k.box('flat', PALETTE.iron, .05, .35, .05, x, 2.6, .4);
    k.light(x, 2, 1.4, .95, 5);
  }
  k.sack(-3, -1.3, .08); k.barrel(3, -1.3, .08); k.crate(1.4, -1.5, .08);
  for (let i = 0; i < 4; i++) k.cone('flat', '#e8d8b0', .12, .5, 6, -.9 + i * .6, 2.3, 2, Math.PI, 0.05);
}

function jobBoard(k: Kit): void {
  for (const x of [-1.5, 1.5]) { k.box('flat', PALETTE.timber, .26, 3.6, .26, x, -1, 0); k.box('stone', PALETTE.stoneLight, .6, 1.3, .6, x, -1, 0); }
  k.box('plank', '#8a5c3c', 3.1, 1.6, .16, 0, .75, 0);
  for (const y of [.68, 2.32]) k.box('flat', PALETTE.timber, 3.3, .16, .26, 0, y, 0);
  k.gable(3.8, 1.1, .7, 2.5, '#b04a3c', '#8a6248', .25);
  const notes: [number, number, number, number, string, number][] = [
    [-1.1, 1.05, .55, .72, '#f4e8cc', .06], [-.45, 1.3, .5, .6, '#e8d4a8', -.08], [.15, 1.0, .6, .8, '#fff6e0', .03],
    [.85, 1.35, .5, .5, '#f0dcb0', .1], [1.15, .92, .42, .42, '#e8c8a0', -.1], [-.55, .86, .4, .36, '#fff0d0', .12],
  ];
  for (const [x, y, w, h, c, r] of notes) { k.box('flat', c, w, h, .05, x, y, .11, 0, 0, r); k.box('flat', '#c0453a', .09, .09, .06, x, y + h - .12, .14); }
  for (const x of [-1.5, 1.5]) {
    k.box('window', new THREE.Color(LIT, .85, 0), .34, .42, .34, x, 1.7, .42);
    k.cone('flat', PALETTE.iron, .32, .22, 4, x, 2.12, .42, Math.PI / 4);
  }
  k.light(0, 1.6, 1.5, 1.5, 6);
}

function docks(k: Kit): void {
  k.box('stone', '#8d8290', 7.2, 3.2, 4.6, 0, -2, 0);
  k.box('plank', '#7890a0', 7.3, 2.2, 4.7, 0, 1.2, 0);
  for (const s of [-1, 1]) for (let i = 0; i <= 4; i++) k.box('flat', '#dfe4e0', .2, 2.2, .12, -3.6 + i * 1.8, 1.2, s * 2.38);
  k.gable(7.3, 4.7, 2.8, 3.4, '#4a7088', '#8aa2ae', .5);
  k.window(1, 1, 0, 4, 2.45, 0, .2);
  k.window(1, .9, 2.4, 1.9, 2.42, 0, .1); k.window(1, .9, -2.6, 1.9, 2.42, 0, .5);
  k.put(.6, 0, 0, 0, () => doorway(k, 0, 2.4, 2, 1.95, '#dfe4e0'));
  // Treadwheel crane with a crate in the air.
  k.put(-3.4, 0, 4.6, 0, () => {
    k.box('plank', PALETTE.wood, 1.5, .3, 1.5, 0, 0, 0);
    k.box('flat', PALETTE.timber, .5, 5.6, .5);
    k.box('flat', PALETTE.timber, .3, 5.2, .3, 1.2, 4, 1, .7, 0, -.7);
    k.box('flat', PALETTE.timber, .2, 3, .2, .55, 3, .45, .9, 0, -.9);
    k.box('flat', PALETTE.iron, .07, 3.2, .07, 2.5, 4.3, 2.4);
  });
  k.crate(-.9, 7, 3.5, .9, .3);
  // A fish the size of a boat over the door.
  k.put(.6, 3.15, 2.75, 0, () => {
    const g = new THREE.SphereGeometry(.5, 10, 7).scale(1.7, .72, .3);
    k.add('flat', g, '#8fc4d8', Kit.m(0, .5, 0));
    k.add('flat', new THREE.ConeGeometry(.42, .7, 4).scale(1, 1, .25), '#6aa0b8', Kit.m(1.05, .5, 0, 0, 0, Math.PI / 2));
    k.box('flat', '#fff4da', .15, .15, .1, -.5, .55, .12); k.box('flat', PALETTE.iron, .08, .08, .1, -.52, .58, .16);
  });
}

function carpenter(k: Kit): void {
  const roof = '#a8784a';
  k.box('stone', '#9a8f86', 6, 2.6, 4.2, 0, -2, 0);
  k.box('plank', '#b58a58', 6, 2.6, .2, 0, .5, -2);
  k.box('plank', '#a87c4c', .2, 2.6, 4.2, -3, .5, 0);
  k.box('plank', '#a87c4c', .2, 2.6, 4.2, 3, .5, 0);
  k.box('plank', '#b58a58', 2.4, 2.6, .2, 1.8, .5, 2);
  k.box('flat', '#3a2822', 3.4, 2.4, .1, -1.2, .6, -1.86);
  for (const x of [-3, .6]) k.box('flat', PALETTE.timber, .28, 2.6, .28, x, .5, 2.05);
  k.box('flat', PALETTE.timber, 6.4, .3, .3, 0, 3, 2.05);
  k.gable(6.2, 4.4, 2.5, 3.2, roof, '#b58a58', .6);
  k.window(1, .95, 1.9, 1.4, 2.14, 0, .1);
  k.put(-.8, 0, 0, 0, () => {
    k.add('window', new THREE.PlaneGeometry(1.5, 1.9), new THREE.Color(LIT, .1, 0), Kit.m(0, 1.55, 1.9), true);
    k.box('flat', PALETTE.timber, .2, 2.3, .3, -.85, .5, 2.05);
    k.box('stone', PALETTE.stoneLight, 2.2, .6, 1, 0, -.4, 2.5);
    k.light(0, 1.6, 3, 1.4, 5.5);
  });
  // The saw on the roof is the sign.
  k.put(-.1, 5.7, 1.1, 0, () => {
    k.box('flat', '#c8d0d8', 3, .62, .08, .3, .1, 0, 0, 0, .06);
    for (let i = 0; i < 9; i++) k.cone('flat', '#c8d0d8', .17, .26, 4, -1 + i * .33, -.12 + (i - 4) * .02, 0, 0, .02);
    k.box('flat', '#b0543a', .75, .85, .16, -1.6, -.1, 0);
  });
  // Timber yard.
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) k.add('flat', new THREE.CylinderGeometry(.3, .3, 3, 8), k.shade('#a87850'), Kit.m(2.5, .3 + r * .52, 3 + i * .6 + r * .3 - .2, 0, 0, Math.PI / 2));
  for (let i = 0; i < 5; i++) k.box('plank', k.shade(PALETTE.woodLight), 2.4, .12, .8, -3.8, .02 + i * .14, 3 + (i % 2) * .08, 0, .08 * (i % 3));
}

function mill(k: Kit): void {
  k.cone('stone', '#8a8090', 2.9, 3.4, 8, 0, -2, 0, .39, 2.7);
  k.cone('plaster', '#f0e2c8', 2.6, 6.6, 8, 0, 1.2, 0, .39, 1.75);
  for (const y of [3.2, 5.4]) k.cone('flat', PALETTE.timber, 2.36 - (y - 3) * .13, .16, 8, 0, y, 0, .39, 2.34 - (y - 3) * .13);
  k.cone('roof', '#a8483c', 2.35, 2.6, 8, 0, 7.7, 0, .39);
  k.window(.7, .95, 0, 5.7, 1.98, 0, .3);
  k.window(.7, .95, 1.62, 3.7, 1.62, Math.PI / 4, .2);
  k.put(0, 0, 0, 0, () => doorway(k, 0, 2.55, 1.4, 1.9, PALETTE.wood));
  k.box('plank', PALETTE.wood, 5.6, .14, 5.6, 0, 2.95, 0, 0, .39);
  k.sack(-2.4, 2.6); k.sack(-2.9, 2.1); k.sack(-2.55, 2.3, .55, .8);
  k.sack(2.6, 2.4);
}
/** Middle of the painted crest on the guildhall, relative to the hall, and its size. */
export const CREST: { x: number; y: number; z: number; size: number }[] = [
  { x: -.6, y: 2.55, z: 3.42, size: 1.9 }, { x: 0, y: 2.55, z: 3.42, size: 2.1 }, { x: 0, y: 3.1, z: 3.92, size: 3.4 },
];
/** Middle of the sails, relative to the mill. */
export const SAILS = { y: 7.1, z: 2.75 };

export function drawLandmark(k: Kit, id: string, tier: number): void {
  if (id === 'cathedral') k.put(0, 0, 0, 0, () => cathedral(k), .92);
  else if (id === 'guildhall') guildhall(k, tier);
  else ({ castle, tavern, market, jobs: jobBoard, docks, carpenter, mill } as Record<string, (kit: Kit) => void>)[id](k);
}
