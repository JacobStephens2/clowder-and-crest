import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { spriteMaterial } from '../materials';
import { Kit, PALETTE, type Tint } from '../kit';

/** Parts shared by the brawl, hunt, patrol and ritual stages. */

/** A handful of parts welded into their own group, so they can be moved after the stage is built. */
export function movable(draw: (kit: Kit) => void, seed = 5): THREE.Group {
  const kit = new Kit(seed);
  draw(kit);
  const group = kit.finish();
  (group.userData.glow as { texture: THREE.Texture }).texture.dispose();
  delete group.userData.glow;
  return group;
}

/**
 * Onlookers. They lean back to face the camera, because an upright picture
 * would be squashed to half its height from this high up. One mesh per picture.
 */
export function crowd(group: THREE.Group, pitch: number, places: { sprite: string; x: number; z: number; y?: number; size?: number }[]): void {
  const byPicture = new Map<string, THREE.BufferGeometry[]>();
  for (const p of places) {
    const s = p.size ?? 2.6;
    // The pictures have empty rows under the paws.
    const g = new THREE.PlaneGeometry(s, s).translate(0, s * .19, 0).applyMatrix4(Kit.m(p.x, (p.y ?? 0) + .1, p.z, -pitch * .8));
    byPicture.set(p.sprite, [...(byPicture.get(p.sprite) ?? []), g]);
  }
  for (const [sprite, list] of byPicture) {
    const mesh = new THREE.Mesh(mergeGeometries(list), spriteMaterial(`assets/sprites/${sprite}.png`));
    for (const g of list) g.dispose();
    group.add(mesh);
  }
}

let softDot: THREE.CanvasTexture | null = null;
/** Round blur, made once and kept: halos and contact shadows both use it. */
function blur(): THREE.CanvasTexture {
  if (softDot) return softDot;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(.35, 'rgba(255,255,255,.45)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  softDot = new THREE.CanvasTexture(canvas);
  return softDot;
}

/** Many copies of one small shape that move and change colour cheaply: one draw call. */
export class Swarm {
  readonly mesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly spin: THREE.Quaternion;
  private readonly at = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  constructor(group: THREE.Group, geometry: THREE.BufferGeometry, private readonly material: THREE.Material, count: number, tilt = 0) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
    for (let i = 0; i < count; i++) { this.place(i, 0, -50, 0, 0); this.mesh.setColorAt(i, new THREE.Color('#fff')); }
    group.add(this.mesh);
  }
  place(i: number, x: number, y: number, z: number, sx: number, sy = sx, sz = sx): void {
    this.matrix.compose(this.at.set(x, y, z), this.spin, this.scale.set(sx, sy, sz));
    this.mesh.setMatrixAt(i, this.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  tint(i: number, color: THREE.Color): void {
    this.mesh.setColorAt(i, color);
    this.mesh.instanceColor!.needsUpdate = true;
  }
  dispose(): void { this.mesh.dispose(); this.material.dispose(); }
}

/** Bloom around a flame: a soft additive disc facing the camera. */
export function halos(group: THREE.Group, count: number, pitch: number): Swarm {
  const swarm = new Swarm(group, new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: blur(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }), count, -pitch);
  swarm.mesh.renderOrder = 5;
  return swarm;
}
/** Soft dark spots that pin the flat fighters to the floor. */
export function footShadows(group: THREE.Group, count: number): Swarm {
  const swarm = new Swarm(group, new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: '#0a0512', map: blur(), transparent: true, opacity: .8, depthWrite: false }), count, -Math.PI / 2);
  swarm.mesh.renderOrder = 1;
  return swarm;
}
/** Plain glowing shapes whose colour changes while the game runs. */
export function embers(group: THREE.Group, geometry: THREE.BufferGeometry, count: number): Swarm {
  return new Swarm(group, geometry, new THREE.MeshBasicMaterial(), count);
}

/** Lantern on a chain, with its pool of light. */
export function hangingLantern(kit: Kit, x: number, y: number, z: number, power = 1.2, radius = 7, color: Tint = '#ffae5c'): void {
  kit.box('flat', PALETTE.iron, .06, 3, .06, x, y + .6, z);
  kit.cone('flat', PALETTE.iron, .34, .24, 4, x, y + .44, z, Math.PI / 4);
  kit.box('window', new THREE.Color(0, .9, 0), .36, .42, .36, x, y, z);
  kit.light(x, y, z, power, radius, color);
}

/** Great cask lying on its side in a cradle, lid towards the viewer. */
export function tun(kit: Kit, x: number, z: number, y = 0, r = 1.2, length = 2.4): void {
  const c = kit.shade(PALETTE.wood);
  const lie = (surface: 'plank' | 'flat', tint: Tint, a: number, b: number, h: number, dz: number) =>
    kit.add(surface, new THREE.CylinderGeometry(b, a, h, 14), tint, Kit.m(x, y + r + .15, z + dz, Math.PI / 2));
  lie('plank', c, r * .88, r, length / 2, length / 4);
  lie('plank', c, r, r * .88, length / 2, -length / 4);
  for (const q of [-.42, -.16, .16, .42]) lie('flat', PALETTE.iron, r * 1.02 - Math.abs(q) * r * .22, r * 1.02 - Math.abs(q) * r * .22, .12, q * length);
  lie('plank', PALETTE.woodLight, r * .76, r * .76, .06, length / 2);
  kit.box('flat', PALETTE.gold, .16, .16, .3, x, y + r * .5, z + length / 2 + .1);
  for (const q of [-1, 1]) kit.box('flat', PALETTE.woodDark, r * .5, r * .5, length * .8, x + q * r * .8, y, z);
}

/**
 * Pointed window of coloured glass in a stone frame, facing +Z. The panes
 * mirror left to right around a jewelled middle, on a border of deep blue.
 */
export function stainedGlass(kit: Kit, x: number, y: number, z: number, w: number, h: number, glow = 1): void {
  const cols = w > 4 ? 7 : 5;
  const rows = Math.max(6, Math.round(h / w * cols * .56));
  const mid = (cols - 1) / 2;
  const arch = (t: number) => t < .66 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - .66) / .36) ** 2));
  const jewels = ['#e8a838', '#c83040', '#e8a838', '#3f9a68'];
  const turn = Math.floor(kit.rand() * 4);
  kit.box('stone', PALETTE.stoneLight, w + .8, .35, .5, x, y - .35, z);
  for (let r = 0; r < rows; r++) {
    const wide = w * arch((r + .5) / rows);
    const ch = h / rows;
    for (const q of [-1, 1]) kit.box('stone', PALETTE.stoneLight, .28, ch * 1.02, .45, x + q * (wide / 2 + .14), y + r * ch, z);
    kit.box('flat', '#1a1420', wide, ch, .08, x, y + r * ch, z);
    for (let c = 0; c < cols; c++) {
      const from = Math.abs(c - mid);
      const ring = from + Math.abs((r % 6) - 2.5) - .5;
      const base = ring < 1 ? jewels[(Math.floor(r / 6) + turn) % 4] : ring < 2 ? '#a02c4c' : ring < 3 ? '#4a78c8' : from === mid ? '#2c3f8c' : '#3a58a8';
      const tint = new THREE.Color(base).multiplyScalar(kit.range(.38, .62) * glow);
      kit.add('glow', new THREE.PlaneGeometry(wide / cols * .88, ch * .88), tint, Kit.m(x - wide / 2 + (c + .5) * wide / cols, y + (r + .5) * ch, z + .1));
    }
  }
}
