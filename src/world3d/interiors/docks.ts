import * as THREE from 'three';
import { Kit, PALETTE, type Tint } from '../kit';
import type { Mood } from '../mood';
import { bar, coil, doorstep, fish, mug, pot, stool } from './props';
import { ROOM, RoomKit } from './room';

/** Tar, rope and green water: a boathouse with the harbour coming in at the back. */
export function docks(sky: Mood): RoomKit {
  const r = new RoomKit(53, sky);
  const z0 = -ROOM.d / 2;
  r.walls('plank', '#6f8a94', '#5f7a88', 12.4);
  // The slip: open water from the back doors to the middle of the room.
  const slip = { x: 2.15, z: .4 };
  for (const a of [-1, 1]) r.shell.floor('plank', '#9a8670', 2.85, ROOM.d, a * (slip.x + 1.425), 0, 0);
  r.shell.floor('plank', '#9a8670', slip.x * 2, ROOM.d / 2 - slip.z, 0, 0, (ROOM.d / 2 + slip.z) / 2);
  r.day.water(slip.x * 2 + .2, 7.8, 0, -.5, z0 + 3.7);
  for (const a of [-1, 1]) { r.box('plank', '#5a4a44', .24, .8, 7.4, a * slip.x, -.72, z0 + 3.7); for (const z of [-5.4, -2.6, .2]) r.cone('plank', '#6a5248', .2, 1.7, 7, a * slip.x, -.7, z, 0, .2); }
  r.box('plank', '#5a4a44', slip.x * 2, .8, .24, 0, -.72, slip.z);
  r.block(0, z0 + 3.6, slip.x * 2, 7.4);
  r.doorway('stone', '#7c8490', '#2f5a78');
  r.shell.floor('plank', r.snowy ? '#b9c6de' : '#7c6e6c', 70, 9, 0, -.35, 11.6);

  // ── big doors standing open on the harbour ──
  const teal = '#2f6a78';
  r.opening(0, -.5, z0, 4.4, 7.6, { arch: .22, frame: '#4a3a3c', outlook: 'sea', lattice: false, sill: false, beam: new THREE.Vector3(.12, -1, .75) });
  for (const a of [-1, 1]) r.put(a * 2.75, 0, z0 + .55, a * -.5, () => { r.box('plank', teal, 1.5, 6.2, .16, a * .3, .3, 0); for (const y of [1.2, 4.6]) r.box('flat', '#24505c', 1.5, .3, .1, a * .3, y, .1); r.box('flat', '#24505c', .22, 3.6, .1, a * .3, 1.2, .1, 0, 0, a * .36); });
  const ships: [number, number, number, Tint][] = [[-1.25, 3.1, .8, '#e8dcc0'], [1.1, 3.35, .55, '#c0503f']];
  const sails = ships.map(([x, y, s, c]) => { const g = r.part(x, y, z0 + .2, k => { k.box('flat', '#4a3230', 1, .2, .05, 0, 0, 0); k.box('flat', '#4a3230', .06, 1.2, .05, 0, .2, 0); k.add('flat', new THREE.ConeGeometry(.42, 1, 3).scale(1, 1, .1), c, Kit.m(.2, .8, 0)); }); g.scale.setScalar(s); return g; });
  r.ticks.push(t => sails.forEach((g, i) => { g.position.x = ships[i][0] + Math.sin(t * .11 + i * 2) * .5; g.rotation.z = Math.sin(t * 1.1 + i) * .05; }));
  for (const a of [-1, 1]) r.opening(a * 3.7, 7.7, z0, 1.2, 1.9, { arch: 0, frame: '#4a3a3c', outlook: 'sea' });

  // ── the boat on the slip ──
  const boat = r.part(0, -.35, -3, k => {
    const hull = (s: number, y: number, h: number, c: Tint) => {
      const g = new THREE.CylinderGeometry(s, s * .72, h, 14, 1, false).scale(1, 1, 2.15);
      k.add('plank', g, c, Kit.m(0, y + h / 2, 0));
    };
    hull(1.18, 0, .85, '#b0503c'); hull(1.24, .8, .14, '#f0e0c0'); k.add('plank', new THREE.CylinderGeometry(1.06, 1.06, .04, 14).scale(1, 1, 2.1), '#6a4a3a', Kit.m(0, .96, 0));
    for (const z of [-1.1, .2, 1.3]) k.box('plank', '#c89a60', 2 - Math.abs(z) * .32, .1, .42, 0, 1.08, z);
    for (const a of [-1, 1]) k.box('plank', '#d0a870', .12, .1, 3.4, a * .35, 1.2, .2, 0, a * .12);
    coil(k, 0, 1, -1.75, .36); fish(k, .2, 1.0, .85, .5); fish(k, -.3, 1.0, .75, -.7, '#c8a070'); k.box('flat', '#f0e0c0', .5, .02, .5, 0, 1.0, 1.9);
    for (const a of [-1, 1]) k.box('flat', '#241820', .16, .16, .16, a * .55, .62, 2.02);
  }, true);
  r.ticks.push(t => { boat.position.y = -.35 + Math.sin(t * 1.1) * .07; boat.rotation.z = Math.sin(t * .9) * .035; boat.rotation.x = Math.sin(t * .7) * .015; });
  bar(r, '#d0b080', [.4, .6, -.9], [1.95, .9, .2], .06);

  // ── nets, oars, floats and a skiff in the rafters ──
  for (const a of [-1, 1]) for (const z of [-6.7, -2, 2.4, 6.6]) r.box('plank', '#4f4248', .34, 12, .34, a * 4.85, 0, z);
  r.box('plank', '#4f4248', ROOM.w, .4, .4, 0, 7.05, z0 + .2);
  for (const a of [-1, 1]) for (const z of [-2, 2.4]) bar(r, '#4f4248', [a * 4.8, 6.6, z], [a * 3.7, 8, z], .28, 'plank');
  r.put(-4.72, 0, .2, Math.PI / 2, () => net(r, 3.6, 5.4, '#c8b088'));
  r.put(4.72, 0, -4.4, -Math.PI / 2, () => net(r, 3.4, 5, '#8fb0a8'));
  for (const [z, y, c] of [[-.8, 3.4, '#d8483c'], [.3, 4.4, '#f0e0c0'], [1.2, 3.2, '#e8a030'], [-5.2, 3.6, '#d8483c'], [-4, 2.8, '#f0e0c0']] as const) r.ball('flat', c, .26, z < -2 ? 4.55 : -4.55, y, z, 1);
  for (let i = 0; i < 3; i++) r.put(4.5, 0, 1 + i * .42, 0, () => { bar(r, '#c89a60', [0, .05, 0], [.25, 4.6, -.1], .1); r.box('plank', '#b0503c', .1, 1.1, .34, .25, 4.4, -.1); });
  r.put(0, 9.6, z0 + .4, 0, () => { r.add('flat', new THREE.TorusGeometry(.62, .17, 7, 16), '#f0e0c0', Kit.m(0, 0, .1)); for (let i = 0; i < 4; i++) r.add('flat', new THREE.TorusGeometry(.62, .185, 7, 4, .5), '#d8483c', Kit.m(0, 0, .1, 0, 0, i * Math.PI / 2)); });
  // The old figurehead: a cat, of course, and a proud one.
  r.put(-3.7, 0, z0 + 2.9, .5, () => {
    r.box('plank', '#5a4a44', 1.1, .5, .9); r.cone('plank', '#3f8a8a', .52, 1.3, 8, 0, .5, 0, 0, .34); r.ball('flat', '#e8c060', .43, 0, 2.05, .06, 1); for (const a of [-1, 1]) { r.cone('flat', '#e8c060', .17, .38, 4, a * .25, 2.34, .02); r.box('flat', '#1f3a44', .1, .13, .05, a * .16, 2.05, .46); r.cone('flat', '#e8c060', .12, .8, 6, a * .3, .95, .34, 0, .1); }
    r.add('flat', new THREE.TorusGeometry(.4, .08, 5, 12).rotateX(Math.PI / 2), '#d8483c', Kit.m(0, 1.74, .02));
  });
  r.block(-3.7, z0 + 2.9, 1.3, 1);

  // ── the working end ──
  const mender = r.person(-3.2, 2.6, .55, { robe: '#d8a83a', hat: 'cap', hatTint: '#2f5a78', beard: '#e8e4e0' }, -.25, k => k.box('flat', '#f0e0c0', .06, .06, .4, 0, .02, .95));
  r.box('plank', '#7a5a48', 1.2, .5, .9, -3.3, 0, 2.3); r.block(-3.2, 2.7, 1.7, 1.5);
  r.put(-2.6, .05, 3.7, 0, () => { for (let i = 0; i < 26; i++) { const a = r.range(0, 6.3); const d = r.range(0, .95); bar(r, r.shade('#a8b89a'), [Math.sin(a) * d, r.range(.05, .3), Math.cos(a) * d * .6], [Math.sin(a + 1) * d, r.range(.05, .34), Math.cos(a + 1.4) * d * .6], .055); } for (let i = 0; i < 5; i++) r.ball('flat', '#d8483c', .14, r.range(-.8, .8), .3, r.range(-.4, .4), 1); });
  r.ticks.push(t => { mender.arm.rotation.x = .25 + Math.sin(t * 2.4) * .28; mender.arm.rotation.y = -.4 + Math.cos(t * 2.4) * .16; mender.root.rotation.x = .1; });
  // A brazier with a kettle, because the harbour is never warm.
  r.put(1.2, 0, 2.6, 0, () => { r.cone('flat', PALETTE.iron, .3, .5, 8, 0, 0, 0, 0, .16); r.cone('flat', PALETTE.iron, .3, .42, 9, 0, .5, 0, 0, .56); r.cone('flat', '#ff8a3c', .46, .08, 9, 0, .86, 0, 0, .46); for (let i = 0; i < 5; i++) r.fire(-.26 + i * .13, .9, (i % 2) * .14, .38 + (i % 3) * .1); r.light(0, .4, .3, 1.8, 6, '#ff9040'); });
  r.block(1.2, 2.6, 1, .9); r.flame(1.2, 1.5, 3, 1.9, 6, '#ff8030');
  // Fish barrels, crab pots, rope, an anchor.
  r.barrel(3.9, 4, 0, 1.15); r.barrel(4.2, 5.3, 0, 1.05); r.barrel(3.1, 5.4, 0, .95); r.block(3.7, 4.8, 2.1, 2.4);
  for (const [x, y, z] of [[3.9, 1.15, 4], [4.2, 1.05, 5.3], [3.1, .95, 5.4]]) for (let i = 0; i < 4; i++) fish(r, x + r.range(-.16, .16), y + i * .06, z + r.range(-.16, .16), r.range(0, 6), r.pick(['#8fb0cc', '#a8c0d0', '#d8907a']));
  for (const [x, y, z] of [[-4.1, 0, 5.4], [-3, 0, 5.7], [-3.6, .72, 5.5]]) crabPot(r, x, y, z);
  r.block(-3.6, 5.5, 2.2, 1.1);
  coil(r, 3.6, 0, 1.7, .55); r.put(3.4, 0, -.9, 0, () => { bar(r, '#4a5060', [0, .1, 0], [.5, 2.6, -.4], .17); r.add('flat', new THREE.TorusGeometry(.75, .12, 5, 12, Math.PI), '#4a5060', Kit.m(.02, .85, 0, 0, 0, Math.PI)); r.add('flat', new THREE.TorusGeometry(.2, .06, 5, 10), '#4a5060', Kit.m(.52, 2.8, -.42)); bar(r, '#6a5248', [-.1, 2.25, -.35], [1, 2.4, -.35], .13); });
  r.block(3.5, -.8, 1.6, .7); r.block(3.6, 1.7, 1.1, 1);
  r.crate(-3.9, z0 + 1, 0, 1.2); r.crate(-3.9, z0 + 1, 1.2, .9); r.block(-3.9, z0 + 1, 1.3, 1.2); stool(r, 2.4, 3.3); mug(r, 2.4, .72, 3.3, '#a8a0b0');
  const lantern = (x: number, y: number, z: number, p = 1.2) => { bar(r, '#4f4248', [x, y + .7, z], [Math.sign(x) * 4.8, y + 1.2, z], .1); r.box('window', new THREE.Color(.02, .9, 0), .42, .5, .42, x, y, z); r.cone('flat', PALETTE.iron, .4, .24, 4, x, y + .5, z, Math.PI / 4); r.light(x * .9, .5, z, p, 5.2); };
  lantern(-3.7, 4.2, -2); lantern(3.7, 4.2, 2.4); lantern(-3.7, 4.2, 4.4, .9); lantern(3.7, 4.2, -5, .8);
  // A gull on the post, holding out for the good bits.
  const gull = r.part(slip.x, 1, -.35, k => { k.add('flat', new THREE.IcosahedronGeometry(.28, 1), '#fafaff', new THREE.Matrix4().makeScale(1.5, .9, .9).setPosition(0, .38, 0)); k.ball('flat', '#fafaff', .18, -.34, .72, 0, 1); k.box('flat', '#f0a030', .24, .08, .08, -.56, .66, 0); k.box('flat', '#8a94a8', .6, .1, .46, .12, .5, 0, 0, 0, -.14); k.box('flat', '#241820', .05, .06, .3, -.4, .74, 0); k.box('flat', '#f0a030', .06, .2, .16, 0, 0, 0); });
  r.box('plank', '#6a5248', .36, 1, .36, slip.x, 0, -.35); r.ticks.push(t => { gull.rotation.y = -.5 + Math.round(Math.sin(t * .7) * 1.5) * .5; });

  r.skylight(0, 4.5, z0 + 2.5, 2.1, 9.5); r.skylight(-1.5, 5, 1, 1.2, 9); r.skylight(2, 4, 4.5, .8, 8);
  r.day.motes(20, 9, 7, 13, r.rand);
  r.catPlace(1.2, 5.1, 0, 'sit'); r.catPlace(3.2, -3.4, 0, 'sleep');

  r.spot({ name: 'The slip', x: -.4, z: 1.15, mark: [-.6, 1.2, .4], pose: 'sit', line: 'Something silver turns over in the green water, sees who is looking, and remembers an appointment elsewhere.' });
  r.spot({ name: 'The herring barrels', x: 2.4, z: 4.5, mark: [3.5, 2.6, 4.7], pose: 'eat', line: 'Forty to the barrel, says the tally. Thirty-nine, now. The gull saw everything and will want paying.' });
  r.spot({ name: 'A heap of net', x: -1.3, z: 4.4, mark: [-2.6, 1.3, 3.8], perch: [-2.4, .3, 3.95], pose: 'sleep', line: 'It smells of every fish that ever nearly got away. You turn round three times and are asleep before the fourth.' });
  r.spot({ name: 'The figurehead', x: -2.7, z: z0 + 4.2, mark: [-3.5, 3.4, z0 + 3], line: 'She came home when her ship did not. The fishermen touch her nose for luck; you touch it with yours, and it is worn quite smooth.' });
  r.spot({ name: 'Old Piet', x: -1.8, z: 2.2, mark: [-3.1, 3.1, 2.6], pose: 'sit', line: '“That one’s back light,” he says, nodding at the red sail. “Rides too high. Now, what d’you suppose she left behind?”' });

  // ── the quay outside, both sides ──
  for (const side of [-1, 1] as const) {
    const s = r.shell;
    const x0 = side * (ROOM.w / 2 + .4);
    r.day.water(34, 44, side * 26.5, -.3, -9);
    r.put(x0 + side * 2.1, 0, 0, 0, () => { s.floor('plank', r.snowy ? '#c8d0e0' : '#8f7a68', 4.2, 17.5, x0 + side * 2.1, 0, -1.2); });
    s.floor('plank', r.snowy ? '#c8d0e0' : '#8f7a68', 9, 2.4, side * 14, 0, 2.6);
    for (const [x, z] of [[9.6, -9], [9.6, -4], [9.6, 1.2], [13.8, 1.2], [18.2, 1.2], [18.2, 3.9], [13.8, 3.9]]) r.cone('plank', '#5a4a44', .24, 1.5, 7, side * x, -.6, z, 0, .24);
    r.lampPost(side * 8.8, -4.6, 0, 2); r.lampPost(side * 13, 3.4, 0, 2); r.lampPost(side * 7, 5, 0, 2);
    r.barrel(side * 6.6, -5.6); r.barrel(side * 7.5, -6); r.crate(side * 6.6, 1.6, 0, 1); r.crate(side * 6.7, 3, 0, 1.2); crabPot(r, side * 8.2, 0, 5.8); crabPot(r, side * 8.8, 0, 1.4); coil(r, side * 8.6, 0, -1.4, .6);
    if (side < 0) r.folk(-7.6, -1.4, 1.2, { robe: '#3f5a8c', hat: 'cap', beard: '#6a4a34' }, 0, k => { bar(k, '#c89a60', [0, 0, .7], [0, 1.8, 3.6], .07); }); else r.folk(7.4, -2, -1, { robe: '#a04a3a', hat: 'hood' });
    const b = r.part(side * 14, -.25, side < 0 ? -4.4 : -3.2, k => { const g = new THREE.CylinderGeometry(1.5, 1, 1, 12).scale(1, 1, 2.4); k.add('plank', g, side < 0 ? '#3f6d8c' : '#5a7a4a', Kit.m(0, .4, 0)); k.add('plank', new THREE.CylinderGeometry(1.36, 1.36, .05, 12).scale(1, 1, 2.35), '#8a6248', Kit.m(0, .92, 0)); k.box('flat', '#5a4038', .2, 6.4, .2, 0, .9, 0); k.box('flat', '#5a4038', 3.4, .14, .14, 0, 6, 0); k.box('flat', side < 0 ? '#e8dcc0' : '#c0503f', 3, 3.6, .08, 0, 2.4, .1, .06); k.box('flat', side < 0 ? '#c0503f' : '#e8dcc0', 3, .5, .1, 0, 3.8, .12, .06); });
    r.ticks.push(t => { b.position.y = -.25 + Math.sin(t * .9 + side) * .09; b.rotation.z = Math.sin(t * .7 + side) * .04; });
    for (let i = 0; i < 6; i++) r.townhouse(side * (4 + i * 5), -21, 2);
  }
  doorstep(r);
  pot(r, 7.9, -.3, 8.6, .4, '#c86a4a', '#5a9a50');
  return r;
}

/** Knotted diamonds, hanging in a shallow curve. */
function net(k: Kit, w: number, h: number, tint: Tint): void {
  const n = 7;
  const at = (i: number, j: number): [number, number, number] => [(i / n - .5) * w, 6.4 - j / n * h - Math.sin(i / n * Math.PI) * .7 * (1 - j / n), .16 + Math.sin(j / n * Math.PI) * .3];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { bar(k, tint, at(i, j), at(i + 1, j + 1), .045); bar(k, tint, at(i + 1, j), at(i, j + 1), .045); }
  bar(k, '#8a6a4a', [-w / 2 - .2, 6.5, .15], [w / 2 + .2, 6.5, .15], .12);
}
function crabPot(k: Kit, x: number, y: number, z: number): void {
  k.box('plank', '#8a6a4a', .95, .08, .7, x, y, z);
  for (let i = 0; i < 4; i++) k.add('flat', new THREE.TorusGeometry(.34, .045, 4, 9, Math.PI).rotateY(Math.PI / 2), '#b89468', Kit.m(x - .42 + i * .28, y + .08, z));
  for (const a of [-.9, 0, .9]) k.box('flat', '#b89468', .9, .05, .05, x, y + .06 + Math.cos(a) * .34, z + Math.sin(a) * .34);
}
