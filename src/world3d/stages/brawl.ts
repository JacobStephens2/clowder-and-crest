import * as THREE from 'three';
import { Board, world3d, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import type { Mood } from '../mood';
import { crowd, footShadows, hangingLantern, movable } from '../props/arena';
import { dressRoom, isStone, roomFor, spin } from '../props/rooms';

/** What the stage reads from the fight, every frame. */
export interface BrawlView {
  /** Barrels the fighters bump into. */
  obstacles: () => readonly { x: number; y: number; r: number }[];
  /** Calls `visit` once for everybody standing on the floor. */
  fighters: (visit: (x: number, y: number, radius: number) => void) => void;
}

const MOST_BARRELS = 4;
const MOST_FIGHTERS = 24;

/** A tavern cellar cleared for a scrap: ropes round the ring, regulars leaning on them. */
export function brawlStage(options: { arena: { left: number; top: number; right: number; bottom: number }; view: BrawlView; skin?: string; mood?: Partial<Mood> }): Stage {
  const { arena, view } = options;
  const room = roomFor(options.skin, 'cellar');
  const stone = isStone(room);
  const surface = stone ? 'flag' : 'plank';
  const board = new Board(21, (arena.left + arena.right) / 2, (arena.top + arena.bottom) / 2);
  const kit = new Kit(53, options.mood?.season);
  const wallZ = board.z(70);
  const x0 = board.x(arena.left);
  const x1 = board.x(arena.right);
  const z0 = board.z(arena.top);
  const z1 = board.z(arena.bottom);
  const w = x1 - x0;
  const d = z1 - z0;

  const dark = stone ? '#62566a' : '#6a4e3c';
  const front = 30;
  const patch = (a: number, b: number, c: number, e: number) => kit.floor(surface, dark, b - a, e - c, (a + b) / 2, -.02, (c + e) / 2);
  patch(-44, x0, wallZ, front); patch(x1, 44, wallZ, front); patch(x0, x1, wallZ, z0); patch(x0, x1, z1, front);
  kit.floor(surface, stone ? '#83778a' : '#94785e', w, d);
  // Scuffed chalk ring, so the eye reads this floor as the place where things happen.
  for (let i = 0; i < 44; i++) {
    if (kit.rand() < .2) continue;
    const a = i / 44 * Math.PI * 2;
    kit.box('flat', '#b8aab0', .8, .02, .12, Math.sin(a) * 6.2, 0, Math.cos(a) * 6.2, 0, a);
  }
  // The rim: a kerb outside the walkable floor, posts, and a rope to lean on.
  const kerb = stone ? PALETTE.stoneDark : PALETTE.woodDark;
  const sort = stone ? 'stone' : 'plank';
  for (const z of [z0 - .2, z1 + .2]) kit.box(sort, kerb, w + .8, .22, .4, 0, 0, z);
  for (const x of [x0 - .2, x1 + .2]) kit.box(sort, kerb, .4, .22, d, x, 0, (z0 + z1) / 2);
  const rope = (ax: number, az: number, bx: number, bz: number) => {
    const n = Math.round(Math.hypot(bx - ax, bz - az) / 4);
    for (let i = 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n;
      const z = az + (bz - az) * i / n;
      kit.box('flat', PALETTE.woodDark, .3, 1, .3, x, 0, z);
      kit.box('flat', PALETTE.gold, .36, .12, .36, x, 1, z);
      if (i === n) continue;
      const long = Math.hypot(bx - ax, bz - az) / n;
      kit.put(x, 0, z, Math.atan2(-(bz - az), bx - ax), () => { for (const q of [0, 1]) kit.box('flat', '#c8a468', long / 2, .11, .11, long * (q + .5) / 2, .72, 0, 0, 0, q ? .1 : -.1); });
    }
  };
  rope(x0 - .3, z0 - .3, x1 + .3, z0 - .3);
  rope(x0 - .3, z0 - .3, x0 - .3, z1 + 1.3);
  rope(x1 + .3, z0 - .3, x1 + .3, z1 + 1.3);
  // In front the rope would lean up over the fight, so it stands further off.
  rope(x0 - .3, z1 + 1.3, x1 + .3, z1 + 1.3);

  // Lanterns: strongest over the ring.
  for (const [x, z, p, r] of [[-5, -7, .8, 8], [5, -7, .8, 8], [0, 0, 1.15, 11], [-5, 7.5, .75, 8], [5, 7.5, .75, 8]]) kit.light(x, 3, z, p, r, '#ffc078');
  const spinners = dressRoom(kit, room, wallZ, 26);
  // Under the ring, where a phone still sees the room.
  const low = z1 + 8.8;
  kit.put(-6.2, 0, low, .1, () => { kit.table(0, 0, 3, 1.4); kit.bench(0, 1.2, 2.6); kit.candle(.2, .87, 0, .4, .9); kit.cone('flat', PALETTE.gold, .15, .3, 7, -.9, .87, .2, 0, .18); kit.cone('flat', PALETTE.gold, .15, .3, 7, 1, .87, -.2, 0, .18); });
  kit.put(0, 0, low + 1.2, -.08, () => { kit.barrel(-1.4, 0, 0, 1.2); kit.barrel(-.1, .3, 0, 1.2); kit.crate(1.5, .1, 0, 1.2); kit.crate(1.6, .1, 1.2, .9); });
  kit.put(6.3, 0, low, -.12, () => { kit.table(0, 0, 3, 1.4); kit.bench(0, 1.2, 2.6); kit.candle(-.3, .87, 0, .4, .9); kit.basket(1.1, 0, .87, '#c98a48'); });
  hangingLantern(kit, -3.2, 2.4, low + .4, 1.5, 9);
  hangingLantern(kit, 3.4, 2.4, low + .2, 1.5, 9);
  const group = kit.finish();

  // Regulars leaning on the rope. They stay outside it and are never rats.
  const near = z1 + 2.3;
  crowd(group, board.view.pitch, [
    { sprite: 'maine_coon/north', x: -4.6, z: near + .3 }, { sprite: 'tuxedo/north', x: -2.4, z: near }, { sprite: 'siamese/north', x: 1.5, z: near + .1 }, { sprite: 'russian_blue/north', x: 3.4, z: near + .4 },
    { sprite: 'bengal/east', x: x0 - 1.9, z: -5.5 }, { sprite: 'tuxedo/east', x: x0 - 1.8, z: -1 }, { sprite: 'siamese/east', x: x0 - 2, z: 4 }, { sprite: 'maine_coon/east', x: x0 - 1.8, z: 8 },
    { sprite: 'russian_blue/west', x: x1 + 1.9, z: -7 }, { sprite: 'maine_coon/west', x: x1 + 1.8, z: -2.5 }, { sprite: 'bengal/west', x: x1 + 2, z: 2 }, { sprite: 'tuxedo/west', x: x1 + 1.9, z: 6.5 },
  ]);

  const barrels = Array.from({ length: MOST_BARRELS }, (_, i) => {
    const barrel = movable(k => {
      // All one surface: a draw call each.
      const c = k.shade('#b07a50');
      k.cone('plank', c, .42, .5, 10, 0, 0, 0, 0, .5);
      k.cone('plank', c, .5, .5, 10, 0, .5, 0, 0, .42);
      for (const y of [.16, .7]) k.cone('plank', '#40343c', .51, .1, 10, 0, y, 0, 0, .51);
      k.cone('plank', '#d8b080', .37, .03, 10, 0, 1, 0, 0, .37);
    }, 7 + i);
    barrel.visible = false;
    group.add(barrel);
    return barrel;
  });
  let placed = -1;
  const shadows = footShadows(group, MOST_FIGHTERS);
  let standing = 0;
  const drop = (x: number, y: number, radius: number) => {
    if (standing < MOST_FIGHTERS) shadows.place(standing++, board.x(x), .05, board.z(y), board.w(radius), board.w(radius) * .6, 1);
  };
  return {
    group, view: board.view, mood: { ...options.mood, time: 1, indoor: true, lamps: 1.1, snow: 0, flakes: 0, rain: 0, fog: 0, plague: 0 },
    shadow: { center: new THREE.Vector3(), size: 19 },
    focus: { x: arena.left - 5, y: arena.top - 5, w: arena.right - arena.left + 10, h: arena.bottom - arena.top + 10, dim: .32 },
    update(seconds) {
      spin(spinners, seconds);
      const found = view.obstacles();
      if (found.length !== placed) {
        placed = found.length;
        barrels.forEach((barrel, i) => {
          const o = found[i];
          barrel.visible = !!o;
          if (!o) return;
          barrel.position.set(board.x(o.x), 0, board.z(o.y));
          barrel.scale.setScalar(board.w(o.r) * 2);
        });
        world3d.refreshShadows();
      }
      const before = standing;
      standing = 0;
      view.fighters(drop);
      for (let i = standing; i < before; i++) shadows.place(i, 0, -50, 0, 0);
    },
    dispose: () => shadows.dispose(),
  };
}
