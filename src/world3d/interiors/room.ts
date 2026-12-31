import * as THREE from 'three';
import { GAME_HEIGHT, GAME_WIDTH } from '../../utils/constants';
import { world3d, type FreeView, type Stage } from '../engine';
import { Kit, PALETTE, type Flame, type Tint } from '../kit';
import type { Surface } from '../materials';
import { DEFAULT_MOOD, lightFor, type Mood } from '../mood';
import { Daylight, type Outlook } from './daylight';
import { Ground, RoomCat, type Block, type Pose, type Spot2 } from './walk';

/** Something worth walking up to. */
export interface Spot {
  name: string;
  line: string;
  /** Where the cat stands. */
  x: number; z: number;
  /** Where the glint hangs. */
  mark: [number, number, number];
  pose?: Pose;
  /** Jump up here to do it. */
  perch?: [number, number, number];
  act?: 'shop';
}
interface CatPlace { x: number; z: number; y: number; pose: Pose }
export interface Visitor { name: string; breed: string }

export const ROOM = { w: 10, d: 14, h: 11 };
const HALF = { w: ROOM.w / 2, d: ROOM.d / 2 };
const PITCH = 42 * Math.PI / 180;
const HALF_FOV = 17 * Math.PI / 180;
/** Worked out so the front corners of the floor touch the edges of the phone and the cut wall tops sit under the status bar. */
const REACH = 45.6;
const MIDDLE = -4.35;

const SKIN = ['#e8b890', '#c98f68', '#f0c8a4', '#a87050'];

export interface PersonLook { robe: Tint; hair?: Tint; hat?: 'hood' | 'cap' | 'straw' | 'helm' | 'bald' | 'scarf'; hatTint?: Tint; apron?: Tint; beard?: Tint; skin?: Tint; s?: number }
export interface Person { root: THREE.Group; arm: THREE.Group }

class PlainKit extends Kit {
  override add(surface: Surface, geometry: THREE.BufferGeometry, tint: Tint, m?: THREE.Matrix4, keepUv = false): void { super.add(surface === 'plank' || surface === 'stone' ? 'flat' : surface, geometry, tint, m, keepUv); }
}

/**
 * A dolls' house room: a floor, a tall back wall and two side walls, with the
 * front and the ceiling taken off. Files next to this one each furnish one.
 */
export class RoomKit extends Kit {
  /** Walls and outdoors. They throw no shadow, or the missing ceiling would leave the whole floor dark. */
  readonly shell: Kit;
  readonly day = new Daylight();
  readonly blocks: Block[] = [];
  readonly spots: Spot[] = [];
  readonly catPlaces: CatPlace[] = [];
  readonly ticks: ((seconds: number, delta: number) => void)[] = [];
  readonly loose: THREE.Object3D[] = [];
  readonly snowy: boolean;
  private readonly fires: { at: THREE.Vector3; size: number; beat: number }[] = [];
  private here = new THREE.Matrix4();
  private readonly cool: { flame: Flame; power: number }[] = [];

  constructor(seed: number, readonly sky: Mood) {
    super(seed, sky.season);
    this.shell = new Kit(seed + 5, sky.season);
    this.snowy = sky.snow > .3;
  }
  override put(x: number, y: number, z: number, turn: number, draw: () => void, scale = 1): void {
    const before = this.here.clone();
    this.here.multiply(new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y, z));
    super.put(x, y, z, turn, draw, scale);
    this.here.copy(before);
  }

  /** Solid furniture: the cat walks round this patch of floor. */
  block(x: number, z: number, w: number, d: number): void { this.blocks.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }); }
  spot(spot: Spot): void { this.spots.push(spot); }
  catPlace(x: number, z: number, y = 0, pose: Pose = 'sleep'): void { this.catPlaces.push({ x, z, y, pose }); }

  // ── the box itself ──
  walls(surface: 'stone' | 'plaster' | 'plank', tint: Tint, side: Tint = tint, height = ROOM.h): void {
    const s = this.shell;
    s.box(surface, tint, ROOM.w + .8, height, .4, 0, 0, -HALF.d - .2);
    for (const a of [-1, 1]) {
      s.box(surface, side, .4, height, ROOM.d, a * (HALF.w + .2), 0, 0);
      s.box('flat', '#2a1e2a', .46, .14, ROOM.d + .4, a * (HALF.w + .2), height, -.2);
    }
    s.box('flat', '#2a1e2a', ROOM.w + .86, .14, .46, 0, height, -HALF.d - .2);
  }
  /** The missing front wall: a knee-high stub, a doorstep and two lanterns. */
  doorway(surface: 'stone' | 'plaster' | 'plank', tint: Tint, mat: Tint = '#8a3040'): void {
    const z = HALF.d + .2;
    for (const a of [-1, 1]) {
      this.box(surface, tint, 3.2, .45, .4, a * 3.6, 0, z);
      this.box('flat', '#2a1e2a', 3.26, .1, .46, a * 3.6, .45, z);
      this.box('flat', PALETTE.woodDark, .24, .95, .5, a * 1.9, 0, z);
      this.box('window', new THREE.Color(.05, .9, 0), .34, .42, .34, a * 1.9, .95, z);
      this.cone('flat', PALETTE.iron, .34, .24, 4, a * 1.9, 1.37, z, Math.PI / 4);
      this.light(a * 1.7, .9, z - .3, 1.1, 4.4, '#ffb868');
    }
    this.box('stone', '#a89a98', 3.7, .16, 1, 0, -.1, z + .5);
    this.box('stone', '#8f8288', 4.4, .16, 1, 0, -.26, z + 1.3);
    this.rug(0, HALF.d - .75, 2.3, .95, mat);
    this.light(0, .5, z + .6, .9, 3.6, '#ffd090');
  }
  /** Street, quay or field in front, behind and at both sides, for wide screens. */
  outdoors(ground: 'cobble' | 'grass' | 'plank', tint: Tint, houses = true): void {
    const s = this.shell;
    s.floor(ground, this.snowy ? '#b9c6de' : tint, 90, 70, 0, -.35, -6);
    if (!houses) return;
    for (let x = -34; x <= 34; x += 4.8) this.townhouse(x + s.range(-.3, .3), -14 + s.range(-.6, .6), s.pick([2, 3]));
    for (const a of [-1, 1]) for (const z of [-5.5, 1.5]) this.townhouse(a * (20.5 + s.range(0, .5)), z, 2, -a * Math.PI / 2);
  }
  townhouse(x: number, z: number, floors = 2, turn = 0): void {
    const s = this.shell;
    const roof = this.snowy ? s.shade('#b4c2de', .03) : s.pick(PALETTE.roof);
    s.house(x, z, { floors, turn, roof, smoke: false, y: -.3 });
  }
  /**
   * A neighbouring room, cut open like this one. `draw` works from the middle
   * of its floor, which is `width` across and as deep as the main room.
   */
  annex(side: -1 | 1, width: number, look: { floor: 'plank' | 'flag' | 'cobble' | 'stone'; floorTint: Tint; wall: 'stone' | 'plaster' | 'plank'; wallTint: Tint; height?: number }, draw: () => void): void {
    const h = look.height ?? 7;
    const x = side * (HALF.w + .4 + width / 2);
    const s = this.shell;
    s.put(x, 0, 0, 0, () => {
      s.floor(look.floor, look.floorTint, width, ROOM.d, 0, 0, 0);
      s.box(look.wall, look.wallTint, width + .4, h, .4, side * .2, 0, -HALF.d - .2);
      s.box('flat', '#2a1e2a', width + .4, .14, .46, side * .2, h, -HALF.d - .2);
      s.box(look.wall, look.wallTint, .4, h, ROOM.d + .4, side * (width / 2 + .2), 0, -.2);
      s.box('flat', '#2a1e2a', .46, .14, ROOM.d + .4, side * (width / 2 + .2), h, -.2);
      s.box(look.wall, look.wallTint, width + .4, .45, .4, side * .2, 0, HALF.d + .2);
      s.box('flat', '#2a1e2a', width + .4, .1, .46, side * .2, .45, HALF.d + .2);
    });
    this.put(x, 0, 0, 0, draw);
  }

  // ── fire ──
  /** A flickering flame. All of them together cost one draw call. */
  fire(x: number, y: number, z: number, size = .3): void {
    this.fires.push({ at: new THREE.Vector3(x, y, z).applyMatrix4(this.here), size, beat: this.fires.length * 1.7 });
  }
  override candle(x: number, y: number, z: number, height = .5, power = .6): void {
    this.cone('flat', '#efe2c4', .1, height, 6, x, y, z, 0, .09);
    this.fire(x, y + height, z, .3);
    if (power) this.light(x, y + height + .2, z, power, 3.4);
  }
  override wallTorch(x: number, y: number, z: number, turn = 0): void {
    this.put(x, y, z, turn, () => {
      this.box('flat', PALETTE.iron, .14, .6, .14, 0, 0, .3, -.3);
      this.box('flat', PALETTE.iron, .3, .12, .3, 0, .55, .22);
      this.fire(0, .62, .22, .55);
      this.light(0, .7, .4, 1.1, 5);
    });
  }
  chandelier(x: number, y: number, z: number, radius = 1, candles = 8, tint: Tint = PALETTE.iron): void {
    const ring = new THREE.TorusGeometry(radius, .08, 5, 18).rotateX(Math.PI / 2);
    this.add('flat', ring, tint, Kit.m(x, y, z));
    this.box('flat', tint, .06, ROOM.h - y + 2, .06, x, y + .5, z);
    for (let i = 0; i < 3; i++) this.box('flat', tint, .05, Math.hypot(radius, 1), .05, x + Math.sin(i * 2.1) * radius / 2, y, z + Math.cos(i * 2.1) * radius / 2, -Math.cos(i * 2.1) * Math.atan(radius), 0, Math.sin(i * 2.1) * Math.atan(radius));
    for (let i = 0; i < candles; i++) {
      const a = i / candles * Math.PI * 2;
      this.candle(x + Math.sin(a) * radius, y + .06, z + Math.cos(a) * radius, .28, 0);
    }
    this.light(x, .5, z, 1.2, 6.5);
    this.put(x, y - 1, z, 0, () => this.light(0, .4, 0, .8, 4));
  }

  // ── windows ──
  /** A stone or timber framed opening with weather behind it, on any wall. */
  opening(x: number, y: number, z: number, w: number, h: number, options: {
    turn?: number; arch?: number; frame?: Tint; outlook?: Outlook; lattice?: boolean; beam?: THREE.Vector3 | null; stained?: [number, number, number, number]; sill?: boolean;
  } = {}): void {
    const { turn = 0, arch = .35, frame = PALETTE.stoneLight, outlook = 'town', lattice = true } = options;
    const at = this.here.clone().multiply(Kit.m(x, y, z, 0, turn));
    const shape = archShape(w, h, arch);
    const face = unitUv(new THREE.ShapeGeometry(shape, 6), w, h);
    if (options.stained) this.day.stained(face, at.clone().multiply(Kit.m(0, 0, .06)), options.stained);
    else this.day.pane(face, at.clone().multiply(Kit.m(0, 0, .06)), w, h, x * .37 + y + turn, outlook, lattice);
    const rim = archShape(w + .44, h + .3, arch);
    rim.holes.push(new THREE.Path(shape.getPoints(6).map(p => new THREE.Vector2(p.x, p.y + .08))));
    this.add('flat', new THREE.ExtrudeGeometry(rim, { depth: .24, bevelEnabled: false, curveSegments: 6 }), this.shade(frame, .02), Kit.m(x, y - .08, z, 0, turn));
    if (options.sill !== false) this.put(x, y, z, turn, () => { this.box('stone', frame, w + .8, .2, .5, 0, -.24, .2); if (this.snowy) this.box('flat', '#dfe8f8', w * .9, .1, .1, 0, 0, .1); });
    if (options.beam) this.day.shaft(new THREE.Vector3(0, h * .5, .1).applyMatrix4(at), w * .9, h * .9, options.beam, new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)), options.stained, lattice);
  }
  /** Cool light standing in for a big window. Follows the hour. */
  skylight(x: number, y: number, z: number, power = 1.2, radius = 9): void {
    const flame = this.flame(x, y, z, power, radius);
    flame.flicker = 0;
    this.cool.push({ flame, power });
  }

  // ── moving things ──
  /**
   * A separate little mesh that can be animated after the room is welded
   * together. It is all one plain surface, so each costs a single draw call.
   */
  part(x: number, y: number, z: number, draw: (k: Kit) => void, grained = false): THREE.Group {
    const k = new (grained ? Kit : PlainKit)(Math.floor(this.rand() * 1e6) + 1, this.season);
    draw(k);
    const g = k.finish();
    (g.userData.glow as { texture: THREE.Texture }).texture.dispose();
    delete g.userData.glow;
    g.position.set(x, y, z).applyMatrix4(this.here);
    this.loose.push(g);
    return g;
  }
  /** Somebody who moves: the body can sway and the right arm is loose. */
  person(x: number, z: number, turn: number, look: PersonLook, y = 0, held?: (k: Kit) => void): Person {
    const skin = look.skin ?? this.pick(SKIN);
    const root = this.part(x, y, z, k => drawBody(k, look, skin));
    root.rotation.y = turn; root.scale.setScalar(look.s ?? 1.15);
    const arm = this.part(0, 0, 0, k => drawArm(k, look, skin, held));
    this.loose.splice(this.loose.indexOf(arm), 1);
    arm.position.set(...SHOULDER);
    root.add(arm);
    return { root, arm };
  }
  /** Somebody who holds still, welded into the furniture. For neighbouring rooms. */
  folk(x: number, z: number, turn: number, look: PersonLook, y = 0, held?: (k: Kit) => void): void {
    const skin = look.skin ?? this.pick(SKIN);
    this.put(x, y, z, turn, () => { drawBody(this, look, skin); this.put(...SHOULDER, 0, () => drawArm(this, look, skin, held)); }, look.s ?? 1.15);
  }

  // ── done ──
  build(cats: { lead: string; visitors: Visitor[] }, name: string): Room { return new Room(this, cats, name); }

  /** @internal called once by Room */
  weld(): { group: THREE.Group; relight: (sky: Partial<Mood>) => void } {
    const group = this.finish();
    const shell = this.shell.finish();
    (shell.userData.glow as { texture: THREE.Texture }).texture.dispose();
    delete shell.userData.glow;
    shell.traverse(o => { o.castShadow = false; });
    group.add(shell, ...this.loose, ...this.day.build());
    if (this.fires.length) group.add(this.buildFires());
    return { group, relight: sky => {
      this.day.relight(sky);
      for (const c of this.cool) { c.flame.color.copy(this.day.beam); c.flame.power = c.power; }
    } };
  }
  private buildFires(): THREE.InstancedMesh {
    const n = this.fires.length;
    const mesh = new THREE.InstancedMesh(new THREE.ConeGeometry(.32, 1, 5).translate(0, .42, 0), new THREE.MeshBasicMaterial(), n * 2);
    mesh.frustumCulled = false;
    this.fires.forEach((_, i) => { mesh.setColorAt(i * 2, new THREE.Color('#ff8a2c')); mesh.setColorAt(i * 2 + 1, new THREE.Color('#fff0b0')); });
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    mesh.userData.tick = (t: number) => {
      this.fires.forEach((f, i) => {
        const wave = Math.sin(t * 9 + f.beat) * .5 + Math.sin(t * 14.3 + f.beat * 2.3) * .5;
        q.setFromEuler(e.set(0, f.beat, wave * .12));
        m.compose(f.at, q, s.set(f.size, f.size * (1.25 + wave * .22), f.size));
        mesh.setMatrixAt(i * 2, m);
        m.compose(p.copy(f.at).setZ(f.at.z + f.size * .17), q, s.set(f.size * .55, f.size * (.72 - wave * .1), f.size * .55));
        mesh.setMatrixAt(i * 2 + 1, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    mesh.userData.tick(0);
    mesh.userData.free = mesh.material;
    return mesh;
  }
}

const SHOULDER: [number, number, number] = [.46, 1.5, .08];

/** A round-shouldered townsperson, like a painted wooden peg. */
function drawBody(k: Kit, look: PersonLook, skin: Tint): void {
  const hair = look.hair ?? '#5a3828';
  k.cone('flat', look.robe, .62, 1.75, 9, 0, 0, 0, 0, .36);
  k.cone('flat', new THREE.Color(look.robe).multiplyScalar(.6), .66, .16, 9, 0, 0, 0, 0, .63);
  k.box('flat', PALETTE.woodDark, .84, .12, .8, 0, .95, 0);
  if (look.apron) k.box('flat', look.apron, .62, 1.15, .1, 0, .12, .47, -.13);
  k.box('flat', look.robe, .24, .85, .28, -.48, .85, .1, .25, 0, -.28);
  k.ball('flat', skin, .13, -.6, .82, .26, 1);
  k.ball('flat', skin, .4, 0, 2.02, 0, 1);
  for (const a of [-1, 1]) k.box('flat', '#241820', .07, .1, .05, a * .14, 2, .37);
  k.box('flat', skin, .1, .1, .1, 0, 1.92, .4);
  if (look.beard) { k.cone('flat', look.beard, .05, .5, 6, 0, 1.45, .27, 0, .3); k.box('flat', look.beard, .4, .1, .1, 0, 1.84, .36); }
  const tint = look.hatTint ?? look.robe;
  const dome = (r: number, c: Tint, y: number, z: number, tilt: number, reach = 1.6) => k.add('flat', new THREE.SphereGeometry(r, 8, 6, 0, 7, 0, reach), c, Kit.m(0, y, z, tilt));
  if (look.hat === 'hood') { dome(.47, tint, 2.05, -.06, -.5, 1.75); k.cone('flat', tint, .3, .4, 6, 0, 2.25, -.3); }
  else if (look.hat === 'cap') { k.cone('flat', tint, .46, .26, 8, 0, 2.2, 0, 0, .4); k.box('flat', '#e8d8b0', .06, .5, .06, .3, 2.35, -.1, -.5, 0, -.3); }
  else if (look.hat === 'straw') { k.cone('flat', '#d9b45a', .78, .08, 10, 0, 2.2, 0, 0, .7); k.cone('flat', '#e6c46a', .42, .3, 8, 0, 2.26, 0, 0, .34); k.cone('flat', look.robe, .44, .09, 8, 0, 2.27, 0, 0, .42); }
  else if (look.hat === 'helm') { k.cone('flat', '#9aa2b4', .46, .2, 9, 0, 2.08, 0, 0, .44); dome(.45, '#b4bccc', 2.24, 0, 0); k.box('flat', '#9aa2b4', .08, .32, .06, 0, 1.96, .44); }
  else if (look.hat === 'scarf') { dome(.45, tint, 2.05, -.04, -.35); k.cone('flat', tint, .18, .3, 5, 0, 1.75, -.38); }
  else if (look.hat === 'bald') k.add('flat', new THREE.TorusGeometry(.35, .11, 5, 10, Math.PI * 1.35).rotateX(Math.PI / 2), hair, Kit.m(0, 2.05, -.03, 0, Math.PI * .675));
  else dome(.45, hair, 2.05, -.05, -.45);
}
function drawArm(k: Kit, look: PersonLook, skin: Tint, held?: (k: Kit) => void): void {
  k.box('flat', look.robe, .24, .24, .8, 0, -.12, .3, .1);
  k.ball('flat', skin, .14, 0, -.02, .78, 1);
  held?.(k);
}

/** Pointed Gothic arch when `arch` is large, plain rectangle at 0. Stands on its base. */
export function archShape(w: number, h: number, arch: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = w / 2;
  const spring = h - w * arch;
  s.moveTo(-x, 0); s.lineTo(x, 0); s.lineTo(x, spring);
  if (arch) { s.quadraticCurveTo(x, h - w * arch * .25, 0, h); s.quadraticCurveTo(-x, h - w * arch * .25, -x, spring); } else s.lineTo(-x, h);
  s.lineTo(-x, 0);
  return s;
}
export function unitUv(g: THREE.BufferGeometry, w: number, h: number): THREE.BufferGeometry {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / w + .5; uv[i * 2 + 1] = p.getY(i) / h; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** The finished room, with the player's cat in it. */
export class Room {
  readonly stage: Stage;
  readonly cat: RoomCat;
  readonly spots: Spot[];
  /** Set by the scene: something was found, or the cat walked out. */
  onFind?: (spot: Spot) => void;
  onLeave?: () => void;
  /** Direction held on the keys or the joystick. */
  readonly push = { x: 0, z: 0 };
  private readonly view: FreeView = { kind: 'free', fov: 34, position: new THREE.Vector3(), target: new THREE.Vector3() };
  private readonly ground: Ground;
  private readonly others: { cat: RoomCat; name: string }[] = [];
  private readonly glints: THREE.InstancedMesh;
  private readonly seen = new Set<Spot>();
  private readonly relights: (sky: Partial<Mood>) => void;
  private readonly glow: Flame;
  private path: Spot2[] = [];
  private goal: Spot | null = null;
  private current: Spot | null = null;
  private leaving = false;
  private still = 0;

  constructor(private readonly kit: RoomKit, cats: { lead: string; visitors: Visitor[] }, readonly name: string) {
    const shade = new THREE.MeshBasicMaterial({ color: '#0a0610', transparent: true, opacity: .42, depthWrite: false });
    this.cat = new RoomCat(cats.lead, shade);
    this.cat.place(0, HALF.d - .8);
    this.cat.face(0, -1);
    // A thin gold ring says which cat is yours when friends of the same coat are about.
    const ring = new THREE.Mesh(new THREE.RingGeometry(.74, .86, 24).rotateX(-Math.PI / 2).scale(1, 1, .6), new THREE.MeshBasicMaterial({ color: '#ffc860', transparent: true, opacity: .6, depthWrite: false }));
    ring.position.y = .05;
    ring.userData.free = ring.material;
    this.cat.root.add(ring);
    this.glow = kit.flame(0, 1.6, 0, .75, 3.4, '#ffe0b8');
    this.glow.flicker = 0;
    this.spots = kit.spots;
    cats.visitors.slice(0, kit.catPlaces.length).forEach((v, i) => {
      const at = kit.catPlaces[i];
      const cat = new RoomCat(v.breed, shade);
      cat.place(at.x, at.z, at.y);
      cat.strike(at.pose);
      if (!at.y) kit.block(at.x, at.z, .9, .5);
      this.others.push({ cat, name: v.name });
    });
    const { group, relight } = kit.weld();
    this.relights = relight;
    this.ground = new Ground(ROOM.w, ROOM.d, kit.blocks);
    group.add(this.cat.root, ...this.others.map(o => o.cat.root));
    const glint = new THREE.MeshBasicMaterial({ color: '#ffd678' });
    this.glints = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.17).scale(.75, 1.35, .75), glint, Math.max(1, this.spots.length));
    this.glints.frustumCulled = false;
    group.add(this.glints);
    this.stage = {
      group, view: this.view, mood: {}, flames: kit.flames,
      shadow: { center: new THREE.Vector3(0, 2, 0), size: 12 },
      focus: { x: -10, y: -60, w: GAME_WIDTH + 20, h: GAME_HEIGHT + 120, dim: .16 },
      update: (seconds, delta) => this.update(seconds, delta),
      dispose: () => {
        kit.day.dispose(); shade.dispose(); glint.dispose();
        group.traverse(o => { (o.userData.free as THREE.Material | undefined)?.dispose(); });
      },
    };
    this.stage.mood = this.inside(kit.sky);
    this.aim();
  }

  /** The same weather, kept outside: the windows draw it instead. */
  private inside(sky: Partial<Mood>): Partial<Mood> {
    this.relights(sky);
    const night = lightFor({ ...DEFAULT_MOOD, ...sky, indoor: false });
    this.stage.backdrop = `#${night.mid.clone().lerp(new THREE.Color('#0b0814'), .72).getHexString()}`;
    return { ...sky, indoor: true, snow: 0, flakes: 0, rain: 0, fog: 0, lamps: .92 + .16 * night.night };
  }
  relight(sky: Partial<Mood>): void { world3d.setMood(this.inside(sky)); }

  /** Keep the room in the same place on the 390 x 844 field, whatever the window's shape. */
  private aim(): void {
    const top = world3d.toWindow(0, 0).y;
    const bottom = world3d.toWindow(0, GAME_HEIGHT).y;
    const tall = window.innerHeight / Math.max(1, bottom - top);
    const v = this.view;
    v.fov = 2 * Math.atan(Math.tan(HALF_FOV) * tall) * 180 / Math.PI;
    const off = ((top + bottom) / 2 - window.innerHeight / 2) / Math.max(1, bottom - top) * 2 * Math.tan(HALF_FOV) * REACH;
    v.target.set(0, off * Math.cos(PITCH), MIDDLE - off * Math.sin(PITCH));
    v.position.set(0, Math.sin(PITCH) * REACH, Math.cos(PITCH) * REACH).add(v.target);
  }

  // ── being told where to go ──
  /** Tap at a point of the window. */
  tap(windowX: number, windowY: number): void {
    let near: Spot | null = null;
    let best = 38;
    for (const s of this.spots) for (const at of [new THREE.Vector3(...s.mark), new THREE.Vector3(s.mark[0], Math.max(0, s.mark[1] - 1), s.mark[2])]) {
      const p = world3d.project(at);
      const far = Math.hypot(p.x - windowX, p.y - windowY);
      if (far < best) { best = far; near = s; }
    }
    if (near) { this.visit(near); return; }
    const hit = world3d.ray(windowX, windowY).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!hit) return;
    if (hit.z > HALF.d && Math.abs(hit.x) < 2.6) { this.leave(); return; }
    this.go({ x: THREE.MathUtils.clamp(hit.x, -HALF.w, HALF.w), z: THREE.MathUtils.clamp(hit.z, -HALF.d, HALF.d) }, null);
  }
  visit(spot: Spot): void { this.go(spot, spot); }
  private leave(): void { this.go({ x: 0, z: HALF.d - .4 }, null); this.leaving = true; }
  private go(to: Spot2, goal: Spot | null): void {
    this.rise();
    this.goal = goal;
    this.leaving = false;
    this.path = this.ground.path(this.cat, to);
  }
  /** Hop back down to the spot the cat jumped from. */
  private rise(): void {
    const from = this.current;
    this.current = null;
    if (from?.perch) { this.cat.x = from.x; this.cat.z = from.z; this.cat.perch = 0; }
    this.cat.strike('stand');
  }

  private update(seconds: number, dt: number): void {
    this.aim();
    this.kit.day.grain = world3d.stats().samples;
    for (const tick of this.kit.ticks) tick(seconds, dt);
    this.step(dt);
    this.cat.update(dt);
    for (const o of this.others) o.cat.update(dt);
    this.glow.position.set(this.cat.x, this.cat.perch + 1.5, this.cat.z + 1.1);
    const m = new THREE.Matrix4();
    this.spots.forEach((s, i) => {
      const size = s === this.current ? 0 : this.seen.has(s) ? .5 : 1 + .16 * Math.sin(seconds * 3 + i);
      m.makeRotationY(seconds * 1.4 + i).scale(new THREE.Vector3(size, size, size)).setPosition(s.mark[0], s.mark[1] + .12 * Math.sin(seconds * 2 + i * 1.3), s.mark[2]);
      this.glints.setMatrixAt(i, m);
    });
    this.glints.instanceMatrix.needsUpdate = true;
  }

  private step(dt: number): void {
    const cat = this.cat;
    const speed = 4.2 * dt;
    let dx = this.push.x;
    let dz = this.push.z;
    const held = dx || dz;
    if (held) {
      if (this.current) this.rise();
      this.path = []; this.goal = null; this.leaving = false;
      const size = Math.hypot(dx, dz);
      dx *= speed / size; dz *= speed / size;
      // Slide along furniture instead of sticking to it.
      const x = this.ground.open(cat.x + dx, cat.z) || !this.ground.open(cat.x, cat.z) ? cat.x + dx : cat.x;
      const z = this.ground.open(x, cat.z + dz) || !this.ground.open(x, cat.z) ? cat.z + dz : cat.z;
      const moved = Math.hypot(x - cat.x, z - cat.z) > .001;
      if (!moved && dz > 0 && Math.abs(cat.x) < 1.7 && cat.z > HALF.d - .75) { this.onLeave?.(); return; }
      cat.x = THREE.MathUtils.clamp(x, -HALF.w + .5, HALF.w - .5); cat.z = THREE.MathUtils.clamp(z, -HALF.d + .35, HALF.d - .25);
      cat.face(dx, dz);
      cat.walking = moved;
      this.still = 0;
      return;
    }
    const next = this.path[0];
    if (next) {
      const far = Math.hypot(next.x - cat.x, next.z - cat.z);
      if (far <= speed) { cat.x = next.x; cat.z = next.z; this.path.shift(); } else {
        cat.x += (next.x - cat.x) / far * speed; cat.z += (next.z - cat.z) / far * speed;
        cat.face(next.x - cat.x, next.z - cat.z);
      }
      cat.walking = true;
      this.still = 0;
      return;
    }
    cat.walking = false;
    if (this.leaving) { this.leaving = false; this.onLeave?.(); return; }
    this.still += dt;
    if (this.current || this.still < .18) return;
    // Strolling up to something with the keys counts as finding it too.
    const here = this.goal ?? this.spots.find(s => Math.hypot(s.x - cat.x, s.z - cat.z) < 1 && !this.seen.has(s)) ?? null;
    this.goal = null;
    if (!here) return;
    this.current = here;
    this.seen.add(here);
    cat.face(here.mark[0] - cat.x, here.mark[2] - cat.z);
    if (here.perch) { cat.x = here.perch[0]; cat.perch = here.perch[1]; cat.z = here.perch[2]; }
    if (here.pose) cat.strike(here.pose);
    this.onFind?.(here);
  }
}
