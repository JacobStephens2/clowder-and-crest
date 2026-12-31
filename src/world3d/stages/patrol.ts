import * as THREE from 'three';
import { Board, type Stage } from '../engine';
import { Kit, PALETTE, shared } from '../kit';
import type { Mood } from '../mood';
import { crowd, embers, halos } from '../props/arena';

/** What the scene knows about one lantern. The stage only ever reads it. */
export interface LanternView { brightness: number; isTrap: boolean }

const WARM = new THREE.Color('#ffb258');
const LOW = new THREE.Color('#ff7a1e');
const TRAP = new THREE.Color('#ff1c38');
const COLD = new THREE.Color('#1b1a2c');

/** How far below its light a lamp post stands, in game pixels. */
const LIFT = 27;

/**
 * Only the houses this view can see: the shared town filler reaches twice as
 * far and would double the cost of the stage.
 */
function streets(kit: Kit): void {
  const row = (z: number, from: number, to: number) => {
    for (let x = from; x <= to; x += kit.range(4.5, 5.2)) {
      if (kit.rand() < .08) { kit.tree(x, z, 0, 1.1); continue; }
      kit.house(x, z + kit.range(-.25, .25), { floors: kit.pick([2, 2, 3]), turn: kit.rand() < .35 ? Math.PI / 2 : 0, awning: kit.rand() < .3 ? kit.pick(PALETTE.cloth) : null, smoke: kit.rand() < .2 });
    }
  };
  for (const z of [-13.4, -20.6, 18, 25.2]) row(z, -37, 37);
  for (const z of [-6, 1.6, 9.4]) { row(z, -37, -16); row(z, 16, 37); }
  for (const z of [-9.6, -2.2, 5.4, 13.6]) for (let x = -34; x <= 34; x += 6.8) {
    if (Math.abs(x) < 13 && z < 13) continue;
    kit.lampPost(x, z);
    if (kit.rand() < .5) kit.barrel(x + 1.2, z, 0, .85);
  }
}

/**
 * The market square at night. The only light is the ring of lamps the player
 * is minding, so every lantern that fails really does darken the town.
 */
export function patrolStage(options: { spots: { x: number; y: number }[]; lanterns: () => readonly LanternView[]; mood?: Partial<Mood> }): Stage {
  const { spots, lanterns } = options;
  const board = new Board(21, 195, 350);
  const pitch = board.view.pitch;
  const kit = new Kit(77, options.mood?.season);
  kit.floor('cobble', '#6f6680', 90, 70);

  // A paved round in the middle, with the old fountain.
  const slab = (r: number, y: number, tint: string) => kit.add('flag', new THREE.CylinderGeometry(r, r, .06, 40), tint, Kit.m(0, y, 0));
  slab(8.3, .01, '#8d8298');
  slab(7.7, .03, '#6c6380');
  slab(4.6, .05, '#8d8298');
  slab(4.3, .07, '#746b88');
  kit.cone('stone', PALETTE.stone, 2, .5, 8, 0, .05, 0, Math.PI / 8, 1.9);
  kit.add('water', new THREE.CircleGeometry(1.6, 8), '#ffffff', Kit.m(0, .58, 0, -Math.PI / 2, 0, Math.PI / 8));
  kit.cone('stone', PALETTE.stoneLight, .4, 1.1, 8, 0, .3, 0, 0, .26);
  kit.cone('stone', PALETTE.stoneLight, .3, .22, 8, 0, 1.3, 0, 0, .8);

  const lift = board.h(LIFT);
  const posts = spots.map(s => new THREE.Vector3(board.x(s.x), lift, board.z(s.y + LIFT)));
  for (const p of posts) {
    kit.cone('stone', PALETTE.stoneDark, .62, .2, 8, p.x, 0, p.z, 0, .56);
    kit.cone('stone', PALETTE.stone, .42, .22, 8, p.x, .2, p.z, 0, .34);
    kit.cone('flat', PALETTE.iron, .15, lift - .95, 6, p.x, .35, p.z, 0, .1);
    kit.cone('flat', PALETTE.iron, .2, .22, 6, p.x, lift - .95, p.z, 0, .62);
    for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box('flat', PALETTE.iron, .12, 1.5, .12, p.x + a * .5, lift - .75, p.z + b * .5);
    kit.cone('flat', '#3a3044', .82, .4, 4, p.x, lift + .75, p.z - .1, Math.PI / 4, .1);
    kit.cone('flat', PALETTE.gold, .1, .26, 5, p.x, lift + 1.1, p.z - .1);
  }

  // Closed-up market round the edge of the square.
  for (const [x, z, turn] of [[-7.4, -10.2, .25], [7.3, -10.4, -.3], [-13, -3, .7], [13.2, -4, -.8], [-13, 5.5, 1.1], [13.4, 6, -1.2]] as const) kit.stall(x, z, turn);
  for (const [x, z] of [[-8.6, 11.6], [8.7, 11.8], [-11.6, -8], [12, -8.6]] as const) kit.tree(x, z, 0, .95, 'leaf');
  for (const [x, z] of [[-3.6, 12.6], [3.4, 12.8]] as const) kit.bench(x, z, 2.4);
  kit.barrel(-5.9, -10.8); kit.crate(5.6, -11); kit.crate(5.9, -10.8, .85, .6); kit.sack(-6.6, 11.8); kit.barrel(6.4, 12.3);
  streets(kit);
  const group = kit.finish();
  crowd(group, pitch, [
    { sprite: 'tuxedo/north', x: -3.9, z: 12.3 }, { sprite: 'siamese/north', x: 3.9, z: 12.5 },
    { sprite: 'maine_coon/east', x: -11.8, z: 1.2 }, { sprite: 'russian_blue/west', x: 11.8, z: 1.6 },
  ]);

  const flames = posts.map(p => kit.flame(p.x, p.y + .3, p.z + .7, 0, 7));
  const glass = embers(group, new THREE.BoxGeometry(.92, 1.45, .92), posts.length);
  const bloom = halos(group, posts.length, pitch);
  const before = posts.map(() => 1);
  const flare = posts.map(() => 0);
  const color = new THREE.Color();
  let lit = shared.lit.value;
  let lamp = shared.lampPower.value;
  let ownLit = NaN;
  let ownLamp = NaN;
  return {
    group, view: board.view, flames, mood: { ...options.mood, time: 1, lamps: .8 },
    shadow: { center: new THREE.Vector3(), size: 17 },
    focus: { x: 0, y: 95, w: 390, h: 480, dim: .34 },
    update(seconds, delta) {
      const state = lanterns();
      let alive = 0;
      let count = 0;
      posts.forEach((p, i) => {
        const l = state[i];
        const b = l ? l.brightness : 1;
        const trap = !!l?.isTrap;
        if (!trap) { count++; alive += b; }
        // A sudden rise means somebody just struck a match.
        if (b > before[i] + .15) flare[i] = 1;
        before[i] = b;
        flare[i] = Math.max(0, flare[i] - delta * 4);
        // Dying lamps gutter, so the eye finds them before they go out.
        const gutter = b < .35 ? .72 + .28 * Math.sin(seconds * 13 + i) : 1;
        const beat = trap ? .55 + .45 * Math.sin(seconds * 7.8 + i) : gutter;
        const power = b <= 0 ? 0 : (.12 + .88 * b) * beat + flare[i] * .8;
        if (trap) color.copy(TRAP); else color.copy(LOW).lerp(WARM, Math.min(1, b * 1.6));
        const f = flames[i];
        f.on = power > 0;
        f.power = power * (trap ? 2.6 : 5);
        f.radius = trap ? 4.5 : 4 + 5.5 * b + flare[i] * 2;
        f.color.copy(color);
        const burn = Math.min(1, power);
        const size = .35 + .65 * Math.min(1, b * 1.5);
        bloom.place(i, p.x, p.y + .1, p.z + .5, power > 0 ? (trap ? 1.5 : 1.3 + 1.5 * b) + flare[i] * 1.5 : 0);
        bloom.tint(i, color.clone().multiplyScalar(burn * .5));
        color.lerp(WARM, trap ? .15 : .5).multiplyScalar(1.5);
        glass.place(i, p.x, p.y, p.z, 1);
        glass.tint(i, color.lerp(COLD, 1 - burn * size));
      });
      // The rest of the town goes to bed or lights up with the watch.
      const share = count ? alive / count : 1;
      if (shared.lit.value !== ownLit) lit = shared.lit.value;
      if (shared.lampPower.value !== ownLamp) lamp = shared.lampPower.value;
      shared.lit.value = ownLit = lit * (.25 + .75 * share);
      shared.lampPower.value = ownLamp = lamp * share;
    },
    dispose() { glass.dispose(); bloom.dispose(); },
  };
}
