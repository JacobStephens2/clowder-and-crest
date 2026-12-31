import * as THREE from 'three';
import { Kit, PALETTE } from '../kit';
import type { Mood } from '../mood';
import { book, doorstep, stool } from './props';
import { ROOM, RoomKit } from './room';

/** Cool lavender stone, jewel-coloured light and far too many candles. */
export function cathedral(sky: Mood): RoomKit {
  const r = new RoomKit(41, sky);
  const z0 = -ROOM.d / 2;
  const stone = '#8d86a4';
  r.walls('stone', stone, '#7d7698', 12.4);
  r.shell.floor('flag', '#9a90ac', ROOM.w, ROOM.d);
  r.doorway('stone', stone, '#6a2a48');
  r.outdoors('cobble', '#6f6480');
  r.day.usePicture(paintGlass());
  doorstep(r);

  // Crimson runner with gold edges, from the door to the altar steps.
  r.box('flat', '#c89a48', 2.15, .03, 9.6, 0, 0, .9);
  r.box('flat', '#8c2440', 1.9, .04, 9.6, 0, 0, .9);
  for (let z = -3.4; z < 5.4; z += 1.1) r.box('flat', '#b84a58', .42, .05, .42, 0, 0, z, 0, Math.PI / 4);

  // ── rose window and three saints ──
  const rose = 2.15;
  const ry = 9.35;
  const at = Kit.m(0, ry, z0 + .08);
  r.day.stained(new THREE.CircleGeometry(rose, 28), at, [0, .5, 1, 1]);
  r.add('flat', new THREE.TorusGeometry(rose + .12, .24, 6, 28), '#b8b0c8', Kit.m(0, ry, z0 + .12));
  r.add('flat', new THREE.TorusGeometry(rose * .42, .08, 5, 18), '#6a6280', Kit.m(0, ry, z0 + .14));
  for (let i = 0; i < 6; i++) r.add('flat', new THREE.BoxGeometry(.09, rose * 2, .1), '#6a6280', Kit.m(0, ry, z0 + .13, 0, 0, i * Math.PI / 6));
  const way = new THREE.Vector3(.16, -1, .92);
  r.day.shaft(new THREE.Vector3(0, ry, z0 + .1), rose * 1.9, rose * 1.7, way, undefined, [0, .5, 1, 1]);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 2.55;
    r.opening(x, i === 1 ? 3.1 : 3.1, z0, 1.45, i === 1 ? 3.7 : 3.3, { arch: .75, frame: '#b8b0c8', stained: [i / 3 + .004, .004, (i + 1) / 3 - .004, .496], beam: i === 1 ? null : new THREE.Vector3(.12, -1, .95) });
  }
  // Side windows, two to a wall, throwing colour across the pews.
  for (const a of [-1, 1]) for (const z of [-3, 1.6]) {
    r.opening(a * 5, 4.4, z, 1.5, 4.6, { turn: -a * Math.PI / 2, arch: .75, frame: '#b8b0c8', stained: [z < 0 ? 0 : 1 / 3, .004, z < 0 ? 1 / 3 : 2 / 3, .496], beam: a < 0 ? new THREE.Vector3(.62, -1, .1) : null });
  }
  // Clustered piers against the walls, reaching for ribs that are not there any more.
  for (const a of [-1, 1]) for (const z of [-6.6, -.7, 3.9]) {
    r.box('stone', '#a49cb8', 1.05, .7, 1.05, a * 4.6, 0, z);
    r.cone('stone', '#a8a0bc', .36, 9, 9, a * 4.6, .7, z, 0, .34);
    for (const q of [-1, 1]) r.cone('stone', '#b4acc6', .15, 9, 6, a * 4.45, .7, z + q * .36, 0, .15);
    r.cone('stone', '#c4bcd2', .4, .5, 8, a * 4.6, 9.6, z, 0, .72);
    for (let i = 0; i < 4; i++) r.box('stone', '#b4acc6', .8, .32, .3, a * (4.45 - i * .42), 10.1 + i * .52, z, 0, 0, -a * (1.05 - i * .16));
    r.block(a * 4.75, z, 1.2, 1);
    if (z > -5) r.wallTorch(a * 4.25, 3, z, -a * Math.PI / 2);
  }
  // A banner of the old crest at each side of the altar.
  r.banner(-4, 5.2, z0 + .15, '#5a3a86', .8, 2.6);
  r.banner(4, 5.2, z0 + .15, '#5a3a86', .8, 2.6);

  // ── the altar ──
  r.box('stone', '#aaa2bc', 6.4, .28, 3, 0, 0, z0 + 1.5);
  r.box('stone', '#b8b0c8', 5.2, .28, 2.3, 0, .28, z0 + 1.2);
  r.block(0, z0 + 1.35, 6.1, 2.4);
  const ay = .56;
  r.box('stone', '#c8c0d4', 3.1, .95, 1.1, 0, ay, z0 + 1.35);
  r.box('flat', '#f4ecdc', 3.35, .1, 1.25, 0, ay + .95, z0 + 1.35);
  r.box('flat', '#f4ecdc', 3.35, .5, .06, 0, ay + .5, z0 + 1.99);
  r.box('flat', '#8c2440', .9, .72, .08, 0, ay + .28, z0 + 2.0);
  r.box('flat', PALETTE.gold, .36, .36, .1, 0, ay + .5, z0 + 2.02, 0, 0, Math.PI / 4);
  for (const a of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      r.cone('flat', PALETTE.gold, .18, .34 + i * .24, 7, a * (1.45 - i * .3), ay + 1.05, z0 + 1.05, 0, .06);
      r.candle(a * (1.45 - i * .3), ay + 1.38 + i * .24, z0 + 1.05, .45, .5);
    }
    r.cone('flat', PALETTE.gold, .3, .12, 9, a * 2.35, ay, z0 + 1.5, 0, .22);
    r.cone('flat', PALETTE.gold, .08, 1.7, 7, a * 2.35, ay, z0 + 1.5, 0, .06);
    r.cone('flat', PALETTE.gold, .1, .16, 8, a * 2.35, ay + 1.7, z0 + 1.5, 0, .24);
    r.candle(a * 2.35, ay + 1.85, z0 + 1.5, .7, .9);
  }
  // The reliquary, which is certainly not shaped like a cat.
  r.box('flat', PALETTE.gold, .7, .22, .4, 0, ay + 1.05, z0 + .95);
  r.cone('flat', '#ffdc78', .3, .62, 8, 0, ay + 1.27, z0 + .95, 0, .16);
  r.ball('flat', '#ffdc78', .23, 0, ay + 2.02, z0 + .95, 1);
  for (const a of [-1, 1]) r.cone('flat', '#ffdc78', .1, .22, 4, a * .13, ay + 2.14, z0 + .95);
  r.flame(0, 3, z0 + 2.2, 1.5, 5.5, '#ffb060');
  r.light(0, .8, z0 + 2.6, 1.4, 6);

  // ── pews ──
  for (const a of [-1, 1]) for (const z of [-1.9, .2, 2.3]) {
    const x = a * 2.75;
    r.box('plank', '#7a4c38', 3, .14, .75, x, .5, z);
    r.box('plank', '#6a4034', 3, .95, .14, x, .35, z + .4);
    r.box('flat', '#8a5a40', 3.1, .12, .24, x, 1.3, z + .42);
    for (const q of [-1, 1]) { r.box('plank', '#5a3630', .16, 1.25, .95, x + q * 1.5, 0, z + .05); r.ball('flat', '#8a5a40', .14, x + q * 1.5, 1.35, z + .1, 1); }
    r.block(x, z + .08, 3.1, .9);
    if (r.rand() < .8) book(r, x + r.range(-1, 1), .64, z - .05, r.pick(['#5a3a86', '#8c2440', '#2f5a6a']), r.range(-.4, .4));
  }
  r.box('flat', '#d8a860', .9, .14, .5, -3.3, .64, .1); // someone's forgotten scarf
  // Sanctuary lamps hang at the sides, where they hide neither the altar nor the cat.
  for (const a of [-1, 1]) for (const z of [-4.4, 1.6]) {
    r.box('flat', '#8a6a34', .05, 8, .05, a * 3.35, 5.6, z);
    r.cone('flat', PALETTE.gold, .1, .4, 7, a * 3.35, 5, z, 0, .34);
    r.fire(a * 3.35, 5.4, z, .4);
    r.light(a * 3.35, .5, z, .8, 4.5);
  }

  // ── font by the door, votive candles, the poor box ──
  r.put(-3.6, 0, 5.1, 0, () => {
    r.cone('stone', '#b4acc6', .62, .22, 8); r.cone('stone', '#c4bcd2', .28, .8, 8, 0, .2, 0, 0, .3); r.cone('stone', '#d0c8dc', .4, .4, 8, 0, .95, 0, 0, .78);
    r.cone('flat', '#5a8ac0', .64, .03, 12, 0, 1.33, 0, 0, .64); r.box('flat', '#c8e4ff', .3, .02, .06, .1, 1.36, .1);
  });
  r.block(-3.6, 5.1, 1.3, 1.1);
  r.put(3.75, 0, 5, -.35, () => {
    for (let i = 0; i < 3; i++) { r.box('flat', PALETTE.iron, 1.8, .08, .3, 0, .55 + i * .34, -.3 * i + .2); for (const a of [-1, 1]) r.box('flat', PALETTE.iron, .08, .6 + i * .34, .08, a * .85, 0, -.3 * i + .2); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) if (r.rand() < .85) r.candle(-.72 + j * .29, .62 + i * .34, .2 - i * .3, r.range(.1, .3), .12);
    r.light(0, .9, .7, 1.3, 4.5);
  });
  r.block(3.75, 5, 2, 1.1);
  r.flame(3.6, 1.6, 5.4, .9, 3.6, '#ff9a40');
  // Lilies, a hymn board and a stool nobody has put away.
  for (const a of [-1, 1]) r.put(a * 3.7, 0, z0 + 2.3, 0, () => {
    r.cone('flat', '#5a7aa8', .24, .6, 8, 0, 0, 0, 0, .34);
    for (let i = 0; i < 8; i++) { r.box('flat', '#4f7a48', .05, .9, .05, r.range(-.2, .2), .5, r.range(-.2, .2), r.range(-.3, .3), 0, r.range(-.3, .3)); r.ball('flat', '#fbf4e4', .15, r.range(-.42, .42), 1.4 + r.range(-.2, .25), r.range(-.3, .3)); }
  });
  stool(r, 4.1, .9);

  // ── a brother with a broom ──
  const monk = r.person(-1.15, -3.5, .5, { robe: '#6a4a34', hat: 'bald', hair: '#8a5a38' }, 0, k => { k.box('flat', '#b58a55', .09, 2.6, .09, 0, -1.7, .72, .18); k.cone('flat', '#d9b45a', .4, .55, 7, 0, -1.95, .55, 0, .1); });
  r.block(-1.15, -3.5, 1.1, .8);
  r.ticks.push(t => { monk.arm.rotation.y = Math.sin(t * 1.6) * .45; monk.root.rotation.y = .5 + Math.sin(t * 1.6) * .14; monk.root.rotation.z = Math.sin(t * 1.6) * .025; });

  r.skylight(0, 7.5, z0 + 3, 1.1, 9);
  r.skylight(-3.5, 5, 0, .8, 8);
  r.day.motes(26, 9, 9, 13, r.rand);
  r.catPlace(3.2, 2.2, .62, 'sleep');
  r.catPlace(1.2, 3.9, 0, 'sit');

  r.spot({ name: 'The altar', x: 1, z: z0 + 3.1, mark: [0, 3.9, z0 + 1.5], perch: [.55, ay + 1.05, z0 + 1.6], pose: 'sleep', line: 'The cloth is warm from the candles and smells of beeswax. You had meant to look at it, and appear to be asleep on it.' });
  r.spot({ name: 'The votive candles', x: 2.6, z: 4.35, mark: [3.75, 2.5, 4.7], pose: 'sit', line: 'One small flame for each thing somebody could not fix alone. Two of them, you notice, are for missing cats who have since come home.' });
  r.spot({ name: 'The font', x: -2.5, z: 5.2, mark: [-3.6, 2.4, 5.1], line: 'Holy water. It tastes exactly like the other kind, only quieter.' });
  r.spot({ name: 'The third pew', x: -1, z: .75, mark: [-2, 2, .4], pose: 'scratch', line: 'Generations of claws have been at this end of the oak. You add your own initials, which are all the same letter.' });
  r.spot({ name: 'Brother Anselm', x: -.2, z: -2.9, mark: [-1.15, 3.7, -3.5], line: '“I sweep the same flagstones every day,” he tells you. “The dust and I have an understanding.” He sweeps round your tail with great care.' });

  // ── neighbours: the cloister and the bell loft ──
  r.annex(-1, 9, { floor: 'flag', floorTint: '#8d86a0', wall: 'stone', wallTint: '#7d7698', height: 7.5 }, () => {
    // Cloister: a covered walk round a square of garden.
    for (const z of [-4.4, -1.6, 1.2, 4]) { r.cone('stone', '#b4acc6', .24, 3, 8, 1.7, 0, z, 0, .22); r.box('stone', '#c4bcd2', .6, .3, .6, 1.7, 3, z); }
    r.box('stone', '#a49cb8', .55, .45, 10.6, 1.7, 3.3, .2);
    r.box('grass', r.snowy ? '#c8d4ea' : '#6f9a54', 5.4, .08, 10.6, -1.6, 0, .6);
    r.box('flag', '#b0a4b8', .8, .1, 10.6, -1.6, 0, .6); r.box('flag', '#b0a4b8', 5.4, .1, .8, -1.6, 0, .6);
    r.cone('stone', '#b4acc6', 1.1, .6, 10, -1.6, 0, .6, 0, 1.2); r.cone('flat', '#5a8ac0', 1, .03, 12, -1.6, .6, .6, 0, 1); r.cone('stone', '#c4bcd2', .2, 1.3, 8, -1.6, .4, .6, 0, .3);
    r.tree(-3.2, -2.6, 0, .85, 'leaf'); r.tree(-.2, 4.3, 0, .6, 'leaf');
    for (const [x, z] of [[-3.4, 2.8], [-3.3, 4.8], [-.2, -2.2], [-2.7, -.9]]) { r.bush(x, z, 0, .9); if (!r.snowy) for (let i = 0; i < 5; i++) r.ball('flat', r.pick(['#e8b0d0', '#f4e0a0', '#b090e0']), .11, x + r.range(-.5, .5), .75, z + r.range(-.4, .4)); }
    r.bench(-1.4, -6.1, 2.4); r.bench(3.1, -6.1, 1.8);
    for (const x of [-3.6, .6, 3.4]) r.wallTorch(x, 3, -7);
    r.opening(-1.5, 3, -7, 1.6, 3, { arch: .7, frame: '#b8b0c8' });
    r.light(-1.6, .5, .6, .7, 6, '#c8b8e8'); r.light(3, .5, 2, .8, 5);
    r.folk(3, 1.6, -.4, { robe: '#6a4a34', hat: 'hood' });
  });
  r.annex(1, 9, { floor: 'plank', floorTint: '#8a6248', wall: 'stone', wallTint: '#7d7698', height: 7.5 }, () => {
    // Scriptorium: the monks' books, and the monks' excellent fire.
    r.shelf(-2.9, -6.6, 2.6, 0, 0, 6); r.shelf(-.1, -6.6, 2.6, 0, 0, 6); r.hearth(3, -6.2);
    r.rug(-.4, .4, 6, 7.4, '#3a4a86');
    for (const [x, z] of [[-1.8, -1.6], [1.4, -1.6], [-1.8, 2.2], [1.4, 2.2]]) {
      r.box('plank', PALETTE.wood, 2, .9, .9, x, 0, z); r.box('plank', PALETTE.woodLight, 2.1, .1, 1.1, x, 1, z, .35);
      r.box('flat', '#f4e8cc', .8, .06, .6, x - .3, 1.12, z, .35); r.box('flat', '#c0453a', .16, .07, .16, x - .55, 1.18, z - .1, .35);
      r.candle(x + .75, 1.1, z - .2, .35, .8); stool(r, x, z + 1.15);
      book(r, x + .5, .02, z + 1.4, r.pick(PALETTE.cloth), .4);
    }
    r.folk(-1.8, 3.6, Math.PI - .2, { robe: '#5a4238', hat: 'bald', hair: '#c8c0b8' }); r.folk(1.4, -.4, Math.PI + .2, { robe: '#6a4a34', hat: 'hood' });
    r.put(3.7, 0, 5.2, 0, () => { r.cone('plank', '#4a6a9c', .9, .5, 12, 0, 1, 0, 0, .9); r.cone('flat', PALETTE.woodDark, .4, 1, 6, 0, 0, 0, 0, .12); r.ball('flat', '#4f86c0', .75, 0, 1.6, 0, 1); });
    r.wallTorch(-4.2, 3, -7); r.light(0, .5, 5, .8, 6);
  });
  return r;
}

/** The glass is painted once, in code: a rose on top and three cat saints below. */
function paintGlass(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 768;
  const g = c.getContext('2d')!;
  const jewel = ['#e8384a', '#2f6fe0', '#f2b02c', '#2fa06a', '#8a4ad8', '#f07a2c', '#3fb8d8'];
  g.fillStyle = '#0a0812'; g.fillRect(0, 0, 384, 768);
  g.save(); g.translate(192, 192);
  const ring = (n: number, a: number, b: number, colors: string[], shift = 0) => {
    for (let i = 0; i < n; i++) {
      const p = (i + shift) / n * Math.PI * 2;
      const q = Math.PI / n * .86;
      g.fillStyle = colors[i % colors.length];
      g.beginPath(); g.arc(0, 0, b, p - q, p + q); g.arc(0, 0, a, p + q, p - q, true); g.closePath(); g.fill();
    }
  };
  ring(24, 158, 188, [jewel[1], jewel[4]]);
  ring(12, 112, 152, [jewel[0], jewel[2]], .5);
  for (let i = 0; i < 12; i++) { const p = i / 12 * Math.PI * 2; g.fillStyle = jewel[6]; g.beginPath(); g.arc(Math.cos(p) * 134, Math.sin(p) * 134, 13, 0, 7); g.fill(); }
  ring(12, 62, 106, [jewel[1], jewel[3]]);
  ring(6, 26, 57, [jewel[2], jewel[5]]);
  g.fillStyle = '#ffe8a0'; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill();
  g.restore();
  const robes = ['#2f6fe0', '#d8304a', '#2fa06a'];
  const fur = ['#f0a040', '#f4ead8', '#8aa0c8'];
  for (let i = 0; i < 3; i++) {
    g.save(); g.beginPath(); g.rect(i * 128, 384, 128, 384); g.clip(); g.translate(i * 128 + 64, 384);
    // Quarry background, each pane its own shade.
    for (let y = -1; y < 17; y++) for (let x = -3; x < 4; x++) {
      const even = (x + y) % 2 === 0;
      g.fillStyle = even ? ['#28408c', '#5a2878', '#1f5a6a'][i] : ['#3a5cb8', '#7a3a9c', '#2c7a88'][i];
      g.beginPath(); const X = x * 24 + (y % 2) * 12; const Y = y * 24 + 12; g.moveTo(X, Y - 22); g.lineTo(X + 11, Y); g.lineTo(X, Y + 22); g.lineTo(X - 11, Y); g.fill();
    }
    g.lineWidth = 5; g.strokeStyle = '#0a0812'; g.lineJoin = 'round';
    const shape = (color: string, draw: () => void) => { g.fillStyle = color; g.beginPath(); draw(); g.closePath(); g.fill(); g.stroke(); };
    shape('#ffd040', () => g.arc(0, 128, 42, 0, 7));
    shape(robes[i], () => { g.moveTo(-22, 158); g.quadraticCurveTo(-52, 230, -46, 330); g.lineTo(46, 330); g.quadraticCurveTo(52, 230, 22, 158); });
    shape('#ffe08a', () => { g.moveTo(-8, 170); g.lineTo(-13, 330); g.lineTo(13, 330); g.lineTo(8, 170); });
    shape(fur[i], () => { g.moveTo(-25, 138); g.lineTo(-25, 92); g.lineTo(-10, 108); g.lineTo(10, 108); g.lineTo(25, 92); g.lineTo(25, 138); g.quadraticCurveTo(0, 166, -25, 138); });
    g.fillStyle = '#141020'; for (const a of [-1, 1]) { g.beginPath(); g.ellipse(a * 10, 128, 3.5, 6, 0, 0, 7); g.fill(); } g.fillRect(-3, 138, 6, 4);
    // What each saint is holding: a fish, a flame, a key.
    if (i === 0) shape('#bfe4ff', () => { g.ellipse(0, 226, 27, 10, -.2, 0, 7); }); else if (i === 1) shape('#ff9a2c', () => { g.moveTo(0, 196); g.quadraticCurveTo(22, 232, 0, 242); g.quadraticCurveTo(-22, 232, 0, 196); }); else { shape('#ffd040', () => g.arc(0, 208, 12, 0, 7)); g.fillStyle = '#ffd040'; g.fillRect(-4, 220, 8, 34); g.fillRect(0, 240, 14, 7); }
    for (let x = -2; x < 3; x++) shape(jewel[(x + 7 + i) % 7], () => g.rect(x * 25 - 12, 340, 24, 34));
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}
