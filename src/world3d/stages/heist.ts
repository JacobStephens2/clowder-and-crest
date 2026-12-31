import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Board, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import { bent, turnedMetal } from '../props/metal';

export interface LockRing { notches: number; gapPos: number; rotation: number; linkedTo: number; radius: number; isSet: boolean; trapNotches: number[] }

/** Half the width of a ring's teeth in game pixels. */
export const TOOTH = 9;

function coins(kit: Kit, x: number, z: number, s: number): void {
  // Two low steps rather than one tall cone, which looked like a ball from above.
  kit.cone('flat', '#c08e34', 1.2 * s, .16, 11, x, 0, z, kit.range(0, 3), 1.05 * s);
  kit.cone('flat', '#d8a640', .8 * s, .16, 9, x + .1, .16, z - .05, kit.range(0, 3), .55 * s);
  for (let i = 0; i < 74 * s; i++) {
    const a = kit.range(0, 6.28);
    const r = Math.sqrt(kit.rand()) * 1.3 * s;
    const y = r < .65 * s ? .32 : r < 1.1 * s ? .16 : 0;
    kit.add('flat', new THREE.CylinderGeometry(.13, .13, .05, 7), kit.shade(kit.rand() < .85 ? '#ffcf58' : '#d8dcf0', .06), Kit.m(x + Math.cos(a) * r, y + .04, z + Math.sin(a) * r, kit.range(-.3, .3), 0, kit.range(-.3, .3)));
  }
}

function chest(kit: Kit, x: number, z: number, turn: number, open: boolean, wood = '#8a4f34'): void {
  kit.put(x, 0, z, turn, () => {
    kit.box('plank', wood, 2.1, .95, 1.25);
    for (const a of [-.8, 0, .8]) kit.box('flat', '#c89a48', .16, .98, 1.3, a, 0, 0);
    kit.box('flat', '#ffd46a', .34, .36, .1, 0, .5, .66);
    if (open) {
      kit.box('flat', '#ffcf58', 1.9, .1, 1.05, 0, .93, 0);
      for (let i = 0; i < 14; i++) kit.ball('flat', kit.shade(kit.pick(['#ffd868', '#ffcf58', '#e8485a', '#58a0e8', '#68d090'])), kit.range(.09, .17), kit.range(-.8, .8), 1.08, kit.range(-.4, .4));
      kit.box('plank', wood, 2.1, 1.2, .18, 0, .95, -.72, -.35);
      for (const a of [-.8, 0, .8]) kit.box('flat', '#c89a48', .16, 1.22, .22, a, .95, -.72, -.35);
    } else {
      kit.add('plank', new THREE.CylinderGeometry(.63, .63, 2.1, 10, 1, false, 0, Math.PI), wood, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, 0, Math.PI / 2)).setPosition(0, .95, 0));
      for (const a of [-.8, 0, .8]) kit.add('flat', new THREE.CylinderGeometry(.67, .67, .16, 10, 1, false, 0, Math.PI), '#c89a48', new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, 0, Math.PI / 2)).setPosition(a, .95, 0));
    }
  });
}

/** A tall iron stand with three candles; its light is baked, so it costs nothing. */
function candleStand(kit: Kit, x: number, z: number): void {
  kit.cone('flat', PALETTE.iron, .5, .12, 8, x, 0, z, 0, .4);
  kit.box('flat', '#5a4a58', .12, 1.7, .12, x, 0, z);
  kit.box('flat', '#5a4a58', 1.2, .1, .14, x, 1.65, z);
  for (const a of [-.52, 0, .52]) kit.candle(x + a, 1.75, z, .42, .5);
}

/**
 * The lid of a great strongbox in a candlelit vault. The rings lie at exactly
 * the scene's radii and angles; the scene still paints the gap and the traps on
 * top, because those must never depend on how the light falls.
 */
export function heistStage(options: { x: number; y: number; rings: LockRing[] }): Stage {
  const { x: cx, y: cy, rings } = options;
  const pitch = 1.16;
  const board = new Board(30, cx, cy, pitch);
  const kit = new Kit(733);
  const X = (x: number) => board.x(x);
  const Z = (y: number) => board.z(y);
  const stretch = 1 / Math.sin(pitch);
  /** Height of the lid, and the floor spot whose lid-top lands on (cx, cy). */
  const lid = 3;
  const slide = lid / Math.tan(pitch);
  /** The lock rides just clear of the iron straps. */
  const face = lid + .08;
  const seat = face / Math.tan(pitch);

  // ── the strongbox ──
  const W = board.w(364);
  const D = board.d(392);
  kit.put(0, 0, slide, 0, () => {
    kit.box('plank', '#6d4230', W, lid - .06, D, 0, 0, 0);
    kit.box('plank', '#8a5636', W - .3, .05, D - .3, 0, lid - .06, 0);
    // Iron edging, straps and brass corners.
    for (const s of [-1, 1]) {
      kit.box('flat', '#4a4356', .5, .1, D + .1, s * (W / 2 - .2), lid - .06, 0);
      kit.box('flat', '#4a4356', W + .1, .1, .5, 0, lid - .06, s * (D / 2 - .2));
      kit.box('flat', '#4a4356', .5, lid, .1, s * W * .28, 0, D / 2 + .03);
      kit.box('flat', '#4a4356', .5, .12, D, s * W * .28, lid - .08, 0);
      kit.box('flat', '#4a4356', W, .12, .5, 0, lid - .08, s * D * .3);
      for (const q of [-1, 1]) {
        kit.box('flat', '#d8a044', 1.15, .16, 1.15, s * (W / 2 - .5), lid - .05, q * (D / 2 - .5));
        kit.box('flat', '#d8a044', 1.15, 1.1, .14, s * (W / 2 - .5), lid - 1.1, D / 2 + .03);
        kit.ball('flat', '#ffdc88', .2, s * (W / 2 - .3), lid + .12, q * (D / 2 - 1.15), 1);
        kit.ball('flat', '#ffdc88', .2, s * (W / 2 - 1.15), lid + .12, q * (D / 2 - .3), 1);
      }
      for (let i = -4; i <= 4; i++) {
        kit.ball('flat', '#a89cb4', .11, s * (W / 2 - .2), lid + .06, i * D / 11);
        kit.ball('flat', '#a89cb4', .11, i * W / 11, lid + .06, s * (D / 2 - .2));
        kit.ball('flat', '#a89cb4', .1, i * W / 11, lid - .5, D / 2 + .08);
      }
    }
    kit.box('flat', '#4a4356', W + .1, .35, .12, 0, lid - .65, D / 2 + .03);
    kit.box('flat', '#4a4356', W + .1, .3, .12, 0, .1, D / 2 + .03);
  });
  // Four candles stand on the lid and light the rings from every side.
  const spots: [number, number][] = [[39, 164], [351, 164], [39, 500], [351, 500]];
  for (const [x, y] of spots) {
    kit.put(X(x), lid + .1, Z(y) + slide, 0, () => {
      kit.cone('flat', '#d8a044', .36, .1, 9, 0, 0, 0, 0, .42);
      kit.cone('flat', '#fff0d0', .2, .62, 8, 0, .08, 0, 0, .17);
      kit.add('glow', new THREE.ConeGeometry(.13, .42, 6), '#ffd070', Kit.m(0, .92, 0));
      kit.flame(0, 1.7, .25, 1.15, 13, '#ffbe74').flicker = .1;
      kit.light(0, .5, 0, .5, 4);
    });
  }

  // ── the vault ──
  kit.floor('flag', '#7d7690', 90, 80);
  kit.rug(X(195), Z(690), board.w(300), board.d(170), '#7a2c40', .02);
  coins(kit, X(64), Z(640), 1.25);
  coins(kit, X(330), Z(662), 1.4);
  coins(kit, X(204), Z(772), 1.1);
  chest(kit, X(118), Z(716), .25, true);
  chest(kit, X(268), Z(738), -.2, false, '#6a3f52');
  chest(kit, X(20), Z(752), .5, false);
  chest(kit, X(376), Z(768), -.4, true);
  candleStand(kit, X(28), Z(600));
  candleStand(kit, X(362), Z(600));
  candleStand(kit, X(192), Z(672));
  for (const [x, y, tint] of [[160, 640, '#d8dcf0'], [232, 646, '#ffcf58'], [150, 776, '#ffcf58']] as const) {
    kit.cone('flat', tint, .22, .08, 8, X(x), 0, Z(y), 0, .16);
    kit.cone('flat', tint, .07, .35, 6, X(x), .05, Z(y), 0, .07);
    kit.cone('flat', tint, .1, .35, 8, X(x), .38, Z(y), 0, .26);
  }
  // Wide windows see the rest of the vault: pillars, shelves and more treasure.
  const things = [
    (x: number, z: number) => chest(kit, x, z, kit.range(-.5, .5), kit.rand() < .5, kit.pick(['#8a4f34', '#6a3f52', '#5f5a3c'])),
    (x: number, z: number) => coins(kit, x, z, kit.range(.8, 1.4)),
    (x: number, z: number) => kit.shelf(x, z, 2.8, 0, 0, 2),
    (x: number, z: number) => { kit.crate(x - .5, z); kit.crate(x + .5, z + .2); kit.crate(x, z, .85, .7); },
    (x: number, z: number) => { kit.barrel(x - .5, z); kit.barrel(x + .6, z + .3); },
    (x: number, z: number) => kit.table(x, z, 2.4, 1.3),
  ];
  for (const side of [-1, 1]) for (let col = 0; col < 7; col++) for (let row = 0; row < 7; row++) {
    const x = 195 + side * (258 + col * 104) + kit.range(-12, 12);
    const y = 40 + row * 122 + (col % 2) * 40 + kit.range(-12, 12);
    if (col % 3 === 1 && row % 2 === 0) {
      kit.put(X(x), 0, Z(y), .2, () => {
        kit.cone('stone', '#7d7288', 1.25, .5, 8, 0, 0, 0, 0, 1.15);
        kit.cone('stone', '#a094a8', .85, 3.4, 10, 0, .5, 0, 0, .8);
        kit.cone('stone', '#b8aab8', .85, .6, 10, 0, 3.9, 0, 0, 1.2);
      });
      kit.wallTorch(X(x), 1.7, Z(y) + .85);
    } else if (kit.rand() < .22) candleStand(kit, X(x), Z(y));
    else kit.pick(things)(X(x), Z(y));
  }
  for (const s of [-1, 1]) { candleStand(kit, X(195 + s * 232), Z(210)); candleStand(kit, X(195 + s * 232), Z(470)); }

  const group = kit.finish();

  // ── the lock itself, laid flat on the lid and stretched so circles look round ──
  const lock = new THREE.Group();
  lock.position.set(0, face, seat);
  lock.scale.z = stretch;
  group.add(lock);
  const metal = turnedMetal(new THREE.Vector3(0, face, seat), stretch, new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)));
  const add = (parts: THREE.BufferGeometry[], to: THREE.Object3D): THREE.Mesh => {
    const mesh = new THREE.Mesh(mergeGeometries(parts), metal);
    for (const p of parts) p.dispose();
    to.add(mesh);
    return mesh;
  };
  const u = 1 / 30;
  const full = Math.PI * 2;
  const outer = Math.max(...rings.map(r => r.radius)) + TOOTH;
  const plate = [
    bent(0, (outer + 6) * u, 0, full, .02, .02, '#4a4658'),
    bent((outer + 3) * u, (outer + 13) * u, 0, full, 0, .16, '#e0a848', .06),
    // The keyhole plate in the middle.
    bent(0, 31 * u, 0, full, .03, .14, '#e0a848', .12),
    bent(0, 24 * u, 0, full, .16, .02, '#b87f34'),
  ];
  for (let i = 0; i < 24; i++) {
    const a = (i + .5) / 24 * full;
    const r = (outer + 8) * u;
    plate.push(bent(0, 2.2 * u, 0, full, .16, .06, '#fff0c0', .02).translate(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  for (const ring of rings) {
    // The dark channel each ring turns in.
    plate.push(bent((ring.radius - TOOTH - 2) * u, (ring.radius + TOOTH + 2) * u, 0, full, .035, .01, '#17131e'));
  }
  add(plate, lock);

  const bodies = rings.map((ring, i) => {
    const seg = full / ring.notches;
    const shade = new Kit(50 + i * 7);
    const build = (tone: string, up: number) => {
      const teeth: THREE.BufferGeometry[] = [];
      for (let n = 0; n < ring.notches; n++) {
        if (n === ring.gapPos) continue; // a real hole where the gap is
        const a0 = n * seg - Math.PI / 2 + .03;
        teeth.push(bent((ring.radius - TOOTH) * u, (ring.radius + TOOTH) * u, a0, a0 + seg - .06, .05, up, shade.shade(tone, .035), .045));
      }
      return add(teeth, lock);
    };
    // Same meaning as the flat lock: purple rings are linked, gold ones are set.
    return { idle: build(ring.linkedTo >= 0 ? '#8d62c4' : '#8a94b4', .1), set: build('#ffb93c', .13) };
  });

  return {
    group, view: board.view, flames: kit.flames,
    mood: { time: 1, indoor: true, lamps: 1.15 },
    shadow: { center: new THREE.Vector3(0, 1, 2), size: 15 },
    focus: { x: 6, y: 130, w: 378, h: 450, dim: .34 },
    dispose: () => metal.dispose(),
    update: () => {
      rings.forEach((ring, i) => {
        const { idle, set } = bodies[i];
        idle.visible = !ring.isSet;
        set.visible = ring.isSet;
        idle.rotation.y = set.rotation.y = -ring.rotation * full / ring.notches;
      });
    },
  };
}
