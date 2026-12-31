import * as THREE from 'three';
import { SEASON_COLORS } from '../kit';
import type { Season } from '../mood';
import { PIERS, PIER_W, QUAY } from './plan';

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Middle of the river that comes down from the hills and round the west wall. */
const river = (z: number) => -44 + 7 * Math.sin(z * .055) + Math.max(0, z) * .4;

/** Height of the land. The harbour is at 1, the cathedral hill about 4 higher. */
export function land(x: number, z: number): number {
  let y = 1 + .7 * smooth(11, 7.6, z) + 2.7 * smooth(-3.6, -12.6, z) + 1.8 * smooth(-16, -28, z);
  y += 1.7 * Math.exp(-((x - 24.6) ** 2 + (z + 7) ** 2) / 34);
  const r = Math.hypot(x * .95, z + 6);
  y += smooth(34, 66, r) * smooth(20, -20, z) * (8 + 3.4 * Math.sin(x * .09) + 2.4 * Math.sin(z * .13 + x * .05));
  if (z < -34) y += smooth(-34, -72, z) * (6 + 4.5 * Math.sin(x * .07 + 1));
  if (z < -60) y -= (z + 60) ** 2 * .028;
  const shore = QUAY + (Math.abs(x) > 30 ? 1.5 * Math.sin(x * .4) - (Math.abs(x) - 30) * .25 : 0);
  if (z > shore) y = Math.abs(x) > 30 ? 1 - Math.min(3.2, (z - shore) * .9) : -2.2;
  const bank = smooth(4.5, 13, Math.abs(x - river(z)));
  return bank < 1 ? -2.4 + (y + 2.4) * bank : y;
}

/** The planks of a pier are a little above the quay. */
export function onPier(x: number, z: number): boolean {
  return z > QUAY - .3 && PIERS.some(p => Math.abs(x - p.x) < PIER_W / 2 - .3 && z < QUAY + p.long - .5);
}
/** Where feet stand. */
export function floorAt(x: number, z: number): number { return z > QUAY - .6 ? 1.12 : land(x, z) + .04; }

/** Is this spot inside the town, where the ground is paved? */
const paved = (x: number, z: number) => Math.abs(x) < 29.6 && z > -29 && z < 16.4;
const gardens: [number, number, number][] = [[-18, -9.4, 4.6], [-26, -14, 5], [21.5, -10.4, 3.4], [29, -5.5, 4.4], [0, -29, 6], [12, -28.6, 5], [-24, -27, 6], [24.6, -8.6, 4]];

/**
 * One sheet of land, with small squares in the town and big ones in the hills.
 * Two meshes share its corners: cobbles for the town and grass for the rest.
 */
export function buildLand(season: Season): { cobble: THREE.BufferGeometry; grass: THREE.BufferGeometry } {
  const axis = (from: number, to: number, step: number, min: number, max: number) => {
    const inner: number[] = [];
    for (let v = from; v <= to + .001; v += step) inner.push(v);
    let s = step;
    for (let v = from; v > min;) { s = Math.min(6.5, s * 1.22); v -= s; inner.unshift(v); }
    s = step;
    for (let v = to; v < max;) { s = Math.min(6.5, s * 1.22); v += s; inner.push(v); }
    return inner;
  };
  const xs = axis(-31, 33, 1, -125, 125);
  const zs = axis(-30, 17, 1, -135, 40);
  const n = xs.length * zs.length;
  const position = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const uvCobble = new Float32Array(n * 2);
  const uvGrass = new Float32Array(n * 2);
  const ground = SEASON_COLORS[season].ground.map(c => new THREE.Color(c));
  const sand = new THREE.Color('#b89a78');
  const wheat = new THREE.Color(season === 'spring' ? '#9fbf5a' : season === 'winter' ? '#8a8468' : '#c9a24a');
  const stone = new THREE.Color('#a89aa2');
  const warm = new THREE.Color('#b59a86');
  const c = new THREE.Color();
  zs.forEach((z, j) => xs.forEach((x, i) => {
    const k = j * xs.length + i;
    const y = land(x, z);
    position.set([x, y, z], k * 3);
    uvCobble.set([x * .16, z * .16], k * 2);
    uvGrass.set([x * .2, z * .2], k * 2);
    const garden = gardens.some(g => Math.hypot(x - g[0], z - g[1]) < g[2]);
    if (paved(x, z) && !garden) c.copy(stone).lerp(warm, .5 + .5 * Math.sin(x * .4 + z * .3)).multiplyScalar(.94 + .06 * Math.sin(x * 1.9 + z * 2.3));
    else {
      c.copy(ground[Math.sin(x * .3) + Math.sin(z * .4 + x * .1) > 0 ? 0 : 1]);
      if (x > 42 && x < 74 && z < 6 && z > -30) c.lerp(wheat, Math.floor(z / 2.2) % 2 ? .7 : .25);
      if (y < .6) c.copy(sand);
    }
    color.set([c.r, c.g, c.b], k * 3);
  }));
  const cobble: number[] = [];
  const grass: number[] = [];
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    const a = j * xs.length + i;
    const x = (xs[i] + xs[i + 1]) / 2;
    const z = (zs[j] + zs[j + 1]) / 2;
    const town = paved(x, z) && !gardens.some(g => Math.hypot(x - g[0], z - g[1]) < g[2]);
    (town ? cobble : grass).push(a, a + xs.length, a + 1, a + 1, a + xs.length, a + xs.length + 1);
  }
  const make = (index: number[], uv: Float32Array) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
  };
  // Light the whole sheet once, so there is no seam where cobbles meet grass.
  const whole = make([...cobble, ...grass], uvGrass);
  whole.computeVertexNormals();
  const parts = { cobble: make(cobble, uvCobble), grass: make(grass, uvGrass) };
  for (const g of Object.values(parts)) g.setAttribute('normal', whole.attributes.normal);
  return parts;
}
