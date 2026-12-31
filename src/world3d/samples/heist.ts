import { heistStage } from '../stages/heist';
/** A hard lock with one ring set. */
export const sample = () => heistStage({
  x: 195, y: 330,
  rings: [0, 1, 2, 3, 4].map(i => ({
    notches: i % 2 ? 14 : 16, gapPos: 3, rotation: i === 2 ? 13 : i * 2, linkedTo: i === 0 || i === 2 ? i + 1 : -1, radius: 50 + i * 28, isSet: i === 2, trapNotches: [6, 9],
  })),
});
