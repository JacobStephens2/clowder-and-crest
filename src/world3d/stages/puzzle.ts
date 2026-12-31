import * as THREE from 'three';
import { Board, world3d, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import type { Mood } from '../mood';
import { CARGO_FOR, SinglePiece, catCart, dryPlank, loadedCart } from '../props/carts';

export interface YardBlock { horizontal: boolean; length: number; target: boolean; colour: number }

/**
 * A market yard jammed with carts, seen from above. Every sliding block is one
 * cart that follows the block's live position, so dragging moves the real thing.
 */
export function puzzleStage(options: {
  left: number; top: number; cell: number; size: number; exitRow: number;
  blocks: YardBlock[];
  /** Live centre of a block in game pixels; null before it has been drawn. */
  where: (index: number) => { x: number; y: number } | null;
  skin?: string; mood?: Partial<Mood>;
}): Stage {
  const { left, top, cell, size, exitRow, blocks, where } = options;
  const px = size * cell;
  const board = new Board(30, left + px / 2, top + px / 2, 1.08);
  const kit = new Kit(4021, options.mood?.season);
  const X = (x: number) => board.x(x);
  const Z = (y: number) => board.z(y);
  const right = left + px;
  const bottom = top + px;

  // ── the yard ──
  kit.floor('cobble', '#8c8494', 110, 90);
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    kit.box('plaster', (r + c) % 2 ? '#a2928a' : '#8d7f7c', board.w(cell) - .05, .06, board.d(cell) - .05, X(left + (c + .5) * cell), 0, Z(top + (r + .5) * cell));
  }
  // Low kerb all the way round, open only where the cat gets out.
  const kerb = (x0: number, y0: number, x1: number, y1: number) =>
    kit.box('stone', '#c2b4ae', board.w(x1 - x0), .24, board.d(y1 - y0), X((x0 + x1) / 2), 0, Z((y0 + y1) / 2));
  const gapTop = top + exitRow * cell;
  const gapBottom = gapTop + cell;
  kerb(left - 9, top - 8, right + 9, top);
  kerb(left - 9, bottom, right + 9, bottom + 9);
  kerb(left - 9, top, left, bottom);
  kerb(right, top, right + 9, gapTop - 2);
  kerb(right, gapBottom + 2, right + 9, bottom);

  // ── the gate: a green carpet of light between two lantern posts ──
  const mid = (gapTop + gapBottom) / 2;
  kit.box('flag', '#7fbf6a', board.w(150), .05, board.d(cell - 6), X(right + 75), .01, Z(mid));
  kit.box('flat', '#b8f090', board.w(150), .07, board.d(3), X(right + 75), .01, Z(gapTop + 4));
  kit.box('flat', '#b8f090', board.w(150), .07, board.d(3), X(right + 75), .01, Z(gapBottom - 4));
  for (const y of [gapTop - 7, gapBottom + 14]) {
    const z = Z(y);
    const x = X(right + 11);
    kit.box('stone', '#d8c8b8', .62, 1, .55, x, 0, z);
    kit.box('stone', '#efe0c8', .78, .14, .7, x, 1, z);
    kit.box('window', new THREE.Color(.01, .9, 0), .36, .42, .36, x, 1.14, z);
    kit.cone('flat', PALETTE.gold, .34, .24, 4, x, 1.56, z, Math.PI / 4);
    kit.box('flat', '#4f9a4a', .5, .75, .06, x, .2, z + .3);
  }
  const gate = kit.flame(X(right + 14), 1.1, Z(mid), 1.5, 4.6, '#8cf070');
  gate.flicker = .06;

  // ── the market around the yard ──
  const stallRow = (y: number, from: number, to: number, skip?: [number, number]) => {
    for (let x = from; x < to; x += 104 + kit.range(0, 26)) {
      if (skip && x > skip[0] && x < skip[1]) continue;
      const roll = kit.rand();
      if (roll < .72) kit.stall(X(x), Z(y + kit.range(-6, 6)), kit.range(-.08, .08));
      else if (roll < .86) kit.tree(X(x), Z(y), 0, .8, 'leaf');
      else for (let i = 0; i < 4; i++) kit.crate(X(x) + (i % 2) * 1 - .5, Z(y) + Math.floor(i / 2) * .95, 0, .85);
      if (kit.rand() < .6) kit.barrel(X(x + 54), Z(y + 10));
      if (kit.rand() < .5) kit.basket(X(x + 54), Z(y + 34));
      if (kit.rand() < .5) kit.sack(X(x - 50), Z(y + 24));
    }
  };
  const L = -790;
  const R = 1180;
  for (const y of [70, 190, 320, 450]) stallRow(y, L, R, [-58, 452]);
  stallRow(566, L, R, [-40, 430]);
  // Below the buttons there is a whole square to look at on a phone.
  stallRow(712, L, R);
  for (const [x, y] of [[46, 566], [344, 566]]) kit.stall(X(x), Z(y), 0, x < 100 ? '#c0453a' : '#3f6d9c');
  kit.put(X(195), 0, Z(590), 0, () => {
    // The town well.
    kit.cone('stone', '#a89ca6', 1.15, .8, 12, 0, 0, 0, 0, 1.1);
    kit.cone('flat', '#1a2340', .85, .04, 12, 0, .79, 0, 0, .85);
    for (const a of [-1, 1]) kit.box('plank', PALETTE.woodDark, .16, 2.2, .16, a * 1.15, 0, 0);
    kit.box('plank', PALETTE.wood, 2.4, .14, .14, 0, 1.6, 0);
    kit.gable(2.7, 1.7, .7, 2.1, '#8c4a48', PALETTE.wood, .2);
    kit.light(0, 1.4, 1.2, .5, 4);
  });
  for (const [x, y] of [[-22, 96], [-22, 430], [412, 96], [412, 430], [112, 640], [278, 640], [-150, 510], [540, 510], [-330, 380], [720, 380], [-330, 130], [720, 130]]) kit.lampPost(X(x), Z(y));
  for (const [x, y] of [[10, 508], [380, 508], [120, 700], [262, 716]]) { kit.barrel(X(x), Z(y)); kit.crate(X(x) + 1.1, Z(y) + .3); }
  // Soft pools so the yard is the best lit place in the market.
  for (const [x, y] of [[.2, .25], [.8, .25], [.5, .55], [.2, .85], [.8, .85]]) kit.light(X(left + px * x), 2, Z(top + px * y), .34, 6.5, '#ffd9a8');
  // Only the houses a window can show: one row along the bottom of the square.
  for (let x = -34; x < 34; x += 4.7 + kit.range(-.2, .5)) kit.house(x, Z(868) + kit.range(-.3, .3), { floors: kit.pick([2, 2, 3]), turn: kit.rand() < .35 ? Math.PI / 2 : 0 });

  const group = kit.finish();

  // Shoppers: ordinary cats well away from the yard. Upright pictures look
  // squashed from this high up, so they are drawn taller to compensate.
  const tall = 1 / Math.cos(board.view.pitch);
  ([['russian_blue', 'south', 92, 624], ['tuxedo', 'north', 302, 618], ['maine_coon', 'west', 236, 652], ['siamese', 'east', -96, 262], ['bengal', 'south', 520, 262]] as const).forEach(([breed, facing, x, y]) => {
    const cat = Kit.sprite(`assets/sprites/${breed}/${facing}.png`, 2.3, 2.3 * tall);
    cat.position.set(X(x), 0, Z(y));
    group.add(cat);
  });

  // ── one cart per block ──
  const pool = CARGO_FOR[options.skin ?? ''] ?? CARGO_FOR.market;
  const lamp = kit.flame(0, 1.7, 0, 1.15, 3.6, '#ffc870');
  lamp.flicker = .05;
  const tallest = .72;
  const lean = tallest * 30 * Math.cos(board.view.pitch);
  const carts = blocks.map((b, i) => {
    const piece = new SinglePiece(97 + i * 13);
    const w = (b.horizontal ? b.length : 1) * cell - 4;
    const h = (b.horizontal ? 1 : b.length) * cell - 4;
    // Heights lean up the screen, so the base is that much shorter: what the
    // player sees covers the block's square exactly, no more and no less.
    const long = b.horizontal ? board.w(w) : board.d(h - lean);
    const wide = b.horizontal ? board.d(h - lean) : board.w(w);
    piece.put(0, 0, 0, b.horizontal ? 0 : Math.PI / 2, () => {
      if (b.target) catCart(piece, long, wide);
      else loadedCart(piece, long, wide, pool[i % pool.length], b.colour);
    });
    const cart = piece.finish();
    (cart.userData.glow as { texture: THREE.Texture }).texture.dispose();
    for (const mesh of cart.children) (mesh as THREE.Mesh).material = dryPlank();
    cart.visible = false;
    group.add(cart);
    return cart;
  });

  return {
    group, view: board.view, flames: kit.flames,
    mood: { ...options.mood, time: .44, lamps: 1.1, rain: (options.mood?.rain ?? 0) * .5, fog: (options.mood?.fog ?? 0) * .3 },
    shadow: { center: new THREE.Vector3(), size: 15 },
    focus: { x: left - 12, y: top - 14, w: px + 60, h: px + 28, dim: .36 },
    update: seconds => {
      let moved = false;
      for (let i = 0; i < carts.length; i++) {
        const spot = where(i);
        if (!spot) continue;
        const cart = carts[i];
        const x = X(spot.x);
        const z = Z(spot.y + lean / 2);
        if (cart.visible && Math.abs(cart.position.x - x) < .001 && Math.abs(cart.position.z - z) < .001) continue;
        cart.visible = true;
        cart.position.set(x, .06, z);
        if (blocks[i].target) lamp.position.set(x, 1.7, z + .2);
        moved = true;
      }
      if (moved) world3d.refreshShadows();
      gate.power = 1.3 + .4 * Math.sin(seconds * 2.4);
    },
  };
}
