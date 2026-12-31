import * as THREE from 'three';
import { spriteMaterial } from '../materials';
import { floorAt, land } from './terrain';

export type Facing = 'south' | 'north' | 'east' | 'west';
const SHEET = 68;
/** World size of a whole sprite sheet cell: a cat is then about 1.8 long. */
const SPAN = 2.75;

/**
 * How far down its picture each cat's lowest paw is. Walking and standing
 * pictures are framed differently, and without this a cat would hop off the
 * ground each time it set out. [stand, walk] for south, north, east, west; then sitting.
 */
const PAWS: Record<string, [number[], number[], number]> = {
  wildcat: [[48, 54, 47, 48], [50, 53, 45, 46], 47], russian_blue: [[48, 53, 47, 47], [49, 53, 45, 45], 46],
  tuxedo: [[50, 57, 48, 48], [50, 53, 45, 46], 49], maine_coon: [[49, 54, 48, 48], [50, 54, 45, 46], 47],
  siamese: [[47, 55, 48, 47], [49, 55, 45, 45], 46], bengal: [[48, 50, 48, 48], [47, 52, 46, 47], 47],
};
const ORDER: Facing[] = ['south', 'north', 'east', 'west'];
const art = (path: string) => `assets/sprites/${path}.png`;

let cell: THREE.PlaneGeometry | null = null;

/** A cat, a rat or a visitor: an upright picture that is lit like the town. */
export class Actor {
  readonly mesh: THREE.Mesh;
  x = 0;
  z = 0;
  facing: Facing = 'south';
  walking = false;
  sitting = false;
  private stride = 0;
  private lift = 0;

  constructor(readonly art: { breed: string } | { picture: string; size: number }) {
    cell ??= new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
    this.mesh = new THREE.Mesh(cell, spriteMaterial('breed' in art ? this.frame() : art.picture));
    this.mesh.userData.keep = true;
    this.mesh.scale.setScalar('breed' in art ? SPAN : art.size);
    this.mesh.renderOrder = 1;
    if ('breed' in art) for (const f of ORDER) {
      // Fetch the walk now, so the first step doesn't blink.
      spriteMaterial(`assets/sprites/${art.breed}/${f}.png`);
      for (let i = 0; i < 6; i++) spriteMaterial(`assets/sprites/${art.breed}/walk/${f}/frame_00${i}.png`);
    }
  }

  private frame(): string {
    const { breed } = this.art as { breed: string };
    const paws = PAWS[breed] ?? PAWS.wildcat;
    const row = ORDER.indexOf(this.facing);
    this.lift = (SHEET - (this.sitting && !this.walking ? paws[2] : paws[this.walking ? 1 : 0][row])) / SHEET;
    if (this.walking) return art(`${breed}/walk/${this.facing}/frame_00${Math.floor(this.stride) % 6}`);
    return art(this.sitting ? `${breed}/interact/sit/frame_003` : `${breed}/${this.facing}`);
  }

  /** `turn` faces the camera; `pace` is how many walk pictures a second. */
  pose(turn: number, delta: number, pace = 13): void {
    if ('breed' in this.art) {
      this.stride = this.walking ? this.stride + delta * pace : 0;
      this.mesh.material = spriteMaterial(this.frame());
    }
    this.mesh.position.set(this.x, floorAt(this.x, this.z) - this.lift * this.mesh.scale.y + .03, this.z);
    this.mesh.rotation.y = turn;
  }

  /** Which picture suits a step that goes `right` and `up` on the screen. */
  look(right: number, up: number): void {
    if (Math.abs(right) < .001 && Math.abs(up) < .001) return;
    // The side view is far easier to read, so it wins unless the step is steep.
    this.facing = Math.abs(up) > Math.abs(right) * 2.6 ? (up > 0 ? 'north' : 'south') : right > 0 ? 'east' : 'west';
  }
}

/** Soft round shadows under everyone, in one draw. */
export class Shadows {
  readonly mesh: THREE.InstancedMesh;
  private readonly at = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly normal = new THREE.Vector3();
  constructor(readonly max: number) {
    const g = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2);
    const colors = new Float32Array(g.attributes.position.count * 4);
    for (let i = 0; i < g.attributes.position.count; i++) colors.set([.04, .02, .08, i === 0 ? .72 : 0], i * 4);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), max);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'shadows';
  }
  put(list: { x: number; z: number; w: number; d: number }[]): void {
    this.mesh.count = Math.min(this.max, list.length);
    for (let i = 0; i < this.mesh.count; i++) {
      const s = list[i];
      const slope = s.z > 15 ? 0 : 1;
      this.normal.set((land(s.x - .4, s.z) - land(s.x + .4, s.z)) * slope, .8, (land(s.x, s.z - .4) - land(s.x, s.z + .4)) * slope).normalize();
      this.turn.setFromUnitVectors(this.up, this.normal);
      this.mesh.setMatrixAt(i, this.at.compose(new THREE.Vector3(s.x, floorAt(s.x, s.z) + .05, s.z), this.turn, new THREE.Vector3(s.w, 1, s.d)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
