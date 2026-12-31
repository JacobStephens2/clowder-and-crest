import { roofScoutStage, type Ledge } from '../stages/roofscout';

const at = (x: number, up: number, w: number, h = 12): Ledge => ({ x: x + w / 2, y: 748 - up, w, h });
const ledges = [at(130, 110, 130), at(30, 180, 110), at(240, 240, 100), at(0, 330, 22, 80), at(368, 390, 22, 80), at(80, 450, 180), at(0, 520, 18), at(220, 560, 110)];
export const sample = () => roofScoutStage({
  width: 390, groundY: 748, startLine: 748, summit: { x: 195, y: 100, w: 200, h: 14 }, ledges, cat: () => ({ x: 195, y: 730 }),
});
