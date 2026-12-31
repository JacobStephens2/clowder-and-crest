import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, PALETTE } from '../kit';
import { hangingLantern, movable, stainedGlass, tun } from './arena';

/** Which room a job happens in. The brawl and the rat hunt both visit several. */
export type Room = 'mill' | 'bakery' | 'cellar' | 'church' | 'hold' | 'hall' | 'stores';

/** `skin` is the job's puzzleSkin from jobs.json. */
export function roomFor(skin: string | undefined, otherwise: Room): Room {
  switch (skin) {
    case 'mill': case 'granary': return 'mill';
    case 'bakery': return 'bakery';
    case 'tavern': return 'cellar';
    case 'cathedral': case 'monastery': case 'tower': return 'church';
    case 'docks': case 'ship': return 'hold';
    case 'castle': case 'manor': return 'hall';
    case 'warehouse': case 'market': return 'stores';
    default: return otherwise;
  }
}

export const isStone = (room: Room): boolean => room === 'cellar' || room === 'church' || room === 'hall';

/** Something that keeps turning: millstones and cog wheels. */
export interface Spinner { group: THREE.Group; axis: 'y' | 'z'; speed: number }

function sacks(kit: Kit): void {
  for (const [x, z, y] of [[-1, 0, 0], [0, .1, 0], [1, 0, 0], [-.5, 1, 0], [.6, 1, 0], [-.5, .1, .62], [.5, .1, .62], [0, .1, 1.22]]) kit.sack(x, z, y, 1.25, '#c8a070');
  // Spilt flour.
  kit.add('flat', new THREE.CylinderGeometry(.9, 1.1, .05, 9), '#e6dac0', Kit.m(1.7, .03, 1.5));
  kit.cone('flat', '#efe6d2', .5, .3, 8, 1.8, .05, 1.4);
}
function crates(kit: Kit): void {
  kit.crate(-.8, 0, 0, 1.4); kit.crate(.9, .1, 0, 1.3); kit.crate(-.1, 0, 1.35, 1.2); kit.crate(.2, 1.6, 0, 1);
  kit.barrel(-1.6, 1.5, 0, 1.1); kit.barrel(1.9, 1.4, 0, .95);
}
function casks(kit: Kit): void {
  tun(kit, -1.3, 0); tun(kit, 1.3, 0); tun(kit, 0, 0, 2.1, 1.15);
  kit.barrel(2.2, 2.2, 0, 1);
}
function feast(kit: Kit): void {
  kit.table(0, 0, 3.4, 1.5);
  kit.bench(0, 1.25, 3); kit.bench(0, -1.25, 3);
  for (const x of [-1.2, .4, 1.2]) kit.cone('flat', PALETTE.gold, .14, .3, 7, x, .87, .3, 0, .17);
  kit.cone('flat', '#c98a48', .4, .24, 8, -.4, .87, -.1, 0, .3);
  kit.candle(0, .87, 0, .4, .9);
}
function loaves(kit: Kit): void {
  kit.table(0, 0, 3.6, 1.6);
  for (let i = 0; i < 9; i++) kit.add('flat', new THREE.IcosahedronGeometry(.3, 1), kit.shade('#d0914c'), new THREE.Matrix4().makeScale(1.3, .7, 1).setPosition(-1.4 + (i % 5) * .68, 1.02, i < 5 ? -.35 : .35));
  kit.basket(-2.4, .4, 0, '#c98a48'); kit.basket(2.4, .6, 0, '#d9a45c'); kit.sack(1.9, 1.4, 0, 1.1, '#dccaa4');
}
function rope(kit: Kit): void {
  for (let i = 0; i < 4; i++) kit.add('flat', new THREE.TorusGeometry(.8 - i * .06, .14, 5, 16), kit.shade('#b8965c'), Kit.m(-1.2, .15 + i * .22, .5, Math.PI / 2));
  tun(kit, 1.3, 0, 0, 1);
  kit.barrel(1.2, 2, 0, 1.1); kit.crate(-.9, 2.3, 0, 1.1);
}
function tomb(kit: Kit): void {
  kit.box('stone', PALETTE.stoneDark, 4.2, .4, 2.4);
  kit.box('stone', PALETTE.stoneLight, 3.6, 1.1, 1.8, 0, .4);
  kit.box('stone', '#c4b8ba', 3.8, .2, 2, 0, 1.5);
  for (const s of [-1, 1]) kit.candle(s * 2.6, 0, .6, 1, .8);
}
function choir(kit: Kit): void {
  for (const z of [-.8, 1.4]) { kit.box('plank', PALETTE.wood, 4.4, .16, .9, 0, .6, z); kit.box('plank', PALETTE.woodDark, 4.4, 1.5, .16, 0, 0, z - .5); }
  kit.candle(2.7, 0, .2, 1.4, .8);
}
function books(kit: Kit): void { kit.shelf(-1.3, 0, 2.5); kit.shelf(1.3, 0, 2.5); kit.barrel(2.3, 1.4, 0, .9); kit.basket(-1.6, 1.3); }
function carpet(kit: Kit): void { kit.rug(0, .8, 5, 3); feast(kit); }

const PIECES: Record<Room, ((kit: Kit) => void)[]> = {
  mill: [sacks, crates, books, sacks],
  bakery: [loaves, sacks, books, loaves],
  cellar: [casks, feast, crates, casks],
  church: [tomb, choir, books, tomb],
  hold: [rope, crates, casks, sacks],
  hall: [carpet, books, feast, crates],
  stores: [crates, books, sacks, casks],
};

/** The two stones of a flour mill. Only the upper one turns. */
export function millstone(kit: Kit, group: THREE.Group, x: number, z: number, r = 2, speed = .9): Spinner {
  kit.box('plank', PALETTE.woodDark, r * 2.5, .5, r * 2.3, x, 0, z);
  kit.cone('stone', PALETTE.stoneDark, r * 1.1, .4, 18, x, .5, z, 0, r * 1.1);
  kit.cone('flat', '#efe6d2', r * 1.22, .08, 18, x, .5, z, 0, r * 1.18);
  // One surface only, so that each turning stone is a single draw call.
  const runner = movable(k => {
    k.cone('flat', '#b4a8ac', r, .55, 18, 0, 0, 0, 0, r * .97);
    k.cone('flat', '#c8bcbc', r * .9, .03, 18, 0, .55, 0, 0, r * .9);
    for (let i = 0; i < 12; i++) k.box('flat', '#8d8290', r * .5, .04, .1, Math.cos(i * Math.PI / 6) * r * .6, .56, -Math.sin(i * Math.PI / 6) * r * .6, 0, i * Math.PI / 6 + .35);
    k.cone('flat', '#2a1c20', r * .3, .05, 10, 0, .58, 0, 0, r * .3);
    k.cone('flat', '#e8c070', r * .24, .16, 10, 0, .6, 0, 0, r * .05);
    k.box('flat', '#6a4632', r * .2, .16, r * 1.5, 0, .6, r * .45);
  });
  runner.position.set(x, .92, z);
  group.add(runner);
  return { group: runner, axis: 'y', speed };
}

/** Wooden cog wheel standing against the wall. */
export function cog(group: THREE.Group, x: number, y: number, z: number, r: number, speed: number): Spinner {
  const wheel = movable(k => {
    k.add('plank', new THREE.TorusGeometry(r, r * .13, 4, 20), PALETTE.wood);
    for (let i = 0; i < 4; i++) k.box('plank', PALETTE.woodLight, r * 2, r * .16, .2, 0, -r * .08, 0, 0, 0, i * Math.PI / 4);
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; k.box('plank', PALETTE.woodDark, r * .16, r * .16, .4, Math.cos(a) * r * 1.16, Math.sin(a) * r * 1.16 - r * .08, 0, 0, 0, a); }
    k.add('plank', new THREE.CylinderGeometry(r * .16, r * .16, .6, 8), PALETTE.timber, Kit.m(0, 0, 0, Math.PI / 2));
  });
  wheel.position.set(x, y, z);
  group.add(wheel);
  return { group: wheel, axis: 'z', speed };
}

/** Dusty shaft of light from a high window down to the floor, fading as it falls. */
function sunbeam(x: number, top: number, wallZ: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    x - 1, top, wallZ + .5, x + .6, .1, wallZ + 5, x + 4, .1, wallZ + 5,
    x - 1, top, wallZ + .5, x + 4, .1, wallZ + 5, x + 1, top, wallZ + .5,
  ], 3));
  const hi = [.34, .2, .08];
  const lo = [.02, .012, .005];
  g.setAttribute('color', new THREE.Float32BufferAttribute([...hi, ...lo, ...lo, ...hi, ...lo, ...hi], 3));
  return g;
}

/**
 * Back wall and side bays of a long indoor room, wide enough for any monitor.
 * The middle, |x| < 10, is left empty for the game.
 */
export function dressRoom(kit: Kit, room: Room, wallZ: number, frontZ: number): Spinner[] {
  const spinners: Spinner[] = [];
  const beams: THREE.BufferGeometry[] = [];
  const stone = isStone(room);
  const tall = 14;
  kit.box(stone ? 'stone' : 'plank', stone ? '#7a6e80' : '#7a5644', 88, tall, .8, 0, 0, wallZ - .4);
  if (!stone) kit.box('stone', PALETTE.stoneDark, 88, 1, 1, 0, 0, wallZ - .4);
  for (let x = -38.5; x <= 38.5; x += 7) {
    if (stone) { kit.cone('stone', PALETTE.stoneDark, 1, .8, 8, x, 0, wallZ + .5, Math.PI / 8, .9); kit.cone('stone', PALETTE.stone, .7, tall, 8, x, .8, wallZ + .5, Math.PI / 8, .7); }
    else { kit.box('plank', PALETTE.timber, .6, tall, .6, x, 0, wallZ + .2); for (const s of [-1, 1]) kit.box('flat', PALETTE.timber, .34, 3.4, .34, x + s * 1.1, 4.2, wallZ + .2, 0, 0, -s * .75); }
    const mid = x + 3.5;
    if (mid > 38) break;
    if (room === 'church') stainedGlass(kit, mid, 3.2, wallZ, 2.6, 8);
    else if (room === 'hall') kit.banner(mid, 3, wallZ + .2, Math.round(mid) % 2 ? '#8a2636' : '#2f4a80', 1.8, 4.4);
    else if (room !== 'cellar' && room !== 'hold') {
      // Over the board the score is written on this wall, so its windows sit higher up.
      const sill = Math.abs(mid) < 9 ? 7.4 : 3.2;
      kit.box('flat', PALETTE.timber, 2.5, 3, .3, mid, sill - .2, wallZ + .05);
      kit.window(2, 2.5, mid, sill, wallZ + .24, 0, 0);
      kit.light(mid, 1, wallZ + 3, .9, 5.5, '#ffd9a0');
      beams.push(sunbeam(mid, sill + 2.4, wallZ));
    }
    if (stone || room === 'hold') kit.wallTorch(x, 2.2, wallZ + 1);
  }
  // Side bays. Jittered, turned and littered, so the room looks worked in.
  let n = 0;
  const wood = stone ? '#8a7c8c' : '#a07a58';
  for (let z = wallZ + 4; z < frontZ; z += 6.8) for (const s of [-1, 1]) for (const [at, x] of [13.9, 22, 30.4].entries()) {
    n++;
    const px = s * (x + kit.range(-.5, .9));
    const pz = z + kit.range(-1, 1) + (at === 1 ? 2.4 : 0);
    if (at !== 1 && kit.rand() < .6) kit.box(stone ? 'flag' : 'plank', kit.shade(wood), 6.6, .1, 5, px, 0, pz + .4);
    if (room === 'mill' && at === 0 && Math.abs(z - wallZ - 10.8) < 1) spinners.push(millstone(kit, kit.group, px, pz, 2.4, .8));
    else if ((room === 'bakery' || room === 'hall') && n % 5 === 2) kit.hearth(px, pz - .8);
    else kit.put(px, .1, pz, kit.range(-.3, .3), () => PIECES[room][(n + Math.floor(n / 4)) % PIECES[room].length](kit), kit.range(.95, 1.15));
    if (kit.rand() < .7) hangingLantern(kit, px + 3.6 + kit.range(-.6, .6), 3.4, pz + kit.range(-1.5, 2), 1.7, 9);
    for (let i = 0; i < 3; i++) {
      const lx = px + 3.7 + kit.range(-.7, .7);
      const lz = pz + kit.range(-3, 3);
      if (Math.abs(lx) < 11.4) continue;
      const what = kit.rand();
      if (what < .3) kit.barrel(lx, lz, 0, kit.range(.8, 1.2));
      else if (what < .5) kit.crate(lx, lz, 0, kit.range(.8, 1.2), kit.range(-.6, .6));
      else if (what < .7) kit.basket(lx, lz);
      else if (!stone) for (let q = 0; q < 7; q++) kit.box('flat', '#e0b860', .7, .03, .06, lx + kit.range(-.9, .9), .02, lz + kit.range(-.7, .7), 0, kit.range(0, 3));
    }
  }
  if (room === 'mill') for (const s of [-1, 1]) for (const [x, r, v] of [[10.5, 1.9, .5], [24.5, 2.1, -.5]]) spinners.push(cog(kit.group, s * x, 5.4, wallZ + .9, r, v * s));
  if (beams.length) {
    const mesh = new THREE.Mesh(mergeGeometries(beams), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    mesh.renderOrder = 4;
    for (const g of beams) g.dispose();
    kit.group.add(mesh);
  }
  return spinners;
}

export function spin(spinners: Spinner[], seconds: number): void {
  for (const s of spinners) s.group.rotation[s.axis] = seconds * s.speed;
}
