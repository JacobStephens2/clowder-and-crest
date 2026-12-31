import * as THREE from 'three';
import { world3d, type FreeView, type Stage } from '../engine';
import { Kit, PALETTE } from '../kit';

/** Where the cat stands on the title screen, in game pixels. */
const LEDGE = { x: 195, y: 421 };
/** Height of the water: just under the quay, so it shows along the foot of the window. */
const RIVER = -1.2;

/**
 * The town across the river at dusk, in the rain that starts the story. The
 * crest and the name sit in the dark sky; the lights gather underneath. The
 * cat and its lanterns stand on a sign beam that hangs with the camera, so it
 * stays under their feet while the town drifts by behind.
 */
export function titleStage(): Stage {
  const kit = new Kit(17, 'autumn');
  // River in front, quay wall, then streets climbing to the cathedral.
  kit.add('water', new THREE.PlaneGeometry(190, 34, 1, 1), '#ffffff', Kit.m(0, RIVER, 21, -Math.PI / 2));
  kit.floor('cobble', '#8d8094', 150, 11, 0, 0, -1);
  kit.box('stone', '#8a7f90', 150, 3, 1, 0, -2.4, 4.4);
  for (let x = -72; x <= 72; x += 7.2) {
    kit.lampPost(x + kit.range(-.6, .6), 3.6);
    if (kit.rand() < .5) kit.barrel(x + 2, 3, 0, .9);
    if (kit.rand() < .5) kit.crate(x + 3.1, 3.1);
    // Lights on the quay lie long on the water.
    kit.light(x, .4, 8, .8, 6);
  }
  for (const [x, turn] of [[-15, .1], [-3.4, 0], [9.5, -.1], [24, .1], [-30, 0]]) kit.stall(x, 1.6, turn, kit.pick(PALETTE.cloth));
  for (let r = 0; r < 5; r++) {
    const z = -4.6 - r * 6.2;
    const y = r * r * .28 + r * .7;
    if (r) kit.box('flat', '#5c5264', 160, 3, 6.4, 0, y - 3, z);
    for (let x = -45 - r * 3.6; x < 46 + r * 3.6; x += kit.range(4.5, 5.2)) {
      if (r > 1 && r < 4 && Math.abs(x - 21) < 8.5) continue;
      if (kit.rand() < .08) { kit.tree(x, z, y, 1.2); continue; }
      kit.house(x, z + kit.range(-.4, .4), { y, floors: kit.pick(r ? [2, 3, 3] : [2, 3, 3, 4]), turn: kit.rand() < .4 ? Math.PI / 2 : 0, awning: r ? null : kit.pick(PALETTE.cloth) });
    }
  }
  cathedral(kit, 21, -20, 3);
  for (const [x, z, h] of [[-26, -26, 9], [41, -26, 9], [-52, -20, 8], [55, -16, 9]]) kit.tower(x, z, 4, 2, h);
  for (let i = 0; i < 46; i++) kit.tree(kit.range(-90, 90), -42 - kit.rand() * 14, 6 + kit.rand() * 3, 1.5);
  kit.box('flat', '#5a5a58', 220, 10, 24, 0, -2, -50);
  for (const x of [-19, 14, 38]) boat(kit, x, 9.5 + (x % 3));

  const group = kit.finish();
  const beam = signBeam();
  group.add(beam);

  const view: FreeView = { kind: 'free', fov: 36, position: new THREE.Vector3(0, 9, 47), target: new THREE.Vector3(0, 12, 0) };
  const spot = new THREE.Vector2();
  const update = (t: number) => {
    const drift = Math.sin(t * .045) * 7;
    view.position.set(drift + 2, 9 + Math.sin(t * .06) * .5, 47);
    view.target.set(drift * .55 + 1, 9.6, 0);
    // Hold the beam at the same place in the window, twelve units off.
    const at = world3d.toWindow(LEDGE.x, LEDGE.y);
    const next = world3d.toWindow(LEDGE.x + 100, LEDGE.y);
    const far = 14;
    const half = Math.tan(THREE.MathUtils.degToRad(view.fov) / 2) * far;
    const perPixel = half * 2 / window.innerHeight;
    spot.set((at.x - window.innerWidth / 2) * perPixel, (window.innerHeight / 2 - at.y) * perPixel);
    lookFrom(beam, view);
    beam.position.copy(view.position).addScaledVector(forward, far).addScaledVector(right, spot.x).addScaledVector(up, spot.y);
    beam.scale.setScalar((next.x - at.x) * perPixel / 100);
  };
  update(0);
  return { group, view, mood: { time: .74, season: 'autumn', rain: .75, lamps: 1.1 }, update, shadow: { center: new THREE.Vector3(0, 0, -8), size: 42 } };
}

const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3();
const basis = new THREE.Matrix4();
function lookFrom(object: THREE.Object3D, view: FreeView): void {
  forward.subVectors(view.target, view.position).normalize();
  right.set(-forward.z, 0, forward.x).normalize();
  up.crossVectors(right, forward);
  object.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, forward.clone().negate()));
}

/** The guild's sign beam, measured in game pixels from the cat's feet. */
function signBeam(): THREE.Group {
  const kit = new Kit(3);
  kit.box('glow', '#5e3a30', 292, 11, 16, 0, -11, 0);
  kit.box('glow', '#96603f', 292, 3, 17, 0, -2, 0);
  for (const s of [-1, 1]) {
    kit.box('glow', '#2c2434', 12, 16, 19, s * 138, -14, 0);
    kit.box('glow', '#d9a24c', 6, 6, 20, s * 138, -9, 0);
    kit.box('glow', '#38283a', 3, 190, 3, s * 104, -200, -4);
  }
  const g = kit.finish();
  // Its own lamp map would replace the town's: throw it away.
  (g.userData.glow as { texture: THREE.Texture }).texture.dispose();
  g.userData = {};
  g.traverse(o => { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; });
  return g;
}

function cathedral(kit: Kit, x: number, z: number, y: number): void {
  kit.put(x, y, z, 0, () => {
    const wall = '#a294a8';
    const roof = '#5a5684';
    kit.box('stone', wall, 13, 7.5, 6, 1, -2, 0);
    kit.put(1, 0, 0, 0, () => kit.gable(13, 6, 4.4, 5.5, roof, wall));
    kit.box('stone', wall, 5, 8.5, 9, 4, -2, .8);
    kit.put(4, 0, .8, Math.PI / 2, () => kit.gable(9, 5, 4, 6.5, roof, wall));
    kit.window(1.7, 4, 4, 1.4, 5.34, 0, .2); kit.window(.8, 2.2, 2.4, 1.2, 5.34, 0, .3); kit.window(.8, 2.2, 5.6, 1.2, 5.34, 0, .3);
    for (let i = 0; i < 4; i++) { kit.window(.7, 2.4, -2.4 + i * 1.2, 1.4, 3.06, 0, .3); kit.box('stone', '#8f8296', .3, 5.4, .8, -1.8 + i * 1.2, -1, 3.2); }
    // The bell tower that the whole town tells the time by.
    kit.box('stone', wall, 4, 16, 4, -5.4, -2, 1);
    kit.box('stone', '#b5a8b8', 4.5, .5, 4.5, -5.4, 13.6, 1);
    for (const s of [-1, 1]) kit.window(.7, 2.4, -5.4 + s * .8, 10, 3.04, 0, .2);
    kit.add('window', new THREE.CircleGeometry(.95, 14), new THREE.Color(.1, .9, 0), Kit.m(-5.4, 8.75, 3.06), true);
    kit.box('glow', '#5a3020', .1, .62, .02, -5.4, 8.75, 3.08); kit.box('glow', '#5a3020', .42, .1, .02, -5.2, 8.7, 3.08);
    kit.cone('roof', roof, 3.3, 8, 4, -5.4, 14, 1, Math.PI / 4);
    for (const a of [-1, 1]) for (const b of [-1, 1]) kit.cone('roof', roof, .7, 2.6, 4, -5.4 + a * 1.9, 14, 1 + b * 1.9, Math.PI / 4);
    kit.box('flat', '#e8c060', .14, 1.6, .14, -5.4, 21.8, 1); kit.box('flat', '#e8c060', .8, .14, .14, -5.4, 22.6, 1);
    kit.light(-5.4, 9, 4, 1, 7); kit.light(4, 3, 7, 1.2, 8);
  });
}
function boat(kit: Kit, x: number, z: number): void {
  kit.put(x, RIVER, z, kit.range(-.2, .2), () => {
    kit.box('plank', '#7a4c3c', 4.6, .6, 1.5); kit.box('plank', '#94604a', 5.2, .16, 1.7, 0, .56, 0);
    kit.box('flat', PALETTE.timber, .16, 4.6, .16, 0, .4, 0); kit.box('flat', '#a8505a', 2.2, .3, .3, 0, 4, 0, 0, 0, .1);
    kit.box('window', new THREE.Color(.2, .9, 0), .3, .36, .3, 2.1, .9, 0); kit.light(2.1, 1.2, .4, .9, 5);
  });
}
