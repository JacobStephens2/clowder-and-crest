import { Board, type Stage } from '../engine';
import { Kit } from '../kit';
import type { Mood } from '../mood';
import { lantern, swept } from '../props/grounds';
import { townAround } from '../surroundings';

const SIDES = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;

/** The back alleys at night: every maze wall is a whitewashed, tiled garden wall. */
export function chaseStage(options: {
  grid: number[][]; left: number; top: number; cell: number;
  /** The cat's picture on the board, once there is one: it carries a small patch of light. */
  cat?: () => { x: number; y: number } | null;
  mood?: Partial<Mood>;
}): Stage {
  const { grid, left, top, cell, cat } = options;
  const rows = grid.length;
  const cols = grid[0].length;
  const board = new Board(cell, left + cols * cell / 2, top + rows * cell / 2);
  const kit = new Kit(rows * 31 + cols, options.mood?.season ?? 'autumn');
  const w = cols;
  const d = board.d(rows * cell);
  const depth = d / rows;
  kit.floor('cobble', '#8d8094', w + 90, d + 80, 0, -.06);
  const isWall = (r: number, c: number) => grid[r]?.[c] === 1;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = board.x(left + (c + .5) * cell);
    const z = board.z(top + (r + .5) * cell);
    if (!isWall(r, c)) {
      // Pale worn paving, kept clear in winter, so the way through is one light ribbon.
      swept(kit, 'cobble', kit.shade('#a19cb6', .015), 1.001, .06, depth + .001, x, -.06, z);
      continue;
    }
    // Lime-washed sides catch the light under a dark tiled top: the edge you may not cross.
    kit.box('plaster', kit.shade('#d8c8b4', .02), 1, .5, depth, x, 0, z);
    kit.box('flat', '#3a2a34', 1, .06, depth, x, .5, z);
    kit.box('roof', kit.shade('#8a5550', .03), 1, .1, depth, x, .56, z);
    for (const [dx, dz] of SIDES) {
      if (isWall(r + dz, c + dx) || !grid[r + dz] || grid[r + dz][c + dx] === undefined) continue;
      // A bright lip of ridge tiles along every open side.
      kit.box('flat', kit.shade('#d09880', .03), dx ? .13 : 1, .09, dz ? .15 : depth, x + dx * .435, .62, z + dz * (depth / 2 - .075));
    }
  }
  // Lanterns on the corners where alleys meet.
  let lamps = 0;
  for (let r = 2; r < rows - 1; r += 2) for (let c = 2; c < cols - 1; c += 2) {
    if (!isWall(r, c) || kit.rand() > .5 || lamps > 11) continue;
    lamps++;
    lantern(kit, board.x(left + (c + .5) * cell), .66, board.z(top + (r + .5) * cell), 1.5, .8, 3.4);
  }
  townAround(kit, { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 }, 28);
  const beam = kit.flame(0, 1, 0, 1.1, 2, '#ffe0b0');
  beam.flicker = 0;
  beam.on = false;
  return {
    group: kit.finish(), view: board.view, flames: kit.flames,
    mood: { ...options.mood, time: .92, lamps: 1.15, fog: Math.min(.15, options.mood?.fog ?? 0) },
    shadow: { center: kit.group.position.clone(), size: 14 },
    focus: { x: left - 6, y: top - 10, w: cols * cell + 12, h: rows * cell + 20, dim: .34 },
    update: () => {
      const at = cat?.();
      beam.on = !!at;
      if (at) { beam.position.x = board.x(at.x); beam.position.z = board.z(at.y) + .1; }
    },
  };
}
