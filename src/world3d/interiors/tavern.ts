import * as THREE from 'three';
import { Kit, PALETTE } from '../kit';
import type { Mood } from '../mood';
import { bar, bed, bottle, doorstep, herbs, mug, plate, pot, sideTimbering, stool, timbering } from './props';
import { ROOM, RoomKit } from './room';

/** Amber and smoke. A galleried inn with its hearth roaring. */
export function tavern(sky: Mood): RoomKit {
  const r = new RoomKit(67, sky);
  const z0 = -ROOM.d / 2;
  r.walls('plaster', '#d8a868', '#c08e58', 12.4);
  r.shell.floor('plank', '#9a6440', ROOM.w, ROOM.d);
  r.doorway('stone', '#8f7a78', '#3f6a4c');
  r.outdoors('cobble', '#6f6076');
  doorstep(r);
  timbering(r, z0 + .1, 0, 12.4, [-4.85, -1.9, 1.5, 4.85]);
  sideTimbering(r, 0, 12.4, [-6.8, -2.4, 2.2, 6.6]);

  // ── the gallery, where guests sleep above the noise ──
  const g = 5.6;
  r.box('plank', '#8a5a3c', ROOM.w, .28, 2, 0, g, z0 + 1);
  r.box('flat', PALETTE.timber, ROOM.w, .36, .24, 0, g - .1, z0 + 2);
  for (const x of [-4.7, -1.6, 1.6, 4.7]) r.box('flat', PALETTE.timber, .26, 1.3, .26, x, g + .2, z0 + 1.95);
  for (let x = -4.4; x < 4.6; x += .36) r.box('flat', '#8a5a3c', .1, .95, .1, x, g + .28, z0 + 1.95);
  r.box('flat', '#a8703f', ROOM.w, .14, .24, 0, g + 1.2, z0 + 1.95);
  for (const [x, tint] of [[-3.4, '#7a3a34'], [3.2, '#3f5f4a']] as const) {
    r.box('flat', PALETTE.timberDark, 1.5, 2.7, .16, x, g + .28, z0 + .12); r.box('plank', tint, 1.2, 2.45, .22, x, g + .28, z0 + .14);
    r.ball('flat', PALETTE.gold, .08, x + .42, g + 1.5, z0 + .3);
  }
  r.opening(-.1, g + 1.15, z0 + .05, 2.1, 2.4, { arch: 0, frame: PALETTE.timber, beam: new THREE.Vector3(.24, -1, .72) });
  r.wallTorch(-1.9, g + 1.3, z0 + .2); r.wallTorch(1.5, g + 1.3, z0 + .2);
  // Quilts airing over the rail.
  for (const [x, c] of [[-3.1, '#a8424a'], [-2.3, '#3f6d9c'], [2.5, '#d99a30']] as const) { r.box('flat', c, .74, 1, .1, x, g + .32, z0 + 2.12); r.box('flat', '#f0e0c0', .74, .12, .12, x, g + .5, z0 + 2.13); r.box('flat', c, .74, .08, .34, x, g + 1.32, z0 + 1.98); }
  for (const x of [-4.2, -.6, .9, 4]) herbs(r, x, g - .4, z0 + 2.05, r.pick(['#7f8f4a', '#a87a4a', '#c8584a']));

  // ── the hearth ──
  r.put(-2.6, 0, z0 + .75, 0, () => {
    for (const a of [-1, 1]) r.box('stone', '#9a8488', .75, 2.5, 1.4, a * 1.5);
    r.box('stone', '#9a8488', 3.75, .8, 1.4, 0, 2.5, 0); r.box('flat', PALETTE.timber, 4, .26, 1.6, 0, 3.2, .05);
    r.box('stone', '#8a767c', 2.6, 2.2, 1.1, 0, 3.4, -.15);
    r.box('flat', '#201418', 2.3, 2.5, .1, 0, 0, -.6); r.box('stone', '#7a686e', 3.6, .14, 1, 0, 0, 1.1);
    for (const [x, t] of [[-.5, .4], [.1, -.3], [.55, .5]]) r.box('plank', '#5a3424', 1.1, .24, .24, x, .1, .1 + Math.abs(x) * .4, 0, t);
    for (let i = 0; i < 7; i++) r.fire(-.75 + i * .25, .25, .15 + (i % 2) * .22, .55 + (i % 3) * .24);
    bar(r, PALETTE.iron, [0, 2.6, .1], [0, 1.75, .1]); pot(r, 0, 1.1, .1, .5, PALETTE.iron, '#d08040');
    for (const [x, c] of [[-1.5, '#c86a4a'], [-1, '#7a94a8'], [1.2, '#c8a04a']] as const) r.cone('flat', c, .16, .4, 7, x, 3.46, .4, 0, .2);
    r.candle(-.4, 3.46, .45, .3, .2); r.candle(.5, 3.46, .45, .42, .2);
    r.add('flat', new THREE.TorusGeometry(.42, .07, 5, 14), PALETTE.gold, Kit.m(0, 4.55, .5)); r.box('flat', '#8a3a30', .6, .6, .08, 0, 4.25, .45, 0, 0, Math.PI / 4);
    r.light(0, .8, 1.5, 2.3, 8.5, '#ff8a34');
  });
  r.block(-2.6, z0 + .9, 3.9, 1.9);
  r.flame(-2.6, 1.2, z0 + 1.9, 2.6, 7.5, '#ff7a28');
  r.add('flat', new THREE.CylinderGeometry(1.5, 1.5, .05, 16), '#8a4a34', Kit.m(-2.6, .02, z0 + 3.6)); r.add('flat', new THREE.CylinderGeometry(1.15, 1.15, .06, 16), '#c89858', Kit.m(-2.6, .025, z0 + 3.6)); r.add('flat', new THREE.CylinderGeometry(.75, .75, .07, 14), '#8a4a34', Kit.m(-2.6, .03, z0 + 3.6));

  // ── the bar ──
  r.put(3.1, 0, z0 + 2.6, 0, () => {
    r.box('plank', '#7a4a30', 3.6, 1.15, .8); r.box('plank', '#b87a48', 3.9, .14, 1.05, 0, 1.15, 0); r.box('flat', PALETTE.gold, 3.6, .07, .07, 0, .3, .5);
    for (let i = 0; i < 4; i++) r.box('flat', '#5a3626', .1, 1.1, .06, -1.6 + i * 1.07, .02, .42);
    mug(r, -1.3, 1.29, .15); mug(r, -.9, 1.29, .3); mug(r, 1.2, 1.29, .1, '#a8a0b0'); plate(r, .55, 1.29, .15, '#e0b050'); r.candle(1.65, 1.29, -.1, .35, .6);
  });
  r.block(3.1, z0 + 2.6, 4, 1.2); r.block(3.1, z0 + .8, 4, 2.8);
  r.put(3.15, 0, z0 + .45, 0, () => {
    for (let i = 0; i < 3; i++) { r.add('plank', new THREE.CylinderGeometry(.52, .52, .9, 12).rotateX(Math.PI / 2), r.shade('#9a6238'), Kit.m(-1.15 + i * 1.12, 1.9, .2)); for (const z of [-.05, .48]) r.add('flat', new THREE.TorusGeometry(.53, .05, 4, 14), PALETTE.iron, Kit.m(-1.15 + i * 1.12, 1.9, z + .1)); r.box('flat', PALETTE.gold, .1, .2, .24, -1.15 + i * 1.12, 1.5, .7); }
    r.box('plank', PALETTE.woodDark, 3.7, .16, 1, 0, 1.2, .1);
    for (const y of [2.75, 3.75]) { r.box('plank', PALETTE.wood, 3.6, .12, .55, 0, y, 0); for (let i = 0; i < 9; i++) if (r.rand() < .7) bottle(r, -1.55 + i * .39, y + .12, 0, r.pick(['#4f7a5a', '#8a3a34', '#c8a04a', '#4a6a8a', '#7a4a7a'])); else mug(r, -1.55 + i * .39, y + .12, .05, '#a8a0b0', false); }
    r.light(0, 1.6, 1.2, 1, 4.5);
  });
  const keeper = r.person(2.5, z0 + 1.75, .1, { robe: '#5f7a4a', apron: '#efe0c4', beard: '#b85a30', hair: '#b85a30' }, 0, k => k.box('flat', '#fff4e0', .34, .06, .3, 0, -.12, .8));
  r.ticks.push(t => { keeper.arm.rotation.y = -.35 + Math.sin(t * 2.6) * .3; keeper.root.rotation.y = .1 + Math.sin(t * .4) * .3; });

  // Between hearth and bar: a dartboard, a dresser, and the founder's portrait.
  r.put(.05, 0, z0 + .4, 0, () => {
    r.box('plank', '#7a4a30', 1.7, 1.3, .7); r.box('plank', '#a06a40', 1.85, .12, .8, 0, 1.3, 0); for (const a of [-1, 1]) { r.box('plank', '#8f5a3a', .72, .95, .06, a * .4, .16, .36); r.ball('flat', PALETTE.gold, .06, a * .12, .7, .42); }
    plate(r, -.5, 1.42, .1, '#e0b050'); r.cone('flat', '#d8d0d4', .3, .06, 9, .4, 1.42, .1, 0, .34); r.ball('flat', '#e8c878', .3, .4, 1.6, .1, 1);
    r.box('flat', PALETTE.gold, 1.15, 1.35, .1, 0, 2.6, -.28); r.box('flat', '#3a4a42', .95, 1.15, .12, 0, 2.7, -.27); r.ball('flat', '#8a5a34', .24, 0, 3.25, -.2, 1); for (const a of [-1, 1]) r.cone('flat', '#8a5a34', .1, .22, 4, a * .15, 3.4, -.16); r.cone('flat', '#a8323a', .34, .4, 7, 0, 2.72, -.2, 0, .16);
  });
  r.block(.05, z0 + .4, 1.8, .9);

  // ── tables ──
  const round = (x: number, z: number, s = 1) => {
    r.cone('plank', '#a06a40', 1 * s, .14, 12, x, .86, z, 0, 1 * s); r.cone('flat', '#5a3626', .4, .14, 8, x, 0, z, 0, .3); r.cone('flat', '#5a3626', .16, .86, 7, x, 0, z, 0, .16);
    r.block(x, z, 1.7 * s, 1.5 * s);
  };
  round(-2.7, 1.1, 1.15); mug(r, -3.2, 1, .8); mug(r, -2.2, 1, 1.3); plate(r, -2.8, 1, 1.5); r.candle(-2.7, 1, .9, .3, 1);
  round(2.9, 2.3, 1.15); mug(r, 3.3, 1, 2); plate(r, 2.6, 1, 2.7, '#8f5a38'); bottle(r, 3.2, 1, 2.6, '#8a3a34'); r.candle(2.8, 1, 2.1, .4, 1);
  for (const [x, z] of [[-1.2, 1.4], [-3, 2.8], [1.35, 2.2], [4.3, 3.1], [2.8, .7]]) { stool(r, x, z); r.block(x, z, .6, .5); }
  for (const x of [1.9, 3.1, 4.3]) stool(r, x, z0 + 3.8, 0, .75);
  r.block(3.1, z0 + 3.8, 3, .5);
  const patron = r.person(-4.1, 1.2, 1.35, { robe: '#a04a3a', hat: 'hood', hatTint: '#5a4a6a', beard: '#d8d0c8' }, 0, k => mug(k, 0, 0, .85));
  r.block(-4.1, 1.2, 1, .9);
  r.ticks.push(t => { const sip = Math.max(0, Math.sin(t * .5)) ** 6; patron.arm.rotation.x = -.9 * sip; patron.root.rotation.x = -.08 * sip; });

  // ── the bard's corner ──
  r.box('plank', '#8a5a3c', 2.6, .3, 2.2, 3.6, 0, 5.4); r.block(3.6, 5.4, 2.5, 2);
  r.rug(3.6, 5.4, 2.1, 1.7, '#5a3a7a', .3);
  stool(r, 3.7, 5, .3, .7);
  const bard = r.person(3.7, 5.25, -.55, { robe: '#3f6d9c', hat: 'cap', hatTint: '#a8323a', hair: '#e0b050' }, .45, k => {});
  const lute = r.part(0, 0, 0, k => {
    k.add('flat', new THREE.SphereGeometry(.4, 9, 6).scale(1, .9, .45), '#c8803c', Kit.m(0, 0, 0)); k.cone('flat', '#3a2018', .12, .05, 9, 0, 0, .17);
    k.box('flat', '#5a3424', .13, 1, .1, .52, -.2, .02, 0, 0, -1.15); k.box('flat', '#3a2018', .2, .3, .12, 1.02, .28, .02, 0, 0, -1.15);
  });
  r.loose.splice(r.loose.indexOf(lute), 1); lute.position.set(-.05, 1.18, .5); bard.root.add(lute);
  bard.arm.rotation.set(.6, -.7, 0);
  r.ticks.push(t => { bard.arm.rotation.x = .6 + Math.sin(t * 7) * .12; bard.root.rotation.z = Math.sin(t * 1.75) * .05; bard.root.rotation.x = Math.abs(Math.sin(t * 1.75)) * .04; });
  r.wallTorch(4.75, 2.6, 4, -Math.PI / 2);
  // Coins in the hat: enough for a pie.
  r.cone('flat', '#6a3a34', .3, .2, 8, 2.05, 0, 6, 0, .36); for (let i = 0; i < 4; i++) r.cone('flat', PALETTE.gold, .08, .03, 6, 2.05 + r.range(-.15, .15), .18, 6 + r.range(-.12, .12), 0, .08);

  // ── by the door: barrels, a coat and supper on the floor ──
  r.barrel(-4.2, 5.2, 0, 1.1); r.barrel(-3.2, 5.6, 0, .95); r.barrel(-4.1, 4, 0, .8); r.block(-3.8, 4.9, 1.9, 2.4);
  mug(r, -4.1, 1.1, 5.2); r.candle(-3.2, .95, 5.6, .4, 1);
  for (const [x, z] of [[-1.5, 3.4], [-1.1, 3.7], [.4, .4]]) { r.box('flat', '#efe4cc', .3, .05, .07, x, .02, z, 0, r.range(0, 3)); r.ball('flat', '#c98a48', .08, x + .3, .07, z + .15); }
  for (const a of [-1, 1]) for (const z of [-3.4, 1, 5]) { r.box('flat', '#c0a070', .04, 3.4, .04, a * 3.6, 7.4, z); r.box('window', new THREE.Color(.05, .8, 0), .44, .5, .44, a * 3.6, 6.9, z); r.cone('flat', PALETTE.iron, .4, .24, 4, a * 3.6, 7.4, z, Math.PI / 4); r.light(a * 3.6, .5, z, .75, 4.5); }

  r.skylight(0, 7, z0 + 3, .7, 6);
  r.day.motes(40, 9, 8, 13, r.rand);
  r.catPlace(-3.5, z0 + 3.3, .05, 'sleep');
  r.catPlace(1.4, 4.5, 0, 'sit');

  r.spot({ name: 'The hearth', x: -1.7, z: z0 + 3.9, mark: [-2.6, 2.6, z0 + 2.2], pose: 'sit', line: 'The best spot in any house, and nobody has ever once been charged for it. Your fur begins to smell of applewood.' });
  r.spot({ name: 'Under the round table', x: -1.5, z: 3.1, mark: [-1.3, .8, 3.5], pose: 'eat', line: 'Half a herring and most of a crust. The travellers call it dropping their supper. The guild calls it tribute.' });
  r.spot({ name: 'The bard', x: 1.9, z: 5.1, mark: [3.6, 4.2, 5], pose: 'sit', line: 'He is trying to find a rhyme for “wildcat”. He has been at it since the spring, and glances at you as if you might help.' });
  r.spot({ name: 'The bar', x: 1, z: z0 + 3.3, mark: [2.2, 2.6, z0 + 2.7], perch: [1.7, 1.29, z0 + 2.7], pose: 'sit', line: '“Two carts late from the coast, and the miller’s in a mood,” says the landlord, to nobody, while polishing the same mug in front of you.' });
  r.spot({ name: 'A trophy', x: -1, z: 5.4, mark: [-3.3, 2.4, 5.4], pose: 'scratch', line: 'Someone has carved a tally of rats into this barrel, with a small drawing of a tail beside each. The latest ones look rather like yours.' });

  r.annex(-1, 9, { floor: 'flag', floorTint: '#a08078', wall: 'plaster', wallTint: '#c89a60', height: 7.5 }, () => {
    // Kitchen.
    r.hearth(-1.4, -6.2); r.shelf(2.4, -6.6, 3, 0, 0, 4);
    r.table(0, -1, 4.2, 1.8, 0, .95); for (let i = 0; i < 6; i++) plate(r, -1.6 + i * .62, 1.07, -1 + (i % 2) * .5, r.pick(['#c98a48', '#e0b050', '#a8503a', '#7a9a48'])); r.candle(1.8, 1.07, -1.4, .4, 1);
    for (let i = 0; i < 5; i++) { pot(r, -3 + i * .9, 4.2 - (i % 2) * .3, -6.4, .34, r.pick(['#b8683a', '#8a8494']), '#3a2420'); bar(r, PALETTE.iron, [-3 + i * .9, 5.6, -6.4], [-3 + i * .9, 4.5 - (i % 2) * .3, -6.4], .04); }
    r.sack(-3.4, 3); r.sack(-2.6, 3.6); r.sack(-3.5, 4.4, 0, 1.1); r.basket(1, 4.4, 0, '#d9482f'); r.basket(2, 4.9, 0, '#7aa040'); r.basket(3.1, 4.4, 0, '#e8a030'); r.barrel(3.4, 2.4); r.crate(-3.4, -3.4);
    r.folk(-.4, .8, Math.PI, { robe: '#8a4a5a', apron: '#efe0c4', hat: 'scarf', hatTint: '#f0e4d0' }); r.light(0, .5, 3, 1, 6);
    r.wallTorch(3.9, 3, -7);
  });
  r.annex(1, 9, { floor: 'plank', floorTint: '#8f5f44', wall: 'plaster', wallTint: '#b8806a', height: 7.5 }, () => {
    // The good guest room, and the traveller who cannot sleep for the music.
    bed(r, -1.8, -4.6, '#3f6d9c'); bed(r, 1.8, -4.6, '#a8424a'); r.table(0, -6, .9, .8); r.candle(0, .87, -6, .4, 1.1);
    r.opening(0, 3, -7, 1.7, 2.2, { arch: 0, frame: PALETTE.timber });
    r.rug(0, .6, 5, 3, '#4f6a4a'); r.table(-2.4, 3.8, 2, 1.2); plate(r, -2.8, .87, 3.8); mug(r, -2.1, .87, 3.9); r.candle(-1.7, .87, 3.6, .3, 1); stool(r, -2.4, 5);
    r.box('plank', PALETTE.wood, 1.8, .9, 1, 2.6, 0, 4.6); r.cone('plank', PALETTE.woodLight, .5, 1.8, 8, 2.6, .9, 4.6, Math.PI / 2, .5);
    r.folk(.6, 1, -.5, { robe: '#e8dcc4', hat: 'cap', hatTint: '#c0453a' }); r.wallTorch(-3.6, 3, -7); r.wallTorch(3.6, 3, -7);
  });
  return r;
}
