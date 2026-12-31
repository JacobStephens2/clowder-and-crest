import { patrolStage } from '../stages/patrol';

const spots = Array.from({ length: 7 }, (_, i) => {
  const a = i / 7 * Math.PI * 2 - Math.PI / 2;
  return { x: 195 + Math.cos(a) * 130, y: 350 + Math.sin(a) * 130 };
});
const lanterns = [1, .85, .6, .4, .2, 0, 1].map((brightness, i) => ({ brightness, isTrap: i === 6 }));
export const sample = () => patrolStage({ spots, lanterns: () => lanterns });
