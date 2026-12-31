import { fishingStage } from '../stages/fishing';
export const sample = () => fishingStage({ float: { x: 225, y: 260 }, bar: { x: 340, y: 260, height: 360, zone: 90 }, state: () => ({ phase: 'approach', zoneY: 100, finished: false }) });
