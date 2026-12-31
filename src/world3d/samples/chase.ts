import { chaseStage } from '../stages/chase';

const MAP = [
  '#############', '#...#.......#', '#.#.#.#####.#', '#.#.....#...#', '#.#####.#.#.#', '#.......#.#.#', '###.###.#.#.#',
  '#...#.....#.#', '#.###.###.#.#', '#.....#...#.#', '#.###.#.###.#', '#...#.......#', '#############',
];
const winter = new URLSearchParams(location.search).get('season') === 'winter';
export const sample = () => chaseStage({ grid: MAP.map(r => [...r].map(c => (c === '#' ? 1 : 0))), left: 13, top: 100, cell: 28, mood: winter ? { season: 'winter', snow: .72 } : undefined });
