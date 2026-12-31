import * as THREE from 'three';
import { Kit, PALETTE, type Tint } from '../kit';
import type { Mood } from '../mood';
import { bar, doorstep, fish, sideTimbering, stool } from './props';
import { ROOM, RoomKit } from './room';

/** Sky, bunting and every colour at once: an open-arched hall full of stalls. */
export function market(sky: Mood): RoomKit {
  const r = new RoomKit(29, sky);
  const z0 = -ROOM.d / 2;
  r.walls('plaster', '#e6d2a4', '#d0b684', 12.4);
  r.shell.floor('cobble', '#c4a888', ROOM.w, ROOM.d);
  r.doorway('stone', '#b09c8c', '#d99a30');
  r.outdoors('cobble', '#7a6a78');
  doorstep(r);
  const beam = '#6f4a34';
  sideTimbering(r, 0, 12.4, [-6.8, -2.2, 2.4, 6.7], beam);

  // ── three great arches on the square, and a gallery of little windows above ──
  for (const x of [-3.15, 0, 3.15]) {
    r.opening(x, .9, z0, 2.35, 5.2, { arch: .5, frame: '#c8b49c', lattice: false, beam: new THREE.Vector3(.3, -1, 1.15) });
    r.opening(x, 8, z0, 1.5, 2.1, { arch: .4, frame: beam, beam: null });
  }
  r.box('flat', beam, ROOM.w, .32, .3, 0, 7, z0 + .15); r.box('flat', beam, ROOM.w, .3, .3, 0, 11, z0 + .15);
  for (const x of [-4.8, -1.58, 1.58, 4.8]) r.box('flat', beam, .3, 4, .26, x, 7, z0 + .15);
  // The clock that is always four minutes behind the cathedral.
  r.cone('flat', PALETTE.gold, .1, .1, 4, 0, 6.9, z0 + .3);
  r.add('flat', new THREE.CylinderGeometry(.72, .72, .16, 18).rotateX(Math.PI / 2), PALETTE.gold, Kit.m(0, 7.15, z0 + .36)); r.add('flat', new THREE.CylinderGeometry(.6, .6, .2, 18).rotateX(Math.PI / 2), '#f8f0dc', Kit.m(0, 7.15, z0 + .37)); r.box('flat', '#2a1e2a', .07, .46, .04, 0, 7.15, z0 + .49); r.box('flat', '#2a1e2a', .34, .07, .04, .15, 7.12, z0 + .49);

  // Bunting swags from wall to wall, high enough to stay off the floor.
  for (const [z, y, sag] of [[-5.4, 6.6, .5], [-2.2, 8.4, .9], [2.4, 8.2, .8]] as const) {
    let last: [number, number, number] | null = null;
    for (let i = 0; i <= 14; i++) {
      const x = -4.8 + i * 9.6 / 14;
      const Y = y - sag * (1 - (x / 4.8) ** 2);
      if (last) bar(r, '#e8d8b0', last, [x, Y, z], .04);
      last = [x, Y, z];
      if (z !== -5.4 && Math.abs(x) < 2.6) continue; // keep the middle of the picture clear
      r.add('flat', new THREE.ConeGeometry(.2, .46, 3).scale(1, 1, .2), PALETTE.cloth[i % 5], Kit.m(x, Y - .26, z, Math.PI));
    }
  }

  // ── stalls ──
  const booth = (x: number, z: number, turn: number, cloth: Tint, wares: () => void, w = 3) => {
    r.put(x, 0, z, turn, () => {
      r.box('plank', '#9a6a44', w, .85, 1.25); r.box('plank', '#b88450', w + .16, .1, 1.4, 0, .85, 0); r.box('flat', cloth, w + .1, .34, .06, 0, .56, .68);
      for (let i = 0; i < 6; i++) r.cone('flat', '#f4e8cc', w / 14, .2, 3, -w / 2 + (i + .5) * w / 6, .42, .68, Math.PI, w / 14);
      for (const a of [-1, 1]) for (const b of [-1, 1]) r.box('flat', beam, .11, b < 0 ? 3.1 : 2.6, .11, a * (w / 2 - .02), 0, b * .62);
      const n = Math.round(w / .42);
      for (let i = 0; i < n; i++) r.box('flat', i % 2 ? cloth : '#f8ecd4', w / n + .01, .09, 1.1, -w / 2 + (i + .5) * w / n, 2.85, -.42, .42);
      wares();
    });
  };
  // Fish on ice, against the left wall.
  booth(-3.6, -2.5, .24, '#3f7fb0', () => {
    r.box('flat', '#e4f2ff', 2.7, .14, 1.1, 0, .95, .05);
    for (let i = 0; i < 11; i++) fish(r, -1.1 + (i % 6) * .45, 1.08, i < 6 ? -.15 : .32, .9 + r.range(-.2, .2), r.pick(['#8fb0cc', '#d88a78', '#a8b8c0', '#c8b070']));
    for (let i = 0; i < 8; i++) r.ball('flat', '#f4faff', .1, r.range(-1.2, 1.2), 1.12, r.range(-.3, .5));
    bar(r, '#e8d8b0', [-1.4, 2.5, .5], [1.4, 2.5, .5], .03); for (let i = 0; i < 4; i++) r.put(-1 + i * .66, 2.05, .5, 0, () => fish(r, 0, 0, 0, 0, '#a8b8c0', .7));
  });
  r.block(-3.6, -2.5, 3.2, 1.9);
  // Spices, in cones, because the merchant is that sort of person.
  booth(3.6, -2.5, -.24, '#a04a7c', () => {
    ['#d9822c', '#c0382c', '#e8c03a', '#7a8a3a', '#8a4a2c', '#e8a878'].forEach((c, i) => {
      const x = -1 + (i % 3); const z = i < 3 ? -.28 : .32;
      r.cone('plank', '#b58a55', .3, .16, 9, x, .95, z, 0, .4); r.cone('flat', c, .36, .56, 9, x, 1.1, z);
    });
    for (let i = 0; i < 6; i++) r.cone('flat', r.pick(['#4a6a8a', '#c8a04a', '#8a4a5a']), .12, .34, 7, -1.2 + i * .48, 2.72, -.5, 0, .1);
  });
  r.block(3.6, -2.5, 3.2, 1.9);
  // Fruit in the middle of everything.
  booth(-3.5, 2.3, .2, '#5a9a50', () => {
    [['#d9482f', 0], ['#e8a030', 1], ['#7aa040', 2], ['#8a4a8a', 3]].forEach(([c, i]) => {
      const x = -1.08 + Number(i) * .72;
      r.box('plank', '#b58a55', .66, .2, 1.05, x, .95, .02, .16);
      for (let k = 0; k < 12; k++) r.ball('flat', r.shade(c), .135, x + ((k % 3) - 1) * .2, 1.2 + (k < 9 ? 0 : .14) - (Math.floor(k / 3) % 3) * .035, -.3 + (Math.floor(k / 3) % 3) * .27, 1);
    });
  });
  r.block(-3.5, 2.3, 3.2, 1.9);
  // Cheese and bread.
  booth(3.6, 2.1, -.2, '#d99a30', () => {
    for (let i = 0; i < 4; i++) r.cone('flat', r.pick(['#e8b840', '#f0d070', '#c8803c']), .3, .24, 11, -1.05 + i * .68, .95, -.22, 0, .3);
    r.cone('flat', '#e8b840', .3, .24, 11, -.72, 1.19, -.22, 0, .3); r.add('flat', new THREE.CylinderGeometry(.42, .42, .3, 11, 1, false, .6, 5.2), '#f0cc58', Kit.m(.65, 1.34, -.2));
    for (let i = 0; i < 6; i++) r.add('flat', new THREE.IcosahedronGeometry(.2, 1), r.shade('#c07c3c'), new THREE.Matrix4().makeRotationY(.4).scale(new THREE.Vector3(1.5, .8, .8)).setPosition(-1.1 + i * .44, 1.08, .34));
  });
  r.block(3.6, 2.1, 3.2, 1.9);
  const lamp = (x: number, y: number, z: number) => { r.box('flat', beam, .04, 2.4, .04, x, y + .5, z); r.box('window', new THREE.Color(.05, .85, 0), .4, .46, .4, x, y, z); r.cone('flat', PALETTE.iron, .38, .22, 4, x, y + .46, z, Math.PI / 4); };
  for (const a of [-1, 1]) for (const z of [-1.1, 3.6]) { lamp(a * 4.4, 4.4, z); r.light(a * 3.4, .8, z, 1.1, 5); }

  // ── the merchants ──
  const spice = r.person(3.9, -4.1, -.2, { robe: '#7a3a7c', hat: 'cap', hatTint: '#e0a030', beard: '#3a2a28', skin: '#a87050' }, 0, k => { k.box('flat', PALETTE.gold, .5, .04, .04, 0, .1, .85); for (const a of [-1, 1]) k.cone('flat', PALETTE.gold, .06, .1, 6, a * .24, -.12, .85, 0, .14); });
  const wife = r.person(-3.8, -4.1, .3, { robe: '#3f7fa0', apron: '#f4ead4', hat: 'scarf', hatTint: '#f4ead4' }, 0, k => fish(k, 0, .05, .9, 0, '#a8b8c0'));
  const buyer = r.person(-1.05, .7, -1.9, { robe: '#b04a3a', hat: 'straw' }, 0, k => { k.cone('plank', '#b58a55', .22, .26, 8, 0, -.5, .75, 0, .32); k.box('flat', '#8a5a38', .05, .3, .05, 0, -.25, .75); });
  r.block(-1.05, .7, 1, .8);
  r.ticks.push(t => {
    spice.arm.rotation.x = -.25 + Math.sin(t * 1.3) * .3; spice.root.rotation.y = -.2 + Math.sin(t * .7) * .25;
    wife.arm.rotation.x = -.5 + Math.abs(Math.sin(t * 2.2)) * .5; wife.root.rotation.z = Math.sin(t * 2.2) * .03;
    buyer.root.rotation.y = -1.9 + Math.sin(t * .5) * .35;
  });

  // ── crates by the arch: a cat's ladder ──
  r.crate(-.75, z0 + .85, 0, 1.15, .1); r.crate(.5, z0 + .8, 0, 1.2, -.08); r.crate(-.1, z0 + .8, 1.2, 1.05, .16); r.block(-.1, z0 + .85, 2.5, 1.3);
  r.sack(1.55, z0 + .75, 0, 1.15); r.sack(-1.8, z0 + .8, 0, 1.1); r.sack(-1.85, z0 + 1.5, 0, .9, '#b89a70');
  r.block(1.55, z0 + .8, .9, .9); r.block(-1.8, z0 + 1, .9, 1.4);
  // Sacks of grain with their mouths open, baskets, a goose nobody claims.
  for (const [x, z, c] of [[-4.2, 5.4, '#e0c070'], [-3.3, 5.8, '#c89a58'], [-4.1, 4.5, '#b87a4a']] as const) { r.cone('flat', r.shade('#c9b08a'), .42, .72, 9, x, 0, z, 0, .46); r.cone('flat', '#d8c4a0', .46, .16, 9, x, .66, z, 0, .52); r.cone('flat', c, .42, .2, 9, x, .76, z, 0, .08); }
  r.block(-3.9, 5.2, 1.7, 1.9);
  r.basket(3.2, 5.5, 0, '#d9482f'); r.basket(4.1, 5.7, 0, '#7aa040'); r.basket(4.2, 4.7, 0, '#f0e4c8'); r.block(3.8, 5.3, 1.7, 1.6);
  const goose = r.part(1.75, 0, 3.9, k => {
    k.add('flat', new THREE.IcosahedronGeometry(.42, 1), '#f8f4ec', new THREE.Matrix4().makeScale(1.35, .85, .9).setPosition(0, .62, 0)); k.box('flat', '#f8f4ec', .17, .75, .17, -.5, .75, 0, 0, 0, .15); k.ball('flat', '#f8f4ec', .17, -.58, 1.5, 0, 1); k.box('flat', '#f08a2c', .24, .09, .13, -.8, 1.42, 0); k.box('flat', '#241820', .05, .05, .36, -.62, 1.52, 0); for (const a of [-1, 1]) k.box('flat', '#f08a2c', .07, .3, .07, 0, 0, a * .14); k.cone('flat', '#e8e4dc', .2, .4, 4, .6, .7, 0);
  });
  r.block(1.75, 3.9, 1, .5); r.ticks.push(t => { goose.rotation.y = Math.sin(t * .6) * .5 + .3; goose.position.y = Math.max(0, Math.sin(t * 3.1)) * .06; });
  stool(r, 1.35, -3.4);
  for (let i = 0; i < 16; i++) r.box('flat', r.pick(['#d8c070', '#a8b060', '#c87a4a']), .22, .02, .06, r.range(-2, 2), .02, r.range(-4, 6), 0, r.range(0, 3));

  r.skylight(-2, 5, z0 + 3, 2.2, 11); r.skylight(2.5, 5, -1, 1.7, 10); r.skylight(0, 5, 4, 1.3, 9);
  r.day.motes(30, 9, 8, 13, r.rand);
  r.catPlace(-1.55, 5.4, 0, 'sit'); r.catPlace(1.6, .4, 0, 'eat');

  r.spot({ name: 'The top crate', x: 0, z: z0 + 2.2, mark: [0, 4.4, z0 + 1.1], perch: [-.1, 2.28, z0 + .95], pose: 'sit', line: 'Up here the whole square lays itself out: three pie-sellers, one pickpocket, and a warm chimney you had not known about until now.' });
  r.spot({ name: 'Fish, on ice', x: -2.4, z: -1, mark: [-3.2, 2.2, -1.6], pose: 'eat', line: 'The fishwife slides the smallest one to the very edge of the ice, then turns her back and counts loudly to ten.' });
  r.spot({ name: 'The spice merchant', x: 2.4, z: -1, mark: [3.2, 2.3, -1.6], line: '“Saffron, from past the edge of the map.” You sniff it. You sneeze. It is now, you gather, very expensive air.' });
  r.spot({ name: 'The goose', x: .8, z: 4.4, mark: [1.6, 2.4, 3.9], line: 'You look at the goose. The goose looks at you. Neither of you will be mentioning this at the guildhall.' });
  r.spot({ name: 'The grain sacks', x: -2.5, z: 4.8, mark: [-3.6, 1.9, 5], pose: 'scratch', line: 'Good coarse weave. A mouse inside has gone extremely still, and is hoping you are here about the sacking.' });

  r.annex(-1, 9, { floor: 'cobble', floorTint: '#b89c88', wall: 'plaster', wallTint: '#d8c090', height: 7.5 }, () => {
    r.stall(-1.8, -4.6, 0, '#c0453a'); r.stall(2, -4.6, 0, '#3f6d9c'); r.stall(-2.2, .6, .3, '#5a9a50');
    for (let i = 0; i < 6; i++) { const x = 1 + (i % 3) * 1.1; const z = .2 + Math.floor(i / 3) * 1.2; r.cone('flat', r.pick(['#c86a4a', '#4a7a9a', '#c8a04a', '#7a9a6a']), .22, .4, 9, x, 0, z, 0, .4); r.cone('flat', '#5a3a30', .4, .3, 9, x, .4, z, 0, .2); }
    r.folk(-2.4, -2.2, 0, { robe: '#d99a30', hat: 'straw' }); r.folk(.8, 3.6, -.8, { robe: '#5a6a9a', hat: 'hood' }); r.folk(1.9, -2, -.2, { robe: '#5a8a5a', hat: 'scarf', hatTint: '#e8d8c0' });
    r.basket(-3.6, 4.8); r.basket(-2.6, 5.2); r.crate(3.4, 5, 0, 1); r.barrel(-3.8, 3.4); r.light(0, .5, 1, .9, 7); r.wallTorch(0, 3, -7);
  });
  r.annex(1, 9, { floor: 'cobble', floorTint: '#b89c88', wall: 'plaster', wallTint: '#d8c090', height: 7.5 }, () => {
    r.stall(-2, -4.6, 0, '#a04a7c'); r.stall(1.8, -4.6, 0, '#d99a30');
    // Rolls of cloth, and flowers in buckets.
    for (let i = 0; i < 9; i++) r.add('flat', new THREE.CylinderGeometry(.2, .2, 2.2, 8).rotateZ(Math.PI / 2), r.shade(PALETTE.cloth[i % 5]), Kit.m(2, .2 + Math.floor(i / 4) * .36, -.6 + (i % 4) * .42 + Math.floor(i / 4) * .2));
    for (let i = 0; i < 6; i++) { const x = -3 + (i % 3) * 1.1; const z = 1.4 + Math.floor(i / 3) * 1.3; const c = r.pick(['#e8b0d0', '#f4e0a0', '#c0506a', '#b090e0', '#f0f0ff']); r.cone('flat', '#7a8494', .26, .5, 8, x, 0, z, 0, .36); for (let k = 0; k < 7; k++) { r.box('flat', '#4f8f48', .05, .7, .05, x + r.range(-.2, .2), .4, z + r.range(-.2, .2)); r.ball('flat', c, .15, x + r.range(-.36, .36), 1.05 + r.range(0, .25), z + r.range(-.3, .3)); } }
    r.folk(-2.2, -2.2, .1, { robe: '#3a6a5a', hat: 'cap', hatTint: '#c0453a' }); r.folk(1.4, 3.2, -2.4, { robe: '#8a5aa0', hat: 'scarf', hatTint: '#e8d8c0' });
    r.sack(3.6, 4.2); r.sack(3.2, 5, 0, 1.1); r.light(0, .5, 1, .9, 7); r.wallTorch(0, 3, -7);
  });
  return r;
}
