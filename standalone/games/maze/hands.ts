/** npx tsx standalone/games/maze/hands.ts : proves that shaky, slow and late thumbs lose no turn and make none by mistake. */
import { random } from '../../shell/random';
import { CAT_SPEED, Round } from './rules';
import { Swipe } from './swipe';
import type { Dir, Spec, Town } from './town';

interface Thumb { name: string; length: [number, number]; ms: [number, number]; tilt: number; hook: number; jitter: number; stay: number; drift: number }
const THUMBS: Thumb[] = [
  { name: 'steady', length: [40, 90], ms: [70, 140], tilt: 10, hook: 10, jitter: .5, stay: 0, drift: 0 },
  { name: 'shaky', length: [28, 120], ms: [60, 260], tilt: 24, hook: 30, jitter: 2.5, stay: 0, drift: 0 },
  { name: 'arcing', length: [60, 160], ms: [90, 260], tilt: 16, hook: 62, jitter: 1.5, stay: 0, drift: 0 },
  { name: 'never lifts', length: [40, 110], ms: [90, 240], tilt: 18, hook: 25, jitter: 1.5, stay: 1, drift: 14 },
  { name: 'flicks', length: [16, 34], ms: [30, 70], tilt: 18, hook: 10, jitter: 1, stay: 0, drift: 0 },
];
const N = 4000;
for (const T of THUMBS) {
  const r = random(77); const s = new Swipe();
  let lost = 0, wrong = 0, extra = 0, delay = 0, taps = 0;
  let x = 200, y = 600, now = 0, down = false, last: Dir | null = null;
  for (let i = 0; i < N; i++) {
    let want = r.int(4) as Dir;
    if (down && want === last) want = ((want + 1) % 4) as Dir; // the cat already runs that way
    if (!down) { x = 200; y = 600; s.down(x, y, now); down = true; }
    const length = r.range(...T.length), ms = r.range(...T.ms), tilt = (r() - .5) * 2 * T.tilt * Math.PI / 180, hook = (r() - .5) * 2 * T.hook * Math.PI / 180;
    const steps = Math.max(2, Math.round(ms / 11));
    const got: { d: Dir; at: number }[] = [];
    for (let k = 1; k <= steps; k++) {
      const a = want * Math.PI / 2 + tilt + hook * (k / steps) ** 2;
      x += Math.cos(a) * length / steps; y += Math.sin(a) * length / steps; now += ms / steps;
      const d = s.move(x + (r() - .5) * 2 * T.jitter, y + (r() - .5) * 2 * T.jitter, now);
      if (d !== null) got.push({ d, at: ms * k / steps });
    }
    if (!got.length) lost++; else { if (got[0].d !== want) wrong++; if (got.length > 1) extra++; delay += got[0].at; }
    if (T.stay && r() < .85) {
      const wait = r.range(150, 700), a = r.range(0, 7);
      for (let t = 0; t < wait; t += 16) { x += Math.cos(a) * T.drift * 16 / wait; y += Math.sin(a) * T.drift * 16 / wait; now += 16; if (s.move(x + (r() - .5) * 2 * T.jitter, y + (r() - .5) * 2 * T.jitter, now) !== null) extra++; }
      last = want;
    } else { if (s.up(now)) taps++; down = false; last = null; now += r.range(80, 500); }
  }
  const pc = (n: number) => `${(n / N * 100).toFixed(2)}%`;
  console.log(T.name.padEnd(12), 'lost', pc(lost), 'wrong', pc(wrong), 'a turn too many', pc(extra), 'read as tap', pc(taps), 'answered after', `${(delay / N).toFixed(0)} ms`);
}

// A straight street with one side street: press the turn early or late and see whether the cat takes it.
const W = 13, H = 5; const cell = new Uint8Array(W * H);
for (let x = 0; x < W; x++) { cell[x] = cell[2 * W + x] = cell[4 * W + x] = 1; }
for (const x of [0, 6, 12]) for (let y = 0; y < H; y++) cell[y * W + x] = 1;
const town: Town = { w: W, h: H, cell, start: 2 * W, startDir: 0, kennels: [], rats: [], fish: [], washing: [], geese: [], lamps: [], gates: [], bells: [], mouths: [] };
const spec: Spec = { name: '', long: W, short: H, seed: 1, rats: 0, thieves: 0, king: 0, fish: 0, hounds: 0, bulldogs: 0, collies: 0, washing: 0, geese: 0, lamps: 0, roofs: 0, sewers: 0, gates: 0, bells: 0 };
const corner = Math.round(6 / CAT_SPEED * 60);
const out: string[] = [];
for (let ms = -1200; ms <= 160; ms += 20) {
  const g = new Round(spec, 'wildcat', false, 0, town);
  (g.rats as unknown[]).push({ gone: false, warp: 1e9, fly: 1, tile: 0, dir: 0, t: 0, bites: 1, holeRest: 0, pause: 0 }); // so that the round never ends
  const press = corner + Math.round(ms * .06);
  let turned = false;
  for (let k = 1; k < corner + 40; k++) { g.step(k === press ? { turn: 1, held: false } : { held: false }); if (g.cat.dir === 1) turned = true; }
  out.push(`${turned ? 'yes' : 'NO'} ${ms}`);
}
const ok = out.filter(o => o.startsWith('yes')).map(o => Number(o.split(' ')[1]));
console.log(`a tap-length press turns the corner from ${Math.min(...ok)} ms before it to ${Math.max(...ok)} ms after, holes in between: ${out.filter(o => { const v = Number(o.split(' ')[1]); return o.startsWith('NO') && v > Math.min(...ok) && v < Math.max(...ok); }).length}`);
let late = 0;
for (let k = 2; k < corner - 2; k++) { const g = new Round(spec, 'wildcat', false, 0, town); (g.rats as unknown[]).push({ gone: false, warp: 1e9, fly: 1, tile: 0, dir: 0, t: 0, bites: 1, holeRest: 0, pause: 0 }); for (let j = 1; j <= k; j++) g.step(j === k ? { turn: 2, held: false } : {}); if (g.cat.dir !== 2) late++; }
console.log(`turning round is answered in the same step: ${late === 0 ? 'always' : `${late} times not`}`);
