import * as THREE from 'three';
import { Board, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import type { Mood } from '../mood';
import { crowd, embers, halos, stainedGlass } from '../props/arena';

/** One candle: where its flame is, its note colour, and how brightly it is sounding (0..1). */
export interface CandleSpot { x: number; y: number; color: number }

/** How far below its flame a candlestick stands, in game pixels. */
const LIFT = 64;
const WARM = new THREE.Color('#ffb860');

/** The high altar at night, with the congregation watching from the pews. */
export function ritualStage(options: { candles: CandleSpot[]; sounding: (index: number) => number; mood?: Partial<Mood> }): Stage {
  const { candles, sounding } = options;
  const board = new Board(21, 195, 380);
  const pitch = board.view.pitch;
  const kit = new Kit(41, options.mood?.season);
  const wallZ = board.z(232);

  // Nave floor, carpet and the steps up to the altar.
  kit.floor('flag', '#857890', 84, 60, 0, 0, 6);
  kit.box('flat', PALETTE.gold, 4.5, .05, 32, 0, 0, 18.6);
  kit.box('flat', '#8a2636', 4, .07, 32, 0, 0, 18.6);
  const step = (w: number, z0: number, y: number, tint: string) => kit.box('flag', tint, w, .4, z0 - wallZ, 0, y, (z0 + wallZ) / 2);
  step(19, 2.9, 0, '#8a7d94');
  step(17.4, 2.2, .4, '#9a8ca2');

  // Back wall with its windows, pillars and arches.
  const wallH = 25;
  kit.box('stone', '#6a6078', 90, wallH, 1, 0, 0, wallZ - .6);
  stainedGlass(kit, 0, 3.4, wallZ, 4.6, 13.5);
  for (const s of [-1, 1]) {
    stainedGlass(kit, s * 6.4, 3.4, wallZ, 2.7, 10.5);
    for (let i = 0; i < 4; i++) stainedGlass(kit, s * (14.5 + i * 7), 4, wallZ, 3, 11);
    for (let i = 0; i < 5; i++) {
      const x = s * (10.4 + i * 7);
      kit.cone('stone', PALETTE.stoneLight, 1, .7, 8, x, 0, wallZ + 1.1, Math.PI / 8, .9);
      kit.cone('stone', PALETTE.stone, .66, wallH, 8, x, .7, wallZ + 1.1, Math.PI / 8, .66);
      kit.wallTorch(x, 3.4, wallZ + 1.7);
    }
    kit.cone('stone', PALETTE.stone, .45, wallH, 8, s * 3.7, .8, wallZ + .4, 0, .45);
    kit.banner(s * 9, 4.6, wallZ + .1, '#7a2438', 1.2, 4);
    // Colour thrown on the floor by the windows.
    kit.light(s * 6.4, 1, wallZ + 3.5, .5, 4, '#7a6cff');
  }
  kit.light(0, 1, wallZ + 3.4, .55, 5, '#6c8cff');

  // The altar: white cloth, gold hem, chalice and book.
  const altarY = .8;
  const altarZ = board.z(392);
  kit.box('stone', PALETTE.stoneLight, 11.4, 1.1, 1.7, 0, altarY, altarZ);
  for (let i = -3; i <= 3; i++) kit.box('stone', PALETTE.stoneDark, 1.05, .7, .1, i * 1.5, altarY + .15, altarZ + .84);
  kit.box('flat', '#e6dcc8', 11.9, .14, 2, 0, altarY + 1.1, altarZ);
  kit.box('flat', '#8a2636', 3.2, .16, 2.04, 0, altarY + 1.1, altarZ);
  for (const s of [-1, 1]) kit.box('flat', PALETTE.gold, .16, .17, 2.06, s * 1.6, altarY + 1.1, altarZ);
  kit.box('flat', PALETTE.gold, 11.9, .1, .05, 0, altarY + 1.06, altarZ + 1.02);
  kit.cone('flat', PALETTE.gold, .3, .12, 8, 0, altarY + 1.26, altarZ, 0, .2);
  kit.cone('flat', PALETTE.gold, .08, .4, 8, 0, altarY + 1.3, altarZ);
  kit.cone('flat', PALETTE.gold, .16, .4, 8, 0, altarY + 1.6, altarZ, 0, .36);
  kit.put(-3.4, altarY + 1.24, altarZ + .1, .15, () => { kit.box('flat', '#54283a', 1.5, .1, 1.05); for (const s of [-1, 1]) kit.box('flat', '#f0e4c8', .68, .1, .95, s * .35, .08, 0, 0, 0, s * .1); });
  for (const x of [3, 3.7]) kit.cone('flat', '#c98a48', .22, .3, 7, x, altarY + 1.24, altarZ + .1, 0, .3);

  // Candlesticks. Each one carries a collar in its own note's colour.
  const lift = board.h(LIFT);
  const tops = candles.map(c => new THREE.Vector3(board.x(c.x), lift, board.z(c.y + LIFT)));
  tops.forEach((p, i) => {
    const base = .8;
    kit.cone('flat', '#a8803c', .5, .22, 8, p.x, base, p.z, 0, .3);
    kit.cone('flat', '#c89a48', .13, lift - base - 2.2, 8, p.x, base + .2, p.z, 0, .11);
    kit.ball('flat', '#c89a48', .24, p.x, base + (lift - base) * .4, p.z, 1);
    kit.cone('flat', candles[i].color, .2, .28, 8, p.x, lift - 2.1, p.z, 0, .52);
    kit.cone('flat', '#e8c060', .52, .1, 8, p.x, lift - 1.84, p.z, 0, .54);
    kit.cone('flat', '#f4e8cc', .27, 1.4, 8, p.x, lift - 1.8, p.z, 0, .24);
  });

  // Incense, side candles, and the pews.
  for (const s of [-1, 1]) {
    kit.cone('flat', PALETTE.gold, .4, .7, 8, s * 7.6, .8, 1.4, 0, .5);
    kit.smoke(s * 7.6, 1.6, 1.4);
    for (let i = 0; i < 3; i++) kit.candle(s * (6.6 + i * .5), .4, 2.55 + (i % 2) * .1, .4 + i * .15, .3);
  }
  const seats: { sprite: string; x: number; z: number; y: number; size: number }[] = [];
  const breeds = ['tuxedo', 'siamese', 'maine_coon', 'russian_blue', 'bengal'];
  for (let r = 0; r < 5; r++) {
    const z = 9.4 + r * 3.5;
    for (const s of [-1, 1]) for (const [from, to] of [[3, 9.6], [12.4, 21], [23.8, 33]]) {
      const w = to - from;
      const x = s * (from + to) / 2;
      kit.box('plank', PALETTE.wood, w, .18, 1.1, x, .7, z);
      kit.box('plank', '#7a5440', w, 1.1, .16, x, .8, z + .62);
      kit.box('flat', PALETTE.woodLight, w + .1, .12, .26, x, 1.85, z + .62);
      for (const e of [-1, 1]) { kit.box('plank', PALETTE.woodDark, .22, 1.9, 1.4, x + e * w / 2, 0, z + .1); kit.ball('flat', PALETTE.woodLight, .2, x + e * w / 2, 1.98, z + .6, 1); }
      for (let q = from + 1; q < to - .5; q += 1.7) if (kit.rand() < .5) seats.push({ sprite: `${kit.pick(breeds)}/north`, x: s * q, z: z + .1, y: .75, size: 2.5 });
    }
  }
  for (const s of [-1, 1]) for (const z of [6.6, 13.6, 20.6]) for (const x of [11, 22.4]) {
    kit.cone('stone', PALETTE.stone, .8, .5, 8, s * x, 0, z, Math.PI / 8);
    kit.cone('flat', PALETTE.iron, .1, 2, 6, s * x, .4, z, 0, .08);
    kit.candle(s * x, 2.3, z, .5, .5);
    kit.light(s * x, 2, z + .5, 1.1, 8);
  }
  // Side chapels, seen on wide screens: a small altar and a bank of votive candles.
  for (const s of [-1, 1]) for (const [x, cloth] of [[17.4, '#2f4a80'], [27.6, '#3f6a4a']] as const) {
    kit.box('flag', '#83768e', 6.4, .3, 5, s * x, 0, wallZ + 3);
    kit.box('stone', PALETTE.stoneLight, 4, 1.4, 1.3, s * x, .3, wallZ + 2.4);
    kit.box('flat', cloth, 4.2, .12, 1.5, s * x, 1.7, wallZ + 2.4);
    kit.box('flat', '#e6dcc8', 1.3, .14, 1.54, s * x, 1.7, wallZ + 2.4);
    kit.cone('flat', PALETTE.gold, .2, 1.4, 6, s * x, 1.8, wallZ + 2.2, 0, .12);
    kit.box('flat', PALETTE.gold, .9, .16, .12, s * x, 2.6, wallZ + 2.2);
    for (let i = 0; i < 8; i++) kit.candle(s * x - 1.75 + i * .5 + (i > 3 ? .25 : -.25), 1.8, wallZ + 2.7, .3 + (i * 7 % 3) * .12, .22);
    kit.light(s * x, 2, wallZ + 4, .9, 6);
    kit.rug(s * x, wallZ + 6.6, 4, 1.7, cloth);
  }
  const group = kit.finish();
  crowd(group, pitch, seats);

  const flames = tops.map(p => kit.flame(p.x, p.y, p.z + .5, 0, 3));
  const fire = embers(group, new THREE.ConeGeometry(.3, 1.3, 6), tops.length);
  const heart = embers(group, new THREE.ConeGeometry(.15, .7, 5), tops.length);
  const bloom = halos(group, tops.length, pitch);
  const notes = candles.map(c => new THREE.Color(c.color));
  const level = tops.map(() => 0);
  const color = new THREE.Color();
  const white = new THREE.Color('#ffffff');
  return {
    group, view: board.view, flames, mood: { ...options.mood, time: 1, indoor: true, lamps: .8, snow: 0, flakes: 0, rain: 0, fog: .22, plague: 0 },
    shadow: { center: new THREE.Vector3(0, 0, 4), size: 18 },
    focus: { x: 0, y: 150, w: 390, h: 330, dim: .3 },
    update(seconds, delta) {
      tops.forEach((p, i) => {
        // Leaps up at once with the note, then dies away a little slower.
        level[i] = Math.max(sounding(i), level[i] - delta * 6);
        const n = level[i];
        const sway = 1 + .1 * Math.sin(seconds * 11 + i * 2) + .06 * Math.sin(seconds * 17 + i);
        const h = (.5 + n * 1.25) * sway;
        fire.place(i, p.x, p.y - .45 + h * .65, p.z, .55 + n * .85, h, .55 + n * .85);
        fire.tint(i, color.copy(WARM).lerp(notes[i], n).multiplyScalar(1 + n * 2.2));
        heart.place(i, p.x, p.y - .45 + h * .45, p.z + .4 + n * .4, .8 + n * 2, h * (1 + n * .5), .5);
        heart.tint(i, color.copy(WARM).lerp(white, .5 + n * .5).multiplyScalar(1 + n));
        bloom.place(i, p.x, p.y + .1 + n * .4, p.z + .6, .8 + n * 2.6);
        bloom.tint(i, color.copy(WARM).multiplyScalar(.22).lerp(notes[i], n));
        const f = flames[i];
        f.color.copy(WARM).lerp(notes[i], n);
        f.power = .9 + n * 3.6;
        f.radius = 3 + n * 5;
      });
    },
    dispose() { fire.dispose(); heart.dispose(); bloom.dispose(); },
  };
}
