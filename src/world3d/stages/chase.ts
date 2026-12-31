import { Board, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import type { Season } from '../mood';
import { townAround } from '../surroundings';

/** The back alleys at night: every maze wall is a low, tiled garden wall. */
export function chaseStage(options: { grid: number[][]; left: number; top: number; cell: number; season?: Season }): Stage {
  const { grid, left, top, cell } = options;
  const rows = grid.length;
  const cols = grid[0].length;
  const board = new Board(cell, left + cols * cell / 2, top + rows * cell / 2);
  const kit = new Kit(rows * 31 + cols, options.season);
  const w = cols;
  const d = board.d(rows * cell);
  const depth = d / rows;
  kit.floor('cobble', '#8d8094', w + 90, d + 80);
  const isWall = (r: number, c: number) => grid[r]?.[c] === 1;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!isWall(r, c)) continue;
    const x = board.x(left + (c + .5) * cell);
    const z = board.z(top + (r + .5) * cell);
    kit.box('stone', kit.shade('#a294a4', .03), 1, .62, depth, x, 0, z);
    kit.box('roof', kit.shade('#8c4a48', .04), 1, .12, depth, x, .62, z);
    if (kit.rand() < .1) kit.barrel(x, z, .74, .5);
    else if (kit.rand() < .1) kit.bush(x, z, .7, .55);
  }
  // Lanterns on the corners where three alleys meet.
  let lamps = 0;
  for (let r = 2; r < rows - 1; r += 2) for (let c = 2; c < cols - 1; c += 2) {
    if (!isWall(r, c) || kit.rand() > .42 || lamps > 12) continue;
    lamps++;
    const x = board.x(left + (c + .5) * cell);
    const z = board.z(top + (r + .5) * cell);
    kit.box('flat', PALETTE.iron, .1, .55, .1, x, .74, z);
    kit.box('window', '#ffffff', .3, .34, .3, x, 1.25, z);
    kit.light(x, 1.4, z, 1, 3.6);
  }
  townAround(kit, { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 });
  return {
    group: kit.finish(), view: board.view, mood: { time: .92, lamps: 1.1 },
    shadow: { center: kit.group.position.clone(), size: 14 },
    focus: { x: left - 6, y: top - 10, w: cols * cell + 12, h: rows * cell + 20, dim: .5 },
  };
}
