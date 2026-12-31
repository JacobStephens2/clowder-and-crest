import { Board } from '../engine';
import { Kit } from '../kit';
import { drawFurniture } from '../props/furniture';
import furniture from '../../data/furniture.json';

/** All fifteen pieces on one floor, in catalogue order, for judging the models. */
export const sample = () => {
  const kit = new Kit(5);
  const board = new Board(62, 195, 300, .72);
  kit.floor('plank', '#7a5a68', 40, 40);
  furniture.forEach((f, i) => kit.put(-2.2 + (i % 3) * 2.2, 0, -5 + Math.floor(i / 3) * 3.1, 0, () => drawFurniture(kit, f.id)));
  for (const z of [-4, 0, 4]) kit.light(0, 3, z + 1, 1.2, 8);
  return { group: kit.finish(), view: board.view, mood: { time: .9, indoor: true }, shadow: { center: kit.group.position.clone(), size: 10 } };
};
