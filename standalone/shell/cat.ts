import * as THREE from 'three';
import { spriteMaterial } from '../../src/world3d/materials';

export type Breed = 'wildcat' | 'russian_blue' | 'tuxedo' | 'maine_coon' | 'siamese' | 'bengal';
export type Side = 'south' | 'north' | 'east' | 'west';
export type Pose = 'stand' | 'walk' | 'sit';
const SHEET = 68;
const files = import.meta.glob<string>(['../../public/assets/sprites/*/{south,north,east,west}.png', '../../public/assets/sprites/*/walk/*/*.png', '../../public/assets/sprites/*/interact/sit/*.png'], { eager: true, query: '?url', import: 'default' });
const url = (path: string) => files[`../../public/assets/sprites/${path}.png`];
/** How far down its picture each cat's lowest paw is: [stand, walk] for south, north, east, west; then sitting. */
const PAWS: Record<Breed, [number[], number[], number]> = {
  wildcat: [[48, 54, 47, 48], [50, 53, 45, 46], 47], russian_blue: [[48, 53, 47, 47], [49, 53, 45, 45], 46],
  tuxedo: [[50, 57, 48, 48], [50, 53, 45, 46], 49], maine_coon: [[49, 54, 48, 48], [50, 54, 45, 46], 47],
  siamese: [[47, 55, 48, 47], [49, 55, 45, 45], 46], bengal: [[48, 50, 48, 48], [47, 52, 46, 47], 47],
};
const SIDES: Side[] = ['south', 'north', 'east', 'west'];

export interface Cat {
  /** Place this where the paws stand. Turn and stretch it freely. */
  readonly mesh: THREE.Object3D;
  pose(pose: Pose, side: Side, delta: number, pace?: number): void;
  /** Point the cat at an angle, as when it flies; 0 is level. */
  tilt(angle: number): void;
}
/** A pixel cat standing in the 3D world. `height` is the height of its whole picture in world units / 1.5. */
export function cat(breed: Breed, { height = 1.8 }: { height?: number } = {}): Cat {
  const span = height * 1.5;
  const mesh = new THREE.Object3D();
  const pivot = new THREE.Object3D();
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(span, span), spriteMaterial(url(`${breed}/east`)));
  picture.userData.keep = true;
  mesh.add(pivot); pivot.add(picture);
  for (const s of SIDES) { spriteMaterial(url(`${breed}/${s}`)); for (let i = 0; i < 6; i++) spriteMaterial(url(`${breed}/walk/${s}/frame_00${i}`)); }
  let stride = 0;
  return {
    mesh,
    tilt: a => { pivot.rotation.z = a; },
    pose(pose, side, delta, pace = 13) {
      stride = pose === 'walk' ? stride + delta * pace : 0;
      const row = SIDES.indexOf(side);
      const paw = pose === 'sit' ? PAWS[breed][2] : PAWS[breed][pose === 'walk' ? 1 : 0][row];
      picture.material = spriteMaterial(url(pose === 'walk' ? `${breed}/walk/${side}/frame_00${Math.floor(stride) % 6}` : pose === 'sit' ? `${breed}/interact/sit/frame_003` : `${breed}/${side}`));
      // Turn around the middle of the body, stand on the paws.
      pivot.position.y = (paw - 34) / SHEET * span;
      picture.position.y = 0;
    },
  };
}
