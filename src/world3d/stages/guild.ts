import * as THREE from 'three';
import { Board, world3d, type BoardView, type Stage } from '../engine';
import { Kit, PALETTE, type Flame } from '../kit';
import { drawFurniture, FurnitureSet, GLOWS, LOW } from '../props/furniture';
import { drawRoom, FLOORS, HEARTH, slab, stretch, torch, type RoomKind } from '../props/guildRooms';

export interface HouseRoom {
  id: string;
  kind: RoomKind;
  open: boolean;
  furniture: { furnitureId: string }[];
}

/** The colour that candlelight takes on in each room when it has crossed the floor. */
const GLOW: Record<RoomKind, string> = { shelter: '#ffc890', sleeping: '#e2bcc4', kitchen: '#ffc09a', operations: '#e8c8b0', cellar: '#ffb878' };
const PITCH = .35;
const SLOPE = Math.sin(PITCH);
const RISE = Math.cos(PITCH);

/** Roof over the top room, with a lit dormer at each side of the guild's name. */
function guildRoof(kit: Kit, w: number, y: number, dormers: number, smoke = true): void {
  kit.put(0, 0, -2.2, 0, () => kit.gable(w, 4.6, 3.4, y, '#5d5478', '#b8a08c', .5));
  for (const s of [-1, 1]) if (dormers) kit.put(s * dormers, y + .25, -.2, 0, () => {
    kit.box('plaster', '#c8a888', 1, 1, 1.4, 0, 0, -.5);
    kit.window(.56, .66, 0, .2, .22, 0, .2);
    kit.put(0, 0, -.5, Math.PI / 2, () => kit.gable(1.5, 1.05, .7, 1, '#6d4f66', '#c8a888', .16));
    kit.light(0, .4, .9, .7, 2.6);
  });
  kit.box('stone', '#7a6878', .8, 2.4, .7, 2.6, y + 2.3, -2.4);
  if (smoke) kit.smoke(2.6, y + 4.9, -2.4);
}

/** Neighbouring houses, only where the window is wide enough to show them. */
function neighbours(kit: Kit, z: number, y: number, from: number, to: number): void {
  for (const s of [-1, 1]) for (let x = from; x < to; x += 4.6) kit.house(s * x, z - 1.4 - kit.rand(), { y, floors: kit.pick([2, 3, 3]), smoke: false });
}

function lived(kit: Kit, room: HouseRoom, places: { x: number; z: number; s: number }[]): void {
  if (!room.open) return;
  room.furniture.slice(0, places.length).forEach((f, i) => {
    const p = places[i];
    kit.put(p.x, 0, p.z, 0, () => {
      drawFurniture(kit, f.furnitureId);
      const glow = GLOWS[f.furnitureId];
      if (glow) kit.light(0, glow.y, .5, glow.power * .6, glow.radius * .8);
    }, p.s);
  });
}
function hearthFlame(kit: Kit, room: HouseRoom, z: number, w: number, h: number): void {
  if (room.kind !== 'kitchen' || !room.open) return;
  const f = kit.flame(HEARTH.x * w, HEARTH.y * h / 3.3, z + HEARTH.z, 1.7, 5.4, '#ffa460');
  f.flicker = .22;
}
/** What is kept against the wall of a room nobody has paid for yet. */
function waiting(kit: Kit, room: HouseRoom, x: number, z: number, s: number): void {
  if (room.open || room.kind !== 'operations') return;
  kit.put(x, 0, z, 0, () => drawFurniture(kit, 'notice_board'), s);
}

/**
 * The portrait guildhall: one house cut open from roof to cellar. Every room
 * fills exactly the card it always had. The rooms are really laid out one in
 * front of the other rather than stacked; looked at along the slope of the
 * camera the two are the same picture, and this way no lamp shines through a
 * floor into the room below.
 */
export function houseStage(options: { rooms: HouseRoom[]; cellar: boolean; time: number; top: number; pitch: number; cardHeight: number }): Stage {
  const { rooms, cellar, time, top, cardHeight } = options;
  const unit = 34;
  // Measured from the middle of the house, so roof and cellar are both in range.
  const board = new Board(unit, 195, top + 1.8 * options.pitch, PITCH);
  const kit = new Kit(23);
  const line = 99;
  const h = line / (unit * RISE);
  const depth = (cardHeight - line) / (unit * SLOPE);
  const wide = window.innerWidth / window.innerHeight > .5;
  const gap = (options.pitch - cardHeight) / (unit * RISE);
  const story = (last: boolean) => {
    for (const s of [-1, 1]) {
      kit.box('stone', '#857a8c', 1.1, h + .9, depth, s * 5.56, -.6, depth / 2);
      kit.box('plank', PALETTE.timber, .34, h + .4, .3, s * 5.18, 0, depth + .04);
      if (wide) kit.box('stone', '#6d6278', .5, h + 1, depth, s * 6.2, -.6, depth / 2 - .4);
    }
    kit.box('plank', last ? '#6a5a60' : '#7a5040', 10.6, gap, .3, 0, -gap, depth + .02);
  };
  rooms.forEach((room, i) => {
    const z = board.z(top + i * options.pitch + line);
    kit.put(0, 0, z, 0, () => {
      drawRoom(kit, room.kind, { width: 10, height: h, depth, open: room.open, time });
      story(i === rooms.length - 1);
      // The same row the cards drew, but standing on the floor along the wall.
      const cols = Math.min(room.furniture.length, 5);
      const at = (px: number) => px / (unit * SLOPE);
      lived(kit, room, room.furniture.map((_, n) => ({
        x: ((n % cols) - (cols - 1) / 2) * 56 / unit + (Math.floor(n / cols) % 2 ? .8 : 0), z: at(12 + Math.floor(n / cols) * 9), s: .98,
      })));
      waiting(kit, room, -3.3, at(12), 1.35);
      if (i === 0) guildRoof(kit, 11.4, h, 4.15);
      if (wide) neighbours(kit, 0, i ? -2 : -1, 9.4, 30);
    });
    hearthFlame(kit, room, z, 10, h);
  });
  // Under the house: the vault once the cellar is open, packed earth before.
  const below = top + rooms.length * options.pitch;
  const z = board.z(below + 82);
  const vault = 82 / (unit * RISE);
  kit.put(0, 0, z, 0, () => {
    if (cellar) drawRoom(kit, 'cellar', { width: 10, height: vault, depth: 14, open: true, time });
    else {
      slab(kit, 'stone', '#645a66', 10, vault, 0, 0, 0);
      kit.floor('flat', '#4a3c40', 10, 14, 0, 0, 7);
      for (let i = 0; i < 9; i++) kit.rock(kit.range(-4.6, 4.6), kit.range(.5, 5), 0, kit.range(.6, 1.2));
      kit.barrel(-4, .9); kit.barrel(-3, .8, 0, .85); kit.crate(3.6, 1); kit.lampPost(4.6, 2.4, 0, 1.6);
    }
    for (const s of [-1, 1]) kit.box('stone', '#6d6276', 1.6, vault + 1, 8, s * 5.8, -.6, 4);
    if (wide) { kit.floor('cobble', '#7a6e84', 90, 30, 0, -1, 12); neighbours(kit, 3, -1, 10, 30); for (const s of [-1, 1]) for (const x of [8.4, 17]) kit.lampPost(s * x, 7, -1); }
  });
  if (cellar) for (const s of [-1, 1]) kit.flame(s * 1.7, 2, z + 1.4, 1.5, 4, '#ff9a44').flicker = .25;
  return {
    group: kit.finish(), flames: kit.flames, view: board.view, mood: { time: Math.max(.5, time), indoor: true, lamps: 1.05 },
    shadow: { center: new THREE.Vector3(0, 0, board.z(top + 1.5 * options.pitch)), size: 40 },
    focus: { x: 24, y: 44, w: 342, h: 800, dim: .45 },
  };
}

/** Where the desk layout shows its furniture, as shares of the picture. */
const SLOTS = [[.13, .87], [.85, .84], [.9, .74], [.055, .75], [.74, .9], [.26, .9], [.58, .95], [.42, .95]];
/** How far down the picture the back wall meets the floor. */
const WALL_FOOT = .655;

/**
 * The desk layout shows one room at a time in a frame that HTML lays out. The
 * camera follows that frame, so tabs, cats and buttons stay where they are.
 */
export function deskStage(options: { rooms: HouseRoom[]; time: number; aspect: number }): Stage {
  const { rooms, time, aspect } = options;
  const kit = new Kit(29);
  const high = 10 / aspect;
  // The rooms wait in line behind one another: far enough that the next roof
  // stays out of a tall picture, near enough for the camera to reach them all.
  const apart = Math.min(50, Math.max(30, (high + 5.4) / SLOPE));
  const h = high * WALL_FOOT / RISE;
  const depth = high * (1 - WALL_FOOT) / SLOPE;
  rooms.forEach((room, i) => {
    const z = (i - 1) * apart;
    kit.put(0, 0, z, 0, () => {
      drawRoom(kit, room.kind, { width: 10, height: h, depth, open: room.open, time });
      lived(kit, room, SLOTS.map(([x, y]) => ({ x: (x - .5) * 10, z: (y - WALL_FOOT) * high / SLOPE, s: 1.12 })));
      waiting(kit, room, -1.6, .8, 1.1);
      for (const s of [-1, 1]) { kit.box('stone', '#857a8c', 1.1, h + 6, depth, s * 5.56, -5, depth / 2); kit.box('plank', PALETTE.timber, .3, h + 5, .3, s * 5.2, -5, depth); }
      kit.box('stone', '#7a7084', 12, 5, .4, 0, -5, depth);
      guildRoof(kit, 11.4, h, 0, false);
      kit.floor('cobble', '#7a6e84', 60, 14, 0, -4.4, depth + 6);
      neighbours(kit, 0, -2, 8.6, 14);
      for (const s of [-1, 1]) kit.lampPost(s * 7, depth + 1, -3);
    });
    hearthFlame(kit, room, z, 10, h);
  });
  const view: BoardView = { kind: 'board', unit: 60, x: 195, y: 400, pitch: PITCH };
  const focus = { x: 0, y: 0, w: 390, h: 844, dim: .6 };
  let seen = '';
  const update = () => {
    const frame = document.querySelector<HTMLElement>('.hall-interior');
    if (!frame) return;
    const r = frame.getBoundingClientRect();
    const key = `${frame.dataset.interior} ${r.left} ${r.top} ${r.width} ${r.height}`;
    if (key === seen || !r.width) return;
    seen = key;
    const index = Math.max(0, rooms.findIndex(room => room.id === frame.dataset.interior));
    const a = world3d.toGame(r.left, r.top);
    const b = world3d.toGame(r.right, r.bottom);
    view.unit = (b.x - a.x) / 10;
    view.x = (a.x + b.x) / 2;
    view.y = a.y + (b.y - a.y) * WALL_FOOT - (index - 1) * apart * view.unit * SLOPE;
    Object.assign(focus, { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y });
    world3d.relayout();
  };
  return {
    group: kit.finish(), flames: kit.flames, view, mood: { time: Math.max(.5, time), indoor: true, lamps: 1.1 }, focus, update,
    shadow: { center: new THREE.Vector3(), size: apart + 14 },
  };
}

/** A room seen from above, for walking about in. */
export interface RoomStage extends Stage {
  /** Slide a piece of furniture to a game position while it is being dragged. */
  move(index: number, gameX: number, gameY: number): void;
}

export function roomStage(options: { kind: RoomKind; others: RoomKind[]; furniture: { furnitureId: string; x: number; y: number }[]; time: number; left: number; top: number; tile: number; cols: number; rows: number }): RoomStage {
  const { kind, others, furniture, time, left, top, tile, cols, rows } = options;
  const unit = 34;
  const pitch = .66;
  const board = new Board(unit, left + cols * tile / 2, top, pitch);
  const kit = new Kit(31);
  const w = board.w(cols * tile);
  const d = board.d(rows * tile);
  const h = 114 / (unit * Math.cos(pitch));
  const wide = window.innerWidth / window.innerHeight > .55;
  const tiles = (what: RoomKind) => {
    const f = FLOORS[what];
    const tw = w / cols;
    const td = d / rows;
    // Every square of the floor is a real one, so the grid can be read.
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = -w / 2 + (c + .5) * tw;
      const z = (r + .5) * td;
      const tint = new THREE.Color(f.tints[(c * 3 + r * 7) % 3]).multiplyScalar((c + r) % 2 ? .93 : 1.05);
      if (f.surface === 'flag') {
        kit.box('flat', new THREE.Color(tint).multiplyScalar(.82), tw * .97, .06, td * .97, x, -.06, z);
        kit.box('flat', kit.shade(tint, .012), tw * .88, .02, td * .9, x - .01, 0, z - .02);
        for (let q = 0; q < 2; q++) kit.box('flat', new THREE.Color(tint).multiplyScalar(kit.pick([.86, 1.12])), kit.range(.15, .4), .01, .07, x + kit.range(-.4, .4), .02, z + kit.range(-.8, .8));
      } else if (f.surface === 'plank') for (let q = 0; q < 3; q++) kit.box('flat', kit.shade(tint, .018), tw * .97, .06, td * .315, x, -.06, z + (q - 1) * td * .325);
      else kit.box('flat', tint, tw * .985, .06, td * .985, x, -.06, z);
    }
    kit.floor('flat', new THREE.Color(f.tints[0]).multiplyScalar(.5), w, d, 0, -.05, d / 2);
  };
  const room = (what: RoomKind, x: number, plain: boolean) => kit.put(x, 0, 0, 0, () => {
    drawRoom(kit, what, { width: w, height: h, depth: d, open: true, time, bareFloor: true });
    if (plain) { slab(kit, FLOORS[what].surface === 'plank' ? 'plank' : 'flag', FLOORS[what].tints[0], w, d, 0, 0, 0, true, .3); kit.rug(0, 7, 5, 6, what === 'kitchen' ? '#7a4030' : '#6a3a5a'); kit.table(0, 6.6, 3, 2); kit.candle(0, .87, 6.6); for (const s of [-1, 1]) kit.bench(s * 2.4, 6.6, 2, Math.PI / 2); kit.barrel(-4, 12.6); kit.crate(3.9, 13); kit.light(0, 2, 11, .8, 7); }
    else tiles(what);
    // Low walls: tall enough to close the room, too low to hide a tile.
    for (const s of [-1, 1]) { kit.box('stone', '#7a7084', .34, .9, d + .6, s * (w / 2 + .2), -.1, d / 2 + .1); kit.box('flat', '#9a8f9e', .4, .1, d + .6, s * (w / 2 + .2), .8, d / 2 + .1); }
    for (const s of [-1, 1]) { kit.box('stone', '#6d6276', .8, h, 1.2, s * (w / 2 + .4), -.1, -.5); }
    kit.box('stone', '#7a7084', w + .8, .6, .34, 0, -.1, d + .85); kit.box('flat', '#9a8f9e', w + .8, .1, .42, 0, .5, d + .85);
  });
  room(kind, 0, false);
  const across = w + .8;
  // The rest of the house: only a sliver of it on a phone, two rooms a side on a desk.
  if (others.length) for (const s of [-1, 1]) for (let i = 1; i <= (wide ? 2 : 1); i++) room(others[(i + (s > 0 ? 1 : 0)) % others.length], s * i * across, true);
  // The roof is folded back over the top wall, behind the room's name.
  kit.put(0, 0, -2.6, 0, () => kit.gable(wide ? across * 5 : across * 3, 5, 2.6, h, '#54496c', '#b8a08c', .3));
  yard(kit, d + 1, wide ? 34 : 7);
  if (kind === 'kitchen') { const f = kit.flame(HEARTH.x * w, 1.2, 1.4, 1.9, 6.5, '#ffa460'); f.flicker = .22; }
  // A lamp's worth of light over the middle and front of the floor.
  for (const [x, z, p] of [[-2.6, 6, .75], [2.6, 6, .75], [-2.6, 11.5, .7], [2.6, 11.5, .7], [0, 15, .5]]) kit.light(x, 1.6, z, p, 6.4, GLOW[kind]);

  const set = new FurnitureSet(37);
  const flames = kit.flames;
  const spots: { x: number; z: number }[] = [];
  const lamps: (Flame | null)[] = [];
  const offset = (id: string) => LOW.has(id) ? 1 : 15;
  furniture.forEach(f => {
    const x = board.x(f.x);
    const z = board.z(f.y + offset(f.furnitureId));
    set.piece(f.furnitureId, x, z, f.furnitureId === 'rug_wool' ? 1.12 : .98);
    spots.push({ x, z });
    const glow = GLOWS[f.furnitureId];
    // Only ten lights can move. Any more than that still shine, but stay put.
    if (glow && flames.length < 10) { const l = kit.flame(x, glow.y, z + .3, glow.power, glow.radius, '#ffa850'); l.flicker = .16; lamps.push(l); }
    else { if (glow) kit.light(x, glow.y, z + .3, glow.power * .7, glow.radius); lamps.push(null); }
  });
  const group = kit.finish();
  if (furniture.length) {
    const pieces = set.finish();
    (pieces.userData.glow as { texture: THREE.Texture }).texture.dispose();
    pieces.userData = {};
    group.add(pieces);
  }
  return {
    group, flames, view: board.view, mood: { time: Math.max(.55, time), indoor: true, lamps: 1 },
    shadow: { center: new THREE.Vector3(0, 0, d / 2), size: 13 },
    focus: { x: left - 14, y: 40, w: cols * tile + 28, h: rows * tile + top - 24, dim: .36 },
    move(index, gameX, gameY) {
      const piece = furniture[index];
      if (!piece) return;
      const x = board.x(gameX);
      const z = board.z(gameY + offset(piece.furnitureId));
      set.move(index, x, z);
      const lamp = lamps[index];
      if (lamp) { lamp.position.x += x - spots[index].x; lamp.position.z += z - spots[index].z; }
      spots[index] = { x, z };
      world3d.refreshShadows();
    },
  };
}

/** The lane outside the front wall, under the player's thumbs. */
function yard(kit: Kit, z: number, reach: number): void {
  kit.floor('cobble', '#7d7188', reach * 2 + 4, 26, 0, -.12, z + 13);
  kit.box('flat', '#a4978f', 2.6, .16, 1.1, 0, -.12, z + .8); kit.box('flat', '#8c8088', 3.4, .1, 1.2, 0, -.12, z + 1.9);
  kit.box('flat', '#7a3a44', 1.7, .06, .8, 0, .04, z + .8);
  for (let x = -reach; x <= reach; x += 1) {
    if (Math.abs(x) < 2.4) continue;
    if (kit.rand() < .6) kit.bush(x, z + 1, -.1, kit.range(.5, .8)); else if (kit.rand() < .3) kit.rock(x, z + 1.2, -.1, .6);
  }
  for (let x = 4; x <= reach; x += 9) for (const s of [-1, 1]) {
    kit.lampPost(s * x, z + 4.4, -.1, 1.9);
    kit.barrel(s * (x + .9), z + 5, -.1, .8); if (kit.rand() < .7) kit.crate(s * (x - 1.2), z + 5.6, -.1);
  }
  for (let x = -reach; x <= reach; x += 5) if (Math.abs(x) > 8) kit.house(x, z + 14, { floors: 2, smoke: false, awning: kit.pick(PALETTE.cloth) });
  kit.sack(-2.6, z + 6.6, -.1); kit.basket(2.4, z + 6, -.1); kit.basket(3, z + 6.6, -.1);
  kit.fence(-5.2, z + 9, 5.2, z + 9, -.1);
}

/** The way down: a torchlit stair behind the dungeon's menus. */
export function cellarStage(): Stage {
  const unit = 34;
  const board = new Board(unit, 195, 330, .42);
  const kit = new Kit(41);
  const wall = 11;
  const reach = 30;
  slab(kit, 'stone', '#5f5870', reach * 2, wall, 0, 0, -1.2, false, .2);
  // The archway the cat has come through, and ribs marching off to each side.
  kit.box('flat', '#0e0a14', 4.2, 5.4, .1, 0, 0, -1.1);
  stretch(kit, 0, 0, 0, 1, 1, 1, () => {
    const n = 13;
    for (let i = 0; i < n; i++) { const a = (i + .5) / n * Math.PI; kit.box('flat', kit.shade('#82788e', .05), .62, .68, .8, Math.cos(a) * 2.4, 3.4 + Math.sin(a) * 2.4 - .34, -.9, 0, 0, a); }
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) kit.box('flat', kit.shade('#82788e', .05), i % 2 ? .7 : .58, .54, .8, s * 2.4, i * .57, -.9);
  });
  for (let x = 4.6; x < reach; x += 7) for (const s of [-1, 1]) {
    kit.box('stone', '#6f6680', 1.1, wall, 1.2, s * x, -6, -.7); kit.box('stone', '#887d98', 1.5, .4, 1.6, s * x, 4, -.7);
    if (x > 5) { kit.box('flat', '#120d1a', 4.4, 4, .1, s * (x - 3.4), 0, -1.1); kit.barrel(s * (x - 4.4), -.1, 0, 1.2); kit.barrel(s * (x - 3), -.1, 0, 1.2); kit.barrel(s * (x - 3.7), -.1, 1.2, 1.1); }
    torch(kit, s * x, 2.4, .2, 2, 7);
  }
  kit.floor('flag', '#8a7f98', 9.8, 1.6, 0, .01, -.7);
  // Steps come down towards the viewer, worn pale in the middle.
  const steps = 15;
  for (let i = 0; i < steps; i++) {
    const y = -i * .42;
    const z = i * .8;
    kit.box('flat', kit.shade('#40384e', .01), 7.6, 9, .82, 0, y - 9, z);
    for (let q = 0; q < 4; q++) kit.box('flat', kit.shade('#8a7f98', .025), 1.86, .1, .9, -2.85 + q * 1.9, y - .08, z + .03);
    for (const s of [-1, 1]) {
      kit.box('stone', '#6f6680', 1, 9.4, .82, s * 4.3, y - 8.4, z);
      if (i % 5 === 3) { kit.candle(s * 3.4, y, z, .4, .7); kit.candle(s * 3.1, y, z + .1, .26, .4); }
    }
  }
  const foot = -steps * .42;
  for (const s of [-1, 1]) { kit.floor('flag', '#625a70', reach, 3, s * (4.8 + reach / 2), 0, .2); slab(kit, 'stone', '#544c62', reach, -foot + .1, s * (4.8 + reach / 2), foot, 1.6, false, .2); }
  slab(kit, 'flag', '#6a6076', reach * 2, 32, 0, foot, 1.6, true, .2);
  for (const z of [1, 4.5, 8, 11.5]) kit.light(0, 0, z, .5, 4.5, '#ffb078');
  for (const x of [-7, 0, 7]) kit.light(x, foot + 1, 16, .9, 8, '#ffa868');
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = s * (6.2 + i * 5);
    kit.barrel(x, 3, foot, 1.3); kit.crate(x + s * 1.7, 3, foot, 1.2); kit.sack(x + s * .8, 4.4, foot, 1.2);
    kit.cone('stone', '#7a7088', .5, 5.6, 8, x + s * 3, foot, 3, 0, .45);
    torch(kit, x + s * 3, foot + 3, 3.8, 1.5, 6);
  }
  for (let i = 0; i < 12; i++) { const x = kit.range(-14, 14); kit.box('flat', '#d8ccb8', .5, .08, .1, x, foot + .02, kit.range(13, 18), 0, kit.range(0, 3)); if (i % 3 === 0) kit.ball('flat', '#e0d4c0', .22, x + .4, foot + .2, 14.5, 1); }
  for (const s of [-1, 1]) { const f = kit.flame(s * 4.6, 3.2, 1, 1.6, 6.5, '#ff9440'); f.flicker = .28; }
  return {
    group: kit.finish(), flames: kit.flames, view: board.view, mood: { time: 1, indoor: true, lamps: 1.1 },
    shadow: { center: new THREE.Vector3(0, -2, 5), size: 18 }, focus: { x: -60, y: 0, w: 510, h: 844, dim: .4 },
  };
}
