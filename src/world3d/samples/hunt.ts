import { huntStage } from '../stages/hunt';

const field = { left: 30, top: 160, right: 360, bottom: 680 };
const holes = Array.from({ length: 9 }, (_, i) => ({ x: 85 + (i % 3) * 110, y: 160 + (Math.floor(i / 3) + .5) * 520 / 3 }));
export const sample = () => huntStage({ holes, field, skin: new URLSearchParams(location.search).get('skin') ?? 'mill' });
