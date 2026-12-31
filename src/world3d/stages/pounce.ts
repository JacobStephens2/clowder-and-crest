import * as THREE from 'three';
import { world3d, type Stage } from '../engine';
import { Kit, PALETTE, SEASON_COLORS } from '../kit';
import type { Mood } from '../mood';
import { Air, cathedral, fade, farHouse, finishPlain, SideBoard } from '../props/sideview';

export type PounceMaterial = 'wood' | 'stone' | 'glass';
/** A live physics block. Only its place and angle are read. */
export interface PounceBlock { body: { position: { x: number; y: number }; angle: number }; material: PounceMaterial; size: number }

/** The slingshot stands on a town terrace; behind it the whole valley lies in the evening light. */
export function pounceStage(options: { groundY: number; width: number; launch: { x: number; y: number }; mood?: Partial<Mood>; blocks: () => readonly PounceBlock[] }): Stage {
  const { groundY, width, launch, blocks } = options;
  const season = options.mood?.season ?? 'autumn';
  const board = new SideBoard(22, width / 2, groundY, .24);
  const root = new THREE.Group();
  const edge = board.x(width);

  // ── the terrace: bare where the game is played, dressed where it is not ──
  const near = new Kit(17, season);
  const lip = 7.5;
  near.floor('flag', '#b6a6ac', 150, lip + 5.5, 0, 0, (lip - 5.5) / 2);
  near.box('stone', '#c8b8b4', 150, .3, .7, 0, -.24, lip);
  near.box('stone', '#8a7d8c', 150, 16, .6, 0, -16.2, lip - .1);
  near.box('stone', '#a4969c', 150, .42, .5, 0, 0, -5.6);
  for (let x = -60; x <= 60; x += 7.5) {
    near.box('stone', '#a4969c', 1, 16, .9, x, -16.2, lip + .15);
    // Lit cellar windows in the wall under the terrace.
    const c = x + 3.75;
    near.box('flat', '#2c2030', 2, 2.5, .1, c, -4.4, lip + .22);
    near.window(1.5, 2, c, -4.2, lip + .3, 0, near.rand() < .45 ? .4 : 1.3);
    near.box('stone', '#c8b8b4', 2.5, .3, .5, c, -4.7, lip + .3);
    if (near.rand() < .7) for (let i = 0; i < 9; i++) near.ball('flat', near.shade(near.pick(season === 'winter' ? ['#6d7a68'] : SEASON_COLORS[season].leaves)), near.range(.2, .42), x + near.range(-.9, .9), -near.range(.1, 2.6), lip + .5);
  }
  for (const side of [-1, 1]) {
    // The invisible walls the shot bounces off get a stone post to bounce off.
    const x = side * (edge + .5);
    near.box('stone', '#a89aa2', .95, 7, 1.6, x, 0, 0);
    near.box('stone', '#c8b8b4', 1.25, .35, 1.9, x, 7, 0);
    near.box('window', new THREE.Color(.3, .9, 0), .6, .7, .6, x, 7.35, 0);
    near.cone('flat', PALETTE.iron, .55, .45, 4, x, 8.05, 0, Math.PI / 4);
    near.light(x, 6, 1.5, 1.3, 9);
    near.banner(x, 3.4, .9, side < 0 ? '#3f6d9c' : '#a8323a', .7, 2.4);
    near.tower(side * (edge + 13.5), -1.5, 0, 2.4, 9, side < 0 ? '#6a5575' : '#8c4a48');
    for (const q of [4, 8.5, 18.5, 23]) {
      const X = side * (edge + q);
      near.lampPost(X, -3.2, 0, 3);
      near.light(X, 2, 0, .9, 8);
    }
    near.bench(side * (edge + 6.2), -2.6, 2);
    for (const q of [2.4, 10, 17, 21]) {
      const X = side * (edge + q);
      near.box('plank', '#7a5040', 1.1, .8, 1.1, X, 0, -3.8);
      near.bush(X, -3.8, .7, 1.15);
    }
  }
  // Slingshot. Its cup is at the exact launch point.
  const sx = board.x(launch.x);
  const sy = board.y(launch.y);
  near.box('flat', '#8a5a3c', .36, sy - .2, .36, sx, 0, -.1);
  near.box('stone', '#8a7d8c', 1.3, .22, 1.1, sx, 0, -.1);
  for (const a of [-1, 1]) {
    near.box('flat', '#a06a44', .27, 1.25, .27, sx + a * .33, sy - .4, -.1, 0, 0, -a * .42);
    near.box('flat', '#c0453a', .33, .2, .33, sx + a * .56, sy + .56, -.1);
  }
  near.light(sx, 1.5, 1.5, .9, 6);
  near.light(board.x(270), 2, 2.5, .9, 8, '#ffc890');
  const terrace = near.finish();
  root.add(terrace);
  root.userData.glow = terrace.userData.glow;

  // ── the town below, the river, and the hills beyond ──
  const low = -10;
  const town = new Kit(29, season);
  const lane = board.x(110);
  // Each row further off is drawn smaller: this view has no perspective of its own.
  for (let r = 0; r < 6; r++) {
    const s = 1 - r * .1;
    for (let x = -44 + r; x < 44; x += town.range(4.1, 5.6) * s) {
      const z = -13 - r * 6;
      if (r > 1 && r < 5 && Math.abs(x - lane) < 6.5) continue;
      town.put(x, low + [-2.6, -.6, .3, .5, .3, 0][r], z, 0, () => {
        if (town.rand() < .12 && r > 1) town.tree(0, 0, 0, 1.7); else farHouse(town, 0, 0, 0);
      }, s);
    }
  }
  cathedral(town, lane, low + 1, -31, .6);
  town.tower(board.x(420), -30, low, 2, 9, '#6a5575');
  town.tower(board.x(-250), -26, low, 2.2, 9, '#8c4a48');
  const roofs = finishPlain(town, ['plank', 'plaster', 'flat', 'stone']);
  fade(roofs, '#8a76a0', .3);

  const land = new Kit(41, season);
  const green = SEASON_COLORS[season].ground;
  land.floor('grass', green[0], 170, 30, 0, low, -47);
  land.add('water', new THREE.PlaneGeometry(170, 17), '#ffffff', Kit.m(0, low + .1, -68, -Math.PI / 2));
  land.floor('grass', green[1], 170, 24, 0, low + .05, -87);
  const hill = (x: number, z: number, w: number, h: number, c: string) => land.add('flat', new THREE.IcosahedronGeometry(1, 3), c, new THREE.Matrix4().makeScale(w, h, 5).setPosition(x, low, z));
  for (const [x, w, h, i] of [[-34, 22, 8, 0], [-8, 17, 5, 1], [14, 20, 8.5, 0], [40, 19, 6.5, 1], [-52, 18, 5, 1], [60, 20, 9, 0]]) hill(x, -90 - i * 2, w, h, green[i]);
  for (let i = 0; i < 60; i++) { const x = land.range(-48, 48); land.tree(x, -78 - land.range(0, 7), low, land.range(.45, .8)); }
  for (let i = 0; i < 22; i++) land.put(-42 + i * 4 + land.range(-1, 1), low, -78 - (i % 3) * 1.5, 0, () => farHouse(land, 0, 0, 0, 3.4, 1), .5);
  // A windmill and a few sails, so the eye has somewhere to travel.
  const mx = board.x(330);
  land.cone('plaster', '#e0d0bc', 1.15, 3.4, 8, mx, low + 7.2, -86, 0, .75);
  land.cone('roof', '#8c4a48', 1, 1.2, 8, mx, low + 10.6, -86);
  for (const [x, z] of [[-24, -66], [24, -70], [-9, -71]]) {
    land.box('plank', '#6a4438', 1.7, .4, .7, x, low + .1, z);
    land.box('flat', PALETTE.woodDark, .1, 2.6, .1, x, low + .4, z);
    land.cone('flat', '#fff0d8', .8, 2, 3, x + .45, low + .8, z, Math.PI / 2);
  }
  const valley = finishPlain(land, ['plank', 'plaster', 'flat', 'stone']);
  fade(valley, '#8f7aa6', .42);
  root.add(roofs, valley);

  const sails = new Kit(2);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; sails.add('flat', new THREE.BoxGeometry(.9, 4, .1), '#d8c4b4', new THREE.Matrix4().makeRotationZ(a).multiply(Kit.m(.2, 2.3, 0))); }
  const mill = finishPlain(sails);
  mill.position.set(mx, low + 10.4, -84);
  mill.scale.setScalar(.56);
  root.add(mill);

  const air = new Air();
  air.moon.x = 128; air.moon.y = 186; air.moon.r = 27; air.horizon = 400;
  air.veil(70, .06, .26);
  air.veil(116, .1, .3);
  root.add(air.group);
  const mood: Partial<Mood> = { ...options.mood, time: .56, lamps: 1.05 };
  air.light(mood);

  // ── the real blocks, following the physics ──
  const looks: Record<PounceMaterial, THREE.Mesh> = { wood: crate(), stone: ashlar(), glass: pane() };
  const stand: (THREE.Mesh | undefined)[] = [];
  return {
    group: root, view: board.view, mood,
    shadow: { center: new THREE.Vector3(0, 2, 0), size: Math.min(34, Math.max(14, 9 + window.innerWidth / window.innerHeight * 11)) },
    backdrop: '#2a2048',
    update: seconds => {
      const list = blocks();
      let moved = false;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        let mesh = stand[i];
        if (!mesh) { mesh = stand[i] = looks[b.material].clone(); mesh.scale.setScalar(board.w(b.size)); root.add(mesh); }
        const x = board.x(b.body.position.x);
        const y = board.y(b.body.position.y);
        if (Math.abs(mesh.position.x - x) + Math.abs(mesh.position.y - y) + Math.abs(mesh.rotation.z + b.body.angle) < .002) continue;
        moved = true;
        mesh.position.set(x, y, 0);
        mesh.rotation.z = -b.body.angle;
      }
      if (moved) world3d.refreshShadows();
      mill.rotation.z = -seconds * .35;
      air.update();
    },
    dispose: () => {
      air.dispose();
      (looks.glass.material as THREE.Material).dispose();
      for (const m of Object.values(looks)) m.geometry.dispose();
    },
  };
}

/** Each block is one unit wide, centred on its body, and made of one surface. */
function block(draw: (kit: Kit) => void): THREE.Mesh {
  const kit = new Kit(9);
  draw(kit);
  const group = kit.finish();
  (group.userData.glow as { texture: THREE.Texture }).texture.dispose();
  return group.children[0] as THREE.Mesh;
}
function crate(): THREE.Mesh {
  return block(kit => {
    kit.box('plank', '#d8a468', .94, .94, .94, 0, -.47, 0);
    for (const a of [-1, 1]) {
      kit.box('plank', '#8a5638', .16, 1, 1, a * .42, -.5, 0);
      kit.box('plank', '#8a5638', 1, .16, 1, 0, a * .42 - .08, 0);
    }
    kit.box('plank', '#a86c44', .15, 1.05, .98, 0, -.525, 0, 0, 0, .78);
  });
}
function ashlar(): THREE.Mesh {
  return block(kit => {
    kit.box('stone', '#8f8a9c', 1, 1, 1, 0, -.5, 0);
    kit.box('stone', '#d6d2de', .78, .78, 1.08, 0, -.39, 0);
    kit.box('stone', '#a8a4b4', .6, .6, 1.12, 0, -.3, 0);
  });
}
function pane(): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({
    transparent: true,
    vertexShader: 'varying vec2 u;varying float s;void main(){u=uv;s=.75+.25*normal.y+.1*normal.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;varying float s;void main(){vec2 e=min(u,1.-u);float rim=1.-smoothstep(.07,.1,min(e.x,e.y));
float d=u.x+u.y;float shine=step(.62,d)*step(d,.8)+step(.9,d)*step(d,.97);
vec3 c=mix(vec3(.16,.52,.66),vec3(.62,.92,1.),max(rim,shine*.85))*s;gl_FragColor=vec4(c,.55+.4*max(rim,shine*.7));}`,
  }));
  mesh.castShadow = true;
  return mesh;
}
