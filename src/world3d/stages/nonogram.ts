import * as THREE from 'three';
import { Board, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import { shared } from '../materials';

/** Lit glass: warm in the middle, darker at the leaded edge. */
function glassMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { t: shared.time, uDone: { value: 0 } },
    vertexShader: `varying vec2 q;varying vec3 n,w;varying float hue;void main(){vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);w=p.xyz;q=position.xz+.5;n=normal;
vec2 s=instanceMatrix[3].xz;hue=fract(sin(dot(floor(s*7.3),vec2(12.98,78.23)))*4375.5);gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `uniform float t,uDone;varying vec2 q;varying vec3 n,w;varying float hue;void main(){
vec2 e=min(q,1.-q);float edge=smoothstep(0.,.2,min(e.x,e.y));
vec3 a=mix(vec3(1.,.42,.07),vec3(1.,.62,.13),hue);vec3 c=mix(a*vec3(.62,.5,.5),a,edge);
c=mix(c,vec3(1.,.86,.48),smoothstep(.62,.0,length(q-vec2(.36,.32)))*.75);
c*=.94+.06*sin(t*1.7+w.x*.8+w.z*.6);
float sweep=smoothstep(.75,1.,sin(w.x*.35+w.z*.35-t*3.));c=mix(c,vec3(1.,.95,.72),uDone*(.18+.5*sweep));
if(n.y<.5)c*=n.z>.5?.42:.6;gl_FragColor=vec4(c,1.);}`,
  });
}

const GLASS = ['#d8404a', '#3f86d8', '#e8a82e', '#48a868', '#9a58c8', '#e87a3a', '#4fc0c8'];

const COOL = ['#d8404a', '#3f86d8', '#48a868', '#9a58c8', '#4fc0c8'];

/** A finished panel lying on a table: coloured glass in a lead lattice. */
function panel(kit: Kit, x: number, z: number, n: number, m: number, turn: number): void {
  kit.put(x, 0, z, turn, () => {
    const s = .36;
    kit.box('flat', '#c89a48', n * s + .3, .1, m * s + .3);
    kit.box('flat', '#1c1826', n * s + .08, .12, m * s + .08);
    // Never amber: that colour belongs to the filled cells on the slate.
    const a = kit.pick(COOL);
    const b = kit.pick(COOL);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const d = Math.abs(i - (n - 1) / 2) + Math.abs(j - (m - 1) / 2);
      kit.box('flat', kit.shade(d < 1.2 ? '#ffe0a0' : Math.floor(d) % 2 ? a : b, .06), s - .06, .16, s - .06, (i - (n - 1) / 2) * s, 0, (j - (m - 1) / 2) * s);
    }
    kit.light(0, .6, 0, .5, 3, a);
  });
}
function jar(kit: Kit, x: number, z: number, tint = kit.pick(GLASS), s = 1): void {
  kit.cone('flat', '#d8ccc0', .3 * s, .4 * s, 9, x, 0, z, 0, .36 * s);
  kit.cone('flat', tint, .3 * s, .05, 9, x, .38 * s, z, 0, .3 * s);
  for (let i = 0; i < 5; i++) kit.box('flat', kit.shade(tint, .1), .16 * s, .12, .13 * s, x + kit.range(-.16, .16) * s, .4 * s, z + kit.range(-.16, .16) * s, kit.range(0, 1), kit.range(0, 3), 0);
}
function shards(kit: Kit, x: number, z: number, n: number, spread: number): void {
  for (let i = 0; i < n; i++) kit.box('flat', kit.shade(kit.pick(GLASS), .08), kit.range(.14, .3), .06, kit.range(.12, .24), x + kit.range(-spread, spread), 0, z + kit.range(-spread, spread) * .6, 0, kit.range(0, 3), 0);
}
function tools(kit: Kit, x: number, z: number, turn: number): void {
  kit.put(x, 0, z, turn, () => {
    kit.box('flat', '#7a4a30', 1.5, .06, 1);
    kit.box('plank', '#c08a52', .8, .12, .13, -.2, .06, -.26); kit.box('flat', '#b8b4c8', .3, .22, .42, .34, .06, -.26);
    kit.box('plank', '#a85a3a', .5, .12, .12, -.35, .06, .02); kit.box('flat', '#c8c4d4', .55, .06, .07, .2, .08, .02);
    kit.box('plank', '#5a7a8a', .6, .1, .1, -.3, .06, .3); kit.cone('flat', '#e8b84a', .1, .3, 6, .16, .06, .3, 0, .04);
  });
}
/** A coil of lead strip, as used between the panes. */
function coil(kit: Kit, x: number, z: number): void {
  for (let k = 0; k < 3; k++) kit.add('flat', new THREE.TorusGeometry(.42 - k * .1, .05, 5, 14), kit.shade('#8c90a4', .04), Kit.m(x, .06 + k * .05, z, Math.PI / 2));
}

/**
 * A glazier's bench. The picture is being laid in amber glass on a slate, so
 * the filled cells are the only things on the board that shine.
 */
export function nonogramStage(options: {
  left: number; top: number; cell: number; gap: number; size: number;
  /** Live value of a cell: 1 means filled. */
  cellAt: (row: number, column: number) => number;
  solved: () => boolean;
}): Stage {
  const { left, top, cell, gap, size, cellAt } = options;
  const pitchPx = cell + gap;
  const px = size * pitchPx - gap;
  const board = new Board(30, 195, 330, 1.2);
  const kit = new Kit(size * 101 + 7);
  const X = (x: number) => board.x(x);
  const Z = (y: number) => board.z(y);
  const slab = (surface: 'flat' | 'plank' | 'plaster', tint: string, x0: number, y0: number, x1: number, y1: number, h: number, y = 0) =>
    kit.box(surface, tint, board.w(x1 - x0), h, board.d(y1 - y0), X((x0 + x1) / 2), y, Z((y0 + y1) / 2));

  // ── the bench everything lies on ──
  const DOWN = -2.4;
  const bench = (x0: number, y0: number, x1: number, y1: number, tint = '#b07e58') => {
    slab('plank', tint, x0, y0, x1, y1, .3, -.3);
    slab('flat', '#4a3230', x0 + 3, y0 + 3, x1 - 3, y1 - 3, .3, -.6);
    for (const x of [x0 + 10, x1 - 10]) for (const y of [y0 + 10, y1 - 10]) kit.box('flat', PALETTE.woodDark, .4, 2, .4, X(x), DOWN, Z(y));
  };
  bench(-92, -40, 482, 806);

  // ── the slate and its frame ──
  const L = left - 62;
  const T = top - 64;
  const R = left + px;
  const B = top + px;
  slab('plank', '#6a4032', L - 7, T - 7, R + 11, B + 11, .12);
  slab('flat', '#d09a48', L - 2, T - 2, R + 6, B + 6, .15);
  slab('flat', '#14111c', L, T, R + 4, B + 4, .16);
  // One tab of slate per row and column, shaded in fives, to lead the eye.
  for (let i = 0; i < size; i++) {
    const tone = Math.floor(i / 5) % 2 ? (i % 2 ? '#3a3650' : '#332f48') : (i % 2 ? '#2c3a4c' : '#263344');
    const a = i * pitchPx;
    slab('flat', tone, L + 1, top + a + .5, left - 5, top + a + cell - .5, .19);
    slab('flat', tone, left + a + .5, T + 1, left + a + cell - .5, top - 5, .19);
  }
  // Empty cells: calm, unlit, slightly different per block of five.
  const inset = size > 10 ? .4 : .8;
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    const dark = (Math.floor(r / 5) + Math.floor(c / 5)) % 2;
    slab('flat', dark ? '#4a4664' : '#544f70', left + c * pitchPx + inset, top + r * pitchPx + inset, left + c * pitchPx + cell - inset, top + r * pitchPx + cell - inset, .19);
  }
  // Brass bars every fifth line, the counting aid of the flat board.
  for (let i = 5; i < size; i += 5) {
    const a = i * pitchPx - gap / 2;
    slab('flat', '#f0b850', left + a - 1.4, T + 4, left + a + 1.4, B, .27);
    slab('flat', '#f0b850', L + 4, top + a - 1.4, R, top + a + 1.4, .27);
  }

  // ── what lies about on the bench ──
  const under = B + 62; // below the buttons
  const floorY = Math.max(under, 590);
  kit.candle(X(20), 0, Z(T - 34), .8, .8);
  kit.candle(X(372), 0, Z(T - 30), .6, .8);
  slab('plaster', '#ead9b0', 118, floorY - 8, 274, floorY + 96, .05);
  slab('plaster', '#d8c498', 128, floorY, 264, floorY + 88, .06);
  // A drawing for the next window: just a rose of ink lines.
  for (let i = 0; i < 12; i++) kit.box('flat', '#6a4a3a', .06, .075, 1.15, X(196) + Math.sin(i * Math.PI / 6) * .66, 0, Z(floorY + 44) + Math.cos(i * Math.PI / 6) * .66, 0, i * Math.PI / 6, 0);
  for (const r of [.4, 1.25]) kit.add('flat', new THREE.TorusGeometry(r, .04, 4, 22), '#6a4a3a', Kit.m(X(196), .07, Z(floorY + 44), Math.PI / 2));
  panel(kit, X(58), Z(floorY + 34), 6, 7, .12);
  panel(kit, X(338), Z(floorY + 30), 6, 6, -.14);
  jar(kit, X(110), Z(floorY + 128), '#3f86d8', 1.25);
  jar(kit, X(148), Z(floorY + 140), '#d8404a', 1.25);
  jar(kit, X(186), Z(floorY + 130), '#e8a82e', 1.25);
  tools(kit, X(330), Z(floorY + 118), -.2);
  coil(kit, X(262), Z(floorY + 134));
  coil(kit, X(30), Z(floorY + 122));
  shards(kit, X(72), Z(floorY + 146), 14, 1);
  shards(kit, X(290), Z(floorY + 78), 7, .5);
  kit.candle(X(104), 0, Z(floorY + 84), .7, .9);
  kit.candle(X(292), 0, Z(floorY + 6), .9, .9);
  for (const s of [-1, 1]) {
    const x = s < 0 ? -48 : 438;
    jar(kit, X(x), Z(180)); jar(kit, X(x + 22), Z(204), undefined, .8);
    panel(kit, X(x), Z(300), 4, 6, .1 * s); tools(kit, X(x), Z(410), .3 * s); kit.candle(X(x + 14), 0, Z(118), .8, 1); coil(kit, X(x), Z(500)); jar(kit, X(x - 6), Z(560)); kit.candle(X(x), 0, Z(620), .6, 1);
    shards(kit, X(x), Z(700), 12, .8);
  }
  for (const [fx, fy] of [[.2, .1], [.8, .1], [.5, .5], [.15, .85], [.85, .85]]) kit.light(X(L + (R - L) * fx), .5, Z(T + (B - T) * fy), .22, 6, '#ffe2c0');
  for (const [x, y] of [[60, 640], [200, 610], [335, 640], [195, 730], [60, 740], [340, 745]]) kit.light(X(x), 1, Z(y), .5, 6, '#ffca90');

  // ── the rest of the workshop, for wide windows ──
  kit.floor('plank', '#8a6656', 100, 74, 0, DOWN, 0);
  for (const side of [-1, 1]) for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) {
    const x = 195 + side * (432 + col * 236);
    const y = 90 + row * 290 + (col % 2) * 96;
    if ((col + row) % 3 === 2) {
      kit.put(X(x), DOWN, Z(y), 0, () => {
        kit.rug(0, .4, 5, 3.4, kit.pick(['#7a2c40', '#2f4f74', '#3c6048']));
        if (row === 1) kit.hearth(0, -1.6); else kit.shelf(0, -1.6, 4, 0, 0, 3);
        kit.barrel(-2.6, .3); kit.crate(2.4, .4, 0, 1); kit.bench(0, 1.2, 1.6);
      });
      continue;
    }
    bench(x - 88, y - 66, x + 88, y + 66, '#a87650');
    panel(kit, X(x - 34), Z(y - 6), kit.rand() < .5 ? 7 : 6, 7, kit.range(-.12, .12));
    jar(kit, X(x + 36), Z(y - 40)); jar(kit, X(x + 64), Z(y - 32));
    if (kit.rand() < .5) tools(kit, X(x + 48), Z(y + 14), kit.range(-.4, .4)); else panel(kit, X(x + 52), Z(y + 14), 4, 4, .1);
    kit.candle(X(x + 74), 0, Z(y + 48), .7, 1.1);
    coil(kit, X(x + 28), Z(y + 48));
    kit.put(X(x), DOWN, Z(y + 100), 0, () => { kit.bench(0, 0, 1.8); kit.sack(2, .1); kit.light(0, 1.5, 0, .6, 8); });
    kit.put(X(x), DOWN, Z(y - 96), 0, () => { kit.crate(-1.5, 0, 0, 1); kit.barrel(1.4, 0); });
  }
  const group = kit.finish();

  // The glazier's own cat, minding the glass.
  const cat = Kit.sprite('assets/sprites/maine_coon/south.png', 2.4, 2.4 / Math.cos(board.view.pitch));
  cat.position.set(X(232), .02, Z(floorY + 158));
  group.add(cat);

  // ── glass: one instance per cell, only moved when its cell changes ──
  const material = glassMaterial();
  const TALL = .34;
  const lean = TALL * 30 * Math.cos(board.view.pitch);
  const glass = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, size * size);
  glass.frustumCulled = false;
  group.add(glass);
  const laid = new Float32Array(size * size);
  const m = new THREE.Matrix4();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const w = board.w(cell - .6);
  const d = board.d(cell - .6 - lean * .5);
  const place = (i: number) => {
    const k = laid[i];
    if (k <= 0) { glass.setMatrixAt(i, none); return; }
    const r = Math.floor(i / size);
    const c = i % size;
    const grow = .55 + .45 * k;
    m.makeScale(w * grow, TALL * k, d * grow);
    m.setPosition(X(left + c * pitchPx + cell / 2), .16 + TALL * k / 2, Z(top + r * pitchPx + cell / 2 + lean * .25 + .16 * 30 * Math.cos(board.view.pitch)));
    glass.setMatrixAt(i, m);
  };
  for (let i = 0; i < laid.length; i++) place(i);

  return {
    group, view: board.view,
    mood: { time: .9, indoor: true, lamps: 1.6 },
    shadow: { center: new THREE.Vector3(0, 0, 2), size: 16 },
    focus: { x: L - 8, y: T - 90, w: R - L + 24, h: B - T + 104, dim: .1 },
    dispose: () => material.dispose(),
    update: (_seconds, delta) => {
      let changed = false;
      for (let i = 0; i < laid.length; i++) {
        const goal = cellAt(Math.floor(i / size), i % size) === 1 ? 1 : 0;
        if (laid[i] === goal) continue;
        laid[i] = goal > laid[i] ? Math.min(1, laid[i] + delta * 8) : Math.max(0, laid[i] - delta * 10);
        place(i);
        changed = true;
      }
      if (changed) glass.instanceMatrix.needsUpdate = true;
      const done = material.uniforms.uDone;
      done.value += ((options.solved() ? 1 : 0) - done.value) * Math.min(1, delta * 3);
    },
  };
}
