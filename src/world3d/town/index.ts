import * as THREE from 'three';
import { world3d, type FreeView, type Stage } from '../engine';
import type { Flame } from '../kit';
import { lightFor, DEFAULT_MOOD, type Mood } from '../mood';
import { Actor, Shadows, type Facing } from './actors';
import { buildTown, type Solid, type TownModel, type TownStory } from './build';
import { Life } from './life';
import type { Nav, Spot } from './nav';
import { FRIEND_SPOTS, MERCHANT_SPOT, PLACES, SPAWN, STRAY_SPOTS, type Place } from './plan';
import { peek } from './skins';
import { floorAt, land } from './terrain';

export type { TownStory, Spot, Place };
export { FRIEND_SPOTS, MERCHANT_SPOT, PLACES, SPAWN, STRAY_SPOTS };

/** The view turns a little to the east, so houses show a side as well as a front. */
const YAW = .3;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface Visitor { key: string; actor: Actor; w: number }

/** The town, its light and its people. It knows nothing of rules or buttons. */
export class Town {
  readonly stage: Stage;
  readonly nav: Nav;
  /** The player's cat. */
  lead!: Actor;
  readonly visitors: Visitor[] = [];
  /** Room taken by panels, as parts of the window: the cat is framed in what is left. */
  frame = { x: .5, y: .6 };
  /** Called for every picture, after the camera has moved. */
  onFrame?: (seconds: number) => void;
  still = false;
  /** Walk pictures a second for the player's cat. */
  pace = 13;

  private readonly model: TownModel;
  private readonly life: Life;
  private readonly view: FreeView;
  private readonly shadows = new Shadows(24);
  private readonly cast = new THREE.Group();
  private readonly lantern: Flame;
  private readonly mark: THREE.Mesh;
  private readonly eye = new THREE.Vector3(SPAWN.x, 2, SPAWN.z);
  private lamp = 0;
  private arriving = 1;
  private hole = 0;
  private settled = false;
  private marked: (Spot & { size: number }) | null = null;

  constructor(readonly story: TownStory) {
    this.model = buildTown(story);
    this.nav = this.model.nav;
    this.life = new Life(this.model, story);
    const group = this.model.group;
    this.mark = new THREE.Mesh(new THREE.RingGeometry(.72, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffcf70', transparent: true, opacity: .85, depthWrite: false }));
    this.mark.name = 'goal';
    this.mark.visible = false;
    group.add(this.life.group, this.shadows.mesh, this.cast, this.mark);
    this.lantern = { position: new THREE.Vector3(), color: new THREE.Color('#ffb46a'), power: 1, radius: 5.6, flicker: .05, on: true };
    this.view = { kind: 'free', fov: 22, position: new THREE.Vector3(0, 20, 50), target: new THREE.Vector3() };
    this.stage = {
      group, view: this.view, mood: {}, flames: [this.lantern], keep: true,
      shadow: { center: new THREE.Vector3(1, 2, -5), size: 36 },
      update: (seconds, delta) => this.update(seconds, delta),
    };
  }

  /** Free the memory. Only for a town that will not be shown again. */
  dispose(): void {
    (this.stage.group.userData.glow as { texture: THREE.Texture } | undefined)?.texture.dispose();
    this.stage.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData.keep) m.geometry.dispose(); });
  }

  // ── who is about ──
  setLead(breed: string): void {
    if (this.lead?.art && 'breed' in this.lead.art && this.lead.art.breed === breed) return;
    const old = this.lead;
    this.lead = new Actor({ breed });
    if (old) { this.cast.remove(old.mesh); this.lead.x = old.x; this.lead.z = old.z; this.lead.facing = old.facing; }
    this.cast.add(this.lead.mesh);
  }
  clearVisitors(): void { for (const v of this.visitors) this.cast.remove(v.actor.mesh); this.visitors.length = 0; }
  addVisitor(key: string, art: ConstructorParameters<typeof Actor>[0], spot: Spot, facing: Facing = 'west', sitting = false): Actor {
    const actor = new Actor(art);
    Object.assign(actor, { x: spot.x, z: spot.z, facing, sitting });
    this.visitors.push({ key, actor, w: 'breed' in art ? .95 : art.size * .3 });
    this.cast.add(actor.mesh);
    return actor;
  }

  /** Put the cat somewhere at once, camera and all. */
  place(spot: Spot): void {
    const p = this.nav.nearest(spot.x, spot.z);
    this.lead.x = p.x;
    this.lead.z = p.z;
    this.settled = false;
  }
  /** Begin with a look over the rooftops, then sink down to the cat. */
  arrive(): void { this.arriving = this.still ? 1 : 0; }
  /** A ring on the ground where the cat is heading. */
  goal(spot: Spot | null, size = 1): void { this.marked = spot && { ...spot, size }; }

  /** Turn a push on the screen into a step on the ground. */
  static ground(right: number, up: number): Spot {
    return { x: right * Math.cos(YAW) - up * Math.sin(YAW), z: -right * Math.sin(YAW) - up * Math.cos(YAW) };
  }
  static screen(dx: number, dz: number): { right: number; up: number } {
    return { right: dx * Math.cos(YAW) - dz * Math.sin(YAW), up: -dx * Math.sin(YAW) - dz * Math.cos(YAW) };
  }

  setMood(mood: Partial<Mood>): void {
    this.lamp = lightFor({ ...DEFAULT_MOOD, ...mood }).lamp;
    this.stage.mood = mood;
    // In the strip of sky the quay shows: under the bar, over the hills, clear of the panels.
    this.stage.moon = window.innerWidth < window.innerHeight ? { x: .6, y: .912 } : { x: .47, y: .845 };
    if (world3d.active === this.stage) world3d.setMood(mood);
  }

  private update(seconds: number, delta: number): void {
    const t = this.still ? 0 : seconds;
    const { lead } = this;
    this.life.move(t, this.still ? 0 : delta, lead);
    for (const v of this.visitors) v.actor.pose(YAW, delta, 11);
    lead.pose(YAW, delta, this.pace);
    this.shadows.put([
      { x: lead.x, z: lead.z, w: 1.1, d: .52 },
      ...this.visitors.map(v => ({ x: v.actor.x, z: v.actor.z, w: v.w, d: Math.min(.5, v.w * .8) })),
      ...this.life.people.map(p => ({ x: p.x, z: p.z, w: .55, d: .5 })),
    ]);
    const y = floorAt(lead.x, lead.z);
    const front = Town.ground(0, -1);
    this.lantern.position.set(lead.x + front.x * .8, y + 1.5, lead.z + front.z * .8);
    this.lantern.power = .25 + this.lamp * 1.15;
    this.film(delta, y);
    const m = this.marked;
    this.mark.visible = !!m;
    if (m) {
      const pulse = m.size * (1 + (this.still ? 0 : .12 * Math.sin(seconds * 5)));
      this.mark.position.set(m.x, floorAt(m.x, m.z) + .12, m.z);
      this.mark.scale.set(pulse, 1, pulse);
    }
    this.onFrame?.(seconds);
  }

  private film(delta: number, y: number): void {
    const { lead, eye, view } = this;
    const follow = this.settled && !this.still ? 1 - Math.exp(-delta * 5) : 1;
    this.settled = true;
    eye.x += (lead.x - eye.x) * follow;
    eye.y += (y + .7 - eye.y) * follow;
    eye.z += (lead.z - eye.z) * follow;
    if (this.arriving < 1) this.arriving = Math.min(1, this.arriving + delta / 2.6);
    const open = 1 - smooth(0, 1, this.arriving);
    const narrow = window.innerWidth < window.innerHeight;
    // From the quay there is only water in front of us, so the camera can sink
    // and look up at the whole town and the sky above it.
    const quay = smooth(9.5, 14.5, eye.z);
    const climb = smooth(-6, -13, eye.z);
    view.fov = narrow ? 25 : 22;
    const pitch = .46 - quay * .28 - climb * .04 - open * .14;
    const far = (narrow ? 45 : 42) + quay * (narrow ? 7 : 12) + climb * 4 + open * 34;
    const half = Math.tan(view.fov * Math.PI / 360) * far;
    // Slide the aim so that the cat sits at `frame` instead of the middle.
    const down = (this.frame.y + quay * (narrow ? .15 : .23) + climb * .06 - .5) * 2 * half;
    const aside = (.5 - this.frame.x) * 2 * half * window.innerWidth / window.innerHeight;
    const sin = Math.sin(pitch);
    const cos = Math.cos(pitch);
    view.target.set(
      eye.x + Math.cos(YAW) * aside - Math.sin(YAW) * sin * down,
      eye.y + cos * down,
      eye.z - Math.sin(YAW) * aside - Math.cos(YAW) * sin * down,
    );
    view.position.set(view.target.x + Math.sin(YAW) * cos * far, view.target.y + sin * far, view.target.z + Math.cos(YAW) * cos * far);
    // Open a round window through a roof that comes between us and the cat.
    const hidden = this.arriving > .7 && this.model.solids.some(s => this.crosses(s, lead.x, y + .8, lead.z));
    this.hole += ((hidden ? 2.5 : 0) - this.hole) * (this.still ? 1 : 1 - Math.exp(-delta * 9));
    peek.value.set(lead.x, y + .6, lead.z, this.hole < .15 ? 0 : this.hole);
  }

  private crosses(s: Solid, x: number, y: number, z: number): boolean {
    const p = this.view.position;
    const hit = through(s, x, y, z, p.x - x, p.y - y, p.z - z, .3);
    return hit !== null && hit < 1;
  }

  /** What is under a tap: a place to visit, or a spot to walk to. */
  pick(windowX: number, windowY: number): { place?: Place; spot: Spot } | null {
    const { origin: o, direction: d } = world3d.ray(windowX, windowY).ray;
    let least = Infinity;
    let found: Solid | null = null;
    for (const s of this.model.solids) {
      const t = through(s, o.x, o.y, o.z, d.x, d.y, d.z, 0);
      if (t !== null && t > 0 && t < least) { least = t; found = s; }
    }
    if (found && peek.value.w && Math.hypot(o.x + d.x * least - this.lead.x, o.z + d.z * least - this.lead.z) < 14 && !found.id) found = null;
    // Feel along the ray for the ground.
    let ground = Infinity;
    for (let t = 8; t < 150; t += .35) {
      const x = o.x + d.x * t;
      const z = o.z + d.z * t;
      if (o.y + d.y * t <= Math.max(z > 15 ? .9 : -9, land(x, z))) { ground = t; break; }
    }
    if (found && least < ground) {
      const near = PLACES.find(p => p.id === found!.id);
      return { place: near, spot: near ? near.door : { x: found.x, z: found.z + found.d / 2 + .8 } };
    }
    if (ground === Infinity) return null;
    return { spot: { x: o.x + d.x * ground, z: o.z + d.z * ground } };
  }

  /** Window position of a point `height` above the ground. */
  project(spot: Spot, height: number): { x: number; y: number; behind: boolean } {
    return world3d.project(new THREE.Vector3(spot.x, floorAt(spot.x, spot.z) + height, spot.z));
  }
}

/** Distance along a ray to a turned box, or null. */
function through(s: Solid, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, trim: number): number | null {
  const cos = Math.cos(s.turn);
  const sin = Math.sin(s.turn);
  const px = ox - s.x;
  const pz = oz - s.z;
  let near = -Infinity;
  let far = Infinity;
  for (const [p, d, a, b] of [
    [px * cos - pz * sin, dx * cos - dz * sin, -s.w / 2 + trim, s.w / 2 - trim],
    [oy, dy, s.y - 1, s.y + s.h * .8],
    [px * sin + pz * cos, dx * sin + dz * cos, -s.d / 2 + trim, s.d / 2 - trim],
  ]) {
    if (Math.abs(d) < 1e-6) { if (p < a || p > b) return null; continue; }
    const t1 = (a - p) / d;
    const t2 = (b - p) / d;
    near = Math.max(near, Math.min(t1, t2));
    far = Math.min(far, Math.max(t1, t2));
  }
  return near <= far && far > 0 ? Math.max(0, near) : null;
}

let last: Town | null = null;

/** The town is kept between visits and only built again when the story changes it. */
export function openTown(story: TownStory): Town {
  if (last && JSON.stringify(last.story) === JSON.stringify(story)) return last;
  last?.dispose();
  return (last = new Town(story));
}
