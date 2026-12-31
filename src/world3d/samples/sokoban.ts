import { sokobanStage } from '../stages/sokoban';

const MAP = ['#######', '#.....#', '#.....#', '#..#..#', '#.....#', '#.....#', '#######'];
const at = (r: number, c: number) => ({ x: 27 + (c + .5) * 48, y: 95 + (r + .5) * 48 });
export const sample = () => sokobanStage({
  grid: MAP.map(r => [...r].map(c => (c === '#' ? 1 : 2))), left: 27, top: 95, cell: 48,
  targets: [{ r: 1, c: 2 }, { r: 1, c: 3 }, { r: 1, c: 4 }], crates: [at(1, 2), at(4, 3), at(4, 4)], crateCount: 3,
});
