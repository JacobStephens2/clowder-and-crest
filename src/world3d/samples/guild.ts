import { PHASE_LIGHT } from '../storyMood';
import { cellarStage, houseStage, roomStage } from '../stages/guild';
import type { RoomKind } from '../props/guildRooms';

/** ?stage=guild&view=house|room|cellar&room=kitchen&shut&early */
export const sample = () => {
  const q = new URLSearchParams(location.search);
  const time = PHASE_LIGHT[q.get('phase') ?? 'Dusk'];
  if (q.get('view') === 'cellar') return cellarStage();
  if (q.get('view') === 'room') {
    const all = ['straw_bed', 'woolen_blanket', 'lantern', 'fish_bone_mobile', 'scratching_post', 'candle_stand', 'potted_catnip', 'cushioned_basket', 'fish_barrel', 'herb_rack', 'rug_wool', 'notice_board', 'bookshelf', 'stone_hearth', 'saints_icon'];
    return roomStage({ kind: (q.get('room') ?? 'sleeping') as RoomKind, others: ['kitchen', 'operations'], time, left: 27, top: 200, tile: 48, cols: 7, rows: 7,
      furniture: all.map((furnitureId, i) => ({ furnitureId, x: 51 + (i % 4) * 96, y: 224 + Math.floor(i / 4) * 96 })) });
  }
  const open = !q.has('shut');
  const f = (...ids: string[]) => ids.map(furnitureId => ({ furnitureId }));
  return houseStage({ time, cellar: open, top: 150, pitch: 166, cardHeight: 154, rooms: [
    { id: 'sleeping', kind: open ? 'sleeping' : 'shelter', open: true, furniture: f('straw_bed', 'cushioned_basket', 'scratching_post') },
    { id: 'kitchen', kind: 'kitchen', open, furniture: open ? f('stone_hearth', 'fish_barrel', 'herb_rack') : [] },
    { id: 'operations', kind: 'operations', open, furniture: open ? f('notice_board', 'bookshelf', 'saints_icon') : [] },
  ] });
};
