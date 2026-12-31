import * as THREE from 'three';
import { Kit, PALETTE, type Tint } from '../kit';

/** Open wooden hull, bow towards +X, waterline at y = 0. */
function hull(kit: Kit, long: number, wide: number, deep: number, paint: Tint, inside: Tint): void {
  const shape = (s: number, y: number) => {
    const g = new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      // Sharpen the bow and lift both ends, so it is a boat and not a bowl.
      const lift = Math.pow(Math.abs(x), 3) * .28 * (p.getY(i) > -.05 ? 1 : .4);
      p.setXYZ(i, x * long / 2 * s, Math.max(-.8, p.getY(i)) * deep * s + lift + y + .06, p.getZ(i) * wide / 2 * s * (x > .3 ? 1 - (x - .3) * .45 : 1));
    }
    return g.toNonIndexed();
  };
  kit.add('plank', shape(1, deep * .55), paint);
  kit.add('plank', shape(.9, deep * .6), inside);
  // Bottom boards above the waterline, or the river shows through the hull.
  kit.box('plank', inside, long * .72, .05, wide * .62, -.06 * long, .16, 0);
  kit.box('plank', inside, long * .86, .04, wide * .34, 0, .15, 0);
  const rim = new THREE.TorusGeometry(1, .035, 4, 22);
  const p = rim.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    p.setXYZ(i, x * long / 2, deep * .57 + Math.pow(Math.min(1, Math.abs(x)), 3) * .28 + p.getZ(i) * 2, p.getY(i) * wide / 2 * (x > .3 ? 1 - (x - .3) * .45 : 1));
  }
  kit.add('plank', rim, '#e0b880');
}

export function rowboat(kit: Kit, paint: Tint, cargo: 'oars' | 'nets' | 'fish' = 'oars'): void {
  hull(kit, 3.6, 1.6, .75, paint, '#8a6248');
  for (const x of [-.8, .35]) kit.box('plank', '#c89a68', .32, .1, 1.35, x, .34, 0);
  if (cargo === 'oars') for (const s of [-1, 1]) { kit.box('plank', '#e0c090', 2, .07, .09, -.1, .5, s * .3, 0, s * .12); kit.box('plank', '#f0dcb0', .5, .06, .24, 1, .5, s * .42, 0, s * .12); }
  if (cargo === 'nets') for (let i = 0; i < 6; i++) kit.ball('plank', kit.shade('#6a7a70', .06), .3, -.2 + kit.range(-.5, .5), .35, kit.range(-.3, .3));
  if (cargo === 'fish') { kit.box('plank', '#a8784a', .9, .35, .8, -.2, .3, 0); for (let i = 0; i < 9; i++) kit.box('plank', kit.shade('#b8c8dc', .07), .34, .09, .14, -.2 + kit.range(-.28, .28), .62, kit.range(-.25, .25), 0, kit.range(0, 3)); }
}

export function sailboat(kit: Kit, paint: Tint, sail: Tint, set = true): void {
  hull(kit, 5.6, 2.1, 1, paint, '#8a6248');
  kit.box('plank', '#a8784a', 4, .1, 1.5, -.2, .35, 0);
  kit.box('plank', PALETTE.woodDark, .16, 5.2, .16, .4, .3, 0);
  if (set) {
    const rows = 7;
    for (let i = 0; i < rows; i++) {
      const w = 2.5 * (1 - i / rows * .82);
      kit.box('plank', i % 2 ? sail : '#f0e2c4', w, .56, .06, .3 - w / 2, 1.3 + i * .53, Math.sin(i / rows * 3) * .22);
      kit.box('plank', '#f0e2c4', w * .5, .5, .05, .55 + w * .25, 1.1 + i * .5, Math.sin(i / rows * 3) * .16);
    }
  } else { kit.box('plank', '#e6d6b4', 2.6, .3, .32, -.8, 1.3, 0); kit.box('plank', '#8a6248', 2.8, .1, .1, -.8, 1.22, 0); }
  kit.box('plank', sail, .7, .3, .05, .05, 5.3, 0);
  kit.crate(-1.5, 0, .4, .6); kit.barrel(1.3, 0, .4, .55);
}
