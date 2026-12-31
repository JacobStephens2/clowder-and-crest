import { pounceStage, type PounceBlock, type PounceMaterial } from '../stages/pounce';

const at = (dx: number, dy: number, material: PounceMaterial, angle = 0): PounceBlock => ({ body: { position: { x: 270 + dx, y: 650 + dy }, angle }, material, size: 22 });
const blocks = [at(-36, -12, 'stone'), at(-36, -36, 'stone'), at(36, -12, 'stone'), at(36, -36, 'glass'), at(-24, -60, 'wood'), at(0, -60, 'wood'), at(24, -62, 'glass', .2), at(0, -12, 'wood', .5)];
export const sample = () => pounceStage({ groundY: 650, width: 390, launch: { x: 60, y: 620 }, mood: { season: 'autumn' }, blocks: () => blocks });
