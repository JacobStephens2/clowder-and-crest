import * as THREE from 'three';
import { world3d, type Stage } from '../engine';
import { Kit, PALETTE, SEASON_COLORS, type Flame } from '../kit';
import type { Mood } from '../mood';
import { Air, cathedral, fade, farHouse, finishPlain, SideBoard } from '../props/sideview';

/** A solid thing in the climb: centre and size, exactly as physics knows it. */
export interface Ledge { x: number; y: number; w: number; h: number }

/** Up a scaffold between two old towers, with the town sinking away below. */
export function roofScoutStage(options: {
  width: number;
  /** Top of the street, and where that line stands on the screen before the climb. */
  groundY: number;
  startLine: number;
  summit: Ledge;
  ledges: readonly Ledge[];
  mood?: Partial<Mood>;
  cat: () => { x: number; y: number };
}): Stage {
  const { width, groundY, startLine, summit, ledges, cat } = options;
  const season = options.mood?.season ?? 'autumn';
  const board = new SideBoard(26, width / 2, groundY, .2);
  const root = new THREE.Group();
  const edge = board.x(width);
  const top = board.y(summit.y);
  const lanterns: THREE.Vector3[] = [];

  // ── what the cat stands on ──
  const climb = new Kit(23, season);
  /** Half the depth of a ledge. The middle of its top lies on the physics line; the front lip shows just below it. */
  const half = .6;
  const lip = half * board.sin * board.unit;
  const slab = (l: Ledge) => ({ x: board.x(l.x), w: board.w(l.w), y: board.y(l.y - l.h / 2), h: board.h(l.h - lip) });
  const lantern = (x: number, y: number) => {
    climb.box('flat', PALETTE.iron, .06, .3, .06, x, y - .3, .3);
    climb.box('window', new THREE.Color(.2, .85, 0), .3, .34, .3, x, y - .66, .3);
    climb.box('flat', PALETTE.iron, .38, .08, .38, x, y - .32, .3);
    lanterns.push(new THREE.Vector3(x, y - .3, 1.1));
  };
  /** A pale edge along every top: this line is where paws land. */
  const crest = (x: number, y: number, w: number, tint = '#c8a878') => climb.box('glow', tint, w, .1, .14, x, y - .09, half - .02);
  const bracket = (x: number, y: number) => {
    climb.box('flat', '#4a3a4c', .13, .75, .13, x, y - .75, -.35);
    climb.box('flat', '#4a3a4c', .1, .7, .1, x, y - .66, .05, -.75);
  };
  const styles = [
    // A tiled porch roof.
    (x: number, y: number, w: number, h: number) => {
      const tint = climb.pick(['#d0705a', '#c8664e', '#d07a5a', '#c8607a']);
      climb.box('roof', tint, w, h, half * 2, x, y - h, 0);
      for (let i = 0, n = Math.max(2, Math.round(w / .5)); i < n; i++) climb.cone('flat', climb.shade(tint, .06), .17, .1, 6, x - w / 2 + (i + .5) * w / n, y - h - .02, half + .02, 0, .17);
    },
    // A squared timber beam bound with rope.
    (x: number, y: number, w: number, h: number) => {
      climb.box('plank', '#c08a58', w, h, half * 2, x, y - h, 0);
      for (const a of [-1, 1]) { climb.box('flat', '#e8c890', .16, h + .04, half * 2 + .06, x + a * (w / 2 - .5), y - h - .02, 0); climb.box('flat', '#e0b078', .06, h, half * 2, x + a * (w / 2 - .03), y - h, 0); }
    },
    // A stone sill with a little ivy.
    (x: number, y: number, w: number, h: number) => {
      climb.box('stone', '#c4bccc', w, h, half * 2, x, y - h, 0);
      const leaf = season === 'winter' ? ['#6d7a68'] : season === 'autumn' ? ['#b0582e', '#8a6a34'] : ['#5f8f4a', '#74a052'];
      for (let i = 0; i < w * 1.4; i++) climb.ball('flat', climb.shade(climb.pick(leaf)), climb.range(.1, .17), x + climb.range(-w / 2 + .2, w / 2 - .2), y - h - climb.range(0, .2), half);
    },
    // A shop awning, striped, on a firm frame.
    (x: number, y: number, w: number, h: number) => {
      const cloth = climb.pick(['#d8584a', '#4f86bc', '#62a058', '#e0a540']);
      const n = Math.max(3, Math.round(w / .55));
      for (let i = 0; i < n; i++) {
        const c = i % 2 ? '#fff0d6' : cloth;
        climb.box('flat', c, w / n, h, half * 2, x - w / 2 + (i + .5) * w / n, y - h, 0);
        climb.add('flat', new THREE.ConeGeometry(w / n * .5, .2, 3), c, Kit.m(x - w / 2 + (i + .5) * w / n, y - h - .08, half - .1, Math.PI));
      }
    },
  ];
  const order = [...ledges].sort((a, b) => b.y - a.y);
  order.forEach((l, i) => {
    const { x, w, y, h } = slab(l);
    if (l.h >= 30) {
      // Tall ones are for springing off: pale dressed stone with a cap, like a chimney.
      climb.box('stone', '#aab4d0', w, h, half * 2, x, y - h, 0);
      for (let q = .5; q < h - .4; q += 1) climb.box('stone', '#d4dcf0', w + .02, .16, half * 2 + .08, x, y - h + q, 0);
      crest(x, y, w, '#a8b4dc');
      return;
    }
    if (l.w <= 30) { climb.box('stone', '#c4bccc', w, h, half * 2, x, y - h, 0); crest(x, y, w); return; }
    styles[(i * 5 + (i >> 2)) % 4](x, y, w, h);
    crest(x, y, w);
    for (const a of [-1, 1]) bracket(x + a * (w / 2 - .35), y - h);
    if (i % 2 === 0) lantern(x + (i % 4 ? 1 : -1) * (w / 2 - .7), y - h);
  });
  // The watchpoint: a flagged deck with a fire basket.
  {
    const { x, w, y, h } = slab(summit);
    climb.box('plank', '#e0a860', w, h, half * 2, x, y - h, 0);
    crest(x, y, w, '#ffc850');
    for (const a of [-1, 1]) {
      climb.box('flat', '#6a4a40', .2, 1.3, .2, x + a * (w / 2 - .15), y, -.9);
      climb.box('flat', PALETTE.iron, .7, .4, .5, x + a * (w / 2 - .15), y + 1.3, -.9);
      for (let i = 0; i < 4; i++) climb.add('glow', new THREE.ConeGeometry(.16, .7 + (i % 2) * .3, 5), i % 2 ? '#ffc050' : '#ff8030', Kit.m(x + a * (w / 2 - .15) - .24 + i * .16, y + 2, -.9));
      lanterns.push(new THREE.Vector3(x + a * (w / 2 - .15), y + 1.8, .2));
      bracket(x + a * (w / 2 - .5), y - h);
    }
    climb.box('flat', '#6a4a40', w, .12, .1, x, y + .75, -.95);
    climb.box('flat', '#6a4a40', .16, 6.5, .16, x, y, -1);
    for (let i = 0; i < 4; i++) climb.box('flat', i % 2 ? '#ffd870' : '#d8483c', .55, 1.1 - i * .2, .06, x + .35 + i * .55, y + 5.2 + i * .1, -1);
  }
  // Scaffold poles: thin and dark, so nobody takes them for something to stand on.
  for (const x of [-5.4, 0, 5.4]) climb.box('flat', '#3c3048', .16, top + 1, .16, x, 0, -1.5);

  // The street at the bottom.
  climb.box('flag', '#b0a2ac', 120, 1, 9, 0, -1, 1.4);
  climb.box('stone', '#8a7d8c', 120, 12, .5, 0, -13, 5.7);
  for (let x = -52; x <= 52; x += 6.5) climb.box('stone', '#a4969c', .9, 12, .5, x, -13, 6);
  for (let x = -40; x < 42; x += climb.range(4.4, 5)) climb.house(x, -5.4, { floors: climb.pick([2, 2, 3]), awning: climb.pick([...PALETTE.cloth, null]), smoke: false });
  for (const x of [-22, -14.5, -5.9, 5.9, 14.5, 22]) climb.lampPost(x, -2.6, 0, 2.6);

  // Two old towers stand on either side, just past the edge of play.
  for (const side of [-1, 1]) {
    const x = side * (edge + 3.4);
    const z = -3;
    for (let y = 0; y < top - 6; y += 6) {
      climb.box('stone', climb.shade('#8c8298', .02), 5.8, 6, 5, x, y, z);
      climb.box('stone', '#a99fb4', 6.2, .35, 5.3, x, y + 5.6, z);
      for (const q of [-1.4, 1.4]) if (climb.rand() < .75) climb.window(.8, 1.5, x + q, y + 2.2, z + 2.56, 0, climb.range(.4, 1.5));
      if (climb.rand() < .4) climb.banner(x, y + 1.6, z + 2.7, climb.pick(PALETTE.cloth), 1.1, 3);
      if (climb.rand() < .45) {
        climb.box('plank', '#7a5444', 3.4, .2, 1.4, x, y + 1.8, z + 3.1);
        for (let i = 0; i < 10; i++) climb.ball('flat', climb.shade(climb.pick(season === 'winter' ? ['#6d7a68'] : SEASON_COLORS[season].leaves)), climb.range(.16, .3), x - 1.5 + i * .33, y + 2.15, z + 3.5);
      }
    }
    const roofAt = Math.floor((top - 6) / 6) * 6 + 6;
    climb.box('stone', '#a99fb4', 6.6, .9, 5.7, x, roofAt, z);
    climb.cone('roof', side < 0 ? '#6a6a9c' : '#a05050', 4.6, 7, 4, x, roofAt + .9, z, Math.PI / 4);
  }
  const near = finishPlain(climb, ['plaster', 'flat']);
  root.add(near);

  // Lamp light down in the street is baked; up on the ledges the few lamps in view are live.
  const street = new Kit(1);
  for (const x of [-22, -14.5, -5.9, 5.9, 14.5, 22]) street.light(x, 2, -1, 1.2, 9);
  const live: Flame[] = [];
  for (let i = 0; i < 9; i++) live.push(street.flame(0, -999, 0, 2.2, 7));
  const glow = street.flame(0, 0, 0, 1.1, 6, '#ffe0b0');
  const bake = street.finish();
  root.userData.glow = bake.userData.glow;
  lanterns.sort((a, b) => a.y - b.y);

  // ── roofs that slide down slowly as the cat climbs past them ──
  const mid = new Kit(31, season);
  // Church towers and turrets, slim and near the edges: the middle belongs to the climb.
  for (const [x, h, r] of [[-6.7, 46, 1], [6.8, 29, .95], [-16.5, 31, 1.3], [-22, 50, 1.1], [16, 46, 1.2], [21.5, 24, 1.4], [27, 38, 1.1], [-28, 21, 1.4]]) {
    mid.cone('stone', '#8c82a0', r, h + 4, 8, x, -4, -13, .3, r * .9);
    for (let y = 8; y < h - 3; y += 7) mid.cone('stone', '#a89ec0', r * 1.08, .4, 8, x, y, -13, .3, r * 1.08);
    mid.cone('stone', '#a89ec0', r * 1.2, .8, 8, x, h, -13, .3, r * 1.2);
    mid.cone('roof', mid.pick(['#5f5a80', '#8c4a48', '#6a5575']), r * 1.4, r * 3.2, 8, x, h + .8, -13);
    // No lit windows on the two that show behind the climb itself.
    if (Math.abs(x) > 8) for (const y of [h - 4, h - 11]) mid.window(.6, 1.6, x, y, -13 + r * 1.02, 0, .3, false);
  }
  for (const [x, floors] of [[-3.4, 6], [.6, 7], [4, 5], [-11, 7], [11.5, 8]]) farHouse(mid, x, 0, -11, 3.7, floors);
  const roofs = finishPlain(mid, ['plank', 'plaster', 'flat', 'stone']);
  fade(roofs, '#5a5490', .5);

  const out = new Kit(37, season);
  out.floor('grass', '#5a6058', 170, 80, 0, 2, -58);
  for (let r = 0; r < 9; r++) {
    const s = .78 - r * .05;
    for (let x = -36; x < 36; x += out.range(4, 5.6) * s) {
      if (r > 1 && r < 6 && Math.abs(x - 3.2) < 4.5) continue;
      const z = -20 - r * 7;
      out.put(x, 2, z, 0, () => { if (out.rand() < .12) out.tree(0, 0, 0, 1.5); else farHouse(out, 0, 0, 0); }, s);
    }
  }
  cathedral(out, 3.2, 2, -46, .62);
  for (const [x, w, h] of [[-26, 20, 5], [2, 18, 3.4], [28, 22, 6]]) out.add('flat', new THREE.IcosahedronGeometry(1, 3), '#5a6058', new THREE.Matrix4().makeScale(w, h, 4).setPosition(x, 2, -92));
  const town = finishPlain(out, ['plank', 'plaster', 'flat', 'stone']);
  fade(town, '#6a64a0', .45);
  root.add(roofs, town);

  const air = new Air();
  air.moon.x = 88; air.moon.y = 200; air.moon.r = 34;
  air.veil(68, .14, .3);
  air.veil(76, .2, .4);
  root.add(air.group);
  const mood: Partial<Mood> = { ...options.mood, time: .94, lamps: 1.1 };
  air.light(mood);

  const shadow = { center: new THREE.Vector3(0, 12, 0), size: Math.min(32, Math.max(19, window.innerWidth / window.innerHeight * 16.5 + 4)) };
  let shaded = 0;
  return {
    group: root, view: board.view, mood, shadow, flames: street.flames, backdrop: '#141230',
    focus: { x: -10, y: -40, w: width + 20, h: 930, dim: .34 },
    update: () => {
      const climbed = (board.view.y - startLine) / (board.unit * board.cos);
      roofs.position.y = climbed * .55;
      town.position.y = climbed * .86;
      air.horizon = startLine - (20 - climbed * .14) * board.unit;
      air.update();
      // Shadows only cover the part of the climb that can be seen.
      const step = Math.round(climbed / 6);
      if (step !== shaded) { shaded = step; shadow.center.y = 12 + step * 6; world3d.setMood({}); }
      let n = 0;
      for (const l of lanterns) if (n < live.length && l.y > climbed - 9 && l.y < climbed + 35) live[n++].position.copy(l);
      for (; n < live.length; n++) live[n].position.y = -999;
      const c = cat();
      glow.position.set(board.x(c.x), board.y(c.y) + .4, 1.6);
    },
    dispose: () => air.dispose(),
  };
}
