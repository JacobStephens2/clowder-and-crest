import { puzzleStage } from '../stages/puzzle';
/** "Three Locks", as the Rush Hour scene draws it. */
const B: [number, number, number, boolean, boolean][] = [
  [0, 2, 2, true, true], [2, 0, 3, false, false], [3, 1, 2, false, false], [5, 2, 3, false, false], [2, 3, 2, true, false],
  [3, 0, 2, true, false], [1, 3, 2, false, false], [0, 0, 2, false, false], [3, 5, 3, true, false],
];
const COLOURS = [0xc4956a, 0x8b7355, 0x7a6b5a, 0x5a7a6b, 0x8a6b7a, 0x6b7a5a, 0x7a5a6b, 0x5a6b8a, 0x6a8a5a];
export const sample = () => puzzleStage({
  left: 33, top: 90, cell: 54, size: 6, exitRow: 2, skin: 'market',
  blocks: B.map(([, , length, horizontal, target], i) => ({ length, horizontal, target, colour: COLOURS[i] })),
  where: i => { const [x, y, n, flat] = B[i]; return { x: 33 + (x + (flat ? n / 2 : .5)) * 54, y: 90 + (y + (flat ? .5 : n / 2)) * 54 }; },
});
