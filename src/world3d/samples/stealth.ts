import { stealthStage } from '../stages/stealth';

const MAP = ['.........', '..##.....', '.#...g...', '.#.g..#..', '....#..g.', '..g.#g...', '..#...#..', '...g.....', '.........'];
export const sample = () => stealthStage({
  grid: MAP.map(r => [...r].map(c => (c === '#' ? 1 : c === 'g' ? 2 : 0))), left: 15, top: 90, cell: 40,
  goal: { r: 1, c: 7 }, cat: () => ({ x: 75, y: 390 }),
  guards: [{ r: 5, c: 6, state: 'patrol' }, { r: 7, c: 4, state: 'alert' }, { r: 2, c: 3, state: 'patrol' }], mood: new URLSearchParams(location.search).get('season') === 'winter' ? { season: 'winter', snow: .72 } : undefined,
});
