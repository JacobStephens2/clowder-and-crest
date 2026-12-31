import { scentStage } from '../stages/scent';

const MAP = ['........', '..#.....', '.#...#..', '.#....#.', '....#...', '........', '......#.', '........'];
const SEEN = ['........', '........', '........', '.....x..', '........', '..x.....', '.xxx....', '........'];
const winter = new URLSearchParams(location.search).get('season') === 'winter';
export const sample = () => scentStage({
  grid: MAP.map(r => [...r].map(c => (c === '#' ? -1 : 3))), revealed: SEEN.map(r => [...r].map(c => c === 'x')),
  left: 43, top: 100, cell: 38, cat: () => ({ x: 138, y: 347 }), mood: winter ? { season: 'winter', snow: .72 } : undefined,
});
