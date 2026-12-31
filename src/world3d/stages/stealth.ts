import * as THREE from 'three';
import { Board, type Stage } from '../engine';
import { Kit, PALETTE, SEASON_COLORS } from '../kit';
import type { Mood } from '../mood';
import { LAWN, catStatue, hedge, lantern, swept, tallGrass, topiary } from '../props/grounds';

export interface WatchedGuard { r: number; c: number; state: 'patrol' | 'alert' }

const WALL = 1;
const GRASS = 2;

/** A castle garden by moonlight. The guards bring the only warm light that moves. */
export function stealthStage(options: {
  grid: number[][]; left: number; top: number; cell: number;
  goal: { r: number; c: number };
  /** The scene's own list, read every frame: the lanterns go wherever the guards are. */
  guards: readonly WatchedGuard[];
  /** The cat's picture on the board, once there is one. A patch of moonlight keeps it easy to find. */
  cat?: () => { x: number; y: number } | null;
  mood?: Partial<Mood>;
}): Stage {
  const { grid, left, top, cell, goal, guards, cat } = options;
  const rows = grid.length;
  const cols = grid[0].length;
  const board = new Board(cell, left + cols * cell / 2, top + rows * cell / 2);
  const season = options.mood?.season ?? 'autumn';
  const kit = new Kit(rows * 53 + cols, season);
  const w = cols;
  const d = board.d(rows * cell);
  const depth = d / rows;
  const X = (c: number) => board.x(left + (c + .5) * cell);
  const Z = (r: number) => board.z(top + (r + .5) * cell);

  // ── the board ──
  kit.floor('grass', LAWN[season], 100, 90, 0, -.06);
  swept(kit, 'stone', PALETTE.stoneDark, w + .5, .08, d + .5, 0, -.06, 0);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = X(c);
    const z = Z(r);
    const tile = grid[r][c];
    swept(kit, tile === GRASS ? 'flat' : 'plaster', tile === GRASS ? '#34703c' : kit.shade((r + c) % 2 ? '#8f8da8' : '#9d9bb4', .015), .96, .05, depth - .04, x, -.02, z);
    if (tile === GRASS) tallGrass(kit, x, z, 1, depth);
    if (tile === WALL) {
      swept(kit, 'stone', '#b3a9b4', 1, .28, depth, x, 0, z);
      hedge(kit, x, z, .9, depth * .88, .4, .28, true);
    }
  }
  // The way out: a golden plate set into the stones.
  const gx = X(goal.c);
  const gz = Z(goal.r);
  kit.add('glow', new THREE.RingGeometry(.36, .44, 24), '#ffd060', Kit.m(gx, .05, gz, -Math.PI / 2));
  kit.add('glow', new THREE.CircleGeometry(.35, 20), '#a8641c', Kit.m(gx, .045, gz, -Math.PI / 2));

  // ── the garden around it ──
  const x1 = w / 2;
  const z1 = d / 2;
  for (const side of [-1, 1]) {
    for (let z = -z1 + .6; z < z1; z += 1.3) kit.box('stone', kit.shade('#a59ca8', .03), .16, .2, 1.24, side * (x1 + .17), 0, z);
  }
  const back = -z1 - .75;
  kit.rampart(-40, back, 40, back, 3.4);
  for (const x of [-4.1, 4.1, -11, 11, -18, 18, -26, 26]) kit.wallTorch(x, 1, back + .55);
  for (const x of [-7.6, 7.6, -14.5, 14.5, -22, 22]) kit.banner(x, .9, back + .62, Math.abs(x) > 10 ? '#3f6d9c' : '#a8323a', .9, 1.7);
  // Gravel walks: one either side of the board and one across the front.
  const gravel = '#8f8498';
  const front = z1 + 1.35;
  for (const side of [-1, 1]) kit.floor('cobble', gravel, 1.9, 44, side * (x1 + 1.9), -.03, 12);
  kit.floor('cobble', gravel, 80, 2, 0, -.02, front);
  kit.floor('cobble', gravel, 80, 2, 0, -.02, front + 11.2);
  kit.floor('cobble', gravel, 2, 14, 0, -.03, front + 5);

  // Fountain where the front walks meet, low enough to stay under the controls.
  const fz = front + 6;
  const fountain = (x: number, z: number, r: number) => {
    kit.cone('cobble', gravel, r + 1.1, .04, 20, x, -.02, z, 0, r + 1.1);
    kit.cone('stone', PALETTE.stoneLight, r, .5, 16, x, 0, z, 0, r);
    kit.add('water', new THREE.CircleGeometry(r - .3, 20), '#ffffff', Kit.m(x, .52, z, -Math.PI / 2));
    catStatue(kit, x, z, .3, .95);
  };
  fountain(0, fz, 2);
  for (const a of [-1, 1]) lantern(kit, a * 2.7, 0, fz + 1.2, 1.7, 1, 5);

  // Beds, ponds and trees, mirrored either side, out to the garden walls.
  const flowers = season === 'winter' ? ['#d8e0ee', '#b8506a'] : ['#e8a0b8', '#f0e0a0', '#c85a6a', '#b8a0e8'];
  const bed = (x: number, z: number, bw: number, bd: number) => {
    kit.box('flat', '#5a4448', bw, .06, bd, x, 0, z);
    for (const s of [-1, 1]) { hedge(kit, x, z + s * (bd / 2 - .2), bw, .4, .42); hedge(kit, x + s * (bw / 2 - .2), z, .4, bd - .8, .42); }
    // Flowers stand in rows of one colour, the way a gardener plants them.
    for (let fzz = z - bd / 2 + .65; fzz < z + bd / 2 - .5; fzz += .42) {
      const tint = kit.pick(flowers);
      for (let fx = x - bw / 2 + .65; fx < x + bw / 2 - .5; fx += .36) {
        kit.ball('flat', '#3f7a48', .15, fx, .1, fzz);
        kit.ball('flat', kit.shade(tint), .11, fx + kit.range(-.05, .05), .26, fzz + .05);
      }
    }
  };
  const leaves = SEASON_COLORS[season].leaves;
  const grove = (x: number, z: number, s: number) => {
    kit.tree(x, z, 0, s, 'leaf');
    if (season !== 'winter') for (let i = 0; i < 16; i++) kit.box('flat', kit.shade(kit.pick(leaves)), .16, .02, .12, x + kit.range(-2, 2), 0, z + kit.range(-.6, 2.2), 0, kit.range(0, 3));
  };
  for (const side of [-1, 1]) {
    bed(side * 3.4, front + 3, 3.4, 2.4);
    const near = side * (x1 + 6.1);
    const far = side * (x1 + 13.4);
    // Nearest the board: a flower bed, a round pond, another bed.
    bed(near, back + 3.2, 5.2, 3.4);
    fountain(near, back + 8.6, 1.7);
    bed(near, back + 14, 5.2, 3.4);
    grove(near - 1.6, back + 19.6, .95);
    grove(near + 1.9, back + 18.6, .8);
    for (const a of [-1, 1]) for (const b of [-1, 1]) topiary(kit, near + a * 2.5, back + 8.6 + b * 2.3, .72);
    // Further out: a long hedge walk under trees.
    for (let j = 0; j < 5; j++) {
      grove(far + kit.range(-.5, .5), back + 3 + j * 4.4, kit.range(.8, 1));
      hedge(kit, far - side * 2.4, back + 3 + j * 4.4, .5, 3.2, .6);
      kit.lampPost(far - side * 2.4, back + 5.2 + j * 4.4, 0, 1.9);
      kit.bush(far + side * 3, back + 2 + j * 4.4, 0, 1.2);
    }
    kit.lampPost(side * (x1 + 2.9), back + 4.6, 0, 1.9);
    kit.lampPost(side * (x1 + 2.9), back + 12.4, 0, 1.9);
    for (let k = 0; k < 5; k++) grove(side * (x1 + 18.4 + k * 3.6), back + 4 + (k * 7) % 15, 1);
    topiary(kit, side * (x1 + 1.9), back + 1.3, .8);
    // Phones see only this strip below the fountain.
    bed(side * 4.4, front + 8.6, 3, 2.2);
  }
  // The town lies beyond the walls.
  for (let x = -42; x < 43; x += 4.9) kit.house(x, back - 4.2, { floors: 3 });
  for (const x of [-9.6, 9.6, -25, 25]) kit.tower(x, back - .3, 0, 1.7, 5);
  for (let x = -40; x < 41; x += 3.4) if (Math.abs(x) > 3) kit.tree(x + kit.range(-.6, .6), front + 15.5 + kit.range(0, 2), 0, 1.1);

  const lanterns = guards.length || 4;
  const flames = Array.from({ length: Math.min(8, lanterns) }, () => {
    const f = kit.flame(0, .8, 0, 1.5, 2.5, '#ffb45c');
    f.on = false;
    return f;
  });
  const goalLight = kit.flame(gx, .7, gz, 1.2, 2, '#ffd060');
  goalLight.flicker = 0;
  const moonbeam = kit.flame(0, 1, 0, 1.1, 1.7, '#cfe0ff');
  moonbeam.flicker = 0;
  moonbeam.on = false;
  const calm = new THREE.Color('#ffb45c');
  const angry = new THREE.Color('#ff5a34');

  return {
    group: kit.finish(), view: board.view, flames: kit.flames,
    mood: { ...options.mood, time: .96, fog: Math.min(.2, options.mood?.fog ?? 0) },
    shadow: { center: new THREE.Vector3(0, 0, 1), size: 17 },
    focus: { x: left - 10, y: top - 12, w: cols * cell + 20, h: rows * cell + 24, dim: .34 },
    update: (seconds, delta) => {
      goalLight.power = 1.15 + .4 * Math.sin(seconds * 3);
      const at = cat?.();
      moonbeam.on = !!at;
      if (at) { moonbeam.position.x = board.x(at.x); moonbeam.position.z = board.z(at.y) + .15; }
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const g = guards[i];
        if (!g) { f.on = false; continue; }
        const x = X(g.c);
        const z = Z(g.r) + .1;
        // A lantern swings along in a blink instead of jumping, but never lags a step behind.
        const k = f.on ? 1 - Math.exp(-delta * 16) : 1;
        f.on = true;
        f.position.x += (x - f.position.x) * k;
        f.position.z += (z - f.position.z) * k;
        f.color.lerp(g.state === 'alert' ? angry : calm, Math.min(1, delta * 10));
        f.power = g.state === 'alert' ? 2 : 1.5;
      }
    },
  };
}
