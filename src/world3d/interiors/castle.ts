import * as THREE from 'three';
import { Kit, PALETTE } from '../kit';
import type { Mood } from '../mood';
import { bar, doorstep, mug, plate, pot, stool } from './props';
import { ROOM, RoomKit } from './room';

/** Slate, crimson and old gold, with cold light from very high up. */
export function castle(sky: Mood): RoomKit {
  const r = new RoomKit(83, sky);
  const z0 = -ROOM.d / 2;
  r.walls('stone', '#7f8496', '#6f7488', 12.4);
  // Chequered floor: slate and cream, worn down the middle.
  for (let i = 0; i < 10; i++) for (let j = 0; j < 14; j++) r.shell.box('flat', r.shell.shade((i + j) % 2 ? '#4a4c62' : '#a89c94', .025), .97, .06, .97, -4.5 + i, -.06, -6.5 + j);
  r.shell.floor('flat', '#2c2a3a', ROOM.w, ROOM.d, 0, -.05);
  r.doorway('stone', '#7f8496', '#8c2434');
  r.outdoors('cobble', '#686078');
  doorstep(r);

  // ── high windows ──
  for (const x of [-3.2, 3.2]) r.opening(x, 5.7, z0, 1.5, 4.7, { arch: .7, frame: '#a4a8b8', beam: new THREE.Vector3(x < 0 ? .3 : -.1, -1, .8) });
  // The great tapestry: a gold cat on a crimson field, and it is no accident.
  r.box('flat', PALETTE.woodDark, 3.6, .18, .2, 0, 10.7, z0 + .2); for (const a of [-1, 1]) r.ball('flat', PALETTE.gold, .2, a * 1.8, 10.8, z0 + .2, 1);
  r.box('flat', '#c8963c', 3.3, 6.4, .06, 0, 4.4, z0 + .12); r.box('flat', '#8c1f30', 2.95, 6, .08, 0, 4.6, z0 + .14);
  for (let i = 0; i < 7; i++) r.cone('flat', '#c8963c', .24, .4, 4, -1.41 + i * .47, 3.98, z0 + .12, 0, .24);
  const gold = '#e8b048';
  const tz = z0 + .22;
  r.add('flat', new THREE.SphereGeometry(.62, 8, 6).scale(1, .85, .1), gold, Kit.m(0, 9.1, tz)); for (const a of [-1, 1]) { r.add('flat', new THREE.ConeGeometry(.24, .55, 4).scale(1, 1, .2), gold, Kit.m(a * .38, 9.68, tz)); r.box('flat', '#3a0f1c', .12, .2, .04, a * .22, 9.05, tz + .06); }
  r.add('flat', new THREE.SphereGeometry(.85, 9, 7).scale(.9, 1.35, .1), gold, Kit.m(0, 7.5, tz)); for (const a of [-1, 1]) r.box('flat', gold, .3, 1.1, .05, a * .38, 5.9, tz);
  r.add('flat', new THREE.TorusGeometry(.42, .12, 4, 12, 3.6).scale(1, 1.6, .3), gold, Kit.m(.78, 6.55, tz, 0, 0, -1.7));
  for (const [x, y] of [[-1.1, 9.9], [1.1, 9.9], [-1.1, 5.3], [1.1, 5.3]]) r.box('flat', gold, .3, .3, .04, x, y, tz, 0, 0, Math.PI / 4);
  for (const a of [-1, 1]) for (const z of [-5.6, -1, 3.6]) {
    // Hammerbeams break off where the ceiling was lifted away.
    r.box('plank', PALETTE.timber, .5, 11.2, .5, a * 4.8, 0, z);
    if (z > -5) {
      r.box('plank', PALETTE.wood, 1.4, .42, .42, a * 4.3, 8.8, z); bar(r, PALETTE.timber, [a * 4.8, 7.4, z], [a * 3.8, 8.8, z], .3, 'plank'); bar(r, PALETTE.wood, [a * 3.8, 9.1, z], [a * 4.7, 10.8, z], .28, 'plank');
      r.cone('flat', PALETTE.gold, .16, .3, 6, a * 3.7, 8.5, z, 0, .1);
    }
    r.block(a * 4.8, z, .7, .6);
  }
  for (const a of [-1, 1]) for (const [z, c] of [[-3.3, '#2f4f8c'], [1.3, '#8c1f30']] as const) { r.put(a * 4.9, 5.4, z, -a * Math.PI / 2, () => r.banner(0, 0, .05, c, 1.3, 3.4)); }

  // ── the dais and the throne ──
  r.box('stone', '#8f90a4', 6.6, .3, 3.2, 0, 0, z0 + 1.6); r.box('stone', '#a0a0b4', 5, .3, 2.5, 0, .3, z0 + 1.25);
  r.box('flat', '#8c1f30', 2.2, .05, 2.5, 0, .6, z0 + 1.25); r.box('flat', '#8c1f30', 2.2, .3, .06, 0, .32, z0 + 2.52); r.box('flat', '#8c1f30', 2.2, .05, .7, 0, .3, z0 + 2.86); r.box('flat', '#8c1f30', 2.2, .3, .06, 0, .02, z0 + 3.22);
  r.box('flat', gold, 2.3, .03, 8.6, 0, 0, 1.3 - .55); r.box('flat', '#8c1f30', 2.0, .045, 8.6, 0, 0, 1.3 - .55);
  r.put(0, .6, z0 + 1, 0, () => {
    r.box('plank', '#7a4c30', 1.8, .75, 1.3); r.box('flat', '#a82a3c', 1.4, .22, 1.2, 0, .75, .08); r.box('plank', '#7a4c30', 1.8, 3.1, .3, 0, 0, -.6); r.box('flat', '#a82a3c', 1.3, 1.9, .1, 0, 1, -.42);
    for (const a of [-1, 1]) { r.box('plank', '#8a5a38', .28, 1.35, 1.3, a * .92, 0, 0); r.ball('flat', gold, .2, a * .92, 1.5, .55, 1); r.box('flat', gold, .26, 3.4, .26, a * .85, 0, -.6); r.cone('flat', gold, .2, .4, 4, a * .85, 3.4, -.6); }
    r.add('flat', new THREE.SphereGeometry(.34, 8, 6), gold, Kit.m(0, 3.15, -.55)); for (const a of [-1, 1]) r.cone('flat', gold, .14, .34, 4, a * .2, 3.34, -.55);
  });
  r.block(0, z0 + 1.5, 6.4, 2.9);
  for (const a of [-1, 1]) {
    r.cone('flat', PALETTE.iron, .34, .1, 8, a * 2.05, .6, z0 + 1.7, 0, .3); r.cone('flat', PALETTE.iron, .07, 1.9, 6, a * 2.05, .6, z0 + 1.7, 0, .07);
    for (const q of [-.34, 0, .34]) { r.box('flat', PALETTE.iron, .1, .1, .1, a * 2.05 + q, 2.45, z0 + 1.7); r.candle(a * 2.05 + q, 2.5 + (q ? 0 : .15), z0 + 1.7, .4, .28); }
    r.box('flat', PALETTE.iron, .8, .07, .07, a * 2.05, 2.42, z0 + 1.7);
  }
  r.light(0, .8, z0 + 2.6, 1.2, 6); r.flame(0, 3.4, z0 + 2.6, 1.1, 5, '#ffb060');

  // ── the hearth on the right wall, and the hound who owns it ──
  r.put(4.5, 0, 1.2, -Math.PI / 2, () => {
    for (const a of [-1, 1]) r.box('stone', '#9c98a8', .6, 2.6, 1.1, a * 1.45); r.box('stone', '#9c98a8', 3.6, .8, 1.2, 0, 2.6, 0); r.box('stone', '#aca8b8', 3.9, .22, 1.4, 0, 3.4, 0); r.box('stone', '#8a8698', 2.6, 4.4, .8, 0, 3.6, -.2);
    r.box('flat', '#1c1218', 2.4, 2.6, .1, 0, 0, -.35);
    for (let i = 0; i < 7; i++) r.fire(-.75 + i * .25, .2, .05 + (i % 2) * .2, .5 + (i % 3) * .22);
    for (const x of [-.4, .3]) r.box('plank', '#5a3424', 1.1, .24, .24, x, .08, .1, 0, x);
    r.light(0, .7, 1.4, 2.1, 7.5, '#ff8434');
    r.put(0, 5.4, .3, 0, () => { r.cone('flat', '#a82a3c', .3, .9, 4, 0, -.6, 0, Math.PI / 4, .62); r.box('flat', gold, .24, .24, .5, 0, -.1, .1, 0, 0, Math.PI / 4); bar(r, '#c0c8d8', [-1, -.9, .05], [1, .9, .05], .13); bar(r, '#c0c8d8', [1, -.9, .02], [-1, .9, .02], .13); });
  });
  r.block(4.5, 1.2, 1.6, 4); r.flame(3.5, 1.1, 1.2, 2.2, 6.5, '#ff7a2c');
  r.box('flat', '#2c3a5c', 1.9, .06, 2.3, 2.7, 0, 1.3); r.box('flat', '#3f527c', 1.6, .07, 2, 2.7, 0, 1.3);
  const hound = r.part(2.75, .06, 1.6, k => {
    k.add('flat', new THREE.IcosahedronGeometry(.5, 1), '#8f8078', new THREE.Matrix4().makeScale(1.5, .75, .95).setPosition(0, .34, 0)); k.ball('flat', '#8f8078', .36, -.82, .34, .22, 1); k.box('flat', '#c8b8a8', .34, .2, .26, -1.12, .16, .28); k.box('flat', '#241820', .1, .1, .12, -1.3, .26, .28);
    for (const a of [-1, 1]) k.box('flat', '#5f5250', .2, .4, .1, -.74, .24, .2 + a * .28, a * .3); for (const x of [-.6, .5]) k.box('flat', '#8f8078', .7, .16, .2, x, 0, .5); k.add('flat', new THREE.TorusGeometry(.42, .08, 4, 9, 2.4).rotateX(Math.PI / 2), '#8f8078', Kit.m(.75, .12, .2)); k.box('flat', '#8c1f30', .1, .34, .44, -.55, .22, .16);
  });
  r.block(2.6, 1.6, 2.2, 1); r.ticks.push(t => hound.scale.set(1, 1 + Math.sin(t * 1.4) * .045, 1));

  // ── the long table, after the feast ──
  r.box('plank', '#8a5a3c', 1.9, .16, 5.6, -3.2, 1, 1.3); r.box('flat', '#f0e6d4', .8, .03, 5.8, -3.2, 1.16, 1.3); for (const z of [-1, 1.3, 3.6]) { r.box('plank', PALETTE.woodDark, 1.4, 1, .24, -3.2, 0, z); }
  r.block(-3.2, 1.3, 2, 5.7);
  for (const z of [-.6, 1.4, 3.3]) { r.cone('flat', gold, .16, .3, 7, -3.2, 1.18, z, 0, .07); r.candle(-3.2, 1.46, z, .4, .85); }
  for (let i = 0; i < 5; i++) for (const a of [-1, 1]) { const z = -1.1 + i * 1.15; plate(r, -3.2 + a * .64, 1.16, z, r.pick(['#a8603a', '#e0b050', '#c0453a'])); if (r.rand() < .7) r.cone('flat', gold, .07, .3, 7, -3.2 + a * .38, 1.16, z + .42, 0, .13); }
  r.put(-3.2, 1.2, .35, .3, () => { r.cone('flat', '#c0c8d8', .6, .06, 12, 0, 0, 0, 0, .66); r.add('flat', new THREE.IcosahedronGeometry(.36, 1), '#b8683a', new THREE.Matrix4().makeScale(1.3, .8, 1).setPosition(0, .3, 0)); for (const a of [-1, 1]) r.ball('flat', '#a85a30', .16, .3, .34, a * .3, 1); r.ball('flat', '#d8402c', .12, -.44, .4, 0); });
  for (let i = 0; i < 9; i++) r.ball('flat', r.pick(PALETTE.fruit), .16, -3.2 + r.range(-.3, .3), 1.32 + (i % 3) * .1, 2.35 + r.range(-.28, .28), 1);
  for (const z of [-.5, 1.9]) { r.box('plank', '#7a4c30', .5, .12, 2, -1.85, .55, z); for (const q of [-.8, .8]) r.box('flat', PALETTE.woodDark, .4, .55, .14, -1.85, 0, z + q); r.block(-1.85, z, .5, 2); }

  // ── armour, and the guard who is mostly armour himself ──
  for (const x of [-3.9, 3.9]) r.put(x, .02, z0 + 3.5, 0, () => {
    r.box('stone', '#a0a0b4', 1, .3, 1); r.box('flat', '#8a92a8', .5, .9, .4, 0, .3, 0); r.cone('flat', '#a4acc0', .32, .95, 8, 0, 1.15, 0, 0, .46); for (const a of [-1, 1]) { r.ball('flat', '#b4bccf', .22, a * .52, 1.98, 0, 1); r.box('flat', '#8a92a8', .2, .85, .22, a * .58, 1.1, .06); }
    r.cone('flat', '#a4acc0', .28, .5, 8, 0, 2.15, 0, 0, .24); r.box('flat', '#1c1826', .4, .08, .1, 0, 2.4, .24); r.cone('flat', '#c0303c', .09, .55, 5, 0, 2.62, -.05); bar(r, PALETTE.wood, [.75, .3, .2], [.75, 3.6, .2], .09); r.cone('flat', '#d0d8e8', .16, .5, 4, .75, 3.6, .2);
  });
  r.block(-3.9, z0 + 3.5, 1.1, .9); r.block(3.9, z0 + 3.5, 1.3, .9);
  const guard = r.person(3.5, 5.3, -.7, { robe: '#2f4f8c', hat: 'helm', beard: '#7a4a30' }, 0, k => { k.box('flat', PALETTE.wood, .1, 3.6, .1, 0, -1.9, .8); k.cone('flat', '#d0d8e8', .17, .55, 4, 0, 1.7, .8); });
  r.block(3.5, 5.3, 1.1, .9); r.ticks.push(t => { const doze = Math.max(0, Math.sin(t * .45)); guard.root.rotation.x = .16 * doze * doze; guard.root.rotation.z = Math.sin(t * .45) * .03; });
  r.put(-4, 0, 5.4, .3, () => { r.box('plank', PALETTE.wood, 1.5, .8, .9); r.cone('plank', PALETTE.woodLight, .46, 1.5, 8, 0, .8, 0, 0, .46); }); 
  r.box('flat', gold, .2, .3, .1, -3.87, .55, 5.9); r.block(-4, 5.4, 1.6, 1.1);
  for (const z of [-1, 3.6]) for (const a of [-1, 1]) r.wallTorch(a * 4.45, 3.4, z, -a * Math.PI / 2);

  r.skylight(-1.5, 7.5, z0 + 3, 1.2, 9); r.skylight(1, 4, 1, .5, 7);
  r.day.motes(26, 9, 9, 13, r.rand);
  r.catPlace(-3.2, 4, 1.19, 'sit'); r.catPlace(1.7, -1.7, 0, 'sit');

  r.spot({ name: 'The throne', x: 1.4, z: z0 + 3.7, mark: [0, 5, z0 + 1.4], perch: [0, 1.62, z0 + 1.35], pose: 'sit', line: 'It fits. You always suspected it would. The guards look straight ahead and do not, officially, see a thing.' });
  r.spot({ name: 'The high table', x: -1.2, z: 3.4, mark: [-2.7, 2.6, 3.1], perch: [-2.75, 1.19, 2.9], pose: 'eat', line: 'Cold capon, abandoned at its best by people with speeches to make. You were not invited, but then nobody said so.' });
  r.spot({ name: 'The old hound', x: 1.6, z: 2.6, mark: [2.5, 1.7, 1.5], line: 'He opens one eye. He was there, he says, when your great-grandmother took the pantry. It was the finest thing he ever pretended not to notice.' });
  r.spot({ name: 'The empty armour', x: 2.8, z: z0 + 4.4, mark: [3.9, 4.3, z0 + 3.6], line: 'Nobody is inside. Somebody has, however, left a very small blanket in the left boot, and it is still warm.' });
  r.spot({ name: 'A guard', x: 2.2, z: 5.6, mark: [3.5, 4.1, 5.2], pose: 'sit', line: '“Evening, captain,” he murmurs, without moving his lips. He has never told anyone else that he calls you that.' });

  r.annex(-1, 9, { floor: 'flag', floorTint: '#9c8a88', wall: 'stone', wallTint: '#7a7888', height: 7.5 }, () => {
    // Castle kitchen, with something on the spit.
    r.hearth(-1.6, -6.1); r.hearth(1.9, -6.1); r.table(0, -.6, 5, 2, 0, .95);
    for (let i = 0; i < 8; i++) { if (i % 3) plate(r, -2.1 + i * .6, 1.07, -.6 + (i % 2) * .6 - .2, r.pick(['#c98a48', '#e0b050', '#a8503a'])); else r.basket(-2.1 + i * .6, -.7, 1.07); }
    for (let i = 0; i < 6; i++) pot(r, -3.6 + i * 1.4, 4.4, -6.5, .4, r.pick(['#c0703c', '#b8683a']), '#3a2420');
    r.barrel(-3.6, 3); r.barrel(-3.5, 4.2, 0, .9); r.sack(-2.4, 4.4); r.sack(-1.6, 4.8); r.basket(2.4, 4.6); r.basket(3.4, 4.2); r.crate(3.4, 2.4);
    r.folk(-1, 1.2, Math.PI, { robe: '#8a4a3a', apron: '#efe0c4', hat: 'scarf', hatTint: '#f0e4d0' }); r.folk(1.7, -2.4, 0, { robe: '#5a6a8a', apron: '#efe0c4' }); r.light(0, .5, 3, 1.1, 6);
  });
  r.annex(1, 9, { floor: 'plank', floorTint: '#7a5a4c', wall: 'stone', wallTint: '#74788a', height: 7.5 }, () => {
    // Armoury.
    for (const x of [-2.9, 0, 2.9]) { r.box('plank', PALETTE.wood, 2.4, .2, .5, x, 0, -6.4); r.box('plank', PALETTE.wood, 2.4, .16, .2, x, 2.2, -6.6); for (let i = 0; i < 5; i++) { bar(r, PALETTE.woodLight, [x - .9 + i * .45, .1, -6.2], [x - .9 + i * .45, 3.4, -6.6], .08); r.cone('flat', '#d0d8e8', .15, .5, 4, x - .9 + i * .45, 3.4, -6.6); } }
    for (const x of [-1.6, 1.6]) { r.put(x, 5.2, -6.8, 0, () => { r.cone('flat', x < 0 ? '#2f4f8c' : '#8c1f30', .4, 1.3, 4, 0, -.7, 0, Math.PI / 4, .8); r.box('flat', gold, .34, .34, .7, 0, -.1, 0, 0, 0, Math.PI / 4); }); }
    r.table(-1.8, .4, 3, 1.6); for (let i = 0; i < 4; i++) r.cone('flat', '#a4acc0', .24, .34, 8, -2.8 + i * .7, .87, .4, 0, .14); r.candle(-.6, .87, 0, .4, 1.1); stool(r, -1.8, 1.8); mug(r, -1.4, .87, .8);
    r.put(2.4, 0, 1.4, 0, () => { r.box('flat', PALETTE.woodDark, .2, 2, .2); r.cone('flat', '#c8a868', .5, 1.2, 8, 0, 1, 0, 0, .6); r.ball('flat', '#d8b878', .36, 0, 2.5, 0, 1); r.box('flat', PALETTE.wood, 2, .16, .16, 0, 1.8, 0); });
    r.crate(3.3, 4.6, 0, 1.1); r.crate(2, 5, 0, .9); r.barrel(-3.4, 4.8); r.folk(.3, 3.6, .3, { robe: '#8c1f30', hat: 'helm' }); r.wallTorch(-3.9, 3.4, -7); r.wallTorch(3.9, 3.4, -7); r.light(0, .5, 3, 1, 6);
  });
  return r;
}
