import { Board } from '../engine';
import { Kit } from '../kit';
import { drawRoom, type RoomKind } from '../props/guildRooms';

/** Four rooms close up, two open and two shut or by query, for judging the models. */
export const sample = () => {
  const kit = new Kit(7);
  const board = new Board(38, 195, 0, .35);
  const shut = new URLSearchParams(location.search).has('shut');
  (['shelter', 'sleeping', 'kitchen', 'operations', 'cellar'] as RoomKind[]).forEach((kind, i) => {
    kit.put(0, 0, board.z(130 + i * 168), 0, () => { drawRoom(kit, kind, { width: 10, height: 3.4, depth: 3.6, open: !shut, time: .7 }); });
  });
  return { group: kit.finish(), view: board.view, mood: { time: .9, indoor: true }, shadow: { center: kit.group.position.clone(), size: 10 } };
};
