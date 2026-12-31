import * as THREE from 'three';
import type { Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import type { Mood } from '../mood';
import { shared } from '../materials';
import { Air, cathedral, fade, farHouse, finishPlain, Patches, SideBoard } from '../props/sideview';
import { world3d } from '../engine';

export interface CourierPiece { x: number; lane: number; kind?: string; active?: boolean; collected?: boolean }
export interface CourierLive {
  /** Pixels run so far, and the share of the whole run (0..1). */
  distance: number;
  progress: number;
  catY: number;
  obstacles: readonly CourierPiece[];
  fish: readonly CourierPiece[];
}

/** One stretch of street. A whole number of tiles long, so the paving never shows a seam. */
const LENGTH = 50;
/** Things in the way are painted with this, and nothing else on the street is. */
const DANGER = '#e8402c';
const WARN = new THREE.Color('#ff2a14');
const PRIZE = new THREE.Color('#ffc23c');
const SHADE = new THREE.Color('#000000');

/** A dusk run along the quay: the street stands still in the 3D world and the camera runs. */
export function courierStage(options: { lanes: number[]; laneHeight: number; catX: number; mood?: Partial<Mood>; live: () => CourierLive }): { stage: Stage; origin: () => { x: number; y: number } } {
  const { lanes, laneHeight, catX, live } = options;
  const season = options.mood?.season;
  const board = new SideBoard(25, 195, lanes[1], .38);
  const back = board.z(lanes[0] - laneHeight / 2);
  const front = board.z(lanes[2] + laneHeight / 2);
  const house = back - 1.5;
  const root = new THREE.Group();
  const lights: [number, number, number, number][] = [];

  // ── the ground: paving, three lanes, the quay and the water ──
  const ground = new Kit(5, season);
  ground.floor('stone', '#6b6072', LENGTH * 3, front - back + 6, LENGTH / 2, -.02, (front + back) / 2 - 1.4);
  lanes.forEach((y, i) => {
    const z = board.z(y);
    const d = board.z(y + laneHeight / 2) - board.z(y - laneHeight / 2);
    ground.floor('cobble', ['#a3a6bd', '#a9a8bc', '#a3a6bd'][i], LENGTH * 3, d, LENGTH / 2, .02, z);
    for (const e of [-1, 1]) ground.box('stone', '#d8c8b8', LENGTH * 3, .1, .5, LENGTH / 2, 0, z + e * (d / 2 + .1));
  });
  const quay = front + 1.6;
  ground.box('stone', '#a698a0', LENGTH * 3, 2.4, 1, LENGTH / 2, -2.2, quay);
  ground.add('water', new THREE.PlaneGeometry(LENGTH * 3, 44), '#ffffff', Kit.m(LENGTH / 2, -1.3, quay + 22, -Math.PI / 2));

  // ── two different stretches of shops, used over and over ──
  const strips = [strip(21, 0), strip(34, 1)];
  const copies: { mesh: THREE.Group; slot: number }[] = [];
  strips.forEach((g, i) => {
    for (let k = -1; k <= 1; k++) { const c = k === -1 ? g : g.clone(); copies.push({ mesh: c, slot: k * 2 + i }); root.add(c); }
  });

  function strip(seed: number, which: number): THREE.Group {
    const kit = new Kit(seed, season);
    const lamp = (x: number, z: number, power = 1, radius = 8) => lights.push([x + which * LENGTH / 2, z, power, radius]);
    const sign = (x: number, tint: string, shape: 'mug' | 'loaf' | 'boot' | 'key') => {
      const z = house + .75;
      kit.box('flat', PALETTE.iron, .1, .1, .9, x, 3.05, z - .3);
      kit.box('plank', tint, 1, .86, .12, x, 2.05, z);
      if (shape === 'mug') { kit.box('flat', PALETTE.gold, .36, .44, .06, x - .06, 2.25, z + .08); kit.box('flat', PALETTE.gold, .14, .22, .06, x + .22, 2.35, z + .08); }
      if (shape === 'loaf') for (const a of [-.2, 0, .2]) kit.ball('flat', PALETTE.gold, .19, x + a, 2.46, z + .06);
      if (shape === 'boot') { kit.box('flat', PALETTE.gold, .2, .5, .06, x - .1, 2.24, z + .08); kit.box('flat', PALETTE.gold, .4, .18, .06, x + .02, 2.24, z + .08); }
      if (shape === 'key') { kit.box('flat', PALETTE.gold, .1, .5, .06, x, 2.2, z + .08); kit.ball('flat', PALETTE.gold, .16, x, 2.7, z + .06); kit.box('flat', PALETTE.gold, .22, .1, .06, x + .1, 2.24, z + .08); }
    };
    const shop = (x: number, o: { w: number; floors: number; roof: number; awning?: string; turn?: boolean; wall?: number }) => {
      const d = 3.6;
      kit.house(x, house - (o.turn ? o.w : d) / 2 - .2, { w: o.w, d, floors: o.floors, turn: 0, awning: o.awning ?? null, roof: PALETTE.roof[o.roof], wall: PALETTE.plaster[o.wall ?? 0], smoke: false });
      if (o.awning) for (let i = 0; i < 7; i++) kit.box('flat', i % 2 ? '#f3e6cc' : o.awning, .29, .07, 1.25, x + o.w * .2 - .87 + i * .29, 1.62, house + .45, .42);
    };
    const boxes = (x: number, w: number) => {
      kit.box('plank', PALETTE.woodDark, w, .3, .4, x, 0, house + .3);
      for (let i = 0; i < w * 4; i++) kit.ball('flat', kit.shade(kit.pick(season === 'winter' ? ['#5f7a5c', '#6d8a68'] : ['#e88fb0', '#f0d070', '#7a9a50', '#c8607a'])), .17, x - w / 2 + (i + .5) / 4, .42, house + .35 + kit.range(-.1, .1));
    };
    const post = (x: number) => { kit.lampPost(x, back - .75, 0, 2.7); lamp(x, back + .6, 1.35, 11); };
    const wall = (x: number, w: number) => {
      kit.box('stone', '#9a8f9c', w, 1.7, .5, x, 0, house - .5);
      kit.box('roof', '#8c4a48', w + .1, .2, .8, x, 1.7, house - .5);
    };
    const garland = (x0: number, x1: number, y: number) => {
      const n = Math.round((x1 - x0) / .55);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const X = x0 + (x1 - x0) * t;
        const Y = y - Math.sin(t * Math.PI) * .7;
        kit.box('flat', PALETTE.cloth[i % 5], .3, .34, .04, X, Y - .34, house + 1, 0, 0, .1);
        if (i % 3 === 1) kit.box('window', new THREE.Color(.3, .9, 0), .16, .2, .16, X + .25, Y - .3, house + 1.02);
      }
    };
    if (which === 0) {
      shop(2.3, { w: 4, floors: 2, roof: 0, awning: '#3f6d9c' }); sign(.6, '#3b2c33', 'loaf'); boxes(3.1, 1.2);
      shop(6.6, { w: 3.7, floors: 1, roof: 3, awning: '#5a8a50', wall: 2 }); sign(8.1, '#4a2f38', 'boot');
      wall(10.8, 4.2); kit.tree(10.9, house - 2.6, 0, 1.25, 'leaf'); boxes(10.4, 2.2);
      shop(15.2, { w: 4.2, floors: 3, roof: 2, wall: 4 }); sign(13.6, '#38304a', 'mug');
      shop(19.6, { w: 3.8, floors: 2, roof: 6, awning: '#d99a30', wall: 5 }); sign(21.2, '#3b2c33', 'key');
      wall(23.4, 3); kit.bush(23.2, house - 1.4, .9, 1.5);
      post(4.6); post(12.9); post(21.9);
      garland(4.7, 12.9, 3.1);
      kit.bench(9.4, back - .9, 1.7);
    } else {
      // The old gate: the street's tall landmark, with the far town through its arch.
      for (const a of [-1, 1]) kit.tower(4.2 + a * 2.7, house - 2, 0, 1.25, 4.6, '#6a5575');
      kit.box('stone', PALETTE.stone, 4, 1.8, 1.6, 4.2, 2.9, house - 2);
      for (let i = 0; i < 4; i++) kit.box('stone', '#b5a8a8', .6, .5, 1.7, 2.7 + i, 4.7, house - 2);
      kit.banner(4.2, 1.9, house - 1.1, '#3f6d9c', 1, 1.9);
      shop(10.4, { w: 4.1, floors: 2, roof: 1, awning: '#a04a7c', wall: 3 }); sign(8.5, '#38304a', 'mug'); boxes(11.4, 1.2);
      kit.stall(14.9, house - .6, 0, '#5a8a50'); lamp(15.2, house + 1.4, .9, 6);
      kit.tree(15.6, house - 4, 0, 1.4, 'leaf');
      shop(18.8, { w: 3.6, floors: 1, roof: 5, wall: 1 }); sign(20.3, '#4a2f38', 'loaf');
      shop(22.9, { w: 3.7, floors: 3, roof: 4, wall: 0 }); boxes(23.8, 1.1);
      post(1); post(8); post(16.9); post(24.4);
      garland(17, 24.3, 3.2);
    }
    // Quay side: only low things, because tall ones would lean over the lowest lane.
    for (let i = 0; i < 3; i++) {
      const x = 2.5 + i * 8.3;
      kit.box('stone', '#c0b2b4', .62, .5, .62, x, .1, quay);
      kit.box('window', new THREE.Color(.3, .85, 0), .4, .4, .4, x, .6, quay);
      kit.box('flat', PALETTE.iron, .5, .1, .5, x, 1, quay);
      lamp(x, quay - .3, 1.15, 10);
      kit.cone('flat', PALETTE.woodDark, .16, 1.5, 6, x + 4, -1.6, quay + .9, 0, .16);
    }
    boat(kit, which ? 7 : 15, quay + 5.5, .12, which === 0); lamp(which ? 8 : 16, quay + 6, .9, 6);
    boat(kit, which ? 19 : 4.5, quay + 10.5, -.2, which === 1); lamp(which ? 20 : 5.5, quay + 11, .9, 6);
    return finishPlain(kit);
  }

  // Lamp light of three stretches side by side; the picture is moved along with the street.
  for (let k = -1; k <= 1; k++) for (const [x, z, power, radius] of lights) ground.light(x + k * LENGTH, 2, z, power, radius);
  // A little warmth down the middle, so what runs there is never lost in the dark.
  for (let k = -1; k <= 1; k++) for (let x = 3; x < LENGTH; x += 6) for (const y of lanes) ground.light(x + k * LENGTH, 1, board.z(y), .5, 8, '#ffd8b8');
  // The runner's own lantern: wherever the cat is, the street is brightest.
  const lantern = ground.flame(0, 2, 0, 1.9, 7.5, '#ffc070');
  const floor = ground.finish();
  root.add(floor);
  const glowX = (floor.userData.glow as { rect: THREE.Vector4 }).rect.x;
  root.userData.glow = floor.userData.glow;

  // ── far roofs and the cathedral drift by more slowly ──
  const rows = new Kit(8, season);
  for (let r = 0; r < 2; r++) for (let x = -44; x < 118; x += rows.range(4.4, 5.6)) farHouse(rows, x + r * 2, board.y(262 - r * 22, -30 - r * 7), -30 - r * 7, rows.range(3.4, 4.8), rows.pick([1, 2, 2]));
  const coarse = ['plank', 'plaster', 'flat', 'stone'];
  const roofs = finishPlain(rows, coarse);
  const hill = new Kit(3, season);
  cathedral(hill, 5, board.y(250, -52), -52, .6);
  for (let x = -40; x < 60; x += hill.range(4, 5.4)) farHouse(hill, x, board.y(196 + hill.range(-8, 10), -48), -48, hill.range(3, 4.4), 1);
  for (const x of [-22, 27]) hill.tower(x, -50, board.y(190, -50), 1.4, 4, '#5f5a80');
  const far = finishPlain(hill, coarse);
  fade(roofs, '#7a6a94', .25);
  fade(far, '#7a6ca0', .5);
  root.add(roofs, far);
  const air = new Air();
  air.moon.x = 300; air.moon.y = 96; air.moon.r = 17; air.horizon = 210;
  air.veil(84, .16, .3);
  air.veil(100, .22, .4);
  root.add(air.group);

  // ── what the player must dodge: real things, painted red ──
  const pool = new Map<string, THREE.Mesh[]>();
  for (const kind of Object.keys(OBSTACLES)) {
    const kit = new Kit(77);
    OBSTACLES[kind](kit);
    const mesh = kit.finish().children[0] as THREE.Mesh;
    (kit.group.userData.glow as { texture: THREE.Texture }).texture.dispose();
    mesh.geometry.scale(1.14, 1.14, 1.14);
    mesh.castShadow = false;
    pool.set(kind, [mesh]);
    root.add(mesh);
  }
  const patches = new Patches(28);
  root.add(patches.mesh);

  const used = new Map<string, number>();
  const base = options.mood ?? {};
  let at = 0;
  let lit = -1;
  const hour = (p: number) => .5 + .5 * p;
  const relight = (p: number) => {
    stage.shadow!.center.x = at;
    const mood = { ...base, time: hour(p) };
    world3d.setMood(mood);
    air.light(mood);
  };
  const stage: Stage = {
    group: root, view: board.view, flames: ground.flames, mood: { ...base, time: hour(0), lamps: 1.15 },
    shadow: { center: new THREE.Vector3(0, 0, 0), size: Math.min(40, Math.max(20, window.innerWidth / window.innerHeight * 16 + 6)) },
    focus: { x: -20, y: -60, w: 430, h: 1000, dim: .28 },
    backdrop: '#1a1428',
    update: () => {
      const now = live();
      at = now.distance / board.unit;
      // Move each stretch of street to where the runner will see it next.
      const turn = Math.floor(at / LENGTH);
      for (const c of copies) {
        const x = c.slot * LENGTH / 2;
        c.mesh.position.x = x + Math.ceil((at - LENGTH - x) / (LENGTH * 3)) * LENGTH * 3;
      }
      floor.position.x = turn * LENGTH;
      shared.glowRect.value.x = glowX + turn * LENGTH;
      roofs.position.x = at * .55;
      far.position.x = at * .85;
      const step = Math.floor(now.progress * 50);
      if (step !== lit) { lit = step; relight(step / 50); }

      used.clear();
      patches.begin();
      lantern.position.set(at + board.x(catX) + .8, 1.8, board.z(now.catY + 17));
      patches.add(at + board.x(catX) - .1, .06, board.z(now.catY + 17), 2.1, 1.5, SHADE);
      for (const o of now.obstacles) {
        if (!o.active) continue;
        const list = pool.get(o.kind ?? '') ?? pool.get('block_crate')!;
        const key = pool.has(o.kind ?? '') ? o.kind! : 'block_crate';
        const n = used.get(key) ?? 0;
        used.set(key, n + 1);
        if (n >= list.length) { const extra = list[0].clone(); list.push(extra); root.add(extra); }
        // They arrive just past the playfield; on a wide screen that spot is in view.
        const s = Math.max(.01, Math.min(1, (424 - o.x) / 26, (o.x + 50) / 24));
        const x = at + board.x(o.x);
        const z = board.z(lanes[o.lane] + 12);
        list[n].visible = true;
        list[n].position.set(x, .05, z);
        list[n].scale.setScalar(s);
        patches.add(x, .06, z, 2.7 * s, 3.4 * s, WARN);
      }
      for (const [key, list] of pool) for (let i = used.get(key) ?? 0; i < list.length; i++) list[i].visible = false;
      for (const f of now.fish) {
        if (f.collected) continue;
        const s = Math.max(.01, Math.min(1, (424 - f.x) / 26));
        patches.add(at + board.x(f.x), .06, board.z(lanes[f.lane] + 12), 1.7 * s, 2.2 * s, PRIZE);
      }
      patches.end();
      air.update();
    },
    dispose: () => { air.dispose(); patches.dispose(); },
  };
  return { stage, origin: () => ({ x: board.homeX - live().distance, y: board.homeY }) };
}

function boat(kit: Kit, x: number, z: number, turn: number, sail: boolean): void {
  kit.put(x, -1.35, z, turn, () => {
    const hull = kit.shade('#8a5a40');
    const shape = new THREE.CylinderGeometry(1, .62, .8, 8, 1);
    kit.add('plank', shape, hull, new THREE.Matrix4().makeScale(2.1, 1, .85).setPosition(0, .3, 0));
    kit.add('flat', new THREE.CylinderGeometry(.86, .86, .1, 8, 1), '#3a2830', new THREE.Matrix4().makeScale(2.1, 1, .85).setPosition(0, .68, 0));
    for (const a of [-.8, .4]) kit.box('plank', PALETTE.woodLight, .35, .1, 1.4, a, .74, 0);
    kit.box('window', new THREE.Color(.3, .8, 0), .28, .34, .28, 1.5, .85, 0);
    if (!sail) return;
    kit.box('flat', PALETTE.woodDark, .12, 3, .12, -.2, .6, 0);
    kit.box('flat', '#e8d8b8', 1.5, .3, .3, -.2, 2.9, 0);
  });
}

/** Each is built from ONE surface, so a dodge costs one draw call. Roughly 1.3 wide, like the old sprites. */
const OBSTACLES: Record<string, (kit: Kit) => void> = {
  barrel_sprite: kit => {
    kit.cone('plank', '#c88a58', .5, .6, 10, 0, 0, 0, 0, .62); kit.cone('plank', '#c88a58', .62, .6, 10, 0, .6, 0, 0, .5);
    for (const y of [.14, .92]) kit.cone('plank', DANGER, .6, .18, 10, 0, y, 0, 0, .6);
    kit.cone('plank', '#6b4430', .44, .06, 10, 0, 1.18, 0, 0, .44);
  },
  block_crate: kit => {
    kit.box('plank', '#d09a60', 1.15, 1.1, 1.15);
    for (const a of [-1, 1]) { kit.box('plank', '#7a4a34', .16, 1.16, 1.2, a * .54, 0, 0); kit.box('plank', DANGER, 1.36, .17, .06, 0, .47, .6, 0, 0, a * .76); }
    kit.box('plank', '#7a4a34', 1.2, .14, 1.2, 0, 1.03, 0);
  },
  block_cart: kit => {
    kit.box('plank', '#b87c4c', 1.5, .5, 1, 0, .5, 0);
    kit.box('plank', DANGER, 1.4, .3, .9, 0, .98, 0);
    kit.box('plank', DANGER, .9, .22, .7, -.1, 1.24, 0);
    for (const a of [-.45, .45]) kit.add('plank', new THREE.CylinderGeometry(.42, .42, .12, 10), '#5a3a30', Kit.m(a, .42, .56, Math.PI / 2));
    for (const a of [-.45, .45]) kit.add('plank', new THREE.CylinderGeometry(.14, .14, .16, 6), DANGER, Kit.m(a, .42, .58, Math.PI / 2));
  },
  block_flour_sack: kit => {
    for (const [x, y, s] of [[-.38, 0, 1], [.38, 0, 1], [0, .55, .95]]) {
      kit.add('flat', new THREE.IcosahedronGeometry(.46 * s, 1), '#f0dcb0', new THREE.Matrix4().makeScale(1, .95, .85).setPosition(x, y + .4, 0));
      kit.cone('flat', DANGER, .17, .12, 7, x, y + .74, 0, 0, .14);
      kit.cone('flat', '#f0dcb0', .1, .2, 6, x, y + .84, 0, 0, .22);
    }
  },
  block_pew: kit => {
    kit.box('plank', '#b87c4c', 1.5, .14, .7, 0, .45, .1);
    kit.box('plank', '#a86c40', 1.5, 1.15, .14, 0, 0, -.28);
    for (const a of [-1, 1]) kit.box('plank', '#7a4a34', .16, 1.25, .8, a * .72, 0, 0);
    kit.box('plank', DANGER, 1.3, .14, .6, 0, .58, .12);
  },
};
OBSTACLES.block_barrel = OBSTACLES.barrel_sprite;

