import * as THREE from 'three';
import { Board, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';
import { shared } from '../materials';
import type { Mood } from '../mood';
import { rowboat, sailboat } from '../props/boats';
import { SinglePiece } from '../props/carts';

/** Where the rod ends, in game pixels, so the scene can hang its line there. */
export const ROD_TIP = { x: 206, y: 122 };

/** The parts of the scene the water reacts to. */
export interface Angling { phase: 'approach' | 'bite' | 'catch' | 'done'; zoneY: number; finished: boolean }

/** Ripple rings round the float: soft while waiting, gold and quick on a bite. */
function rippleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: shared.time, uBite: { value: 0 }, uShow: { value: 1 } },
    vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float t,uBite,uShow;varying vec2 q;void main(){float r=length(q);if(r>1.)discard;
float k=fract(r*2.6-t*mix(.45,2.2,uBite));float line=smoothstep(mix(.86,.68,uBite),.95,k);
float a=line*(1.-r)*mix(.5,1.,uBite)*uShow;vec3 c=mix(vec3(.55,.62,.95),vec3(1.,.72,.22),uBite);gl_FragColor=vec4(c,a);}`,
  });
}

/** Flat fish outline swimming towards +X. The tail is separate so it can wag. */
function fishShadow(): { body: THREE.Mesh; tail: THREE.Mesh; material: THREE.MeshBasicMaterial } {
  const material = new THREE.MeshBasicMaterial({ color: '#070a22', transparent: true, opacity: .9, depthWrite: false });
  const s = new THREE.Shape();
  s.moveTo(1.15, 0);
  s.bezierCurveTo(.7, .5, -.3, .5, -1, .08);
  s.lineTo(-1, -.08);
  s.bezierCurveTo(-.3, -.5, .7, -.5, 1.15, 0);
  const f = new THREE.Shape();
  f.moveTo(.1, 0); f.lineTo(-.62, .46); f.lineTo(-.4, 0); f.lineTo(-.62, -.46); f.lineTo(.1, 0);
  const body = new THREE.Mesh(new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2), material);
  const tail = new THREE.Mesh(new THREE.ShapeGeometry(f).rotateX(-Math.PI / 2), material);
  tail.position.x = -1;
  body.add(tail);
  return { body, tail, material };
}

/**
 * The harbour at dusk: the town on its quay, a pier under the cat's paws and
 * open water below it, where the float, the fish and the reel meters are.
 */
export function fishingStage(options: {
  /** Where the float rests, in game pixels. */
  float: { x: number; y: number };
  /** The fish bar on the right: the shadow swims level with the fish zone. */
  bar: { x: number; y: number; height: number; zone: number };
  state: () => Angling;
  mood?: Partial<Mood>;
}): Stage {
  const { float, bar, state } = options;
  const board = new Board(26, 195, 300, .72);
  const kit = new Kit(1911, options.mood?.season);
  const rise = 26 * Math.cos(board.view.pitch);
  const X = (x: number) => board.x(x);
  /** Depth at which something standing at height `h` shows at game row `y`. */
  const Z = (y: number, h = 0) => board.z(y + h * rise);

  kit.floor('water', '#ffffff', 96, 96, 0, 0, 6);

  // ── quay and waterfront ──
  const QUAY = 1.1;
  const edge = Z(126, QUAY);
  kit.box('stone', '#9a8ea0', 96, QUAY + 2, 24, 0, -2, edge - 12);
  kit.floor('cobble', '#a094a8', 96, 24, 0, QUAY + .01, edge - 12);
  for (let x = -33; x < 33; x += 1.5) kit.box('stone', kit.shade('#c4b6be', .03), 1.42, .2, .6, x, QUAY, edge - .25);
  const row = edge - 4.4;
  for (let x = -33; x < 33; x += 4.8 + kit.range(-.2, .6)) {
    if (kit.rand() < .1) { kit.tree(x, row, QUAY, 1.2); continue; }
    kit.house(x, row + kit.range(-.2, .2), { y: QUAY, floors: kit.pick([2, 3, 3]), turn: kit.rand() < .3 ? Math.PI / 2 : 0, awning: kit.rand() < .5 ? kit.pick(PALETTE.cloth) : null });
  }
  for (let x = -31.5; x < 32; x += 6.3) {
    if (Math.abs(x - X(120)) < 3) continue;
    kit.lampPost(x, edge - .9, QUAY);
    // A second, lower light where the lamp meets the water, for the reflection.
    kit.light(x, .4, edge + 1.4, .26, 3.6);
    const roll = kit.rand();
    if (roll < .4) { kit.barrel(x + 1.6, edge - 1.2, QUAY, .9); kit.barrel(x + 2.5, edge - 1, QUAY, .8); }
    else if (roll < .7) { kit.crate(x + 1.8, edge - 1.2, QUAY); kit.crate(x + 2.7, edge - 1.3, QUAY, .7); }
    else kit.basket(x + 2, edge - 1.1, QUAY, '#a8c0d8');
  }

  // ── the pier the cat fishes from ──
  const DECK = 1;
  const pier = (x0: number, x1: number, y1: number, lamp: boolean) => {
    const front = Z(y1, DECK);
    const back = edge - .2;
    const w = board.w(x1 - x0);
    const cx = X((x0 + x1) / 2);
    const n = Math.max(4, Math.round((front - back) / .42));
    const step = (front - back) / n;
    for (let i = 0; i < n; i++) kit.box('plank', kit.shade('#b98658', .05), w + kit.range(-.08, .08), .16, step - .05, cx, DECK - .16, back + step * (i + .5));
    kit.box('plank', '#7a5440', w, .3, .16, cx, DECK - .45, front - .15);
    for (const s of [-1, 1]) for (let z = back + 1.2; z <= front; z += Math.max(1.4, (front - back - 1.3))) {
      const px = cx + s * (w / 2 - .12);
      kit.cone('plank', '#6a4638', .2, 3.1, 7, px, -1.7, z, 0, .2);
      kit.cone('flat', '#d8b890', .21, .07, 7, px, 1.4, z, 0, .18);
      kit.cone('flat', '#c8a878', .25, .16, 7, px, 1.05, z, 0, .25);
    }
    if (!lamp) return;
    const lx = cx + w / 2 - .12;
    kit.box('flat', PALETTE.iron, .14, 1.5, .14, lx, 1.4, back + 1.2);
    kit.box('window', new THREE.Color(.1, .9, 0), .46, .54, .46, lx, 2.85, back + 1.2);
    kit.cone('flat', PALETTE.iron, .44, .3, 4, lx, 3.39, back + 1.2, Math.PI / 4);
    kit.light(lx, 1.2, front - 1, .7, 5, '#ffb45c');
  };
  pier(54, 192, 176, true);
  // Along the pier: a creel, a bucket of bait and a coiled rope.
  kit.basket(X(78), Z(158, DECK), DECK, '#a8c0d8');
  kit.cone('plank', '#8aa0b0', .24, .4, 9, X(100), DECK, Z(150, DECK), 0, .32);
  kit.add('flat', new THREE.TorusGeometry(.32, .07, 5, 12), '#d8c08a', Kit.m(X(98), DECK + .08, Z(170, DECK), Math.PI / 2));
  const lantern = kit.flame(X(192), 2.4, edge + 1.6, 1.2, 5.5, '#ffb45c');

  // More piers and a hut on stilts for wide windows.
  pier(-330, -250, 262, true);
  pier(640, 720, 240, true);
  kit.put(X(-520), 0, Z(330), .1, () => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) kit.cone('plank', '#6a4638', .18, 3, 6, a * 1.9, -1.2, b * 1.5, 0, .18);
    kit.box('plank', '#b98658', 5, .2, 4.2, 0, 1.6, 0);
    kit.box('plank', '#8a5c44', 3.4, 1.9, 2.8, 0, 1.8, -.3);
    kit.gable(3.5, 2.9, 1.5, 3.7, '#8c4a48', '#8a5c44');
    kit.window(.8, .8, .7, 2.3, 1.13, 0, .2); kit.door(-.7, 1.1, 1.8, .9, 1.4);
    kit.light(.7, 1.4, 2.4, .9, 5);
  });
  // The lighthouse keeps the right-hand side company.
  kit.put(X(900), 0, Z(470), 0, () => {
    for (let i = 0; i < 16; i++) kit.rock(Math.cos(i * 2.4) * (1 + i * .13), Math.sin(i * 2.4) * (1 + i * .1), -.2, 2.2);
    kit.cone('plaster', '#e8dcd0', 1.25, 2.4, 12, 0, .6, 0, 0, 1.12);
    kit.cone('plaster', '#c0453a', 1.12, 1.6, 12, 0, 3, 0, 0, 1);
    kit.cone('plaster', '#e8dcd0', 1, 1.6, 12, 0, 4.6, 0, 0, .9);
    kit.cone('flat', PALETTE.iron, 1.2, .2, 12, 0, 6.2, 0, 0, 1.2);
    kit.cone('window', new THREE.Color(.05, 1, 0), .6, .9, 10, 0, 6.4, 0, 0, .6);
    kit.cone('roof', '#8c4a48', 1, 1, 10, 0, 7.3, 0);
    kit.light(0, .8, 2.6, .9, 9, '#ffb45c');
  });

  // Rocks, reeds and the near bank, all below or beside the game.
  const reeds = (x: number, y: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = X(x) + kit.range(-1, 1);
      const b = Z(y) + kit.range(-.5, .5);
      const h = kit.range(.8, 1.5);
      kit.box('flat', kit.shade(kit.season === 'winter' ? '#8a8468' : '#7a9058', .06), .07, h, .07, a, -.1, b, kit.range(-.15, .15), 0, kit.range(-.15, .15));
      if (i % 3 === 0) kit.box('flat', '#7a4a34', .13, .34, .13, a, h - .15, b);
    }
  };
  for (const [x, y, n] of [[14, 742, 14], [120, 772, 9], [372, 752, 14], [262, 776, 8], [-120, 690, 16], [520, 700, 16], [-300, 640, 10], [760, 650, 12]] as const) reeds(x, y, n);
  for (const [x, y, s] of [[34, 762, 1.4], [350, 770, 1.5], [-60, 740, 1.6], [470, 742, 1.5], [-200, 560, 1.3], [610, 590, 1.4]] as const) { kit.rock(X(x), Z(y), 0, s); kit.rock(X(x) + s * .7, Z(y) + .2, 0, s * .6); }
  const grass = kit.season === 'winter' ? '#7c8a70' : kit.season === 'autumn' ? '#8f8a4a' : '#5f8f4a';
  kit.box('grass', grass, 96, 2.4, 14, 0, -1.8, Z(806, .6) + 7);
  for (const s of [-1, 1]) {
    // Overlapping rounds make a natural shoreline out of cheap shapes.
    for (let i = 0; i < 7; i++) kit.cone('grass', kit.shade(grass, .03), kit.range(4, 5), 2.4, 13, X(195) + s * (15.5 + i * 3.6), -1.75 + (i % 3) * .06, Z(790, .6) + kit.range(-.4, 1), 0, kit.range(3.6, 4.4));
    for (const [x, y, q] of [[11.6, 806, 2.6], [9.4, 822, 2.2], [7.6, 834, 1.8]] as const) kit.cone('grass', kit.shade(grass, .03), q + .5, 2.3, 12, X(195) + s * x, -1.75, Z(y, .6) + q * .6, 0, q);
    for (let i = 0; i < 9; i++) kit.rock(X(195) + s * (11.5 + i * 2.7), Z(742) + kit.range(-.5, .6), 0, kit.range(.8, 1.4));
    for (let i = 0; i < 7; i++) kit.tree(X(195) + s * (13.5 + i * 2.9), Z(772 + (i % 2) * 24, .7), .6, kit.range(.9, 1.3));
    kit.light(X(195) + s * 17, 1.4, Z(800, .6), .9, 9);
    kit.lampPost(X(195) + s * 11.6, Z(790, .6), .6);
  }
  // Low dusk light on the open water keeps the middle bright and calm.
  for (const [x, y, p] of [[225, 300, .2], [195, 430, .24], [195, 580, .2]]) kit.light(X(x), 0, Z(y), p, 8, '#c8a0e8');

  const group = kit.finish();

  // ── boats that ride the swell ──
  const boats: { mesh: THREE.Group; phase: number; y: number }[] = [];
  const launch = (x: number, y: number, turn: number, draw: (k: Kit) => void) => {
    const piece = new SinglePiece(300 + boats.length * 17);
    draw(piece);
    const mesh = piece.finish();
    (mesh.userData.glow as { texture: THREE.Texture }).texture.dispose();
    mesh.position.set(X(x), 0, Z(y));
    mesh.rotation.y = turn;
    group.add(mesh);
    boats.push({ mesh, phase: boats.length * 1.7, y: 0 });
  };
  launch(24, 214, .5, k => rowboat(k, '#b8433a', 'nets'));
  launch(312, 196, .12, k => sailboat(k, '#3f6d9c', '#c0453a'));
  launch(196, 742, -.25, k => rowboat(k, '#4f8a78', 'oars'));
  launch(-150, 330, -.5, k => sailboat(k, '#7a4a3a', '#d99a30'));
  launch(560, 380, .4, k => rowboat(k, '#d99a30', 'fish'));
  launch(-330, 500, .3, k => rowboat(k, '#5a6fae', 'oars'));
  launch(690, 540, -.35, k => sailboat(k, '#5a4a78', '#3f6d9c'));

  // ── ripples and the fish under the float ──
  const ripples = rippleMaterial();
  const rings = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4).rotateX(-Math.PI / 2), ripples);
  rings.position.set(X(float.x), .03, Z(float.y));
  group.add(rings);
  const fish = fishShadow();
  fish.body.position.set(X(float.x), .02, Z(float.y));
  group.add(fish.body);

  let lastX = 0;
  let lastZ = 0;
  let heading = 0;
  return {
    group, view: board.view, flames: kit.flames,
    mood: { ...options.mood, time: .66, lamps: 1.25, rain: (options.mood?.rain ?? 0) * .5, fog: (options.mood?.fog ?? 0) * .3 },
    shadow: { center: new THREE.Vector3(0, 0, -4), size: 20 },
    focus: { x: -20, y: 90, w: 430, h: 640, dim: .18 },
    dispose: () => { ripples.dispose(); fish.material.dispose(); },
    update: (seconds, delta) => {
      for (const b of boats) {
        b.mesh.position.y = -.05 + Math.sin(seconds * 1.1 + b.phase) * .07;
        b.mesh.rotation.x = Math.sin(seconds * .9 + b.phase) * .05;
        b.mesh.rotation.z = Math.sin(seconds * .7 + b.phase * 2) * .03;
      }
      lantern.power = 1.2 + Math.sin(seconds * 7) * .08;

      const now = state();
      const bite = now.phase === 'bite';
      // While waiting the fish only circles. It must not give the bite away
      // early, so its path depends on the clock and never on the hidden timer.
      let x = X(float.x) + Math.cos(seconds * .8) * 3;
      let z = Z(float.y) + 1.6 + Math.sin(seconds * .8) * 1.7;
      if (bite) { x = X(float.x) - .9 + Math.sin(seconds * 24) * .1; z = Z(float.y) + .1; }
      else if (now.phase === 'catch') {
        x = X(bar.x - 62) + Math.sin(seconds * 2.3) * .7;
        z = Z(bar.y + bar.height - now.zoneY - bar.zone / 2);
      }
      const ease = Math.min(1, delta * (bite ? 14 : 6));
      const at = fish.body.position;
      at.x += (x - at.x) * ease;
      at.z += (z - at.z) * ease;
      const dx = at.x - lastX;
      const dz = at.z - lastZ;
      if (bite) heading = 0;
      else if (Math.hypot(dx, dz) > .004) {
        const want = Math.atan2(-dz, dx);
        heading += Math.atan2(Math.sin(want - heading), Math.cos(want - heading)) * Math.min(1, delta * 6);
      }
      lastX = at.x;
      lastZ = at.z;
      fish.body.rotation.y = heading;
      fish.tail.rotation.y = Math.sin(seconds * (now.phase === 'approach' ? 5 : 16)) * .45;
      fish.body.visible = now.phase !== 'done';
      ripples.uniforms.uBite.value = bite ? 1 : 0;
      ripples.uniforms.uShow.value = now.phase === 'approach' || bite ? 1 : 0;
    },
  };
}
