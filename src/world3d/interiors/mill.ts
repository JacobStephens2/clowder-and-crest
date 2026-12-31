import * as THREE from 'three';
import { Kit, PALETTE } from '../kit';
import type { Mood } from '../mood';
import { bar, doorstep, ladder, pot, sideTimbering, stool } from './props';
import { ROOM, RoomKit } from './room';

/** Pale gold and flour: great wooden wheels turning in slanted light. */
export function mill(sky: Mood): RoomKit {
  const r = new RoomKit(97, sky);
  const z0 = -ROOM.d / 2;
  r.walls('stone', '#c4ae90', '#b09a80', 12.4);
  r.shell.floor('plank', '#c09a68', ROOM.w, ROOM.d);
  r.doorway('stone', '#a8987f', '#b88a3c');
  r.outdoors('grass', r.season === 'autumn' ? '#8f8a4a' : '#6a8f4a');
  doorstep(r);
  const oak = '#7a5238';
  sideTimbering(r, 0, 12.4, [-6.8, -1.4, 3, 6.7], oak);

  r.opening(-3.2, 7.9, z0, 1.9, 2.9, { arch: .4, frame: '#d8c4a4', outlook: 'fields', beam: new THREE.Vector3(.42, -1, .82) });
  r.opening(3.2, 7.9, z0, 1.9, 2.9, { arch: .4, frame: '#d8c4a4', outlook: 'fields', beam: new THREE.Vector3(-.1, -1, .7) });
  r.opening(-5, 5.4, 1, 1.7, 2.6, { turn: Math.PI / 2, arch: .4, frame: '#d8c4a4', outlook: 'fields', beam: new THREE.Vector3(.9, -1, .2) });

  // ── the stone floor: a stage of heavy timber with the two millstones on it ──
  const f = 3.1;
  r.box('plank', '#a87c50', 9.6, .34, 3.7, 0, f, z0 + 1.85); r.box('flat', oak, 9.6, .5, .3, 0, f - .2, z0 + 3.62);
  for (const x of [-4.4, -1.5, 1.7, 4.4]) { r.box('plank', oak, .42, f, .42, x, 0, z0 + 3.5); bar(r, oak, [x, f - 1, z0 + 3.5], [x + (x > 0 ? -.8 : .8), f, z0 + 3.5], .24, 'plank'); r.block(x, z0 + 3.5, .4, .4); }
  for (let x = -4.5; x < 4.6; x += 1.5) if (Math.abs(x - 3) > .8) r.box('flat', '#8f6440', .12, .85, .12, x, f + .34, z0 + 3.55);
  r.box('flat', '#a87c50', 6.6, .12, .14, -1.2, f + 1.15, z0 + 3.55);
  const pair = (x: number) => {
    r.cone('stone', '#a89c94', 1.18, .5, 18, x, f + .34, z0 + 1.75, 0, 1.18); r.add('flat', new THREE.CylinderGeometry(1.3, 1.3, .3, 18, 1, true), oak, Kit.m(x, f + .5, z0 + 1.75));
    const top = r.part(x, f + .86, z0 + 1.75, k => { k.cone('stone', '#d8ccc0', 1.08, .4, 18, 0, 0, 0, 0, 1.08); k.cone('flat', '#4a3a34', .22, .03, 9, 0, .4, 0, 0, .22); for (let i = 0; i < 6; i++) k.box('flat', '#8a7e78', .9, .03, .07, Math.cos(i * 1.047) * .62, .4, Math.sin(i * 1.047) * .62, 0, -i * 1.047 + .5); k.add('flat', new THREE.TorusGeometry(1.08, .04, 4, 18).rotateX(Math.PI / 2), PALETTE.iron, Kit.m(0, .2, 0)); });
    r.ticks.push(t => { top.rotation.y = t * 1.5 + x; });
    // Hopper on legs, always one sack ahead of itself.
    for (const a of [-1, 1]) for (const b of [-1, 1]) bar(r, oak, [x + a * .95, f + .4, z0 + 1.75 + b * .7], [x + a * .62, f + 2.5, z0 + 1.75 + b * .5], .12);
    r.add('plank', new THREE.CylinderGeometry(.98, .3, .95, 4).rotateY(Math.PI / 4), '#b88a58', Kit.m(x, f + 2.45, z0 + 1.75)); r.cone('flat', '#ecc868', .74, .34, 7, x, f + 2.86, z0 + 1.75);
    r.box('flat', '#f4e6c0', .1, .85, .1, x, f + 1.2, z0 + 1.75);
  };
  pair(-1.75); pair(1.5);
  // The great spur wheel, up in the light where it can be admired.
  const gear = (R: number, teeth: number, tint: string) => (k: Kit) => {
    k.add('flat', new THREE.TorusGeometry(R, .15, 5, 26), tint); k.add('flat', new THREE.TorusGeometry(R * .8, .06, 4, 22), oak); k.cone('flat', PALETTE.iron, .24, .3, 8, 0, -.15, 0, 0, .24);
    for (let i = 0; i < 4; i++) k.add('plank', new THREE.BoxGeometry(R * 2, .2, .14), '#a87848', Kit.m(0, 0, 0, 0, 0, i * Math.PI / 4));
    for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2; k.add('flat', new THREE.BoxGeometry(.13, .26, .26), '#e0b878', Kit.m(Math.sin(a) * (R + .2), Math.cos(a) * (R + .2), 0, 0, 0, -a)); }
  };
  const big = r.part(0, 9.1, z0 + .6, gear(1.55, 26, '#b88450'));
  const small = r.part(-1.45, 7.05, z0 + .85, gear(.72, 13, '#9a6a40'));
  const other = r.part(1.95, 7.35, z0 + .85, gear(.72, 13, '#9a6a40'));
  r.ticks.push(t => { big.rotation.z = t * .5; small.rotation.z = -t * 1; other.rotation.z = -t * 1; });
  r.box('plank', oak, ROOM.w, .4, .4, 0, 10.95, z0 + .3); r.box('plank', oak, .4, 5, .3, 0, 6.2, z0 + .2);
  for (const x of [-1.75, 1.5]) r.box('flat', oak, .18, 1.4, .18, x, f + 2.6, z0 + .9);

  // ── below the stones: chutes, sacks and the warm end of the job ──
  for (const x of [-1.75, 1.5]) { r.put(x, 0, z0 + 2.7, 0, () => { bar(r, '#b88a58', [0, 3, -.5], [0, 1.45, .5], .5, 'plank'); bar(r, '#fff4d8', [0, 2.9, -.38], [0, 1.4, .7], .3); r.cone('flat', '#e8dcc0', .4, .85, 9, 0, 0, .7, 0, .5); r.cone('flat', '#fffaf0', .47, .34, 9, 0, .82, .7, 0, .08); }); r.block(x, z0 + 2.9, 1.2, 1.7); }
  r.block(0, z0 + .7, 9.6, 1.4);
  for (const [x, z, y] of [[-3.8, z0 + 1.6, 0], [-3, z0 + 1.4, 0], [-3.4, z0 + 1.5, .75], [3.3, z0 + 1.5, 0], [4.1, z0 + 1.7, 0], [3.7, z0 + 1.5, .75], [0, z0 + 1.4, 0]]) r.sack(x, z, y, 1.15, '#e8dcc4');
  r.block(-3.4, z0 + 1.6, 1.8, 1.4); r.block(3.7, z0 + 1.6, 1.8, 1.4);
  ladder(r, 3.1, z0 + 4.35, 4.3, .24, 0, 0, .9); r.block(3.1, z0 + 4.5, 1, .7);

  // ── the hoist, forever bringing down one more sack ──
  r.box('plank', oak, 1.5, .28, .28, -4.2, 9.4, .6);
  const load = r.part(-3.65, 0, .6, k => { k.sack(0, 0, 0, 1.2, '#e8dcc4'); k.box('flat', '#c0a070', .06, 14, .06, 0, .95, 0); });
  r.ticks.push(t => { load.position.y = 2.6 + Math.sin(t * .45) * 2; load.rotation.y = Math.sin(t * .8) * .5; });
  r.box('plank', '#a87c50', 1.6, .12, 1.6, -3.65, 0, .6); r.block(-3.65, .6, 1.6, 1.4);

  // ── grain bin, scales, flour everywhere ──
  r.put(3.7, 0, .4, 0, () => { for (const a of [-1, 1]) { r.box('plank', '#a87c50', 2.1, 1, .16, 0, 0, a * 1.1); r.box('plank', '#a87c50', .16, 1, 2.1, a * 1, 0, 0); } r.add('flat', new THREE.SphereGeometry(1.15, 10, 6, 0, 7, 0, 1.5).scale(.84, .55, .9), '#ecc460', Kit.m(0, .62, 0)); bar(r, PALETTE.wood, [.3, 1, .2], [.7, 2.3, -.3], .09); r.box('flat', '#8a94a4', .5, .1, .5, .28, .98, .24, .3); });
  r.block(3.7, .4, 2.2, 2.4);
  const table = { x: -3.55, z: 3.7 };
  r.table(table.x, table.z, 2, 1.3, 0, .9); r.block(table.x, table.z, 2.1, 1.3);
  r.put(table.x, 1.02, table.z, 0, () => { r.box('flat', PALETTE.gold, .1, 1.1, .1); r.box('flat', PALETTE.gold, 1.2, .07, .07, 0, 1.05, 0, 0, 0, .1); for (const a of [-1, 1]) { r.box('flat', '#c0a070', .03, .5, .03, a * .55, .5 + a * .05, 0); r.cone('flat', PALETTE.gold, .1, .1, 9, a * .55, .42 + a * .05, 0, 0, .28); r.cone('flat', a < 0 ? '#fffaf0' : '#8a94a4', .2, .2, 8, a * .55, .5 + a * .05, 0); } r.candle(-.82, 0, .38, .3, .9); });
  for (const [x, z, s] of [[-1.75, z0 + 4.2, 1.1], [1.5, z0 + 4.2, 1], [.2, 1.4, .8], [-1.2, 3.4, .5]]) r.add('flat', new THREE.CylinderGeometry(s, s, .02, 11).scale(1, 1, .6), '#efe0c0', Kit.m(x, .012, z));
  // Loaves, for the miller's lunch and everyone's.
  r.put(3.6, 0, 3.6, -.2, () => { r.box('plank', PALETTE.wood, 1.9, .8, 1); r.box('flat', '#f4ead4', 1.7, .04, .9, 0, .8, 0); for (let i = 0; i < 5; i++) r.add('flat', new THREE.IcosahedronGeometry(.24, 1), r.shade('#c8843c'), new THREE.Matrix4().makeScale(1.3, .75, .85).setPosition(-.55 + (i % 3) * .55, .98 + Math.floor(i / 3) * .24, Math.floor(i / 3) * .05)); pot(r, .7, .82, .25, .2, '#c86a4a', '#f0d070'); });
  r.block(3.6, 3.6, 2, 1.1);

  // ── the pile: soft, white, and about to have a hole in it ──
  for (const [x, z, y] of [[3, 5.5, 0], [4.1, 5.6, 0], [3.6, 5.2, .55]]) r.sack(x, z, y, 1.2, '#efe6d0');
  r.add('flat', new THREE.SphereGeometry(1, 9, 5, 0, 7, 0, 1.5).scale(1.1, .42, .6), '#fffaf0', Kit.m(2.2, -.02, 5.7));
  r.block(3.5, 5.5, 1.9, .9);
  // Mouse hole in the skirting, with a very small welcome mat.
  r.put(-4.78, 0, 5.3, Math.PI / 2, () => { r.box('plank', '#8a5f40', 2.4, 1, .1); r.add('flat', new THREE.CircleGeometry(.36, 12, 0, Math.PI), '#1a1014', Kit.m(0, .02, .07)); r.box('flat', '#1a1014', .72, .06, .02, 0, 0, .07); r.box('flat', '#c0453a', .5, .03, .3, 0, 0, .3); });
  const mouse = r.part(-4.2, 0, 5.1, k => { k.add('flat', new THREE.IcosahedronGeometry(.22, 1), '#a89a98', new THREE.Matrix4().makeScale(1.5, .9, .9).setPosition(0, .18, 0)); for (const a of [-1, 1]) k.ball('flat', '#e8b0a8', .1, .2, .4, a * .13, 1); k.box('flat', '#e8a0a0', .5, .05, .05, -.5, .08, 0, 0, .3); k.box('flat', '#241820', .06, .06, .26, .3, .24, 0); });
  // It comes out for crumbs only while the cat is looking elsewhere: a slow peek, then gone.
  r.ticks.push(t => { const out = Math.max(0, Math.sin(t * .55)) ** .5; mouse.position.x = -5.4 + out * 1.15; mouse.rotation.z = Math.sin(t * 9) * .04 * out; });

  const miller = r.person(-.1, .9, .35, { robe: '#e4d4b4', apron: '#fffaf0', hat: 'cap', hatTint: '#f4ead4', beard: '#e8e0d4', hair: '#e8e0d4', s: 1.22 }, 0, k => { k.box('flat', PALETTE.wood, .09, 1.9, .09, 0, -1.2, .8, -.2); k.box('plank', '#b88a58', .5, .6, .1, 0, -1.7, 1); });
  r.block(-.1, .9, 1.1, .9); r.ticks.push(t => { miller.arm.rotation.x = Math.sin(t * 1.5) * .3; miller.root.rotation.x = .06 + Math.sin(t * 1.5) * .06; });
  for (const a of [-1, 1]) for (const z of [-2, 4.6]) { r.box('flat', oak, 1, .12, .12, a * 4.4, 5.4, z); r.box('window', new THREE.Color(.05, .9, 0), .42, .48, .42, a * 3.9, 4.6, z); r.cone('flat', PALETTE.iron, .4, .24, 4, a * 3.9, 5.08, z, Math.PI / 4); r.light(a * 3.6, .6, z, 1.05, 5.4, '#ffbe70'); }
  r.put(0, f + .3, z0 + 2.4, 0, () => { r.light(-3.4, .4, 0, .8, 4); r.light(3.6, .4, 0, .8, 4); }); r.light(0, .3, z0 + 1.6, 1.3, 5, '#ffbe70'); r.candle(-3.9, f + .34, z0 + 2.9, .4, .3); r.candle(4.2, f + .34, z0 + 2.4, .4, .3);
  stool(r, 1.6, 2.5);

  r.skylight(-2, 7.5, z0 + 3, 1.8, 10); r.skylight(-1, 4, 1.5, 1.3, 9); r.skylight(3, 5, 0, .9, 8);
  r.day.motes(90, 9, 9, 13, r.rand);
  r.catPlace(-1.7, 5.3, 0, 'sit'); r.catPlace(1.9, .2, 0, 'sleep');

  r.spot({ name: 'The flour heap', x: 1.3, z: 5.1, mark: [2.2, 1.4, 5.6], perch: [2.15, .3, 5.75], pose: 'sleep', line: 'You lie down one colour and will get up another. There will be a cat-shaped dent, and nobody will need to ask whose.' });
  r.spot({ name: 'A hole in the skirting', x: -3.1, z: 5.4, mark: [-4.3, 1.6, 5.2], pose: 'sit', line: 'A small voice within is telling a smaller voice about you. You are, it seems, eleven feet long. You see no reason to correct it.' });
  r.spot({ name: 'The millstones', x: 0, z: z0 + 4.9, mark: [0, f + 2.2, z0 + 3.2], line: 'You feel them before you hear them: a slow purr, coming up through the boards. The largest cat in the world, you decide, and well fed.' });
  r.spot({ name: 'The miller', x: 1.1, z: 1.5, mark: [-.1, 3.8, .9], line: '“Not lost a sack all month,” he says, and looks at you twice, the way he did the first time. There is bread on the table. The end piece is yours.' });
  r.spot({ name: 'The grain bin', x: 2, z: 1.2, mark: [3.4, 2.1, .7], pose: 'scratch', line: 'A whole field in a box, still warm from it. It is a very good box. You make a note, with your claws, to come back.' });

  // ── outside: the water wheel on one side, the store on the other ──
  const s = r.shell;
  r.day.water(4.6, 60, -8, -.2, -6);
  for (const a of [-5.55, -10.5]) s.box('stone', '#8f8890', .4, .5, 40, a, -.4, -4);
  const wheel = r.part(-7.4, 2.5, -.6, k => {
    for (const a of [-.65, .65]) { k.add('flat', new THREE.TorusGeometry(3, .14, 5, 26).rotateY(Math.PI / 2), '#7a5238', Kit.m(a, 0, 0)); for (let i = 0; i < 4; i++) k.add('plank', new THREE.BoxGeometry(.14, 6, .2), '#8f6440', Kit.m(a, 0, 0, i * Math.PI / 4)); }
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; k.add('plank', new THREE.BoxGeometry(1.4, .1, .7), '#a87848', Kit.m(0, Math.cos(a) * 2.95, Math.sin(a) * 2.95, a + .5)); }
    k.add('flat', new THREE.CylinderGeometry(.26, .26, 2.6, 8).rotateZ(Math.PI / 2), '#5a3a2c');
  });
  r.ticks.push(t => { wheel.rotation.x = t * .5; });
  for (let i = 0; i < 9; i++) { const x = -13 - (i % 3) * 2.4 + r.range(-.5, .5); const z = -8 + Math.floor(i / 3) * 5; if (i % 2) r.tree(x, z, -.3, 1.1); else r.bush(x, z, -.3, 1.2); }
  for (let i = 0; i < 12; i++) { const z = -7 + i * 1.3; for (let k = 0; k < 3; k++) r.box('flat', '#8f9a4a', .06, r.range(.7, 1.4), .06, -10.9 + r.range(-.2, .2), -.3, z + r.range(-.3, .3), r.range(-.15, .15)); }
  r.fence(-12, 5.4, -18, 5.4, -.3); r.lampPost(-11.6, 5.8, -.3, 1.9); r.lampPost(-11.4, -3.4, -.3, 1.9);
  r.folk(-12.6, 2.6, .6, { robe: '#5a7a9a', hat: 'straw' }, -.3, k => bar(k, '#c89a60', [0, 0, .7], [.4, 2, 3.4], .07));
  r.annex(1, 9, { floor: 'plank', floorTint: '#a8845c', wall: 'stone', wallTint: '#b09a80', height: 7.5 }, () => {
    // The store, and the bread oven that has crept into it.
    for (let i = 0; i < 12; i++) r.sack(-3.5 + (i % 4) * .95, -5.8 + Math.floor(i / 8) * .3, Math.floor(i / 4) * .72, 1.15, '#d8c8a8');
    r.put(2.4, 0, -5.6, 0, () => { r.box('stone', '#b8988a', 3.2, 1.1, 2.4); r.add('stone', new THREE.SphereGeometry(1.5, 12, 7, 0, 7, 0, 1.57), '#c8a898', Kit.m(0, 1.1, 0)); r.add('flat', new THREE.CircleGeometry(.62, 12, 0, Math.PI), '#1c1014', Kit.m(0, 1.12, 1.5, -.12)); for (let i = 0; i < 4; i++) r.fire(-.3 + i * .2, 1.14, 1.42, .36); r.box('stone', '#a8887c', .7, 5, .7, 0, 2.4, -.3); r.light(0, 1, 2, 1.8, 7, '#ff8a34'); });
    r.table(.6, -.4, 4, 1.8, 0, .9); for (let i = 0; i < 7; i++) r.add('flat', new THREE.IcosahedronGeometry(.28, 1), r.shade('#c8843c'), new THREE.Matrix4().makeScale(1.3, .8, .9).setPosition(-.8 + i * .5, 1.2, -.6 + (i % 2) * .6)); r.candle(2.2, 1.02, -.8, .35, 1);
    r.folk(1, 1.6, Math.PI + .3, { robe: '#a85a4a', apron: '#fffaf0', hat: 'scarf', hatTint: '#fffaf0' }); r.barrel(-3.6, 1.4); r.barrel(-3.5, 2.8); r.crate(3.4, 3.6, 0, 1.1); r.crate(3.3, 5, 0, .9); r.basket(-3, 4.9, 0, '#c8843c'); r.basket(-1.9, 5.2, 0, '#c8843c'); r.light(0, .5, 4, 1, 6);
  });
  return r;
}
