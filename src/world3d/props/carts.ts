import type * as THREE from 'three';
import { Kit, PALETTE, type Tint } from '../kit';
import { surfaces, type Surface } from '../materials';

let dry: THREE.Material | null = null;
/** Planks that snow never settles on. A white cart on a white yard is no
 *  longer a readable puzzle piece, so the loads are kept covered. */
export function dryPlank(): THREE.Material {
  if (dry) return dry;
  const plank = surfaces().plank;
  dry = plank.clone();
  dry.onBeforeCompile = (shader, renderer) => {
    plank.onBeforeCompile(shader, renderer);
    shader.uniforms.uSnow = { value: 0 };
  };
  return dry;
}

/** Welds every part into ONE surface, so a loaded cart that slides around on
 *  its own costs a single draw call instead of one per material. */
export class SinglePiece extends Kit {
  constructor(seed: number, private readonly only: Surface = 'plank') { super(seed); }
  override add(_surface: Surface, geometry: THREE.BufferGeometry, tint: Tint, m?: THREE.Matrix4): void {
    super.add(this.only, geometry, tint, m);
  }
}

export type Cargo = 'sacks' | 'barrels' | 'crates' | 'produce' | 'cloth' | 'hay' | 'logs' | 'canvas' | 'pots';

/** What is likely to be blocking the way, by where the job takes place. */
export const CARGO_FOR: Record<string, Cargo[]> = {
  mill: ['sacks', 'hay', 'crates', 'canvas'], granary: ['sacks', 'hay', 'barrels', 'produce'],
  bakery: ['sacks', 'produce', 'crates', 'logs'], tavern: ['barrels', 'crates', 'produce', 'canvas'],
  cathedral: ['cloth', 'crates', 'logs', 'pots'], warehouse: ['crates', 'barrels', 'canvas', 'sacks'],
  ship: ['barrels', 'crates', 'logs', 'canvas'], docks: ['barrels', 'produce', 'crates', 'canvas'],
  castle: ['crates', 'barrels', 'cloth', 'logs'], market: ['produce', 'cloth', 'pots', 'sacks', 'hay'],
  garden: ['produce', 'pots', 'hay', 'crates'], monastery: ['barrels', 'cloth', 'sacks', 'pots'],
  tower: ['crates', 'logs', 'canvas', 'barrels'], manor: ['cloth', 'pots', 'crates', 'produce'],
  night: ['canvas', 'barrels', 'crates', 'logs'],
};

const BED = .34;

/** Four wheels, a plank bed and painted side boards. The long axis is X: wheels
 *  sit on the long sides, so you can see at a glance which way it rolls. */
function wagon(kit: Kit, long: number, wide: number, paint: Tint, trim: Tint): void {
  const bed = wide * .78;
  const w = (wide - bed) / 2;
  for (const side of [-1, 1]) {
    for (let k = 0; k < (long > 4 ? 3 : 2); k++) {
      const n = long > 4 ? 3 : 2;
      const x = -long / 2 + long * (k + .5) / n;
      kit.box('plank', '#2a2026', .8, .66, w, x, 0, side * (wide - w) / 2);
      kit.box('plank', '#caa878', .56, .69, w * .7, x, 0, side * (wide - w) / 2);
      kit.box('plank', '#8a6248', .16, .72, w * .74, x, 0, side * (wide - w) / 2);
    }
    // Running board between the wheels, so the whole footprint reads as solid.
    kit.box('plank', '#3c2c30', long * .98, .2, w * .8, 0, .06, side * (wide - w) / 2);
    kit.box('plank', paint, long, .3, .13, 0, BED, side * (bed / 2 - .05));
    kit.box('plank', trim, long, .06, .17, 0, BED + .28, side * (bed / 2 - .05));
    kit.box('plank', paint, .13, .3, bed, side * (long / 2 - .065), BED, 0);
    kit.box('plank', trim, .17, .06, bed, side * (long / 2 - .085), BED + .28, 0);
  }
  kit.box('plank', '#6d4d3a', long, .12, bed, 0, BED - .1, 0);
}

export function loadedCart(kit: Kit, long: number, wide: number, cargo: Cargo, paint: Tint): void {
  wagon(kit, long, wide, paint, '#d8b27a');
  const inner = wide * .78 - .26;
  const n = Math.max(2, Math.round((long - .3) / .92));
  const step = (long - .35) / n;
  const at = (i: number) => -long / 2 + .175 + step * (i + .5);
  const y = BED + .02;
  switch (cargo) {
    case 'sacks':
      for (let i = 0; i < n; i++) for (const q of [-1, 1]) kit.sack(at(i) + kit.range(-.05, .05), q * inner * .26, y - .05, .78, kit.pick(['#d8bf92', '#c9b08a', '#b89a72']));
      break;
    case 'barrels':
      for (let i = 0; i < n; i++) { kit.barrel(at(i), 0, y, .82); kit.cone('plank', '#7a5540', .3, .04, 10, at(i), y + .8, 0, 0, .3); }
      break;
    case 'crates':
      for (let i = 0; i < n; i++) kit.crate(at(i), kit.range(-.05, .05), y, Math.min(step * .9, .82), kit.range(-.1, .1));
      break;
    case 'produce':
      for (let i = 0; i < n; i++) {
        const c = PALETTE.fruit[(i * 2 + Math.floor(kit.rand() * 2)) % PALETTE.fruit.length];
        kit.box('plank', '#8a6248', .07, .34, inner, at(i) + step / 2, y, 0);
        for (let k = 0; k < 9; k++) kit.ball('plank', kit.shade(c, .07), .17, at(i) + ((k % 3) - 1) * step * .28, y + .3 + kit.range(0, .08), (Math.floor(k / 3) - 1) * inner * .32);
      }
      break;
    case 'cloth':
      for (let i = 0; i < n * 2; i++) kit.box('plank', kit.shade(PALETTE.cloth[(i * 3 + 1) % PALETTE.cloth.length], .05), step * .42, .34, inner * .94, -long / 2 + .175 + step * (i + .5) / 2, y, 0);
      break;
    case 'hay':
      kit.box('plank', '#c99a3e', long - .4, .3, inner, 0, y, 0);
      for (let i = 0; i < n * 3; i++) kit.box('plank', kit.shade('#e2b850', .08), kit.range(.4, .75), .16, kit.range(.2, .4), kit.range(-long / 2 + .5, long / 2 - .5), y + .24, kit.range(-inner * .32, inner * .32), 0, kit.range(-.6, .6), 0);
      break;
    case 'logs':
      for (let q = 0; q < 4; q++) kit.box('plank', kit.shade('#8d6242', .05), long - .4, .27, inner * .22, 0, y, (q - 1.5) * inner * .25);
      for (let q = 0; q < 3; q++) kit.box('plank', kit.shade('#a5744c', .05), long - .55, .25, inner * .22, 0, y + .26, (q - 1) * inner * .25);
      for (const x of [-.3, .3]) kit.box('plank', '#e0c890', .1, .58, inner * .9, x * long, y, 0);
      break;
    case 'canvas':
      for (let i = 0; i < n * 2; i++) {
        const x = -long / 2 + .16 + (long - .32) * (i + .5) / (n * 2);
        const c = i % 2 ? '#e6d6b4' : paint;
        for (const [dz, rx] of [[-.29, -.75], [.29, .75]]) kit.box('plank', c, (long - .32) / (n * 2), .07, inner * .52, x, y + .3, dz * inner, rx * .62);
        kit.box('plank', c, (long - .32) / (n * 2), .07, inner * .26, x, y + .47, 0);
      }
      break;
    case 'pots':
      for (let i = 0; i < n; i++) for (const q of [-1, 1]) {
        const c = kit.shade(kit.pick(['#b5613c', '#4f7896', '#c98a4a', '#5d8a6c']), .04);
        kit.cone('plank', c, .15, .3, 8, at(i), y, q * inner * .26, 0, .25);
        kit.cone('plank', c, .25, .16, 8, at(i), y + .3, q * inner * .26, 0, .14);
        kit.cone('plank', '#2a1c20', .1, .02, 8, at(i), y + .46, q * inner * .26, 0, .1);
      }
  }
}

/** The cat's own wagon: scarlet and gilt, open on top so the cat shows. */
export function catCart(kit: Kit, long: number, wide: number): void {
  wagon(kit, long, wide, '#c2343c', '#ffd46a');
  const inner = wide * .78 - .22;
  kit.box('plank', '#e8b84a', long - .3, .05, inner, 0, BED, 0);
  kit.box('plank', '#b02a38', long - .5, .06, inner - .2, 0, BED + .01, 0);
  kit.box('plank', '#e0626a', long - .95, .07, inner - .6, 0, BED + .015, 0);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    kit.box('plank', '#f0c050', .22, .5, .22, a * (long / 2 - .11), BED, b * (wide * .39 - .1));
    kit.ball('plank', '#ffe08a', .15, a * (long / 2 - .11), BED + .56, b * (wide * .39 - .1), 1);
  }
}
