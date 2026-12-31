import type { Kit } from './kit';
import { PALETTE } from './kit';

/**
 * Fills the world around a play board with town, far enough out for the widest
 * monitor. `hole` is the clear floor in world units (x0..x1, z0..z1).
 * Houses in front of the board sit further off, because tall roofs lean up the
 * screen and must never cover the game.
 */
export function townAround(kit: Kit, hole: { x0: number; x1: number; z0: number; z1: number }, reach = 46): void {
  const step = 4.7;
  const street = 3.4;
  const front = hole.z1 + 9;
  const back = hole.z0 - 3.2;
  const row = (z: number, from: number, to: number, floors: number[]) => {
    for (let x = from; x <= to; x += step + kit.range(-.2, .5)) {
      if (kit.rand() < .07) { kit.tree(x, z, 0, 1.1); continue; }
      kit.house(x, z + kit.range(-.25, .25), { floors: kit.pick(floors), turn: kit.rand() < .35 ? Math.PI / 2 : 0, awning: kit.rand() < .3 ? kit.pick(PALETTE.cloth) : null });
    }
  };
  const depth = 4 + street;
  for (let z = back; z > hole.z0 - 34; z -= depth) row(z, -reach, reach, [2, 3, 3]);
  for (let z = front; z < hole.z1 + 34; z += depth) row(z, -reach, reach, [2, 2, 3]);
  // Side streets run beside the board, between the back and front rows.
  for (let z = back + depth; z < front - 4; z += depth) {
    row(z, -reach, hole.x0 - 3, [2, 3]);
    row(z, hole.x1 + 3, reach, [2, 3]);
  }
  for (let z = back + 3.6; z < front + 12; z += depth) for (let x = -reach; x <= reach; x += 7.5) {
    if (x > hole.x0 - 1 && x < hole.x1 + 1 && z > hole.z0 - 1.2 && z < hole.z1 + 1.2) continue;
    kit.lampPost(x, z);
    if (kit.rand() < .5) kit.barrel(x + 1.2, z, 0, .85);
    if (kit.rand() < .4) kit.crate(x - 1.3, z);
  }
}
