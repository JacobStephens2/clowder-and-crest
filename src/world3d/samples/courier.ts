import { courierStage, type CourierPiece } from '../stages/courier';

const kinds = ['barrel_sprite', 'block_crate', 'block_cart', 'block_flour_sack', 'block_pew'];
const obstacles: CourierPiece[] = kinds.map((kind, i) => ({ x: 130 + i * 58, lane: [0, 2, 1, 0, 2][i], kind, active: true }));
const p = Number(new URLSearchParams(location.search).get('run') ?? 0);
export const sample = () => courierStage({
  lanes: [280, 400, 520], laneHeight: 80, catX: 60, mood: { season: 'autumn' },
  live: () => ({ distance: 0, progress: p, catY: 400, obstacles, fish: [{ x: 330, lane: 1 }] }),
}).stage;
