import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Board, world3d, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import { surfaces } from '../materials';
import type { Mood } from '../mood';
import { crateGeometry, grainBin, hayBale, lyingSack, post, sackPile } from '../props/granary';
import { lantern } from '../props/grounds';

const WALL = 1;
const FLOOR = 2;

/** The loft over the grain market. Works for a board of any size and shape. */
export function sokobanStage(options: {
  grid: number[][]; left: number; top: number; cell: number;
  targets: readonly { r: number; c: number }[];
  /** The scene's own crate pictures, moved by its own tweens; the 3D crates copy them. */
  crates: readonly { x: number; y: number }[];
  crateCount: number;
  mood?: Partial<Mood>;
}): Stage {
  const { grid, left, top, cell, targets, crates, crateCount } = options;
  const rows = grid.length;
  const cols = grid[0].length;
  const board = new Board(cell, left + cols * cell / 2, top + rows * cell / 2);
  const kit = new Kit(rows * 17 + cols * 5, options.mood?.season ?? 'autumn');
  const w = cols;
  const d = board.d(rows * cell);
  const depth = d / rows;
  const X = (c: number) => board.x(left + (c + .5) * cell);
  const Z = (r: number) => board.z(top + (r + .5) * cell);
  const x1 = w / 2;
  const z1 = d / 2;

  // ── the board ──
  kit.floor('plank', '#8a7272', 70, 60, 0, -.05, 6);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = X(c);
    const z = Z(r);
    const tile = grid[r][c];
    if (tile === FLOOR) kit.box('plank', kit.shade((r + c) % 2 ? '#d2c6bc' : '#c2b6ae', .012), .97, .05, depth - .035, x, -.02, z);
    if (tile !== WALL) continue;
    const edge = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
    if (edge) {
      // A heavy sill beam all round with a row of sacks lying along it.
      // Where the floor lies behind it, the row sits lower and further forward,
      // so it never leans up over a marked spot.
      const low = grid[r - 1]?.[c] === FLOOR;
      kit.box('plank', kit.shade('#5a4040', .02), 1, low ? .1 : .24, depth, x, 0, z);
      const along = c === 0 || c === cols - 1;
      if (along) for (const q of [-.29, .29]) lyingSack(kit, x, .22, z + q * depth, kit.range(-.08, .08), .82);
      else for (const q of low ? [-.1, .34] : [-.2, .27]) lyingSack(kit, x + kit.range(-.03, .03), low ? .06 : .22, z + q * depth, kit.range(-.08, .08), .82);
    } else {
      // Sacks stacked on a pallet: nobody is pushing this.
      kit.box('plank', '#4a3230', .98, .12, depth * .96, x, 0, z);
      for (const q of [-.17, .29]) lyingSack(kit, x, .06, z + q * depth, kit.range(-.05, .05), .84);
      lyingSack(kit, x, .36, z + .14, Math.PI / 2 + kit.range(-.1, .1), .8, '#bcaa8c');
    }
  }
  // Marked spots: a painted frame with bright corners, under the fish the game draws.
  for (const t of targets) {
    const x = X(t.c);
    const z = Z(t.r);
    kit.box('flat', '#2c5a40', .84, .02, depth * .84, x, .035, z);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      kit.box('glow', '#58d884', .3, .02, .08, x + a * .31, .05, z + b * depth * .42);
      kit.box('glow', '#58d884', .08, .02, .3, x + a * .42, .05, z + b * depth * .33);
    }
  }

  // ── the loft around it ──
  const back = -z1 - .5;
  kit.box('plank', '#6a5254', 60, 5, .4, 0, 0, back - .2);
  for (let x = -28; x <= 28; x += 3.5) kit.box('plank', PALETTE.timberDark, .4, 5, .3, x, 0, back + .1);
  kit.box('plank', PALETTE.timberDark, 60, .35, .4, 0, 1.7, back + .1);
  for (const x of [-5.25, 5.25, -12.25, 12.25, -19.25, 19.25]) {
    // Shuttered windows with the evening outside.
    kit.box('flat', PALETTE.timber, 1.7, 1.25, .16, x, .4, back + .08);
    kit.window(1.35, .95, x, .55, back + .2, 0, 3);
    kit.light(x, .3, back + 1.6, 1.1, 3.6, '#7fa4ff');
    kit.light(x - .6, .1, back + 3.2, .7, 3, '#7fa4ff');
  }
  for (const side of [-1, 1]) {
    for (const z of [back + 6.2, back + 14.5]) for (const x of [x1 + 3.4, x1 + 10.4, x1 + 17.4]) {
      post(kit, side * x, z);
      lantern(kit, side * x, 1.2, z + .5, 2, 1.5, 7);
    }
  }
  // Left: grain in and out. Right: the full sacks and the winter hay.
  const L = (x: number) => -(x1 + x);
  const R = (x: number) => x1 + x;
  sackPile(kit, L(5.4), back + 1.5, 3, 4);
  sackPile(kit, L(1.9), back + 1.3, 2, 2);
  grainBin(kit, L(2.1), back + 4.1, 2.2, 1.8);
  grainBin(kit, L(6.6), back + 5.2, 3.2, 2.2);
  sackPile(kit, L(6.9), back + 8.6, 4, 3);
  for (let i = 0; i < 5; i++) kit.barrel(L(1.3 + (i % 3) * 1.1), back + 8.2 + Math.floor(i / 3) * 1.05, 0, kit.range(.95, 1.1));
  kit.basket(L(4), back + 10.6, 0, '#e8b84a'); kit.basket(L(4.9), back + 10.9, 0, '#d98a4a');
  sackPile(kit, L(2.5), back + 12, 3, 3);
  hayBale(kit, L(6.6), back + 13.4, 0, .1); hayBale(kit, L(8.1), back + 13.3, 0, -.1); hayBale(kit, L(7.3), back + 13.2, .7, .2);
  for (let i = 0; i < 4; i++) kit.sack(L(4.6 + i * .85), back + 16.6 + (i % 2) * .5, 0, 1.15);
  kit.shelf(L(13), back + .5, 4.4);
  kit.table(L(13), back + 4, 3, 1.4); kit.basket(L(12.4), back + 4, .87, '#e8b84a'); kit.sack(L(13.6), back + 4, .87, .8);
  sackPile(kit, L(13.6), back + 8.4, 4, 4);
  grainBin(kit, L(13), back + 12, 3, 2);
  sackPile(kit, L(13.4), back + 16.4, 4, 3);

  for (let i = 0; i < 3; i++) { hayBale(kit, R(4.4 + i * 1.4), back + 1.2, 0, kit.range(-.06, .06)); if (i) hayBale(kit, R(3.7 + i * 1.4), back + 1.1, .7, kit.range(-.1, .1)); }
  kit.barrel(R(1.3), back + 1.4, 0, 1.1); kit.barrel(R(2.4), back + 1.2, 0, 1);
  sackPile(kit, R(6.7), back + 4.6, 4, 4);
  kit.crate(R(1.7), back + 4, 0, 1.2, .1);
  sackPile(kit, R(2.2), back + 8.6, 2, 3);
  grainBin(kit, R(6.8), back + 8.6, 3, 2);
  for (let i = 0; i < 4; i++) kit.barrel(R(5.6 + (i % 2) * 1.15), back + 11.6 + Math.floor(i / 2) * 1.1, 0, 1.05);
  kit.sack(R(2), back + 12.4, 0, 1.2); kit.sack(R(2.9), back + 12.7, 0, 1.1); kit.sack(R(1.9), back + 13.4, 0, 1.15);
  sackPile(kit, R(6.8), back + 16.2, 4, 2);
  kit.shelf(R(12.8), back + .5, 4.4);
  grainBin(kit, R(13), back + 4.2, 3, 2);
  hayBale(kit, R(12.4), back + 8, 0, .1); hayBale(kit, R(13.9), back + 8.1, 0, -.1); hayBale(kit, R(13.1), back + 7.9, .7);
  sackPile(kit, R(13.4), back + 12, 4, 4);
  for (let i = 0; i < 4; i++) kit.barrel(R(11.8 + i * 1.15), back + 16, 0, 1.05);
  // Below the controls: the trap door the crates came up through, and the hoist.
  const hz = z1 + 7.4;
  kit.box('plank', '#4a3230', 2.7, .16, 2.3, 0, 0, hz);
  kit.box('flat', '#171018', 2.2, .04, 1.8, 0, .15, hz);
  for (const a of [-.36, .36]) kit.box('plank', PALETTE.woodLight, .12, .06, 1.8, a, .2, hz);
  for (let i = 0; i < 4; i++) kit.box('plank', PALETTE.woodLight, .72, .07, .1, 0, .2, hz - .65 + i * .44);
  for (const side of [-1, 1]) {
    sackPile(kit, side * 2.9, hz + .2, 2, 2);
    kit.barrel(side * 3.5, hz - 2, 0, .95);
    kit.sack(side * 2.5, hz - 1.7, 0, .95);
    lantern(kit, side * 1.65, 0, hz + 1.1, 1.5, 1.2, 5);
  }
  for (let i = 0; i < 90; i++) kit.box('flat', kit.shade('#e8c060'), .16, .015, .04, kit.range(-15, 15), 0, kit.pick([1, 1, -1]) * kit.range(z1 + .3, 12), 0, kit.range(0, 3));
  // Pools of light over the board, hung just out of sight.
  kit.light(-x1 * .55, 1, -z1 * .4, .7, w * .85, '#ffd8a8');
  kit.light(x1 * .55, 1, z1 * .3, .7, w * .85, '#ffd8a8');
  kit.light(0, .5, z1 + 3.4, .6, 5, '#ffc890');

  const group = kit.finish();

  // ── moving parts ──
  const size = .84;
  const height = .5;
  const box = crateGeometry(size, height);
  // Shown once a crate is home: a bright frame round its foot and another round its lid.
  const ring = (inner: number, outer: number, y: number, long: number) => new THREE.RingGeometry(inner, outer, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2).scale(1, 1, long).translate(0, y, 0);
  const rim = mergeGeometries([ring(.6, .7, .075, depth), ring(size * .6, size * .74, height + .075, 1)]);
  const shine = new THREE.MeshBasicMaterial({ color: '#7dffa0' });
  const movers = Array.from({ length: crateCount }, (_, i) => {
    const crate = new THREE.Mesh(box, surfaces().plank);
    crate.castShadow = crate.receiveShadow = true;
    const glow = new THREE.Mesh(rim, shine);
    glow.visible = false;
    group.add(crate, glow);
    const light = kit.flame(0, .9, 0, 0, 2, '#78ff9c');
    light.flicker = 0;
    return { crate, glow, light, i, lit: 0 };
  });

  return {
    group, view: board.view, flames: kit.flames,
    mood: { ...options.mood, indoor: true, time: .8, lamps: 1.2, snow: 0, flakes: 0, rain: 0, fog: 0 },
    shadow: { center: new THREE.Vector3(0, 0, 0), size: 14 },
    focus: { x: left - 4, y: top - 8, w: cols * cell + 8, h: rows * cell + 16, dim: .3 },
    dispose: () => shine.dispose(),
    update: (seconds, delta) => {
      let moved = false;
      for (const m of movers) {
        const at = crates[m.i];
        m.crate.visible = !!at;
        if (!at) continue;
        const x = board.x(at.x);
        const z = board.z(at.y);
        if (Math.abs(m.crate.position.x - x) + Math.abs(m.crate.position.z - z) > .001) moved = true;
        m.crate.position.set(x, 0, z);
        let home = false;
        for (const t of targets) if (Math.abs(X(t.c) - x) + Math.abs(Z(t.r) - z) < .08) home = true;
        m.lit += ((home ? 1 : 0) - m.lit) * Math.min(1, delta * 9);
        m.glow.visible = home;
        m.glow.position.x = x;
        m.glow.position.z = z;
        m.light.on = m.lit > .02;
        m.light.position.set(x, .9, z + .1);
        m.light.power = m.lit * (1.7 + .25 * Math.sin(seconds * 3 + m.i));
      }
      if (moved) world3d.refreshShadows();
    },
  };
}
