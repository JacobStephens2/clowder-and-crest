import { ritualStage } from '../stages/ritual';

const COLORS = [0xcc4444, 0x44aa44, 0x4488cc, 0xddaa33, 0xaa44cc, 0xcc8844];
const candles = COLORS.map((color, i) => {
  const a = Math.PI + (i / 5) * Math.PI;
  return { x: 195 + Math.cos(a) * 100, y: 320 + Math.sin(a) * 50, color };
});
export const sample = () => ritualStage({ candles, sounding: i => (i === 2 ? 1 : 0) });
