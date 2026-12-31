import * as THREE from 'three';
import { Board, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import type { Mood } from '../mood';
import { crowd } from '../props/arena';
import { dressRoom, isStone, millstone, roomFor, spin } from '../props/rooms';

const FLOOR: Record<string, [string, string]> = {
  // Board or slab colour of the playfield, and the pale broken edge of the holes.
  mill: ['#c4a880', '#f2dcb0'], bakery: ['#c09a78', '#f2d8b0'], cellar: ['#948698', '#d0c4cc'], church: ['#a598a4', '#dccfd0'],
  hold: ['#8c8488', '#ccb89c'], hall: ['#9a8c98', '#d8ccd0'], stores: ['#b0967c', '#e8d0a8'],
};

/** The mill floor: nine holes gnawed through the boards, just where the rats come up. */
export function huntStage(options: { holes: { x: number; y: number }[]; field: { left: number; top: number; right: number; bottom: number }; skin?: string; mood?: Partial<Mood> }): Stage {
  const { holes, field } = options;
  const room = roomFor(options.skin, 'mill');
  const stone = isStone(room);
  const surface = stone ? 'flag' : 'plank';
  const [floor, edge] = FLOOR[room];
  const board = new Board(21, (field.left + field.right) / 2, (field.top + field.bottom) / 2);
  const kit = new Kit(29, options.mood?.season);
  const wallZ = board.z(122);
  const x0 = board.x(field.left - 10);
  const x1 = board.x(field.right + 10);
  const z0 = board.z(field.top - 10);
  const z1 = board.z(field.bottom + 10);

  // The playfield is one sheet with real holes in it, so you look down into the dark.
  const rx = board.w(27);
  const rz = board.d(18);
  const sheet = new THREE.Shape([new THREE.Vector2(x0, -z0), new THREE.Vector2(x1, -z0), new THREE.Vector2(x1, -z1), new THREE.Vector2(x0, -z1)]);
  for (const h of holes) {
    const cx = board.x(h.x);
    const cz = board.z(h.y);
    const torn: THREE.Vector2[] = [];
    const lip: THREE.Vector2[] = [];
    const sides = 14;
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      const j = kit.range(.94, 1.08);
      const k = (i % 2 ? 1.12 : 1.3) * j;
      torn.push(new THREE.Vector2(cx + Math.cos(a) * rx * j, -(cz + Math.sin(a) * rz * j)));
      lip.push(new THREE.Vector2(cx + Math.cos(a) * rx * k, -(cz + Math.sin(a) * rz * k)));
    }
    sheet.holes.push(new THREE.Path([...torn].reverse()));
    const rim = new THREE.Shape(lip);
    rim.holes.push(new THREE.Path([...torn].reverse()));
    kit.add('flat', new THREE.ShapeGeometry(rim), kit.shade(edge, .02), Kit.m(0, .04, 0, -Math.PI / 2));
    // Pit: the board's own thickness, then earth, then nothing.
    const wall = (r: number, y: number, height: number, tint: string) =>
      kit.add('flat', new THREE.CylinderGeometry(1, 1, height, 14, 1, true), tint, new THREE.Matrix4().makeScale(rx * r, 1, rz * r).setPosition(cx, y - height / 2, cz));
    wall(1.02, .02, .22, stone ? '#6a5f70' : '#7a5236');
    wall(1.12, -.2, .9, '#2a1a20');
    kit.add('glow', new THREE.CircleGeometry(1, 14), '#050308', new THREE.Matrix4().makeRotationX(-Math.PI / 2).scale(new THREE.Vector3(rx * 1.3, rz * 1.3, 1)).setPosition(cx, -1, cz));
  }
  kit.add(surface, new THREE.ShapeGeometry(sheet), floor, Kit.m(0, 0, 0, -Math.PI / 2));
  // Darker boards all round, and a beam that frames the playfield.
  const round = new THREE.Color(floor).multiplyScalar(.62);
  const patch = (a: number, b: number, c: number, d: number) => kit.floor(surface, round, b - a, d - c, (a + b) / 2, -.02, (c + d) / 2);
  patch(-44, x0, wallZ, 34); patch(x1, 44, wallZ, 34); patch(x0, x1, wallZ, z0); patch(x0, x1, z1, 34);
  const beam = stone ? PALETTE.stoneDark : PALETTE.woodDark;
  const sort = stone ? 'stone' : 'plank';
  for (const z of [z0 - .15, z1 + .15]) kit.box(sort, beam, x1 - x0 + .6, .16, .3, 0, 0, z);
  for (const x of [x0 - .15, x1 + .15]) kit.box(sort, beam, .3, .16, z1 - z0, x, 0, (z0 + z1) / 2);
  // Soft seams between the nine squares.
  const seam = new THREE.Color(floor).multiplyScalar(.72);
  for (let i = 1; i < 3; i++) {
    kit.box('flat', seam, .1, .02, z1 - z0, board.x(field.left + i * (field.right - field.left) / 3), 0, (z0 + z1) / 2);
    kit.box('flat', seam, x1 - x0, .02, .1, 0, 0, board.z(field.top + i * (field.bottom - field.top) / 3));
  }

  const spinners = dressRoom(kit, room, wallZ, 24);
  // Light from the high windows falls across the boards.
  for (const [x, z, p, r] of [[-5, -8, .75, 8], [4, -3, .7, 9], [-4, 4, .65, 9], [5, 9, .6, 8]]) kit.light(x, 2, z, p, r, '#ffd8a0');
  // Things a phone can see: the corners beside the Quit button and along the wall.
  const cornerX = board.x(346);
  const cornerZ = board.z(766);
  if (room === 'mill' || room === 'bakery') spinners.push(millstone(kit, kit.group, cornerX, cornerZ, 1.5, .8));
  else if (stone) { kit.barrel(cornerX, cornerZ, 0, 1.3); kit.barrel(cornerX - 1.5, cornerZ + .6, 0, 1.1); }
  else { kit.crate(cornerX, cornerZ, 0, 1.6); kit.barrel(cornerX - 1.8, cornerZ + .4, 0, 1.1); }
  for (const [x, s] of [[-8.2, 1.3], [-7.1, 1.1], [7.3, 1.2], [8.4, 1.3]]) { if (room === 'church') kit.candle(x, 0, wallZ + 1.6, s, .5); else if (stone || room === 'hold') kit.barrel(x, wallZ + 1.2, 0, s * .8); else kit.sack(x, wallZ + 1.1, 0, s, '#c8a070'); }
  const group = kit.finish();
  crowd(group, board.view.pitch, [
    { sprite: 'tuxedo/west', x: 10.8, z: -5 }, { sprite: 'siamese/east', x: -10.9, z: 3 }, { sprite: 'maine_coon/west', x: 11, z: 9 }, { sprite: 'bengal/east', x: -17.5, z: -9 },
  ]);
  return {
    group, view: board.view, mood: { ...options.mood, time: .3, indoor: true, lamps: .8, snow: 0, flakes: 0, rain: 0, fog: 0, plague: 0 },
    shadow: { center: new THREE.Vector3(), size: 20 },
    focus: { x: 15, y: 145, w: 360, h: 555, dim: .22 },
    update: seconds => spin(spinners, seconds),
  };
}
