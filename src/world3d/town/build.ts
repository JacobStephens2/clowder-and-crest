import * as THREE from 'three';
import { Kit, PALETTE, SEASON_COLORS } from '../kit';
import { spriteMaterial } from '../materials';
import type { Season } from '../mood';
import { CREST, drawLandmark } from './landmarks';
import { Nav } from './nav';
import { FRIEND_SPOTS, HOUSES, LAMPS, MERCHANT_SPOT, PIERS, PIER_W, PLACES, QUAY, SPAWN, STRAY_SPOTS, WALLS, place } from './plan';
import { dress, townSkins } from './skins';
import { buildLand, floorAt, land } from './terrain';

/** What the player's story has done to the town. */
export interface TownStory {
  season: Season;
  /** 0 lean-to, 1 first house, 2 full guildhall. */
  tier: number;
  festival: boolean;
  plague: boolean;
  /** Snowed in during the Long Winter. */
  buried: boolean;
  inquisition: boolean;
}

/** Something solid that can hide a cat or be tapped. */
export interface Solid { x: number; z: number; w: number; d: number; turn: number; y: number; h: number; id?: string }

export interface TownModel { group: THREE.Group; nav: Nav; solids: Solid[] }

export function buildTown(story: TownStory): TownModel {
  const k = new Kit(23, story.season);
  const nav = new Nav();
  const solids: Solid[] = [];
  const solid = (x: number, z: number, w: number, d: number, turn: number, h: number, id?: string) => {
    solids.push({ x, z, w, d, turn, y: land(x, z), h, id });
    nav.block(x, z, w, d, turn);
  };

  // ── places to visit ──
  for (const p of PLACES) {
    const y = p.id === 'jobs' ? land(p.x, p.z) : land(p.door.x, p.door.z);
    k.put(p.x, y, p.z, 0, () => drawLandmark(k, p.id, story.tier));
    solids.push({ x: p.x, z: p.z, w: p.w, d: p.d, turn: 0, y, h: p.h, id: p.id });
    if (p.id === 'market') {
      // The hall is open at the front; its posts and counters are not.
      nav.block(p.x, p.z, 8.4, 4.8);
    } else if (p.id === 'castle') {
      nav.block(p.x, -20.5, 16, 10.6);
      for (const s of [-1, 1]) nav.block(p.x + s * 2.3, -15.2, 2.6, 2.6);
    } else nav.block(p.x, p.z, p.w, p.d);
  }

  // ── plain houses ──
  const chimneys = new Set([0, 3, 6, 8, 11, 13]);
  HOUSES.forEach(([x, z, turn, floors], i) => {
    const w = k.range(3.6, 4.4);
    const d = k.range(3.3, 3.9);
    const top = k.house(x, z, { y: land(x, z + 1.6), turn, w, d, floors, smoke: chimneys.has(i), awning: i % 3 ? null : k.pick(PALETTE.cloth) });
    solid(x, z, w, d, turn, top);
    if (story.plague && i % 2 === 0) quarantine(k, x, land(x, z + 1.6), z, turn, w, d);
  });

  walls(k);
  quay(k, nav);
  square(k, nav, solids);
  stairs(k);
  for (const [x, z] of LAMPS) { k.lampPost(x, z, land(x, z)); nav.post(x, z, .15); }
  props(k, nav, solids);
  countryside(k);
  if (story.festival) festival(k);
  if (story.plague) plague(k, nav);
  if (story.buried) buried(k, nav);
  if (story.inquisition) inquisition(k);

  // Whatever was put down, these spots and doorsteps stay open.
  nav.seal(SPAWN);

  const group = k.finish();
  dress(group);
  const ground = buildLand(story.season);
  const skins = townSkins();
  for (const name of ['cobble', 'grass'] as const) {
    const mesh = new THREE.Mesh(ground[name], skins[name]);
    mesh.receiveShadow = true;
    mesh.name = `land ${name}`;
    group.add(mesh);
  }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 260).rotateX(-Math.PI / 2).translate(0, 0, -20), skins.water);
  sea.name = 'sea';
  group.add(sea);
  group.add(...forest(story.season));
  const hall = place('guildhall');
  const at = CREST[story.tier];
  const crest = new THREE.Mesh(new THREE.PlaneGeometry(at.size, at.size), spriteMaterial('assets/sprites/crest.png'));
  crest.position.set(hall.x + at.x, land(hall.door.x, hall.door.z) + at.y + at.size * .48, hall.z + at.z);
  crest.name = 'crest';
  group.add(crest);
  if (import.meta.env?.DEV) for (const s of [SPAWN, MERCHANT_SPOT, ...FRIEND_SPOTS, ...STRAY_SPOTS, ...PLACES.map(p => p.door)]) if (!nav.free(s.x, s.z)) console.warn('Town: nobody can stand at', JSON.stringify(s));
  return { group, nav, solids };
}

function walls(k: Kit): void {
  WALLS.forEach(([x, z], i) => {
    const y = land(x, z);
    k.tower(x, z, y, 2, 6, i % 2 ? '#5a5a88' : '#8c4a48');
    if (i === WALLS.length - 1) return;
    const [bx, bz] = WALLS[i + 1];
    const length = Math.hypot(bx - x, bz - z);
    const n = Math.max(1, Math.round(length / 4.2));
    // Short stretches, so the wall follows the hill.
    for (let s = 0; s < n; s++) {
      const ax = x + (bx - x) * s / n;
      const az = z + (bz - z) * s / n;
      const cx = x + (bx - x) * (s + 1) / n;
      const cz = z + (bz - z) * (s + 1) / n;
      k.rampart(ax, az, cx, cz, 3.4, Math.min(land(ax, az), land(cx, cz)));
    }
  });
}

function quay(k: Kit, nav: Nav): void {
  k.box('stone', '#8d8290', 60.6, 3.4, 1, .6, -2.4, QUAY);
  k.box('stone', '#b5a8a8', 60.6, .28, 1.5, .6, .9, QUAY - .1);
  for (const { x, long } of PIERS) {
    k.box('plank', PALETTE.wood, PIER_W, .25, long, x, .75, QUAY + long / 2);
    for (let i = 0; i < long; i++) k.box('plank', i % 2 ? '#74503e' : '#9c7050', PIER_W + .1, .1, .82, x, .96, QUAY + .5 + i);
    for (let i = 0; i < long / 2.4; i++) for (const s of [-1, 1]) k.box('flat', '#4e3834', .3, 2.9, .3, x + s * PIER_W / 2, -1.5, QUAY + 1.4 + i * 2.4);
    k.lampPost(x + PIER_W / 2 - .2, QUAY + long - .6, 1, 1.8);
    nav.post(x + PIER_W / 2 - .2, QUAY + long - .6, .1);
    k.crate(x - PIER_W / 2 + .5, QUAY + long - 1, 1.02, .7);
    k.barrel(x - PIER_W / 2 + .5, QUAY + long - 2, 1.02, .75);
    nav.block(x - PIER_W / 2 + .4, QUAY + long - 1.5, .5, 1.8);
  }
  for (const x of [-27, -22.6, -15.6, -13, -5, -1.6, 6.6, 9.6, 18, 22, 27]) {
    k.cone('flat', PALETTE.iron, .24, .55, 8, x, 1.1, QUAY - .3, 0, .2);
    k.cone('flat', PALETTE.iron, .3, .14, 8, x, 1.6, QUAY - .3, 0, .3);
  }
}

/** The middle of town: paving in rings, the well, the old tree and its bench. */
function square(k: Kit, nav: Nav, solids: Solid[]): void {
  const y = land(0, 2);
  const ring = (inner: number, outer: number, tint: string, lift: number) => k.add('flag', new THREE.RingGeometry(inner, outer, 40, 1), tint, Kit.m(.6, y + lift, 1.8, -Math.PI / 2));
  ring(.01, 1.5, '#c8b8b0', .05); ring(1.5, 1.85, '#7d7084', .05); ring(1.85, 3.9, '#b3a2a4', .05); ring(3.9, 4.3, '#7d7084', .05); ring(4.3, 5.3, '#bfae9f', .05);

  // The well where the old woman watches the cats go by.
  k.put(-6.6, y, 5.2, 0, () => {
    k.cone('stone', PALETTE.stoneLight, 1.02, .8, 10, 0, 0, 0, 0, .95);
    k.cone('flat', '#22304a', .72, .06, 10, 0, .78, 0, 0, .72);
    for (const s of [-1, 1]) k.box('flat', PALETTE.timber, .16, 2.1, .16, s * .95, 0, 0);
    k.box('flat', PALETTE.timber, 2.1, .16, .16, 0, 1.6, 0);
    k.gable(2, 1.5, .8, 2, '#8c4a48', '#8a6248', .2);
    k.cone('plank', PALETTE.wood, .2, .34, 8, .1, 1, 0, 0, .25);
  });
  nav.post(-6.6, 5.2, .95);
  const old = { x: 7, z: 3.2 };
  k.tree(old.x, old.z, land(old.x, old.z), 1.15, 'leaf');
  k.cone('stone', PALETTE.stoneLight, 1.1, .4, 10, old.x, y, old.z, 0, 1.05);
  nav.post(old.x, old.z, 1);
  k.bench(old.x - .2, old.z + 1.5, 1.8, 0, y);
  nav.block(old.x - .2, old.z + 1.5, 1.8, .4);
  solids.push({ ...old, w: 2.4, d: 2.4, turn: 0, y, h: 4.6 });

  // Stalls spill out of the market hall towards the square.
  const stalls: [number, number, number, string][] = [[17.8, .7, -.25, '#3f6d9c'], [19.4, -4.6, -.1, '#5a8a50'], [13.4, 5.6, .1, '#c0453a'], [9.8, 6.8, .2, '#d99a30'], [-10, 6.6, -.12, '#5a8a50'], [-13.6, 6.2, .1, '#a04a7c']];
  for (const [x, z, turn, cloth] of stalls) {
    k.stall(x, z, turn, cloth, land(x, z));
    nav.block(x, z, 2.7, 1.9, turn);
    k.basket(x - 1.7, z + .5, land(x, z)); nav.post(x - 1.7, z + .5, .3);
  }

  // Low wall and planters along the top of the harbour steps.
  for (const [a, b] of [[-13, -8.2], [6.4, 11.6]] as const) {
    k.box('stone', '#a89ca6', b - a, 1.5, .6, (a + b) / 2, .5, 8.6);
    k.box('stone', PALETTE.stoneLight, b - a + .2, .16, .8, (a + b) / 2, 2, 8.6);
    for (let x = a + .8; x < b; x += 1.5) k.bush(x, 8.6, 2.05, .62);
    nav.block((a + b) / 2, 8.6, b - a, .7);
  }
  for (let i = 0; i < 5; i++) {
    const z = 7.9 + i * .68;
    k.box('stone', i % 2 ? '#a89ca2' : '#c4b8b4', 14.4, .5, .66, -.9, land(-.9, z - .34) - .47, z);
  }
}

/** Broad steps up both sides of the guildhall. */
function stairs(k: Kit): void {
  for (const x of [-5.9, 5.9, -10.4, 11]) for (let i = 0; i < 13; i++) {
    const z = -4.6 - i * .66;
    if (Math.abs(x) > 8 && z > -7.4) continue;
    k.box('stone', i % 2 ? '#a2969e' : '#b8abab', x > 8 || x < -8 ? 2.6 : 2.3, .5, .5, x, land(x, z) - .4, z);
  }
  k.floor('flag', '#b8aaa6', 8, 3.2, -12.2, land(-12, -12.4) + .08, -12.2);
  k.floor('flag', '#a89aa2', 6.5, 3, 15, land(15, -12.8) + .1, -12.6);
}

function props(k: Kit, nav: Nav, solids: Solid[]): void {
  const at = (x: number, z: number) => land(x, z);
  const barrels: [number, number][] = [[-8.6, -.2], [-8.5, .8], [-16.6, -.4], [8.2, -2.4], [17.4, -6.4], [-15.2, 9.6], [-14.4, 10.2], [16.6, 9.4], [4.9, -5.4], [-23.6, 4.9], [21.4, 3.6]];
  for (const [x, z] of barrels) { k.barrel(x, z, at(x, z), .9); nav.post(x, z, .4); }
  const crates: [number, number, number][] = [[-14.6, 11.4, 2], [-13.6, 11.6, 1], [11, 11.8, 2], [12, 12, 1], [-1.8, 13.8, 1], [7.4, -2, 1], [24.4, 11.8, 2]];
  for (const [x, z, n] of crates) { for (let i = 0; i < n; i++) k.crate(x + i * .08, z, at(x, z) + i * .85); nav.post(x, z, .55); }
  // Tables outside the tavern.
  for (const [x, z] of [[-10.2, 1.7], [-16, 2.6]] as const) {
    k.table(x, z, 1.6, .9, at(x, z)); k.bench(x, z + .85, 1.6, 0, at(x, z)); k.bench(x, z - .85, 1.6, 0, at(x, z));
    k.candle(x, at(x, z) + .87, z, .22, .7);
    nav.block(x, z, 1.7, 2.2);
  }
  // Hand cart in the market.
  k.put(11.4, at(11.4, 2.6), 2.6, .5, () => {
    k.box('plank', PALETTE.woodLight, 1.7, .5, 1, 0, .5, 0);
    for (const s of [-1, 1]) k.add('flat', new THREE.CylinderGeometry(.45, .45, .1, 10), PALETTE.woodDark, Kit.m(-.2, .45, s * .58, Math.PI / 2));
    k.box('flat', PALETTE.wood, 1.2, .1, .1, 1.3, .62, .4); k.box('flat', PALETTE.wood, 1.2, .1, .1, 1.3, .62, -.4);
    for (let i = 0; i < 7; i++) k.ball('flat', k.shade('#e08a30'), .26, -.5 + (i % 4) * .33, 1.05, i < 4 ? -.2 : .2);
  });
  nav.post(11.4, 2.6, .9);
  // Fishing nets drying on the quay.
  for (const x of [-24.6, 7.8]) {
    for (const s of [-1, 1]) k.box('flat', PALETTE.woodDark, .12, 1.9, .12, x + s * 1.3, 1, 12.2);
    for (let i = 0; i < 6; i++) k.box('flat', '#b8a888', .05, 1.5, .05, x - 1.1 + i * .44, 1.3, 12.2, 0, 0, .25);
    for (let i = 0; i < 6; i++) k.box('flat', '#b8a888', .05, 1.5, .05, x - 1.1 + i * .44, 1.3, 12.2, 0, 0, -.25);
    nav.block(x, 12.2, 2.8, .3);
  }
  // Churchyard west of the cathedral steps.
  for (let i = 0; i < 9; i++) {
    const x = -21 + (i % 3) * 1.9 + (Math.floor(i / 3) % 2) * .7;
    const z = -11 + Math.floor(i / 3) * 1.6;
    k.box('stone', k.shade('#a8a0b0', .04), .62, .85, .2, x, at(x, z) - .05, z, k.range(-.12, .12), k.range(-.2, .2), k.range(-.1, .1));
    k.cone('stone', '#a8a0b0', .31, .2, 8, x, at(x, z) + .78, z, 0, .1);
  }
  nav.block(-18.6, -9.4, 7.6, 5);
  k.fence(-22.2, -6.9, -15.2, -6.9, at(-18, -6.9)); k.fence(-15.2, -12, -15.2, -6.9, at(-15.2, -9.6));

  const trees: [number, number, number, ('leaf' | 'pine')?][] = [
    [-16.2, -7.8, 1, 'leaf'], [-22.8, -13, 1.2, 'pine'], [-26.4, -14, 1.1], [-26, -17.4, 1.2, 'pine'], [20.2, -8.8, .9, 'leaf'], [27.6, 1.4, 1, 'leaf'], [24, -16.6, 1.2, 'pine'],
    [28.8, -4.6, 1, 'leaf'], [-28, 4.6, 1, 'leaf'], [9.6, -12.4, .95, 'leaf'], [-27.6, 12.6, .8, 'leaf'], [28.6, 12.8, .9, 'leaf'], [8.8, -17, 1, 'pine'],
  ];
  for (const [x, z, s, kind] of trees) {
    k.tree(x, z, at(x, z), s, kind);
    nav.post(x, z, .4);
    solids.push({ x, z, w: 2.4 * s, d: 2.4 * s, turn: 0, y: at(x, z), h: 4.2 * s });
  }
  for (const [x, z] of [[-2.9, -5.6], [2.9, -5.6], [-8.8, -5.4], [-26.6, 6], [22.4, 12.6], [15.4, 8.6], [21.4, -10.6]] as const) { k.bush(x, z, at(x, z), .9); nav.post(x, z, .5); }

  // Washing across the lanes.
  for (const [ax, bx, z, y] of [[-21.6, -17, .4, 4.4], [20.8, 25, 3, 4.2]] as const) {
    const ground = at(ax, z);
    k.box('flat', '#d8ccb8', bx - ax, .05, .05, (ax + bx) / 2, ground + y, z);
    for (let i = 0; i < 5; i++) k.box('flat', k.pick([...PALETTE.cloth, '#f0e4cc', '#f0e4cc']), .55, k.range(.6, .95), .05, ax + .5 + i * (bx - ax - 1) / 4, ground + y - .85, z);
  }
}

/** Farms, fields and a road, seen over the walls. */
function countryside(k: Kit): void {
  for (const [x, z, turn] of [[41, -6, .3], [46, -13, .8], [-60, -2, -.2], [-62, -16, .4], [38, -46, .2], [-20, -52, 0]] as const) k.house(x, z, { y: land(x, z + 1), turn, w: 4.2, d: 3.4, floors: 2, smoke: turn > 0 });
  // A lonely chapel on the ridge gives the horizon something to look at.
  k.put(22, land(22, -56), -56, .2, () => {
    k.box('stone', '#a89ca6', 6, 5, 4, 0, -2, 0); k.gable(6, 4, 2.6, 3, '#5a5a88', '#a89ca6');
    k.box('stone', '#a89ca6', 2.4, 9, 2.4, -3.6, -2, 0); k.cone('roof', '#5a5a88', 2, 3.6, 4, -3.6, 7, 0, Math.PI / 4);
    k.window(.8, 1.4, .6, 1, 2.05, 0, .3); k.window(.7, 1.4, -3.6, 4.6, 1.25, 0, .3);
  }, 1.4);
  // Bridge over the river.
  k.put(-40.5, 1.4, -9, .1, () => { k.box('stone', '#a89ca6', 15, .7, 3); for (const s of [-1, 1]) k.box('stone', '#b8acb4', 15, .7, .4, 0, .7, s * 1.4); for (const x of [-4, 0, 4]) k.box('stone', '#8d8290', 1.2, 4, 3, x, -3.6, 0); });
}

function forest(season: Season): THREE.Object3D[] {
  const paint = (g: THREE.BufferGeometry, tint: string) => {
    const c = new THREE.Color(tint);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    return g.index ? g.toNonIndexed() : g;
  };
  const join = (parts: THREE.BufferGeometry[]) => {
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) {
      const total = parts.reduce((sum, p) => sum + p.attributes[name].array.length, 0);
      const out = new Float32Array(total);
      let o = 0;
      for (const p of parts) { out.set(p.attributes[name].array as Float32Array, o); o += p.attributes[name].array.length; }
      g.setAttribute(name, new THREE.BufferAttribute(out, 3));
    }
    return g;
  };
  const bark = '#54383a';
  const bare = season === 'winter';
  const leaf = join(bare
    ? [paint(new THREE.CylinderGeometry(.1, .22, 2.6, 4).translate(0, 1.3, 0), bark), ...[-.7, 0, .7].map((r, i) => paint(new THREE.CylinderGeometry(.04, .12, 2, 3).translate(0, 1, 0).rotateZ(r).rotateY(i * 2).translate(0, 1.8, 0), bark))]
    : [paint(new THREE.CylinderGeometry(.18, .22, 1.8, 4).translate(0, .9, 0), bark), ...[[0, 2.7, 0, 1.25], [.8, 2.2, .3, .9], [-.7, 2.3, -.3, .95]].map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, 0).translate(x, y, z), '#ffffff'))]);
  const pine = join([paint(new THREE.CylinderGeometry(.16, .2, 1, 4).translate(0, .5, 0), bark), ...[0, 1, 2].map(i => paint(new THREE.ConeGeometry(1.4 - i * .35, 1.8, 6).translate(0, 1.7 + i * 1.05, 0), '#ffffff'))]);
  const k = new Kit(77);
  const spots: Record<'leaf' | 'pine', THREE.Matrix4[]> = { leaf: [], pine: [] };
  for (let i = 0; i < 1500 && spots.leaf.length + spots.pine.length < 430; i++) {
    const x = k.range(-96, 96);
    const z = k.range(-88, 14);
    if (((x - .6) / 36) ** 4 + ((z + 7) / 29) ** 4 < 1 || (x > 40 && x < 76 && z > -32) || Math.hypot(x - 21, z + 56) < 8 || Math.hypot(x + 60, z + 8) < 9) continue;
    const y = land(x, z);
    if (y < 1.2) continue;
    const s = k.range(.9, 1.7);
    const kind = k.rand() < .45 - .1 * Math.sin(x * .1) ? 'pine' : 'leaf';
    spots[kind].push(new THREE.Matrix4().makeRotationY(k.range(0, 6)).scale(new THREE.Vector3(s, s * k.range(.9, 1.2), s)).setPosition(x, y - .1, z));
  }
  return (['leaf', 'pine'] as const).map(kind => {
    const mesh = new THREE.InstancedMesh(kind === 'leaf' ? leaf : pine, townSkins().flat, spots[kind].length);
    mesh.name = `forest ${kind}`;
    spots[kind].forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, kind === 'pine' ? k.shade(season === 'autumn' ? '#4f6a4a' : '#3a6650', .04) : bare ? new THREE.Color('#ffffff') : k.shade(k.pick(SEASON_COLORS[season].leaves), .05));
    });
    return mesh;
  });
}

// ── chapters of the story ──

/** Red crosses and boards on the doors of sick houses. */
function quarantine(k: Kit, x: number, y: number, z: number, turn: number, w: number, d: number): void {
  k.put(x, y, z, turn, () => {
    for (const r of [-.8, .8]) k.box('flat', '#d8342c', .2, 1.3, .08, -w * .22, .1, d / 2 + .16, 0, 0, r);
    for (const h of [.35, 1.05]) k.box('plank', PALETTE.woodLight, 1.3, .18, .1, -w * .22, h, d / 2 + .22, 0, 0, .1 * (h > 1 ? -1 : 1));
  });
}
function plague(k: Kit, nav: Nav): void {
  for (const [x, z] of [[-7.4, -2.4], [7.4, -2.6], [-8.6, 10.8], [16.2, 11]] as const) {
    const y = land(x, z);
    k.cone('flat', PALETTE.iron, .3, .7, 8, x, y, z, 0, .5);
    for (let i = 0; i < 4; i++) k.add('glow', new THREE.ConeGeometry(.2, .8, 5), i % 2 ? '#b8e060' : '#78b040', Kit.m(x - .2 + i * .13, y + 1, z + (i % 2) * .15));
    k.put(x, y, z, 0, () => k.light(0, 1, 0, 1.2, 5, '#a8e060'));
    k.smoke(x, y + 1.6, z);
    nav.post(x, z, .45);
  }
  // A roped-off cart of straw.
  k.put(-11, land(-11, 3.6), 3.8, .3, () => {
    k.box('plank', PALETTE.wood, 2, .5, 1.1, 0, .5, 0); k.box('flat', '#c9a85a', 1.8, .5, 1, 0, .95, 0, 0, 0, .06);
    for (const s of [-1, 1]) k.add('flat', new THREE.CylinderGeometry(.5, .5, .1, 10), PALETTE.woodDark, Kit.m(0, .5, s * .6, Math.PI / 2));
  });
  nav.post(-11, 3.8, 1);
}

function festival(k: Kit): void {
  const line = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
    const n = Math.round(Math.hypot(bx - ax, bz - az) / .75);
    const turn = Math.atan2(-(bz - az), bx - ax);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const y = ay + (by - ay) * t - Math.sin(t * Math.PI) * 1.1;
      k.box('flat', '#e8dcc0', .78, .05, .05, x, y, z, 0, turn);
      const flag = new THREE.BufferGeometry();
      flag.setAttribute('position', new THREE.Float32BufferAttribute([-.26, 0, 0, .26, 0, 0, 0, -.62, 0], 3));
      k.add('flat', flag, PALETTE.cloth[i % 5], Kit.m(x, y, z, 0, turn));
      if (i % 5 === 2) {
        k.ball('glow', i % 2 ? '#ffb850' : '#ff8a5a', .24, x, y - .45, z);
        k.put(x, land(x, z), z, 0, () => k.light(0, 2.4, 0, .7, 4.5, i % 2 ? '#ffb850' : '#ff8a5a'));
      }
    }
  };
  line(-3.6, 6.4, -6.2, -11, 7, -1.6); line(3.6, 6.4, -6.2, 9.4, 6.6, -2.6);
  line(-7.6, 4.2, 5.4, 3.6, 4.2, -.8); line(3.6, 4.2, -.8, 7.8, 4.4, 5.8);
  line(-7.6, 4.2, 5.4, -14, 3.8, 12.8); line(7.8, 4.4, 5.8, 15.4, 3.8, 13);
  line(-4.4, 3.8, 12.8, 8.4, 3.8, 12.8);
  // Garlands on the well and a ribbon pole.
  k.box('flat', '#f0e4cc', .16, 4.8, .16, 3.6, land(3.6, 8), 7.6);
  for (let i = 0; i < 8; i++) k.box('flat', PALETTE.cloth[i % 5], .1, 3.6, .04, 3.6 + Math.sin(i * .785) * .8, land(3.6, 8) + 1.1, 7.6 + Math.cos(i * .785) * .8, -Math.cos(i * .785) * .42, 0, Math.sin(i * .785) * .42);
}

/** The Long Winter: drifts against every wall and a cat made of snow. */
function buried(k: Kit, nav: Nav): void {
  const snow = '#dfe8f6';
  const drift = (x: number, z: number, s: number) => k.add('flat', new THREE.IcosahedronGeometry(1, 1).scale(1.5 * s, .62 * s, .95 * s), snow, Kit.m(x, land(x, z) + .04, z, 0, k.range(0, 3)));
  for (const p of PLACES) for (const s of [-1, 1]) drift(p.x + s * (p.w / 2 - .4), p.z + p.d / 2 + .3, k.range(.8, 1.15));
  for (const [x, z] of HOUSES) { drift(x + 1.6, z + 2, k.range(.8, 1.2)); drift(x - 2.2, z + 1, 1); }
  for (const [x, z] of LAMPS) drift(x + .3, z + .1, .5);
  for (let i = 0; i < 14; i++) drift(k.range(-27, 28), 14.6, k.range(.6, .9));
  const x = 3.6;
  const z = 7.4;
  k.put(x, land(x, z), z, -.2, () => {
    k.ball('flat', snow, .72, 0, .55, 0, 1); k.ball('flat', snow, .5, 0, 1.45, 0, 1);
    for (const s of [-1, 1]) { k.cone('flat', snow, .2, .4, 4, s * .27, 1.75, 0, Math.PI / 4); k.box('flat', '#1c1a26', .1, .12, .08, s * .18, 1.5, .46); }
    k.box('flat', '#e08a3c', .1, .08, .1, 0, 1.36, .5);
    k.box('flat', '#c0453a', .95, .2, .95, 0, 1.02, 0); k.box('flat', '#c0453a', .24, .6, .1, .3, .5, .6);
    k.ball('flat', snow, .28, .7, .3, -.3, 1);
  });
  nav.post(x, z, .7);
}

/** Long pale banners with a black cross while the Inquisitor is in town. */
function inquisition(k: Kit): void {
  const cloth = (x: number, y: number, z: number, h: number) => {
    k.box('flat', PALETTE.woodDark, 1.4, .1, .1, x, y + h, z);
    k.box('flat', '#ece4dc', 1.15, h, .07, x, y, z);
    k.box('flat', '#2a2028', .18, h * .6, .09, x, y + h * .22, z);
    k.box('flat', '#2a2028', .75, .18, .09, x, y + h * .58, z);
    k.box('flat', '#8f1f2a', 1.15, .2, .09, x, y, z);
  };
  const c = place('cathedral');
  const base = land(c.door.x, c.door.z);
  for (const s of [-1, 1]) cloth(c.x + 3.2 + s * 3.4, base + .6, c.z + 4.9, 3.4);
  for (const [x, z] of [[-2.9, 6.4], [2.6, 5.8], [-6.6, -2.6], [6.4, -2.6], [-9, 12.2], [10, 11.4]] as const) {
    const y = land(x, z);
    k.box('flat', PALETTE.timber, .16, 4.3, .16, x, y, z - .1);
    cloth(x, y + 1.5, z, 2.6);
  }
}

export { floorAt };
