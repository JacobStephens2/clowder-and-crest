import * as THREE from 'three';
import { Kit, PALETTE, type Tint } from '../kit';
import type { Mood } from '../mood';
import { bar, book, doorstep, mug, stool, timbering, wheel } from './props';
import { ROOM, RoomKit } from './room';

const PINE = '#d8a468';

/** Teal walls, blond wood and curls of shaving. Furniture for the guild is made here. */
export function carpenter(sky: Mood): RoomKit {
  const r = new RoomKit(19, sky);
  const z0 = -ROOM.d / 2;
  r.walls('plaster', '#5f9a94', '#4f8a88', 12.4);
  r.shell.floor('plank', '#c08a5c', ROOM.w, ROOM.d);
  r.doorway('plaster', '#5f9a94', '#c86a3c');
  r.outdoors('cobble', '#74687c');
  doorstep(r);
  const post = '#7a4c34';
  timbering(r, z0 + .1, 0, 12.4, [-4.85, 4.85], post);
  for (const a of [-1, 1]) for (const z of [-6.8, -2.2, 2.4, 6.7]) r.box('flat', post, .22, 12.4, .28, a * 4.92, 0, z);

  // ── a wide window over the bench ──
  r.opening(0, 6.7, z0, 4.6, 3.3, { arch: .16, frame: post, beam: new THREE.Vector3(.22, -1, .78) });
  for (const x of [-.8, .8]) r.box('flat', post, .14, 3, .16, x, 6.7, z0 + .14);
  r.box('plank', '#a8703f', 5.2, .16, .8, 0, 6.45, z0 + .4);
  for (const [x, c] of [[-1.9, '#c86a4a'], [-1.1, '#e8e0d0'], [1.4, '#4a7a9a'], [2, '#c86a4a']] as const) { r.cone('flat', c, .16, .32, 8, x, 6.6, z0 + .5, 0, .24); for (let i = 0; i < 4; i++) r.ball('flat', r.shade('#5f9a50'), .16, x + r.range(-.16, .16), 7.02 + r.range(0, .2), z0 + .5 + r.range(-.1, .1)); }

  // ── the wall of tools, each with its painted outline ──
  r.box('plank', '#9a6a44', 9, 2.5, .14, 0, 3.6, z0 + .12);
  for (const y of [3.55, 6.05]) r.box('flat', post, 9.1, .14, .22, 0, y, z0 + .16);
  const steel = '#c8d0dc';
  const tz = z0 + .26;
  const saw = (x: number, y: number, s: number) => r.put(x, y, tz, 0, () => { r.box('flat', steel, 1.3, .3, .05, .2, 0, 0, 0, 0, -.08); r.box('flat', '#a84a34', .36, .5, .1, -.6, -.06, 0); r.box('flat', '#9a6a44', .14, .2, .12, -.6, .08, 0); }, s);
  const hammer = (x: number, y: number) => { r.box('flat', '#e0b070', .1, 1.1, .08, x, y, tz); r.box('flat', '#5a6070', .5, .24, .18, x, y + 1, tz); };
  const chisel = (x: number, y: number, c: Tint) => { r.box('flat', steel, .1, .6, .05, x, y, tz); r.cone('flat', c, .08, .4, 7, x, y + .6, tz, 0, .1); };
  saw(-3.6, 5.3, 1.05); saw(-3.6, 4.6, .85); saw(-3.6, 4, .7); hammer(-2.3, 4.2); hammer(-1.7, 4.3);
  ['#a84a34', '#3f6d9c', '#d99a30', '#5a8a50', '#a84a34'].forEach((c, i) => chisel(-1 + i * .34, 4.4, c));
  r.put(1.5, 4.9, tz, 0, () => { r.add('flat', new THREE.TorusGeometry(.5, .06, 4, 14, 4.6), '#5a6070', Kit.m(0, 0, 0, 0, 0, .8)); }); r.box('flat', PINE, .12, 1.7, .06, 2.35, 4, tz); r.box('flat', PINE, .8, .12, .06, 2.68, 4, tz); hammer(3.3, 4.2);
  wheel(r, 4, 5, tz, .5, 0, 6, '#b8844c');

  // ── the workbench ──
  const bench = { x: -.2, z: z0 + 1.7 };
  r.box('plank', PINE, 5.6, .24, 1.5, bench.x, 1.1, bench.z); r.box('plank', '#b07c48', 5.2, .3, 1.2, bench.x, .8, bench.z); r.box('plank', '#8a5a38', 4.8, .12, 1.1, bench.x, .3, bench.z);
  for (const x of [-2.4, 0, 2.4]) for (const a of [-1, 1]) r.box('plank', '#8a5a38', .3, 1.1, .3, bench.x + x, 0, bench.z + a * .5);
  r.block(bench.x, bench.z, 5.7, 1.6); r.block(0, z0 + .5, 9.8, 1);
  r.box('flat', '#5a6070', .5, .5, .3, bench.x - 2.4, .95, bench.z + .85); r.box('flat', '#e0b070', .9, .08, .08, bench.x - 2.4, 1.15, bench.z + 1.08);
  // On it: a half-made cat bed's side, a plane, plans, glue and curls.
  r.box('plank', '#f0c890', 1.9, .14, .5, bench.x - .9, 1.34, bench.z - .1, 0, .08); r.put(bench.x - 1.35, 1.48, bench.z - .1, .08, () => { r.box('plank', '#a84a34', .65, .22, .26); r.box('flat', steel, .1, .26, .2, .05, .16, 0, 0, 0, .4); r.box('flat', '#6a3a28', .12, .24, .14, -.24, .2, 0); });
  r.box('flat', '#f4ecd4', 1.1, .03, .8, bench.x + 1.2, 1.34, bench.z + .1, 0, -.15); r.box('flat', '#4a6a9a', .5, .035, .04, bench.x + 1.1, 1.345, bench.z, 0, -.15); r.box('flat', '#4a6a9a', .04, .035, .4, bench.x + 1.4, 1.345, bench.z + .15, 0, -.15); r.box('flat', '#4a6a9a', .4, .035, .04, bench.x + 1.1, 1.345, bench.z + .3, 0, -.15);
  r.candle(bench.x + 2.3, 1.34, bench.z - .3, .5, 1.1); mug(r, bench.x + 2.2, 1.34, bench.z + .3, '#d8c8b0', false); r.cone('flat', '#5a4a44', .2, .3, 8, bench.x + .4, 1.34, bench.z - .4, 0, .2); r.box('flat', PINE, .06, .5, .06, bench.x + .45, 1.5, bench.z - .4, 0, 0, -.3);
  const curl = (x: number, y: number, z: number) => r.add('flat', new THREE.TorusGeometry(r.range(.08, .16), .035, 3, 7, r.range(3.5, 5.6)), r.shade('#f4d8a0'), Kit.m(x, y + .1, z, r.range(0, 3), r.range(0, 3)));
  for (let i = 0; i < 16; i++) curl(bench.x + r.range(-2, 1), 1.32, bench.z + r.range(-.4, .6));
  for (let i = 0; i < 46; i++) curl(r.range(-3.2, 2.4), 0, r.range(-3.7, .6));
  r.add('flat', new THREE.SphereGeometry(1, 9, 5, 0, 7, 0, 1.5).scale(1.05, .34, .7), '#ecc890', Kit.m(-1.9, -.02, -1.2)); for (let i = 0; i < 24; i++) curl(-1.9 + r.range(-.8, .8), .18, -1.2 + r.range(-.45, .5));

  // ── finished pieces on the right: everything sized for somebody with a tail ──
  r.rug(3.3, 2.3, 3, 5.4, '#c86a3c');
  r.put(3.4, 0, 4.2, 0, () => { // a basket bed with a canopy
    r.cone('plank', '#c8925a', .95, .42, 14, 0, 0, 0, 0, 1.12); r.cone('flat', '#4a7a9a', .92, .12, 14, 0, .32, 0, 0, .92); r.cone('flat', '#f4ead8', .5, .1, 10, 0, .42, 0, 0, .4);
    for (const a of [-1, 1]) r.box('flat', '#8a5a38', .1, 2.4, .1, a * 1, 0, -.6); r.box('flat', '#8a5a38', 2.2, .1, .1, 0, 2.4, -.6); r.box('flat', '#c0503f', 2, .05, 1, 0, 2.3, -.2, .5); for (let i = 0; i < 5; i++) r.cone('flat', '#f4ead8', .2, .2, 3, -.8 + i * .4, 1.84, .24, Math.PI, .2);
  });
  r.block(3.4, 4.1, 2.3, 1.5);
  r.put(4.05, 0, 1.7, 0, () => { // scratching tower
    r.box('plank', '#b8844c', 1.5, .18, 1.3); r.cone('flat', '#e0c898', .22, 1.9, 9, 0, .18, 0, 0, .22); for (let i = 0; i < 9; i++) r.add('flat', new THREE.TorusGeometry(.23, .035, 4, 10).rotateX(Math.PI / 2), '#c0a470', Kit.m(0, .34 + i * .2, 0)); r.box('plank', '#b8844c', 1.35, .16, 1.15, 0, 2.06, 0); r.box('flat', '#5a8a50', 1.2, .08, 1, 0, 2.2, 0); r.box('flat', '#c0a470', .03, .7, .03, .5, 1.4, .56); r.ball('flat', '#d8483c', .14, .5, 1.34, .56, 1);
  });
  r.block(4.05, 1.7, 1.5, 1.2);
  r.put(3.7, 0, -.5, -.25, () => { // a small, serious chair
    r.box('plank', '#c0503f', 1, .12, .9, 0, .7, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) r.box('flat', '#a84434', .13, .7, .13, a * .42, 0, b * .36); for (const a of [-1, 1]) r.box('flat', '#a84434', .13, 1.3, .13, a * .42, .8, -.38); for (const y of [1.2, 1.7]) r.box('flat', '#c0503f', .9, .22, .08, 0, y, -.38); r.cone('flat', '#e8c060', .1, .18, 4, -.42, 2.1, -.38); r.cone('flat', '#e8c060', .1, .18, 4, .42, 2.1, -.38);
  });
  r.block(3.7, -.5, 1.2, 1);

  // ── left side: timber rack, sawhorse, paint ──
  r.put(-4.4, 0, 1.6, 0, () => { for (const z of [-1.8, 0, 1.8]) { r.box('plank', post, .2, 4.8, .2, -.35, 0, z); for (const y of [.5, 1.9, 3.3]) r.box('plank', post, 1, .16, .16, .1, y, z); } for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) r.box('plank', r.shade(r.pick([PINE, '#c08850', '#e8c088', '#a8704a']), .06), .22, .18 + (i % 2) * .08, r.range(3.8, 4.7), -.2 + i * .2, .66 + row * 1.4, r.range(-.2, .2)); });
  r.block(-4.4, 1.6, 1.4, 4.3);
  const trestle = { x: -1.9, z: 2.6 };
  r.put(trestle.x, 0, trestle.z, 0, () => { for (const a of [-1, 1]) { bar(r, '#a8703f', [a * .7 - .3, 0, -.45], [a * .7, 1.05, 0], .13); bar(r, '#a8703f', [a * .7 + .3, 0, .45], [a * .7, 1.05, 0], .13); bar(r, '#a8703f', [a * .7 - .3, 0, .45], [a * .7, 1.05, 0], .13); } r.box('plank', '#e8c088', 2.7, .2, .4, 0, 1.05, 0); });
  r.block(trestle.x, trestle.z, 2.6, .8);
  r.add('flat', new THREE.SphereGeometry(1, 8, 4, 0, 7, 0, 1.5).scale(.5, .22, .4), '#f0d090', Kit.m(trestle.x + .8, 0, trestle.z + .3));
  const maker = r.person(trestle.x + .5, trestle.z - .85, .25, { robe: '#b8503c', apron: '#8a6248', hat: 'scarf', hatTint: '#f0d070', hair: '#5a3020' }, 0, k => { k.box('flat', '#8a5a38', .12, .34, .3, 0, -.12, .9); k.box('flat', '#d8e0ec', .05, .34, 1.3, 0, -.3, 1.6); });
  r.block(trestle.x + .5, trestle.z - .85, 1, .8);
  r.ticks.push(t => { const s = Math.sin(t * 3.4); maker.arm.position.z = .08 + s * .2; maker.arm.rotation.x = .3; maker.root.rotation.x = .1 + s * .04; });
  for (const [x, z, c] of [[-4.3, 5.2, '#3f8a8a'], [-3.6, 5.5, '#d8483c'], [-4.2, 6, '#e8b040']] as const) { r.cone('flat', '#a8a0a8', .3, .5, 10, x, 0, z, 0, .32); r.cone('flat', c, .29, .04, 10, x, .49, z, 0, .29); r.box('flat', c, .1, .2, .04, x + .12, .3, z + .32); } r.box('flat', '#8a5a38', .07, .8, .07, -3.55, .4, 5.5, 0, 0, -.5);
  r.block(-4, 5.6, 1.5, 1.2);
  // Chairs hung from the walls to dry, and one cartwheel waiting for its cart.
  for (const a of [-1, 1]) { const x = a * 3.95; r.put(x, 8.6, 2.4, 0, () => { bar(r, '#c0a070', [0, 1, 0], [0, 4, 0], .04); r.box('plank', a < 0 ? '#e8c060' : '#4a7a9a', .8, .1, .7); for (const p of [-1, 1]) for (const q of [-1, 1]) r.box('flat', '#8a5a38', .1, .7, .1, p * .32, -.7, q * .28); for (const p of [-1, 1]) r.box('flat', '#8a5a38', .1, 1, .1, p * .32, .1, -.3); r.box('flat', a < 0 ? '#e8c060' : '#4a7a9a', .7, .2, .06, 0, .8, -.3); }); }
  r.put(4.3, 1, -3.3, -Math.PI / 2 + .1, () => wheel(r, 0, 0, 0, .95)); r.block(4.4, -3.3, .7, 1.8);
  r.box('plank', '#9a6a44', 1.5, .9, 1, 3.9, 0, 6); book(r, 3.7, .9, 6, '#3f6d9c', .2); r.candle(4.4, .9, 5.9, .3, .9); r.block(3.9, 6, 1.6, 1.1);
  stool(r, .9, -2.5); r.block(.9, -2.5, .6, .5);
  const lamp = (x: number, y: number, z: number) => { r.box('flat', post, 1, .12, .12, x + Math.sign(x) * .5, y + .8, z); r.box('window', new THREE.Color(.05, .9, 0), .42, .48, .42, x, y, z); r.cone('flat', PALETTE.iron, .4, .24, 4, x, y + .48, z, Math.PI / 4); r.light(x * .9, .6, z, 1.1, 5.2, '#ffc074'); };
  lamp(-3.9, 5, -1.6); lamp(3.9, 5, -1.6); lamp(3.9, 5, 3.2); lamp(-3.9, 5.4, 4.4);
  r.put(0, 1.3, z0 + 2.4, 0, () => { r.light(-1.8, .2, 0, 1.2, 5, '#ffc074'); r.light(1.8, .2, 0, 1.2, 5, '#ffc074'); }); r.flame(2, 2.6, z0 + 2.5, 1.2, 4.5);

  r.skylight(0, 7, z0 + 3, 1.8, 10); r.skylight(-1, 4, 1.5, 1.2, 9); r.skylight(2, 4, 3, .8, 8);
  r.day.motes(60, 9, 8, 13, r.rand);
  r.catPlace(4.05, 1.85, 2.3, 'sleep'); r.catPlace(-1.2, 4.9, 0, 'sit');

  r.spot({ name: 'The workbench', x: .6, z: z0 + 3.4, mark: [.3, 2.9, z0 + 2.2], pose: 'sit', act: 'shop', line: '“For the guild, is it?” The plans are spread out already: beds, shelves, a throne if you like. “Point a paw at what you fancy.”' });
  r.spot({ name: 'A basket bed', x: 2, z: 4.9, mark: [3.4, 3.3, 4.3], perch: [3.4, .55, 4.2], pose: 'sleep', line: 'Someone has to test them. You consider this one sound, and will need the rest of the afternoon to be certain.' });
  r.spot({ name: 'The scratching tower', x: 2.8, z: 1.9, mark: [3.6, 1.9, 2.3], pose: 'scratch', line: 'Rope wound by hand, forty turns, not a gap in it. It is almost a shame. It is not enough of a shame to stop you.' });
  r.spot({ name: 'The shavings', x: -1, z: -.3, mark: [-1.9, 1.3, -1.2], perch: [-1.8, .22, -1.05], pose: 'sleep', line: 'Pine, larch and a little cherry. They crackle when you turn round. You turn round rather more often than is needed.' });
  r.spot({ name: 'Marta, the carpenter', x: -.2, z: 1.5, mark: [-1.4, 3.9, 1.7], line: '“My gran built the first shelf in that hall of yours,” she says over the saw. “Measured it by the cat. We’ve never found a better ruler.”' });

  r.annex(-1, 9, { floor: 'cobble', floorTint: '#8a7a78', wall: 'plank', wallTint: '#8a6248', height: 5 }, () => {
    // Timber yard.
    const log = (x: number, y: number, z: number) => { r.add('flat', new THREE.CylinderGeometry(.42, .42, 4.4, 9).rotateZ(Math.PI / 2), r.shade('#7a5240'), Kit.m(x, y, z)); r.add('flat', new THREE.CylinderGeometry(.36, .36, 4.46, 9).rotateZ(Math.PI / 2), '#e8c088', Kit.m(x, y, z)); };
    for (let i = 0; i < 4; i++) log(-1.4, .42, -5.4 + i * .86); for (let i = 0; i < 3; i++) log(-1.4, 1.16, -5 + i * .86); for (let i = 0; i < 2; i++) log(-1.4, 1.9, -4.55 + i * .86);
    for (let i = 0; i < 9; i++) r.box('plank', r.shade(PINE, .06), .5, .14, 4, 2 + (i % 3) * .55, .1 + Math.floor(i / 3) * .3, -4.2, 0, r.range(-.04, .04));
    r.put(-.6, 0, 1.8, .2, () => { for (const a of [-1, 1]) for (const b of [-1, 1]) bar(r, '#a8703f', [a * 1.2 - b * .3, 0, b * .6], [a * 1.2, 1.4, 0], .16); log(0, 1.7, 0); });
    r.folk(-.3, .5, .2, { robe: '#5a7a5a', hat: 'cap', hatTint: '#a84a34', beard: '#8a4a30' }, 0, k => k.box('flat', '#d8e0ec', .05, .36, 1.7, 0, -.2, 1.5)); r.folk(-.9, 3.2, Math.PI + .2, { robe: '#4a5a8a', hat: 'hood' });
    r.barrel(3.6, 1.5); r.crate(3.4, 3, 0, 1); r.put(3.2, 1, 5, -.4, () => wheel(r, 0, 0, 0, .95)); r.tree(-3.4, 4.8, 0, .8); r.lampPost(-3.8, 1.2, 0, 2); r.lampPost(3.6, -1, 0, 2); r.light(0, .5, 3, .8, 6);
  });
  r.annex(1, 9, { floor: 'plank', floorTint: '#b0825c', wall: 'plaster', wallTint: '#c8905c', height: 7.5 }, () => {
    // Showroom, for customers who are not cats and must make do.
    r.shelf(-2.9, -6.6, 2.6, 0, 0, 5); r.shelf(2.9, -6.6, 2.6, 0, 0, 5); r.box('plank', '#a8504a', 2, 3.6, .9, 0, 0, -6.4); for (const a of [-1, 1]) { r.box('plank', '#c86a5a', .85, 3, .1, a * .46, .3, -5.92); r.ball('flat', PALETTE.gold, .09, a * .1, 1.8, -5.84); }
    r.table(-1.6, -1.6, 3, 1.7, 0, .95); r.candle(-1.6, 1.07, -1.6, .5, 1.2); for (const a of [-1, 1]) { stool(r, -1.6 + a * .8, .1); stool(r, -1.6 + a * .8, -3); }
    r.rug(.4, 3.2, 6, 3.6, '#3f6a5c'); r.put(2.6, 0, 2.8, -.4, () => { r.box('plank', '#7a4c34', 1.6, .8, 1.3); r.box('flat', '#4a7a9a', 1.3, .2, 1.2, 0, .8, .05); r.box('plank', '#7a4c34', 1.6, 2, .24, 0, 0, -.6); for (const a of [-1, 1]) r.box('plank', '#7a4c34', .22, 1.3, 1.3, a * .8); });
    r.put(-2.6, 0, 3.6, .3, () => { r.box('plank', PINE, 1.5, .16, .9, 0, .5, 0); for (const a of [-1, 1]) { r.box('plank', PINE, 1.5, .5, .1, 0, .6, a * .45); r.box('plank', PINE, .1, .8, .9, a * .75, .5, 0); r.add('flat', new THREE.TorusGeometry(.6, .07, 4, 9, 1.8).rotateZ(-2.47), '#8a5a38', Kit.m(a * .6, .75, 0, 0, Math.PI / 2)); } r.box('flat', '#f4e0d0', 1.3, .2, .7, 0, .7, 0); });
    r.folk(.6, 1.2, -.3, { robe: '#5a4a8a', hat: 'cap', hatTint: '#d99a30' }); r.folk(1.3, -3.4, 2.7, { robe: '#a84a5a', hat: 'scarf', hatTint: '#f0e0d0' }); r.wallTorch(-1.4, 3, -7); r.wallTorch(1.4, 3, -7); r.light(0, .5, 3, 1.1, 7);
  });
  return r;
}
