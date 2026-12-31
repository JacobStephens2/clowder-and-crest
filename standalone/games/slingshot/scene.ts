import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, PALETTE } from '../../../src/world3d/kit';
import { surfaces } from '../../../src/world3d/materials';
import type { Mood, Season } from '../../../src/world3d/mood';

/** The four places behind the terrace. Each is one welded group, built the first time it is seen. */
export const MOODS: Partial<Mood>[] = [
  { time: .6, season: 'summer', lamps: 1.05 },
  { time: .8, season: 'autumn', lamps: 1.25 },
  { time: .72, season: 'winter', snow: 1, flakes: .4, lamps: 1.1 },
  { time: .56, season: 'autumn', fog: .3, lamps: 1.15 },
];
export const MOONS = [{ x: .8, y: .84 }, { x: .2, y: .88 }, { x: .74, y: .86 }, { x: .3, y: .82 }];

/** A house for the distance: the right silhouette for very few triangles. */
function farHouse(k: Kit, x: number, y: number, z: number, w = k.range(3, 4.4), floors = k.pick([1, 2, 2, 3])): void {
  const d = k.range(3, 4);
  const h = 1.5 + floors * 1.6;
  const side = k.rand() < .4;
  const wall = k.shade(k.pick(PALETTE.plaster));
  k.put(x, y, z, side ? Math.PI / 2 : 0, () => {
    k.box('flat', wall, side ? d : w, h + 6, side ? w : d, 0, -6, 0);
    k.gable(side ? d : w, side ? w : d, k.range(2, 3), h, k.shade(k.pick(PALETTE.roof)), wall, .35);
    k.box('flat', '#7a6472', .55, 2.4, .55, w * .22, h + .8, -.3);
  });
  const front = z + (side ? w : d) / 2;
  for (let f = 0; f < floors; f++) for (const i of [-1, 1]) if (k.rand() < .85) k.window(.66, .9, x + i * w * .24, y + 1.2 + f * 1.6, front + .06, 0, k.range(.2, 1.3));
  for (let f = 0; f < floors; f++) k.box('flat', PALETTE.timber, w + .06, .16, .1, x, y + .7 + f * 1.6, front + .04);
}
function cathedral(k: Kit, x: number, y: number, z: number, s: number): void {
  k.put(x, y, z, 0, () => {
    const stone = '#a498b0';
    k.box('flat', stone, 13, 13, 6, 6, -4, -2);
    k.gable(13, 6, 4.5, 9, '#5f5a80', stone, .4);
    for (let i = 0; i < 5; i++) { k.window(.9, 3.2, 3.2 + i * 2, 3, 1.05, 0, .3, false); k.box('flat', '#8a7f98', .5, 9, .9, 2.2 + i * 2, 0, 1.2); }
    for (const a of [-1, 1]) k.put(a * 3, 0, 0, 0, () => {
      k.box('flat', k.shade(stone, .02), 3.4, 21, 3.4, 0, -4, 1);
      for (const h of [6, 12]) k.box('flat', '#beb2c4', 3.8, .4, 3.8, 0, h, 1);
      for (const q of [-.7, .7]) { k.window(.7, 2.6, q, 13, 2.74, 0, .2, false); k.window(.6, 1.8, q, 8, 2.74, 0, .5, false); }
      k.cone('roof', '#585078', 2.7, 9, 4, 0, 17, 1, Math.PI / 4);
    });
    k.box('flat', stone, 3, 12, 2.6, 0, -4, 1);
    k.add('window', new THREE.CircleGeometry(1.15, 12), new THREE.Color(.1, .8, 1), new THREE.Matrix4().setPosition(0, 5.8, 2.4), true);
  }, s);
}
function boat(k: Kit, x: number, y: number, z: number, s: number, sail: string): void {
  k.put(x, y, z, k.range(-.3, .3), () => {
    k.box('flat', '#5a3a30', 3.4, .7, 1.3, 0, -.1); k.box('flat', '#8a5638', 3.9, .22, 1.5, 0, .55); k.box('flat', PALETTE.woodDark, .14, 5, .14, 0, .5);
    k.add('flat', new THREE.ConeGeometry(1.6, 3.6, 3), sail, new THREE.Matrix4().makeScale(1, 1, .12).setPosition(.55, 3.1, 0));
    k.box('glow', '#ffd070', .26, .34, .26, -1.4, 1.1); k.light(-1.4, 1.2, 0, 1, 5);
  }, s);
}
/** Pull a layer's own colours towards the evening, so it sits behind the game. */
function fade(k: Kit, tint: string, amount: number): THREE.Group {
  const g = k.finish();
  const to = new THREE.Color(tint);
  for (const mesh of g.children as THREE.Mesh[]) {
    if (['window', 'glow', 'smoke', 'water'].includes(mesh.name)) continue;
    const c = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) + (to.r - c.getX(i)) * amount, c.getY(i) + (to.g - c.getY(i)) * amount, c.getZ(i) + (to.b - c.getZ(i)) * amount);
  }
  return g;
}
/** Weld several layers into one: far things need no grain, only colour. */
function weldAll(lamps: THREE.Group, others: THREE.Group[]): THREE.Group {
  const lists = new Map<string, THREE.BufferGeometry[]>();
  const root = new THREE.Group();
  for (const g of [lamps, ...others]) {
    if (g !== lamps) (g.userData.glow as { texture: THREE.Texture }).texture.dispose();
    for (const m of [...g.children] as THREE.Mesh[]) {
      if (m.name === 'smoke') { root.add(m); continue; }
      const name = ['plank', 'plaster', 'stone', 'flag', 'cobble'].includes(m.name) ? 'flat' : m.name;
      if (!lists.has(name)) lists.set(name, []);
      lists.get(name)!.push(m.geometry);
    }
  }
  const lib = surfaces();
  for (const [name, list] of lists) {
    const m = new THREE.Mesh(mergeGeometries(list), lib[name as keyof typeof lib]);
    m.name = name; m.receiveShadow = false;
    for (const g of list) g.dispose();
    root.add(m);
  }
  root.userData.glow = lamps.userData.glow;
  return root;
}

export function place(index: number): THREE.Group {
  const season = MOODS[index].season as Season;
  // Lamps for the terrace, and whatever stands close to it.
  const near = new Kit(17, season);
  for (const x of [-9, -3.6, 4.2, 9.4, 14.5]) near.light(x, 2, 1.4, index === 2 ? .5 : .72, 7.5);
  near.light(0, 2.5, .5, .9, 5);
  for (const x of [-8.5, 14.9]) near.lampPost(x, -1.9, 0, 3.4);
  const far = new Kit(29 + index, season);
  const land = new Kit(41 + index, season);
  const LOW = -9;
  const extra: THREE.Group[] = [];

  if (index === 0) {
    // Open water, ships at anchor and the old town around the bay.
    land.add('water', new THREE.PlaneGeometry(260, 130), '#fff', Kit.m(0, LOW, -34, -Math.PI / 2));
    boat(near, 3, LOW, 9, 1.15, '#f3dfb8'); boat(near, 11.5, LOW, 13, 1.1, '#d97a58'); boat(near, -7, LOW, 12, 1.2, '#e8d4b0');
    boat(far, -6, LOW, -15, 1.5, '#e8b080'); boat(far, 19, LOW, -20, 1.7, '#e8d4b0'); boat(far, 8, LOW, -30, 1.4, '#d97a58');
    for (let r = 0; r < 3; r++) for (let x = -58; x < 62; x += far.range(3.6, 5)) if (Math.abs(x - 6 - r * 2) > 5) farHouse(far, x, LOW + .6 + r * 2.1, -46 - r * 6);
    land.box('flat', '#5a4a6a', 150, 1.6, 26, 0, LOW - 1, -58);
    cathedral(far, -17, LOW + 5, -62, .85);
    far.cone('flat', '#e8dccb', 1.5, 13, 10, 33, LOW, -42, 0, 1); far.cone('flat', '#b8453c', 1.36, 2.4, 10, 33, LOW + 5, -42, 0, 1.2);
    far.box('glow', '#ffe9a0', 1.6, 1.4, 1.6, 33, LOW + 13, -42); far.cone('roof', '#7a3f48', 1.7, 1.8, 8, 33, LOW + 14.4, -42);
  } else if (index === 1) {
    // Roofs shoulder to shoulder, with a lamplit market street below.
    land.box('flat', '#8a7078', 150, 1, 26, 0, LOW - 1, 12);
    for (let i = 0; i < 7; i++) near.stall(-13 + i * 4.8, 7.5 + (i % 2) * 3.4, 0, near.pick(PALETTE.cloth), LOW);
    for (let i = 0; i < 6; i++) near.lampPost(-11 + i * 5, 6.4, LOW, 3);
    land.box('flat', '#6a5668', 170, 1, 60, 0, LOW - 1.4, -40);
    for (let r = 0; r < 5; r++) for (let x = -34 - r * 4; x < 38 + r * 4; x += far.range(3.7, 5.2)) if (r < 2 || Math.abs(x + 8) > 6) farHouse(far, x, LOW + [-3.2, -.6, 1.2, 2.6, 4][r], -10 - r * 8);
    cathedral(far, -9, LOW + 3, -42, .95);
    far.tower(21, -30, LOW + 2, 2.2, 13, '#8c4a48');
    // Strings of paper lanterns over the street.
    for (let s = 0; s < 3; s++) for (let i = 0; i < 15; i++) { const u = i / 14; const x = -16 + s * 14 + u * 15; const y = -1.2 + s * .5 - Math.sin(u * Math.PI) * 1.5; near.box('glow', ['#ff8a4a', '#ffd070', '#ff6a5a'][i % 3], .34, .42, .34, x, y, -6 - s * .7); }
  } else if (index === 2) {
    land.box('flat', '#8c90ae', 170, 1, 130, 0, LOW - 1, -30);
    for (let i = 0; i < 16; i++) near.tree(-16 + i * 2.6 + near.range(-1, 1), 7 + near.range(0, 7), LOW, near.range(.8, 1.35), 'pine');
    for (let i = 0; i < 5; i++) near.lampPost(-10 + i * 6, 6, LOW, 3);
    far.rampart(-46, -24, 50, -24, 9, LOW);
    for (const [x, h, r] of [[-22, 15, 2.6], [-8, 12, 2.2], [22, 17, 2.8], [36, 12, 2.2]]) far.tower(x, -25, LOW, r, h, '#5f5a80');
    far.box('flat', '#9a92aa', 16, 15.4, 8, 6, LOW, -40); for (let i = 0; i < 9; i++) far.box('flat', '#b0a8c0', 1.1, 1.2, 8.4, -1.4 + i * 1.85, LOW + 15.4, -40);
    for (let i = 0; i < 6; i++) for (let q = 0; q < 2; q++) far.window(1, 1.7, 0 + i * 2.4, LOW + 9.4 + q * 3, -35.9, 0, far.range(.2, 1.2));
    for (const a of [-1, 1]) far.put(6 + a * 9, 0, -40, 0, () => far.tower(0, 0, LOW, 2.3, 17, '#6a5575'));
    for (let r = 0; r < 2; r++) for (let x = -52; x < 56; x += far.range(4, 5.4)) farHouse(far, x, LOW - 1 + r, -14 - r * 5, undefined, 1);
  } else {
    land.box('flat', '#6c6a50', 170, 1, 130, 0, LOW - 1.2, -40);
    land.add('water', new THREE.PlaneGeometry(170, 13), '#fff', Kit.m(0, LOW, 9.5, -Math.PI / 2));
    for (let i = 0; i < 26; i++) near.bush(-16 + i * 1.3, 3.8 + near.range(0, .8), LOW + .2, near.range(.8, 1.5));
    for (let i = 0; i < 30; i++) far.tree(far.range(-44, 48), -12 - far.range(0, 26), LOW - .4, far.range(1.1, 1.9));
    farHouse(far, -13, LOW, -13, 5, 3); farHouse(far, 19, LOW, -16, 5, 2); farHouse(far, 26, LOW, -20, 4, 3);
    // The windmill; its sails turn on their own.
    far.cone('flat', '#d8c8b4', 4.6, 17, 10, 4, LOW, -28, 0, 3); far.cone('roof', '#8c4a48', 3.6, 4, 10, 4, LOW + 17, -28);
    for (let q = 0; q < 4; q++) far.window(1, 1.5, 4, LOW + 2.4 + q * 3.6, -28 + 4.62 - q * .42, 0, .2);
    for (let i = 0; i < 12; i++) land.add('flat', new THREE.IcosahedronGeometry(1, 2), land.pick(['#6a6a52', '#7a7058']), new THREE.Matrix4().makeScale(18, land.range(6, 12), 6).setPosition(-60 + i * 11, LOW, -78 - (i % 3) * 6));
  }
  if (index < 3) for (const [x, w, h, i] of [[-44, 26, 11, 0], [-14, 20, 8, 1], [16, 24, 12, 0], [48, 24, 9, 1], [-72, 24, 9, 1], [76, 26, 13, 0]]) land.add('flat', new THREE.IcosahedronGeometry(1, 3), index === 2 ? '#aab0cc' : ['#4f5a68', '#5c6070'][i], new THREE.Matrix4().makeScale(w, h, 6).setPosition(x, LOW, -92 - i * 5));
  const tint = ['#7c5c96', '#5a4a86', '#7f86b8', '#8a7898'][index];
  const lamps = near.finish();
  const root = weldAll(lamps, [fade(far, tint, index === 3 ? .5 : .45), fade(land, tint, .42), ...extra]);
  if (index === 3) {
    const sails = new Kit(2);
    for (let i = 0; i < 4; i++) { const m = new THREE.Matrix4().makeRotationZ(i * Math.PI / 2); sails.add('flat', new THREE.BoxGeometry(.4, 11, .2), '#5a4038', m.clone().multiply(Kit.m(0, 5.5, 0))); sails.add('flat', new THREE.BoxGeometry(2.4, 9, .1), '#e0ccb8', m.clone().multiply(Kit.m(1.3, 6, 0))); }
    const g = sails.finish();
    (g.userData.glow as { texture: THREE.Texture }).texture.dispose(); delete g.userData.glow;
    g.position.set(4, LOW + 17.5, -23.6);
    g.userData.tick = (t: number) => { g.rotation.z = -t * .3; };
    root.add(g);
  }
  return root;
}
