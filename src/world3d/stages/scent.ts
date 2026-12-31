import * as THREE from 'three';
import { Board, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import { shared } from '../materials';
import type { Mood } from '../mood';
import { LAWN, grave, hedge, lantern, swept, tallGrass } from '../props/grounds';

const WALL = -1;

/**
 * Low fog. Every unsearched tile has its own patch with a crisp seam round it,
 * and the patch rises and thins away when that tile is searched. The same mesh
 * also holds the loose banks that drift among the graves.
 */
function mistMesh(cells: { x: number; z: number; w: number; d: number; tone: number; loose: boolean }[]): { mesh: THREE.Mesh; lift: THREE.BufferAttribute; material: THREE.ShaderMaterial } {
  const at: number[] = [];
  const uv: number[] = [];
  const info: number[] = [];
  for (const m of cells) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
    at.push(m.x + (a - .5) * m.w, m.loose ? .5 : .06, m.z + (b - .5) * m.d);
    uv.push(a, b);
    info.push(m.tone, m.loose ? 1 : 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('info', new THREE.Float32BufferAttribute(info, 2));
  const lift = new THREE.BufferAttribute(new Float32Array(cells.length * 6), 1);
  lift.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('lift', lift);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: shared.time },
    vertexShader: `attribute vec2 info;attribute float lift;varying vec2 vU,vI,vW;varying float vL;
void main(){vU=uv;vI=info;vL=lift;vec3 p=position;p.y+=lift*1.1;p.xz+=(uv-.5)*lift*.9;vW=p.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float t;varying vec2 vU,vI,vW;varying float vL;
float hs(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
void main(){
 float n=ns(vW*1.1+vec2(t*.22,-t*.07))*.6+ns(vW*2.7-vec2(t*.16,t*.1))*.4;
 vec3 c=mix(vec3(.085,.115,.27),vec3(.22,.28,.50),smoothstep(.1,.95,n))*(.88+.24*vI.x);
 if(vI.y>.5){vec2 q=(vU-.5)*2.;float a=smoothstep(.42,.8,n)*smoothstep(1.,.25,length(q));gl_FragColor=vec4(c,a*.6);return;}
 float edge=min(min(vU.x,1.-vU.x),min(vU.y,1.-vU.y));
 c*=mix(.5,1.,smoothstep(.02,.06,edge));
 c+=vec3(.05,.06,.09)*(smoothstep(.05,.07,edge)-smoothstep(.09,.13,edge));
 float a=.95*(1.-smoothstep(0.,1.,vL*1.7-n*.7));
 gl_FragColor=vec4(c,a);}`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, lift, material };
}

/** A small parish church, door towards the viewer. */
function church(kit: Kit, x: number, z: number): void {
  const wall = '#a79cac';
  kit.put(x, 0, z, 0, () => {
    kit.box('stone', wall, 8.4, 3, 4);
    kit.gable(8.4, 4, 2.6, 3, '#8a5a68', wall);
    for (const px of [-3.3, -1.9, .9, 2.3, 3.7]) {
      kit.box('stone', PALETTE.stoneLight, .34, 2.6, .5, px - .7, 0, 2.1);
      if (px === .9) continue;
      kit.window(.7, 1.5, px, .9, 2.05, 0, .2);
      kit.add('window', new THREE.CircleGeometry(.35, 10, 0, Math.PI), new THREE.Color(.2, .7, 0), Kit.m(px, 2.4, 2.05), true);
      kit.light(px, .6, 3.1, .5, 3, '#ffb458');
    }
    kit.box('stone', PALETTE.stoneLight, 1.7, 2, .7, .9, 0, 2.2);
    kit.door(.9, 2.6, 0, 1.15, 1.7);
    // Tower and spire.
    kit.put(-5.1, 0, .2, 0, () => {
      kit.box('stone', wall, 2.5, 6, 2.5);
      kit.box('stone', PALETTE.stoneLight, 2.8, .4, 2.8, 0, 6, 0);
      kit.cone('roof', '#8a5a68', 1.95, 3.6, 4, 0, 6.4, 0, Math.PI / 4);
      kit.window(.8, 1.5, 0, 4, 1.28, 0, .2);
      // Rose window over the west door.
      // Drawn taller than round, because the view from above squashes it.
      const rose = (r: number, tint: string, a: number, out: number) => kit.add('glow', new THREE.CircleGeometry(r, 12).scale(1, 1.7, 1), tint, Kit.m(Math.cos(a) * out, 2.4 + Math.sin(a) * out * 1.7, 1.28 + (out ? .02 : 0)));
      rose(.52, '#c07828', 0, 0);
      for (let i = 0; i < 6; i++) rose(.14, ['#d0485a', '#4f7ad0', '#e8d070'][i % 3], i * Math.PI / 3, .31);
      kit.box('flat', PALETTE.gold, .1, .9, .1, 0, 9.9, 0);
      kit.box('flat', PALETTE.gold, .5, .1, .1, 0, 10.4, 0);
    });
  });
}

/** The churchyard in patches of fog. Never told where the target is. */
export function scentStage(options: {
  grid: number[][]; left: number; top: number; cell: number;
  /** The scene's own record of searched tiles, read every frame. */
  revealed: readonly boolean[][];
  cat?: () => { x: number; y: number } | null;
  mood?: Partial<Mood>;
}): Stage {
  const { grid, left, top, cell, revealed, cat } = options;
  const rows = grid.length;
  const cols = grid[0].length;
  const board = new Board(cell, left + cols * cell / 2, top + rows * cell / 2);
  const season = options.mood?.season ?? 'autumn';
  const kit = new Kit(rows * 71 + 3, season);
  const w = cols;
  const d = board.d(rows * cell);
  const depth = d / rows;
  const x1 = w / 2;
  const z1 = d / 2;
  const X = (c: number) => board.x(left + (c + .5) * cell);
  const Z = (r: number) => board.z(top + (r + .5) * cell);

  // ── the board ──
  kit.floor('grass', LAWN[season], 110, 90, 0, -.08, 4);
  swept(kit, 'stone', PALETTE.stoneDark, w + .36, .08, d + .36, 0, -.08, 0);
  const cells: Parameters<typeof mistMesh>[0] = [];
  const spots: { r: number; c: number }[] = [];
  let candles = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = X(c);
    const z = Z(r);
    const wall = grid[r][c] === WALL;
    swept(kit, wall ? 'grass' : 'plaster', wall ? '#3f5f4c' : kit.shade((r + c) % 2 ? '#a3a2b0' : '#afaebb', .015), .97, .05, depth - .035, x, -.03, z);
    if (wall) {
      grave(kit, x, z, depth, true);
      tallGrass(kit, x, z - depth * .4, .9, .1, { blades: 9, height: .3, tip: '#9ac070', seeds: false });
      if (candles < 4 && kit.rand() < .5) { candles++; kit.candle(x + .2, .58, z + .1, .18, .4); }
      continue;
    }
    cells.push({ x, z, w: 1, d: depth, tone: ((r * 3 + c * 7) % 8) / 8, loose: false });
    spots.push({ r, c });
  }

  // ── the churchyard ──
  const back = -z1 - .8;
  const door = board.z(764) - 2.6;
  church(kit, 1.3, door);
  kit.floor('cobble', '#8f8498', 1.7, door - z1 + 1.4, 2.2, -.04, (door + z1) / 2 + 1.5);
  kit.floor('cobble', '#8f8498', 60, 1.5, 0, -.05, z1 + 1.6);
  // Low wall behind, with a gap in the middle so the labels sit on plain grass.
  for (const side of [-1, 1]) {
    kit.box('stone', PALETTE.stone, 40, .7, .5, side * 24, 0, back - .5);
    kit.box('stone', PALETTE.stoneLight, 40, .12, .66, side * 24, .7, back - .5);
    kit.box('stone', PALETTE.stoneLight, .7, 1.2, .7, side * 4.1, 0, back - .5);
    kit.ball('flat', PALETTE.stoneLight, .3, side * 4.1, 1.4, back - .5, 1);
    lantern(kit, side * (x1 + .95), 0, z1 + .3, 1.5, 1, 4);
    // Rows of old stones, a path of lamps, yews, then the town.
    for (let row = 0; row < 7; row++) for (let i = 0; i < 6; i++) {
      const x = side * (x1 + 2 + i * 1.75 + (i > 2 ? 1.5 : 0));
      const z = back + 1.4 + row * 2.7;
      if (Math.abs(z - z1 - 1.6) < 1.1 || kit.rand() < .16) continue;
      if (Math.abs(x) < 7.6 && z > door - 2.6) continue;
      if (kit.rand() < .12) { grave(kit, x, z, 1.25, true); if (kit.rand() < .6) kit.candle(x, .58, z, .25, .5); }
      else grave(kit, x + kit.range(-.2, .2), z, 1);
      if (kit.rand() < .22) tallGrass(kit, x + .7, z + .3, .5, .4, { blades: 14, height: .5, tip: '#a8c878', seeds: false });
    }
    for (let j = 0; j < 4; j++) kit.lampPost(side * (x1 + 6.35), back + 2.4 + j * 5, 0, 2);
    for (let j = 0; j < 5; j++) kit.tree(side * (x1 + 13.6 + kit.range(-.5, .5)), back + 1.6 + j * 4.2, 0, .95, j % 2 ? 'leaf' : 'pine');
    kit.tree(side * (x1 + 2.1), door - .4, 0, .8, side < 0 ? 'pine' : 'leaf');
    kit.box('stone', PALETTE.stone, .5, .7, 30, side * (x1 + 15.6), 0, 8);
    for (let j = 0; j < 5; j++) kit.house(side * (x1 + 19 + (j % 2) * .4), back + 1 + j * 5, { floors: 3, turn: side * -Math.PI / 2 });
    for (let j = 0; j < 5; j++) kit.house(side * (x1 + 25), back + 1 + j * 5, { floors: 2 });
    hedge(kit, side * (x1 + 2.8), z1 + 3, 2.6, .5, .5);
  }
  for (let x = -40; x < 41; x += 4.8) kit.house(x + kit.range(-.3, .3), back - 5.4, { floors: 3 });
  for (let x = -40; x < 41; x += 5.4) if (Math.abs(x) > 8) kit.tree(x, door + 5, 0, 1.1);
  for (let i = 0; i < 26; i++) {
    const x = kit.range(-19, 19);
    const z = kit.range(back, door + 1);
    // Loose fog keeps off the board: only searched and unsearched tiles speak there.
    if (Math.abs(x) < x1 + 3 && z < z1 + 1.8) continue;
    cells.push({ x, z, w: kit.range(5, 8), d: kit.range(2.4, 3.6), tone: kit.rand(), loose: true });
  }

  const beam = kit.flame(0, .9, 0, 1.5, 2, '#ffd9a0');
  beam.on = false;
  beam.flicker = .04;
  const group = kit.finish();
  const mist = mistMesh(cells);
  group.add(mist.mesh);
  const amount = new Float32Array(spots.length);

  return {
    group, view: board.view, flames: kit.flames,
    mood: { ...options.mood, time: .97, lamps: 1.3, fog: Math.min(.12, options.mood?.fog ?? 0) },
    shadow: { center: new THREE.Vector3(0, 0, 3), size: 18 },
    focus: { x: left - 8, y: top - 10, w: cols * cell + 16, h: rows * cell + 20, dim: .2 },
    dispose: () => mist.material.dispose(),
    update: (_seconds, delta) => {
      const at = cat?.();
      beam.on = !!at;
      if (at) { beam.position.x = board.x(at.x); beam.position.z = board.z(at.y) + .1; }
      let changed = false;
      for (let i = 0; i < spots.length; i++) {
        if (amount[i] >= 1 || !revealed[spots[i].r][spots[i].c]) continue;
        amount[i] = Math.min(1, amount[i] + delta * 1.6);
        for (let k = 0; k < 6; k++) mist.lift.setX(i * 6 + k, amount[i]);
        changed = true;
      }
      if (changed) mist.lift.needsUpdate = true;
    },
  };
}
