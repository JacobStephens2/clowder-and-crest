import * as THREE from 'three';
import { Kit, PALETTE, type Flame } from '../../../src/world3d/kit';
import type { Mood } from '../../../src/world3d/mood';
import { swept } from '../../../src/world3d/props/grounds';
import type { Level } from './levels';
import { DX, DY, HOUSE, ROOF, SEWER, STREET, type Dir, type Town } from './town';

interface Look { floor: string; flagstone: 'flag' | 'cobble' | 'plank'; roofs: string[]; walls: string[]; edge: string; mood: Partial<Mood>; season: 'autumn' | 'winter' | 'summer' }
export const LOOKS: Look[] = [
  { floor: '#d9b48c', flagstone: 'flag', season: 'autumn', edge: '#7a4a48', roofs: ['#b4503c', '#8f4a5c', '#c4743c', '#6f5288', '#a8553f', '#4f6a86'], walls: ['#ead3a8', '#e6c08a', '#e0c0a0'], mood: { time: .6, lamps: 1.15, season: 'autumn' } },
  { floor: '#a9aede', flagstone: 'cobble', season: 'summer', edge: '#454a80', roofs: ['#4a5296', '#5a4a90', '#3f5f94', '#6a4a86', '#46508a'], walls: ['#c4c0de', '#b4b4d8', '#cfc0d0'], mood: { time: .97, lamps: 1.25, season: 'summer' } },
  { floor: '#c4b69c', flagstone: 'plank', season: 'autumn', edge: '#4a4a52', roofs: ['#3f6a70', '#4a5a6a', '#6a5a52', '#35606a', '#56706c'], walls: ['#b8c0b4', '#a8a89c', '#c4b8a0'], mood: { time: .78, lamps: 1.35, fog: .3, season: 'autumn' } },
  { floor: '#8f9cc8', flagstone: 'flag', season: 'winter', edge: '#4c5688', roofs: ['#5a5f8c', '#6a5a80', '#4f6488'], walls: ['#b9b4cc', '#a8a8c4', '#c8bccc'], mood: { time: .92, lamps: 1.3, snow: 1, flakes: .38, season: 'winter' } },
];
export interface Street { group: THREE.Group; flames: Flame[]; lampLights: Flame[]; lampAt: THREE.Vector3[]; catLight: Flame; flash: Flame; mood: Partial<Mood>; ox: number; oz: number }

/** Builds the quarter: crooked little houses under low tiled roofs, with nothing tall enough to hide a paw. */
export function buildStreet(town: Town, level: Level): Street {
  const look = LOOKS[level.district];
  const kit = new Kit(level.seed * 53 + town.w, look.season);
  const { w: W, h: H, cell } = town;
  const ox = -(W - 1) / 2, oz = -(H - 1) / 2;
  const type = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H ? HOUSE : cell[y * W + x];
  const dark = level.lamps > 0;
  const M = 9;
  // Where lamps decide who is seen, the streets between them are truly dark.
  const paving = dark ? new THREE.Color(look.floor).multiplyScalar(.62) : new THREE.Color(look.floor);
  // Ground under everything, a clear band of paving on every street, a dark kerb along the houses.
  kit.floor('cobble', new THREE.Color(look.floor).multiplyScalar(.33), W + 60, H + 60, 0, -.05);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = type(x, y);
    if (c === HOUSE) continue;
    const X = x + ox, Z = y + oz;
    if (c === STREET) {
      swept(kit, look.flagstone, kit.shade(paving, .022), 1.002, .05, 1.002, X, -.05, Z);
      for (let d = 0; d < 4; d++) if (type(x + DX[d], y + DY[d]) === HOUSE) swept(kit, 'flat', look.edge, d % 2 ? 1 : .07, .035, d % 2 ? .07 : 1, X + DX[d] * .465, 0, Z + DY[d] * .465);
    }
    if (c === SEWER) {
      const d = [0, 1, 2, 3].find(k => type(x + DX[k], y + DY[k]) === STREET) ?? 0;
      swept(kit, 'flag', '#7f8a94', 1, .06, 1, X, -.05, Z);
      kit.cone('stone', '#9aa6ac', .44, .16, 12, X, 0, Z, 0, .4);
      kit.cone('flat', '#0a1512', .33, .02, 12, X, .155, Z, 0, .33);
      kit.add('glow', new THREE.TorusGeometry(.33, .028, 4, 16), '#58f0b0', Kit.m(X, .175, Z, Math.PI / 2));
      for (let k = 0; k < 4; k++) if (k !== d) swept(kit, 'stone', '#6f7a86', k % 2 ? 1 : .1, .3, k % 2 ? .1 : 1, X + DX[k] * .45, 0, Z + DY[k] * .45);
      kit.light(X, .5, Z, .9, 1.9, '#4affb0');
    }
    if (c === ROOF) {
      const across = type(x - 1, y) !== HOUSE || type(x + 1, y) !== HOUSE;
      kit.box('plaster', kit.pick(look.walls), across ? 1 : .9, .4, across ? .9 : 1, X, 0, Z);
      swept(kit, 'plank', '#f0b45c', across ? 1.02 : .74, .08, across ? .74 : 1.02, X, .4, Z);
      for (const s of [-1, 1]) swept(kit, 'flat', '#8a5a30', across ? 1.02 : .07, .13, across ? .07 : 1.02, X + (across ? 0 : s * .39), .4, Z + (across ? s * .39 : 0));
      // Crates at both ends show the way up.
      for (let d = 0; d < 4; d++) if (type(x + DX[d], y + DY[d]) === STREET) {
        kit.box('plank', '#c98a4c', d % 2 ? .62 : .24, .24, d % 2 ? .24 : .62, X + DX[d] * .56, 0, Z + DY[d] * .56);
        swept(kit, 'flat', '#ffd98a', d % 2 ? .62 : .05, .03, d % 2 ? .05 : .62, X + DX[d] * .56, .24, Z + DY[d] * .56);
      }
    }
  }
  // Houses: the biggest rectangles that fit, at most three squares long.
  const full = new Set<string>();
  const wall = (x: number, y: number) => type(x, y) === HOUSE && !full.has(`${x},${y}`);
  const outside = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H;
  const water = (x: number, y: number) => level.district === 2 && (y > H + 1 || x < -2 && y > H - 4);
  const house = (x: number, y: number, w: number, d: number, out: boolean) => {
    const X = x + ox + (w - 1) / 2, Z = y + oz + (d - 1) / 2;
    const gray = out ? .62 : 1;
    const roof = kit.shade(new THREE.Color(kit.pick(look.roofs)).multiplyScalar(gray), .03);
    const plaster = kit.shade(new THREE.Color(kit.pick(look.walls)).multiplyScalar(gray), .02);
    const tall = out && y + d <= 0 ? kit.range(.6, 1.1) : 0;
    const eave = .44 + tall;
    const bw = w - .1, bd = d - .1;
    kit.box('stone', new THREE.Color('#8a8296').multiplyScalar(gray), bw, .14, bd, X, 0, Z);
    kit.box('plaster', plaster, bw - .02, eave - .1, bd - .02, X, .1, Z);
    const turn = d > w || d === w && kit.rand() < .4;
    const [long, deep] = turn ? [bd, bw] : [bw, bd];
    const rise = Math.min(.95, deep * (.4 + kit.rand() * .1)) ;
    kit.put(X, 0, Z, turn ? Math.PI / 2 : 0, () => kit.gable(long / .4, deep / .4, rise / .4, eave / .4, roof, plaster, .1), .4);
    // Beams, doors and warm windows on the side that faces us.
    const front = Z + bd / 2;
    for (let i = 0; i < w; i++) {
      const fx = X - w / 2 + i + .5;
      if (kit.rand() < .72) kit.window(.26, .24, fx + kit.range(-.12, .12), .15 + tall * .5, front + .012, 0, out ? kit.range(.3, 1.6) : kit.range(.1, .9));
      else { kit.box('flat', '#38262a', .28, .36, .05, fx, 0, front); kit.box('plank', kit.pick(['#7a4a30', '#3f5f6a', '#6a3a4a']), .21, .31, .07, fx, 0, front); }
      if (!out && !dark && kit.rand() < .5) kit.light(fx, .35, front + .3, .55, 1.7);
    }
    for (const s of [-1, 1]) kit.box('flat', PALETTE.timber, .05, eave - .1, .05, X + s * (bw / 2 - .02), .1, front - .02);
    if (kit.rand() < .5) {
      const cx = X + (turn ? 0 : kit.range(-.3, .3) * w), cz = Z + (turn ? kit.range(-.2, .3) * d : -.06);
      kit.box('stone', '#8a7078', .17, .32, .17, cx, eave + rise - .1, cz); kit.box('flat', '#54424c', .22, .05, .22, cx, eave + rise + .2, cz);
    }
    if (level.district === 0 && !out && kit.rand() < .45 && w > 1) { // market awnings
      const cloth = kit.pick(PALETTE.cloth);
      for (let i = 0; i < 6; i++) kit.box('flat', i % 2 ? cloth : '#f4e8d0', .15, .03, .2, X - .375 + i * .15, .36, front + .03, .5);
    }
  };
  for (let y = -M; y < H + M; y++) for (let x = -M; x < W + M; x++) {
    if (!wall(x, y)) continue;
    const out = outside(x, y);
    if (water(x, y)) continue;
    // Streets run on into the dark outside the quarter.
    if (out && (x === -1 || y === -1 || x === W || y === H ? false : ((x + 90) % 4 === 0 || (y + 90) % 4 === 0))) continue;
    const same = (a: number, b: number) => wall(a, b) && outside(a, b) === out && !(out && !(a === -1 || b === -1 || a === W || b === H) && ((a + 90) % 4 === 0 || (b + 90) % 4 === 0)) && !water(a, b);
    let w = 1, d = 1;
    while (w < 3 && same(x + w, y)) w++;
    grow: while (d < (w > 2 ? 2 : 3)) { for (let i = 0; i < w; i++) if (!same(x + i, y + d)) break grow; d++; }
    if (w === 3 && d === 1 && kit.rand() < .4) w = 2;
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) full.add(`${x + i},${y + j}`);
    house(x, y, w, d, out);
  }
  if (level.district === 2) {
    kit.floor('water', '#fff', W + 60, 30, 0, .02, oz + H + 16.4);
    kit.box('plank', '#8a6a4c', W + 40, .2, .5, 0, -.05, oz + H + 1.2);
    for (let x = -W; x < W; x += 3.4) { kit.cone('flat', '#4a3a34', .13, .6, 7, x, 0, oz + H + 1.4, 0, .12); }
    for (const x of [-6, .5, 6.5]) kit.put(x, .1, oz + H + 3.1, kit.range(-.3, .3) + Math.PI / 2, () => {
      kit.cone('plank', '#7a4a34', .45, .34, 8, 0, 0, 0, 0, .7); kit.box('flat', '#4a3028', .08, 2, .08, 0, .2, 0); kit.box('flat', '#e6d6b8', .06, 1, 1, .02, 1, 0); kit.light(0, .9, .3, .8, 2.6);
    });
  }
  if (level.district === 3) { // castle wall and towers behind
    const z = oz - 4.2;
    kit.put(0, 0, z, 0, () => { kit.rampart(-(W + 24) / .6 / 2, 0, (W + 24) / .6 / 2, 0, 4.6); for (const x of [-15, -5, 6, 16]) { kit.tower(x, -.6, 0, 1.9, 6.4, '#5a4a86'); kit.wallTorch(x + 4, 2.6, .6); } }, .6);
  }

  // Things in the street.
  const flames: Flame[] = kit.flames;
  const catLight = kit.flame(0, 1.1, 0, dark ? .5 : .75, 2.3, '#ffe2b4'); catLight.flicker = 0;
  const flash = kit.flame(0, 1.2, 0, 0, 6, '#fff0b8'); flash.flicker = 0; flash.on = false;
  const lampAt: THREE.Vector3[] = [];
  const lampLights: Flame[] = [];
  const post = (i: number): [number, number] => {
    const x = i % W, y = Math.floor(i / W);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (type(x + a, y + b) === HOUSE) return [x + ox + a * .43, y + oz + b * .43];
    return [x + ox - .43, y + oz - .43];
  };
  for (const i of town.lamps) {
    const [x, z] = post(i);
    kit.box('flat', PALETTE.iron, .07, 1.15, .07, x, 0, z);
    kit.cone('flat', PALETTE.iron, .2, .14, 4, x, 1.43, z, Math.PI / 4);
    kit.box('flat', PALETTE.iron, .2, .04, .2, x, 1.13, z);
    lampAt.push(new THREE.Vector3(x, 1.3, z));
    const f = kit.flame(i % W + ox, 1.25, Math.floor(i / W) + oz, 2.5, 3.3, '#ffb25a'); f.flicker = .05; lampLights.push(f);
  }
  if (!dark) {
    // Hanging lanterns at the crossings, only for beauty.
    let n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (type(x, y) !== STREET || [0, 1, 2, 3].filter(d => type(x + DX[d], y + DY[d]) === STREET).length < 3 || kit.rand() < .3 || n > 13) continue;
      n++;
      const [lx, lz] = post(y * W + x);
      kit.box('flat', PALETTE.iron, .06, .92, .06, lx, 0, lz);
      kit.add('glow', new THREE.BoxGeometry(.15, .19, .15), '#ffc45c', Kit.m(lx, 1.0, lz));
      kit.cone('flat', PALETTE.iron, .15, .1, 4, lx, 1.1, lz, Math.PI / 4);
      kit.light(lx * .85 + (x + ox) * .15, .8, lz * .85 + (y + oz) * .15, 1.15, 2.9);
    }
  }
  const alongX = (i: number) => type(i % W + 1, Math.floor(i / W)) !== HOUSE;
  for (const i of town.washing) {
    const x = i % W + ox, z = Math.floor(i / W) + oz;
    for (const s of [-1, 1]) kit.box('flat', PALETTE.woodDark, .06, 1.05, .06, x + (alongX(i) ? 0 : s * .46), 0, z + (alongX(i) ? s * .46 : 0));
    kit.box('flat', '#e8d8b8', alongX(i) ? .02 : .92, .02, alongX(i) ? .92 : .02, x, 1.0, z);
  }
  for (const i of town.gates) {
    const x = i % W + ox, z = Math.floor(i / W) + oz, a = alongX(i);
    for (const s of [-1, 1]) kit.box('stone', '#b4b0c8', .3, 1.05, .16, x + (a ? 0 : s * .47), 0, z + (a ? s * .47 : 0));
    swept(kit, 'stone', '#c8c4dc', a ? .22 : 1.1, .16, a ? 1.1 : .22, x, 1.0, z);
  }
  for (const i of town.bells) {
    const [x, z] = post(i);
    kit.box('flat', '#6a4630', .09, 1.35, .09, x, 0, z);
    kit.box('flat', '#6a4630', Math.abs(i % W + ox - x) + .1, .08, .08, (x + i % W + ox) / 2, 1.3, z);
  }
  for (const i of town.kennels) { // a straw bed where a dog sleeps
    const x = i % W + ox, z = Math.floor(i / W) + oz;
    swept(kit, 'flat', '#c9963e', .78, .03, .78, x, .0, z); swept(kit, 'flat', '#8a3040', .62, .035, .62, x, .005, z);
  }
  return { group: kit.finish(), flames, lampLights, lampAt, catLight, flash, mood: look.mood, ox, oz };
}
export type { Dir };
