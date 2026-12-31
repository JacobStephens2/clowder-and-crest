import * as THREE from 'three';
import { Kit, PALETTE, SEASON_COLORS, type Flame } from '../../../src/world3d/kit';
import { lightFor, DEFAULT_MOOD, type Mood } from '../../../src/world3d/mood';
import { shared } from '../../../src/world3d/materials';
import { world3d, type FreeView, type Stage } from '../../../src/world3d/engine';
import { cat, type Breed, type Cat } from '../../shell/cat';
import { CRACK, FIELD, type Climb, type Event, type Item } from './rules';
import { drop, fade, Pool, river, Sparks, weld } from './parts';
import dogUrl from '../../../public/assets/sprites/dog.png';
import { spriteMaterial } from '../../../src/world3d/materials';

/** How a chapter looks: its hour and weather, and what the two buildings beside the climb are made of. */
export interface Look { mood: Partial<Mood>; build: 'timber' | 'stone' | 'brick'; wall: string[]; roof: string; trim: string; ledges: [number, number, number]; moon: [number, number, number]; /** What stands behind the climb: middle and width. The rest is sky. */ back: [number, number][]; tone: string }
export const LOOKS: Look[] = [
  { mood: { time: .6, season: 'autumn' }, build: 'timber', wall: ['#ead3a8', '#e6b890'], roof: '#c8664e', trim: '#4a3230', ledges: [3, 3, 1], moon: [13, 15, 6], back: [[-4.9, 4]], tone: '#574a84' },
  { mood: { time: .8, season: 'summer' }, build: 'timber', wall: ['#d9c8b0', '#c8b4d0'], roof: '#5f5a80', trim: '#3b2c43', ledges: [2, 4, 1], moon: [-13, 15, 6.5], back: [[5, 3.6]], tone: '#443f7c' },
  { mood: { time: .9, season: 'autumn', rain: .35, fog: .15 }, build: 'brick', wall: ['#b07a70', '#a06a70'], roof: '#6a5575', trim: '#5a4450', ledges: [2, 1, 3], moon: [3, 18, 5], back: [[-5, 3.4], [5.4, 2.4]], tone: '#4a4078' },
  { mood: { time: .85, season: 'winter', snow: .8, flakes: .7 }, build: 'timber', wall: ['#cdd4e8', '#b8bcd8'], roof: '#5f6a90', trim: '#3a3450', ledges: [3, 2, 1], moon: [-12, 14, 6], back: [[4.9, 4]], tone: '#5c68a4' },
  { mood: { time: 1, season: 'autumn', rain: .9 }, build: 'stone', wall: ['#8c8298', '#7c7a98'], roof: '#6a6a9c', trim: '#b89a58', ledges: [0, 3, 3], moon: [12, 18, 5], back: [[-4.8, 4.4]], tone: '#3a3c70' },
  { mood: { time: .97, season: 'spring' }, build: 'stone', wall: ['#a498b0', '#b0a0a8'], roof: '#585078', trim: '#d0b060', ledges: [1, 1, 4], moon: [6, 12, 11], back: [], tone: '#4a4688' },
];
/** Stone, timber and tile tops share one bright edge: this line is where paws land. */
const CREST = new THREE.Color('#ffdfa0'), FLAME = new THREE.Color('#ffc850'), CORD = new THREE.Color('#fff0c8'), COPING = new THREE.Color('#e8d8c0'), HEMP = new THREE.Color('#c8a878'), BRACKET = new THREE.Color('#524050');
const TILE = 48;
/** The cat is drawn a little larger than it is: every brush with danger then looks closer than it was. */
const SIZE = 1.95;
const FOV = 26;

export class View {
  readonly stage: Stage;
  readonly view: FreeView = { kind: 'free', fov: FOV, position: new THREE.Vector3(0, 6, 40), target: new THREE.Vector3(0, 5, 0) };
  readonly sparks: Sparks;
  private readonly root = new THREE.Group();
  private readonly pools: Record<string, Pool>;
  private readonly all: Pool[];
  private readonly water = river();
  private readonly flames: Flame[] = [];
  private readonly far = new THREE.Group();
  private readonly roofs = new THREE.Group();
  private readonly moon: THREE.Mesh;
  private readonly bell = new THREE.Group();
  private readonly dog: THREE.InstancedMesh;
  private readonly actors = new Map<Breed, { cat: Cat; rim: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; picture: THREE.Mesh }>();
  private readonly shade: THREE.Mesh;
  private place: { ground: THREE.Group; tiles: THREE.Object3D[]; crown: THREE.Group; look: Look } | null = null;
  private breed: Breed = 'wildcat';
  private climb!: Climb;
  private top = 0;
  /** Camera and feelings. */
  private eye = 3; private speed = 0; private anchor = 0; private kick = 0; private kickX = 0; private squash = 0; private spin = 0; private flash = 0; private woke = 0; private lit = 1; private swing = 0;
  private tall = 15; private dist = 32; private trail = 0; private shadowAt = -99; private tilt = 0;
  private bounced = new Map<number, number>();
  time = 0;
  shake = 1;

  constructor() {
    const lantern = (k: Kit, x: number, y: number, z: number) => { k.box('flat', PALETTE.iron, .05, .3, .05, x, y - .3, z); k.box('window', new THREE.Color(.05, .85, 0), .26, .32, .26, x, y - .62, z); k.box('flat', PALETTE.iron, .34, .07, .34, x, y - .32, z); };
    void lantern;
    this.pools = {
      // One paving of each kind of ledge, one unit long.
      tile: new Pool(150, k => {
        k.box('roof', '#8c96d8', 1, .5, 1.5, 0, -.52, 0);
        for (const q of [-.25, .25]) k.cone('roof', '#a4acec', .19, .12, 6, q, -.6, .76, 0, .19);
        k.box('roof', '#4a4a80', 1, .1, 1.4, 0, -.62, 0);
      }, { shadow: true }),
      beam: new Pool(150, k => {
        k.box('plank', '#c89060', 1, .5, 1.4, 0, -.52, 0); k.box('flat', '#8a5a40', 1, .1, 1.3, 0, -.62, 0);
        k.box('flat', '#e8c890', .14, .56, 1.46, 0, -.55, 0);
      }, { shadow: true }),
      sill: new Pool(150, k => {
        k.box('stone', '#c8c0d4', 1, .5, 1.5, 0, -.52, 0); k.box('stone', '#8f86a4', .8, .22, 1.2, 0, -.74, 0);
      }, { shadow: true }),
      // Every plain stick in the town: brackets, ropes and copings.
      bar: new Pool(420, k => k.box('flat', '#ffffff', 1, 1, 1, 0, -.5, 0)),
      lamp: new Pool(40, k => { k.box('flat', '#2c2434', .05, .3, .05, 0, -.3, 0); k.box('flat', '#2c2434', .36, .08, .36, 0, -.34, 0); }),
      awning: new Pool(60, k => {
        // Six stripes across a cloth that sags in the middle.
        for (let i = 0; i < 6; i++) {
          const x = (i + .5) / 6 - .5, c = i % 2 ? '#fff2d8' : '#e0483c', dip = -.16 * (1 - (x * 2) ** 2);
          k.box('flat', c, 1 / 6, .16, 1.7, x, -.16 + dip, 0, .1);
          k.add('flat', new THREE.ConeGeometry(.1, .34, 3), c, Kit.m(x, -.32 + dip, .86, Math.PI));
        }
        for (const a of [-.49, .49]) { k.box('flat', '#ffd070', .035, .5, .14, a, -.42, .7); k.box('flat', '#6a4a40', .03, .9, .1, a, -.9, -.6); }
      }, { shadow: true }),
      cloth: new Pool(70, k => { k.box('flat', '#ffffff', .86, 1.15, .06, 0, -1.25, .1); k.box('flat', '#d8c8e0', .86, .12, .08, 0, -1.25, .1); for (const a of [-.3, .3]) k.box('flat', '#e8b060', .08, .22, .16, a, -.2, .1); }),
      crumble: new Pool(40, k => {
        for (let i = 0; i < 4; i++) { const x = (i + .5) / 4 - .5; k.box('flat', ['#f0d060', '#e0b848', '#f8dc78', '#d8ac40'][i], .2, .3, 1.4, x, -.34 - (i % 2) * .1, 0, 0, 0, (i % 2 ? -1 : 1) * .16); k.box('flat', '#fff6c8', .19, .08, .14, x, -.06 - (i % 2) * .1, .67, 0, 0, (i % 2 ? -1 : 1) * .16); k.box('flat', '#7a5430', .05, .22, 1.42, x + .125, -.5, 0, 0, 0, .3); }
      }, { shadow: true }),
      ice: new Pool(60, k => {
        k.box('flat', '#9ad4f4', 1, .3, 1.6, 0, -.3, 0); k.box('flat', '#f4fdff', 1, .1, .2, 0, -.08, .74); k.box('flat', '#6aa0d8', 1, .2, 1.4, 0, -.5, 0);
        for (let i = 0; i < 4; i++) k.add('flat', new THREE.ConeGeometry(.09, .3 + (i * 7 % 3) * .22, 4), '#d8f4ff', Kit.m(-.38 + i * .25, -.55 - (i * 7 % 3) * .1, .74, Math.PI));
      }, { shadow: true }),
      iron: new Pool(40, k => {
        k.box('flat', '#3a3c58', 1, .34, 1.4, 0, -.36, 0); for (const a of [-.44, 0, .44]) k.box('flat', '#6a70a0', .05, .42, 1.46, a, -.4, 0);
        k.cone('flat', '#8a90b8', .02, 1.3, 4, .42, 0, -.5, 0, .008); k.ball('flat', '#ffffff', .05, .42, 1.3, -.5);
      }),
      block: new Pool(120, k => { k.box('stone', '#b8c0dc', 1, 1, 1.7, 0, -1, 0); for (const a of [-.46, .46]) k.box('stone', '#e4ecff', .08, .46, .1, a, -.96, .83); }, { shadow: true }),
      thorn: new Pool(60, k => {
        for (let i = 0; i < 7; i++) { const a = i * 2.4; k.add('flat', new THREE.ConeGeometry(.12, .8, 4), i % 2 ? '#ff4a70' : '#ff90a0', Kit.m(Math.sin(a) * .22, .14 * i, .2 + Math.cos(a) * .25, Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2)); }
        k.box('flat', '#a02050', .3, 1, .3, 0, 0, .1); for (const [a, b] of [[.12, .3], [-.14, .75]]) k.ball('flat', '#ff5078', .15, a, b, .5);
      }),
      bird: new Pool(40, k => {
        k.add('flat', new THREE.IcosahedronGeometry(.5, 1), '#f4f6ff', new THREE.Matrix4().makeScale(1.7, .72, .9).setPosition(0, -.36, 0));
        k.ball('flat', '#b8c4f4', .27, .78, .02, 0, 1); k.add('flat', new THREE.ConeGeometry(.08, .26, 4), '#ffb040', Kit.m(1.1, .02, 0, 0, 0, -Math.PI / 2)); k.box('flat', '#2a2440', .07, .07, .5, .86, .04, 0);
        k.box('flat', '#c0c8ec', .7, .1, .5, -.95, -.35, 0, 0, 0, .15);
      }),
      wing: new Pool(80, k => { k.box('flat', '#ffffff', .62, .1, 1.1, 0, -.05, .55); k.box('flat', '#98a4e0', .5, .11, .3, -.06, -.055, 1.1); }),
      arm: new Pool(40, k => { k.box('flat', '#e0b050', 1, .3, 1.2, 0, -.32, 0); k.box('flat', '#fff0b0', 1, .09, .16, 0, -.07, .6); for (const a of [-.35, .35]) k.box('flat', '#8a6030', .1, .36, 1.24, a, -.36, 0); }, { shadow: true }),
      gear: new Pool(8, k => {
        // A wheel one unit across, with teeth, spokes and a bright hub.
        k.add('flat', new THREE.TorusGeometry(.86, .07, 6, 28), '#b88a40');
        for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; k.add('flat', new THREE.BoxGeometry(.12, .13, .16), '#d8a850', Kit.m(Math.sin(a) * .95, Math.cos(a) * .95, 0, 0, 0, -a)); }
        for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI; k.add('flat', new THREE.BoxGeometry(.07, 1.7, .07), '#8a6438', Kit.m(0, 0, 0, 0, 0, a)); }
        k.add('flat', new THREE.CylinderGeometry(.16, .16, .22, 10), '#ffd880', Kit.m(0, 0, 0, Math.PI / 2));
      }),
      ring: new Pool(24, k => {
        k.cone('flat', '#f0b840', .92, .34, 12, 0, -.78, 0, 0, .74); k.cone('flat', '#ffcc58', .74, .8, 12, 0, -.44, 0, 0, .42); k.cone('flat', '#ffe08a', .42, .24, 12, 0, .36, 0, 0, .16);
        k.box('flat', '#fff4c0', .1, .7, .1, .36, -.3, .5, 0, 0, .28); k.ball('flat', '#a86a28', .2, 0, -.84, 0, 1); k.cone('flat', '#fff0a8', .95, .1, 12, 0, -.8, 0, 0, .95);
      }),
      fish: new Pool(60, k => {
        k.add('glow', new THREE.IcosahedronGeometry(.34, 1), '#ffb830', new THREE.Matrix4().makeScale(1.35, .78, .5)); k.add('glow', new THREE.ConeGeometry(.28, .42, 4), '#ff8a28', Kit.m(-.6, 0, 0, 0, 0, -Math.PI / 2));
        k.box('glow', '#fff4c0', .34, .1, .3, .02, .08, .08); k.box('glow', '#4a2030', .08, .08, .4, .26, .03, 0);
      }),
      puff: new Pool(120, k => k.add('flat', new THREE.IcosahedronGeometry(1, 1), '#ffffff'), { material: new THREE.MeshBasicMaterial({ color: '#cdbfe6', transparent: true, opacity: .2, depthWrite: false }) }),
      pot: new Pool(12, k => { k.cone('flat', '#a86058', 1, .9, 10, 0, -.9, 0, 0, .86); k.cone('flat', '#d08070', 1.05, .2, 10, 0, -.1, 0, 0, 1.05); k.cone('flat', '#ffb060', .7, .05, 10, 0, .08, 0, 0, .7); }),
    };
    this.sparks = new Sparks();
    this.all = Object.values(this.pools);
    for (const p of this.all) this.root.add(p.group);
    this.root.add(this.sparks.pool.group, this.water, this.far, this.roofs);
    this.dog = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.7).translate(0, .78, 0), spriteMaterial(dogUrl), 6);
    this.dog.frustumCulled = false; this.dog.count = 0;
    this.dog.setColorAt(0, new THREE.Color());
    this.root.add(this.dog);

    // The engine paints the glow in the sky; this is the face in the middle of it.
    this.moon = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.ShaderMaterial({
      uniforms: { a: { value: 1 }, sky: { value: new THREE.Color() } }, vertexShader: 'varying vec2 u;void main(){u=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u;uniform float a;uniform vec3 sky;void main(){float sea=smoothstep(.42,.36,length(u-vec2(-.3,.28)))*.16+smoothstep(.3,.25,length(u-vec2(.28,-.05)))*.13+smoothstep(.22,.18,length(u-vec2(-.12,-.45)))*.14+smoothstep(.14,.1,length(u-vec2(.42,.45)))*.12;gl_FragColor=vec4(mix(sky,vec3(1.,.9,.66)*(1.-sea),a),1.);}',
    }));
    this.moon.frustumCulled = false; this.moon.userData.keep = true;
    this.root.add(this.moon);
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#180c24', transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.root.add(this.shade);

    const lights = new Kit(1);
    for (let i = 0; i < 10; i++) this.flames.push(lights.flame(0, -999, 0, 1.6, 6));
    this.flames[0].color.set('#ffe0b8'); this.flames[0].flicker = 0;

    const greatBell = new Kit(3);
    greatBell.cone('flat', '#e8a830', 1.9, .6, 16, 0, -3.6, 0, 0, 1.55); greatBell.cone('flat', '#ffc850', 1.55, 1.6, 16, 0, -3, 0, 0, .95); greatBell.cone('flat', '#ffdc80', .95, .5, 16, 0, -1.4, 0, 0, .4);
    greatBell.cone('flat', '#fff0b0', 1.95, .16, 16, 0, -3.64, 0, 0, 1.95); greatBell.box('flat', '#fff6d0', .16, 1.6, .12, .8, -3, 1.05, -.12, 0, .3); greatBell.ball('flat', '#8a5228', .42, 0, -3.7, 0, 1); greatBell.box('flat', '#6a4a40', 1.6, .5, .5, 0, -.9, 0);
    this.bell.add(weld(greatBell));
    this.root.add(this.bell);
    this.distance();
    this.stage = { group: this.root, view: this.view, mood: { time: .6 }, flames: this.flames, moon: this.halo, shadow: { center: new THREE.Vector3(0, 6, 0), size: 20 } };
  }

  // ── places ──
  private distance(): void {
    const out = new Kit(37);
    out.floor('grass', '#5a6058', 260, 74, 0, 0, -62); out.box('flat', '#8a80a8', 300, 90, 1, 0, -90.2, -25.5);
    for (let r = 0; r < 7; r++) for (let x = -54; x < 54; x += out.range(4.6, 6.6)) {
      if (r > 2 && r < 6 && Math.abs(x + 13) < 6) continue;
      house(out, x, 0, -30 - r * 7.5, out.pick([1, 2, 2, 3]));
    }
    // The town lies on a hill: two streets lower down, seen on the way up.
    for (const [y, z] of [[-10, -24], [-21, -22.5]]) for (let x = -34; x < 34; x += out.range(4.8, 6.4)) house(out, x, y, z, out.pick([1, 2, 2]), 11);
    // The cathedral, far off.
    out.put(-13, 0, -60, 0, () => {
      out.box('stone', '#a498b0', 16, 12, 6, 8, 0, -2); out.gable(16, 6, 5, 12, '#5f5a80', '#a498b0');
      for (let i = 0; i < 6; i++) out.window(1, 3.4, 3 + i * 2.3, 5, 1.1, 0, .3, false);
      for (const a of [-1, 1]) { out.box('stone', '#a498b0', 3.6, 21, 3.6, a * 3.1, 0, 1); out.cone('roof', '#585078', 2.9, 10, 4, a * 3.1, 21, 1, Math.PI / 4); for (const h of [7, 14]) out.box('stone', '#beb2c4', 4, .5, 4, a * 3.1, h, 1); for (const q of [-.8, .8]) out.window(.8, 3, a * 3.1 + q, 16, 2.85, 0, .2, false); }
      out.box('stone', '#a498b0', 3, 14, 2.6, 0, 0, 1); out.add('window', new THREE.CircleGeometry(1.3, 12), new THREE.Color(.1, .8, 1), Kit.m(0, 10, 2.5), true);
    });
    for (const [x, w, h] of [[-60, 44, 13], [0, 50, 9], [62, 46, 15]]) out.add('flat', new THREE.IcosahedronGeometry(1, 3), '#4e5868', new THREE.Matrix4().makeScale(w, h, 8).setPosition(x, 0, -104));
    const town = weld(out, ['flat', 'plank', 'plaster', 'stone', 'grass', 'roof']);
    fade(town, '#5a5298', .42);
    this.far.add(town);
    // Nearer spires and tall houses at both sides: the middle belongs to the climb.
    const mid = new Kit(31);
    for (const [x, h, r] of [[-17, 15, 1.5], [18.5, 19, 1.6], [-27, 22, 1.8], [30, 14, 1.8], [-39, 17, 2], [43, 24, 2]]) {
      mid.cone('stone', '#8c82a0', r, h + 54, 8, x, -54, -15, .3, r * .92);
      for (let y = 3; y < h - 3; y += 6) { mid.cone('stone', '#b0a6c8', r * 1.1, .45, 8, x, y, -15, .3, r * 1.1); mid.window(.7, 1.7, x, y + 2, -15 + r * 1.03, 0, .3, false); }
      mid.cone('stone', '#b0a6c8', r * 1.22, .9, 8, x, h, -15, .3, r * 1.22); mid.cone('roof', mid.pick(['#6f689a', '#9c5450', '#7a6590']), r * 1.45, r * 3.2, 8, x, h + .9, -15);
      mid.box('flat', PALETTE.gold, .1, 1.6, .1, x, h + .9 + r * 3.2, -15); mid.box('flat', PALETTE.gold, .8, .4, .06, x + .35, h + 1.9 + r * 3.2, -15);
    }
    for (let x = -46; x < 47; x += mid.range(4.6, 6)) if (Math.abs(x) > 12) house(mid, x, -9, -18, mid.pick([4, 5, 6, 7]), 50);
    const near = weld(mid, ['flat', 'plank', 'plaster', 'stone', 'roof']);
    fade(near, '#584c8c', .34);
    this.roofs.add(near);
  }

  private raise(look: Look): void {
    if (this.place?.look === look) return;
    if (this.place) { for (const o of [this.place.ground, this.place.crown]) { this.root.remove(o); drop(o); } drop(this.place.tiles[0]); for (const t of this.place.tiles) this.root.remove(t); this.place.ground.userData.glow.texture.dispose(); }
    const season = look.mood.season ?? 'autumn';
    // ── the street ──
    const g = new Kit(23, season);
    g.box('flag', '#b0a2ac', 13.4, 1, 9, 0, -1, -1);
    g.box('stone', '#9a8ca4', 120, 40, 1, 0, -40.3, 5.2); g.box('stone', '#a898b4', 120, .4, 1.3, 0, -.25, 5.2);
    for (let x = -42; x <= 42; x += 6) { g.box('stone', '#b4a6bc', 1, 40, .8, x, -40.3, 5.7); g.box('flat', '#2c2440', 1.6, 2, .1, x + 3, -5.2, 5.75); g.window(1.2, 1.7, x + 3, -5, 5.85, 0, g.pick([.3, 1.6, 1.7])); }
    g.floor('cobble', '#a89aa2', 110, 20, 0, -.02, -4.8);
    for (const s of [-1, 1]) { g.lampPost(s * 14.6, 2.6, 0, 2.6); g.lampPost(s * 24, 2.6, 0, 2.6); for (let x = 21; x < 48; x += 5.2) g.house(s * x, -5, { floors: g.pick([2, 3]), awning: g.pick(PALETTE.cloth), smoke: false }); g.barrel(s * 13, 1.4); g.crate(s * 16.4, 1.6); }
    g.lampPost(-4.9, -2.4, 0, 2.6); g.lampPost(4.9, -2.4, 0, 2.6);
    g.barrel(-3.6, -2.9); g.crate(3.3, -3, 0, 1.1); g.sack(2.2, -3); g.crate(-2.4, -3.1, 0, .8);
    const ground = weld(g, ['flat', 'plank', 'plaster', 'stone', 'flag'], true);
    // ── forty-eight units of the two buildings and what is behind, made to repeat ──
    const k = new Kit(41, season);
    const wall = (q: number, y: number) => k.shade(look.wall[(q + Math.floor(y / 12)) % 2], .02);
    for (const s of [-1, 1]) {
      // The corner the cat can cling to: pale dressed stone.
      const q = s < 0 ? 0 : 1;
      k.box('stone', '#a79ab4', 1.5, TILE, 3.4, s * (FIELD + .75), 0, -1.1);
      for (let y = 0; y < TILE; y += 2) k.box('flat', y % 4 ? '#d8cce0' : '#c4b6d0', y % 4 ? .7 : 1.1, .95, 3.6, s * (FIELD - .02 + (y % 4 ? .35 : .55)), y + .5, -1.1);
      for (let f = 0; f < TILE / 4; f++) {
        const y = f * 4;
        const x = s * (FIELD + 4.1);
        const c = wall(q, y);
        k.box(look.build === 'timber' ? 'plaster' : 'stone', c, 5.4, 4, 4, x, y, -1.4);
        if (look.build === 'timber') {
          for (const b of [0, 3.7]) k.box('flat', look.trim, 5.5, .28, .16, x, y + b, .66);
          for (const b of [-2.6, -.9, .9, 2.6]) k.box('flat', look.trim, .24, 4, .16, x + b, y, .66);
          k.box('flat', look.trim, .2, 3.6, .14, x + (f % 2 ? 1.75 : -1.75), y + .2, .65, 0, 0, f % 2 ? .42 : -.42);
        } else {
          k.box('stone', k.shade('#c0b4cc', .02), 5.8, .4, 4.4, x, y + 3.6, -1.4);
          if (look.build === 'stone') for (const b of [-2.5, 2.5]) k.box('stone', '#b4a8c0', .5, 3.6, .5, x + b, y, .7);
        }
        const panes = look.build === 'timber' ? [f % 2 ? -1.75 : 1.75, 0] : [-1.2, 1.2];
        for (const b of panes) if (k.rand() < .86) {
          k.box('flat', look.trim, 1.3, 1.95, .12, x + b, y + 1, .62);
          k.window(1, 1.6, x + b, y + 1.15, .7, 0, k.rand() < .34 ? .3 : k.range(1.3, 1.9));
          k.box('flat', '#e0c8a8', 1.5, .16, .4, x + b, y + .9, .8);
          if (k.rand() < .35) for (let i = 0; i < 5; i++) k.ball('flat', k.shade(k.pick(season === 'winter' ? ['#7d8a78'] : SEASON_COLORS[season].leaves)), k.range(.16, .28), x + b - .5 + i * .25, y + 1.15, .95);
        }
        if (k.rand() < .3) k.banner(x + s * 1.9, y + .8, .85, k.pick(PALETTE.cloth), .8, 2.3);
        if (k.rand() < .3) { k.box('plank', '#8a5a48', 4, .2, 1.4, x, y + .4, 1.3); for (let i = 0; i < 8; i++) k.box('flat', look.trim, .09, .8, .09, x - 1.9 + i * .54, y + .6, 1.95); k.box('flat', '#e0b080', 4, .1, .14, x, y + 1.4, 1.95); }
      }
    }
    // Behind the climb: quiet towers the colour of the evening, and sky for the rest.
    for (const [x, w] of look.back) for (let y = 0; y < TILE; y += 8) {
      k.box('plaster', look.tone, w, 8, 3, x, y, -8.4);
      k.box('plaster', k.shade(look.tone, 0).offsetHSL(0, 0, .07), w + .5, .45, 3.4, x, y + 7.5, -8.4);
      k.box('plaster', k.shade(look.tone, 0).offsetHSL(0, 0, .03), w + .2, .25, 3.2, x, y + 6.9, -8.4);
      for (const b of w > 3 ? [-.95, .95] : [0]) { k.box('plaster', k.shade(look.tone, 0).offsetHSL(0, 0, -.06), 1.05, 3, .1, x + b, y + 2.3, -6.88); k.window(.72, 2.4, x + b, y + 2.6, -6.8, 0, k.rand() < .3 ? .4 : k.range(1.3, 1.9)); }
    }
    // Ropes and thin poles hold up the ledges; too thin and dark to be stood on.
    for (const x of [-3.6, 3.6]) k.box('flat', '#3c3050', .14, TILE, .14, x, 0, -1.5);
    for (let y = 3; y < TILE; y += 12) { k.box('flat', '#3c3050', 14, .12, .12, 0, y, -1.6); }
    const tile = weld(k, ['flat', 'plank', 'plaster']);
    tile.traverse(o => { o.castShadow = false; });
    const tiles = [tile, tile.clone(), tile.clone(), tile.clone()];
    // ── the top: an arch for the great bell, and the roofs of the two buildings ──
    const c = new Kit(29, season);
    for (const s of [-1, 1]) {
      c.box('stone', '#c8bcd0', 1.2, 8.4, 1.4, s * 3.7, -.5, -1); c.box('stone', '#e0d4e4', 1.6, .5, 1.8, s * 3.7, 5.4, -1);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI / 2 + .16; c.add('stone', new THREE.BoxGeometry(1.25, 1.25, 1.4), i % 2 ? '#d4c8dc' : '#bcb0c8', Kit.m(s * Math.cos(a) * 3.7, 5.9 + Math.sin(a) * 2.6, -1, 0, 0, s * (a + .1))); }
      const x = s * (FIELD + 3.4);
      c.box('stone', '#d0c4d8', 7.4, .6, 5, x, 0, -1);
      c.put(x, 0, -1.2, 0, () => c.gable(7, 4.4, 3.8, .6, look.roof, look.wall[0]));
      c.box('stone', '#a07880', .9, 3.4, .9, x + s * 1.6, 2.4, -1.6); c.box('flat', '#e0c0b0', 1.2, .3, 1.2, x + s * 1.6, 5.8, -1.6);
      c.box('flat', PALETTE.gold, .1, 1.6, .1, x - s * 2.6, 4.6, -1.2); c.ball('flat', PALETTE.gold, .2, x - s * 2.6, 6.3, -1.2, 1);
    }
    c.gable(9.6, 3, 3, 8.8, look.roof, '#d4c8dc'); c.box('flat', PALETTE.gold, .14, 2.6, .14, 0, 11.8, 0); c.box('flat', PALETTE.gold, 1.3, .7, .08, .5, 13.4, 0);
    const crown = weld(c);
    this.place = { ground, tiles, crown, look };
    this.root.add(ground, ...tiles, crown);
    this.stage.group.userData.glow = ground.userData.glow;
    shared.glowMap.value = ground.userData.glow.texture; shared.glowRect.value.copy(ground.userData.glow.rect);
    this.moon.position.set(look.moon[0], look.moon[1], 0);
    this.moon.scale.setScalar(look.moon[2]);
  }

  /** Show this climb. Nothing is built again when only the round is new. */
  begin(climb: Climb, look: Look, keepEye = false): void {
    this.climb = climb;
    this.breed = climb.breed;
    this.raise(look);
    this.top = climb.plan.top ? climb.plan.top - 4.6 : 0;
    const p = this.place!;
    p.crown.visible = this.bell.visible = !!climb.plan.top;
    p.crown.position.y = this.top;
    this.bell.position.set(0, this.top + 7.8, -.6);
    this.woke = 0; this.flash = 0; this.swing = 0; this.squash = 0; this.spin = 0; this.trail = 0;
    this.anchor = 0; this.bounced.clear(); this.trailDog.clear();
    if (!keepEye) this.eye = this.rest();
    this.setMood(look.mood);
    for (const [b, a] of this.actors) a.cat.mesh.visible = b === climb.breed;
  }
  setMood(mood: Partial<Mood>): void {
    this.stage.mood = mood;
    if (world3d.active === this.stage) world3d.setMood(mood);
    const L = lightFor({ ...DEFAULT_MOOD, ...mood });
    this.lit = L.lit; // later windows wake with the bell
    this.water.material.uniforms.sky.value.copy(L.mid).lerp(L.bot, .4);
    (this.moon.material as THREE.ShaderMaterial).uniforms.a.value = Math.min(1, .35 + (mood.time ?? 1)) - (mood.fog ?? 0) * .6 - (mood.rain ?? 0) * .3;
    (this.moon.material as THREE.ShaderMaterial).uniforms.sky.value.copy(L.mid);
    this.shadowAt = -99;
  }
  private actor(breed: Breed) {
    let a = this.actors.get(breed);
    if (!a) {
      const made = cat(breed, { height: SIZE });
      const pivot = made.mesh.children[0];
      const picture = pivot.children[0] as THREE.Mesh;
      // A pale rim keeps every cat readable in front of every wall.
      const rim = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 1.5, SIZE * 1.5), new THREE.ShaderMaterial({
        uniforms: { map: { value: null }, tint: { value: new THREE.Color('#fff0cc') } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'varying vec2 u;uniform sampler2D map;uniform vec3 tint;void main(){vec2 p=vec2(1.1/68.,0.);float a=max(max(texture2D(map,u+p).a,texture2D(map,u-p).a),max(texture2D(map,u+p.yx).a,texture2D(map,u-p.yx).a));if(a<.5)discard;gl_FragColor=vec4(tint,1.);}',
      }));
      rim.position.z = -.03;
      rim.userData.keep = true;
      pivot.add(rim);
      a = { cat: made, rim, picture };
      this.actors.set(breed, a);
      this.root.add(made.mesh);
    }
    return a;
  }

  resize(w: number, h: number): void {
    const aspect = w / h;
    this.tall = Math.max(12.8, (FIELD * 2 + 1.1) / aspect);
    this.dist = this.tall / 2 / Math.tan(FOV * Math.PI / 360);
    this.stage.shadow!.size = Math.max(16, this.tall * .75);
    this.shadowAt = -99;
  }
  /** Where the middle of the picture is while the cat waits at the bottom. */
  private rest(): number { return this.tall * (this.tall > 17 ? .36 : .27); }
  get visible(): number { return this.tall; }

  // ── what happens, felt ──
  feel(e: Event): void {
    const { sparks: s } = this;
    const c = this.climb.cat;
    switch (e.type) {
      case 'leap': this.squash = .34; s.burst(6, e.x, e.y + .1, 3, ['#e8d8c8', '#b8a8b8'], { life: .35, size: .15, pull: 4 }); if (e.id >= 0) this.bounced.set(e.id, this.time); break;
      case 'kick': this.squash = .3; s.burst(8, e.x - c.dir * .4, e.y + .5, 4, ['#fff4d0', '#d8c8e8'], { life: .3, size: .15, pull: 6 }); break;
      case 'hop': this.squash = .26; this.spin = 1; s.burst(9, e.x, e.y + .1, 4.5, ['#ffffff', '#c8e0ff'], { life: .3, size: .13, pull: 0, drag: 3 }); break;
      case 'land': this.squash = -.3; s.burst(5, e.x, e.y + .08, 2.6, ['#d8c8c8', '#a898b0'], { life: .3, size: .13, pull: 2 }); break;
      case 'grab': s.burst(4, e.x + c.wall * .4, e.y + .6, 2, ['#fff0d0'], { life: .25, size: .1 }); this.squash = -.16; break;
      case 'super': s.burst(26, e.x, e.y + .2, 11, ['#ffe070', '#ff7050', '#fff4d8'], { life: .6, size: .22, drag: 2 }); this.kick = -.5; // falls through
      case 'bounce': this.squash = .5; this.spin = 1; this.bounced.set(e.id, this.time); s.burst(10, e.x, e.y + .2, 6, ['#fff2d8', '#ff8070'], { life: .4, size: .17 }); this.kick -= .25; break;
      case 'ring': this.squash = .45; this.spin = 1; this.bounced.set(e.id, this.time); s.burst(18, this.climb.x(e.id), this.climb.y(e.id), 9, ['#ffe890', '#ffb840', '#ffffff'], { life: .5, size: .18, pull: 5, drag: 2 }); this.kick -= .3; this.woke = Math.max(this.woke, .25); break;
      case 'flail': this.squash = .14; s.burst(4, e.x, e.y + .2, 2, ['#a898c8'], { life: .25, size: .1, pull: 0 }); break;
      case 'fish': s.burst(14, e.x, e.y, 7, ['#ffd850', '#fff6c8', '#ff9a38'], { life: .5, size: .17, pull: 6, drag: 2 }); break;
      case 'bump': this.squash = -.4; this.spin = 2; this.kickX = -c.dir * .7; this.kick = .3; s.burst(16, e.x, e.y + .5, 8, ['#ff6a80', '#ffd0a0', '#ffffff'], { life: .45, size: .2 }); break;
      case 'zap': this.flash = 1; s.burst(26, e.x, e.y + .4, 12, ['#ffffff', '#a8d8ff', '#ffe870'], { life: .35, size: .18, drag: 3, pull: 0 }); break;
      case 'crack': s.burst(7, e.x, e.y - .2, 3, ['#e8a050', '#a06030'], { life: .6, size: .17 }); break;
      case 'board': s.burst(8, e.x, e.y - .2, 3, ['#ffffff', '#b8c0e0'], { life: .8, size: .16, pull: 3, drag: 2 }); break;
      case 'saved': case 'splash': for (let i = 0; i < 44; i++) s.add(e.x + (Math.random() - .5) * 1.6, this.climb.water + .3, (Math.random() - .5) * 11, 6 + Math.random() * 13, i % 3 ? '#8ce8f0' : '#ffffff', { life: .9, size: .24, pull: 30, z: 1.9 }); this.kick = .5; break;
      case 'won': this.woke = 1; this.swing = 1; this.kick = .8; this.spin = 1; for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; s.add(e.x, e.y, Math.cos(a) * 17, Math.sin(a) * 17, ['#ffe890', '#ffffff', '#ffb840'][i % 3], { life: .9, size: .3, pull: 0, drag: 2 }); } break;
      default:
    }
  }

  frame(alpha: number, prev: { x: number; y: number }, delta: number, title: boolean, celebrate: number): void {
    this.time += delta;
    const { climb: g, pools: p, time: t } = this;
    const c = g.cat;
    const x = prev.x + (c.x - prev.x) * alpha, y = prev.y + (c.y - prev.y) * alpha;
    this.follow(x, y, delta, title);
    const low = this.eye - this.tall * .62, high = this.eye + this.tall * .62;
    for (const q of this.all) q.begin();
    this.sparks.pool.begin();

    // ── the climb itself ──
    const lamps: [number, number][] = [];
    let dogs = 0;
    const m = new THREE.Matrix4();
    const { items } = g.plan;
    for (let id = 0; id < items.length; id++) {
      const i = items[id];
      if (i.y > high + 12 || i.y + (i.kind === 'pigeon' ? i.a : i.h) < low - 12) continue;
      this.item(g, i, id, low, high, lamps);
      if (i.kind === 'dog' && dogs < 6) {
        const at = g.x(id), next = Math.sign(at - (this.trailDog.get(id) ?? at)) || 1;
        this.trailDog.set(id, at);
        const hop = Math.abs(Math.sin(t * 9 + id)) * .22;
        m.makeScale(-next || 1, 1, 1).setPosition(at, i.y + hop - .08, .45);
        this.dog.setColorAt(dogs, BRIGHT); this.dog.setMatrixAt(dogs++, m);
      }
    }
    this.dog.count = dogs; this.dog.visible = dogs > 0; this.dog.instanceMatrix.needsUpdate = true;

    // ── life in the air ──
    for (let i = 0; i < 9; i++) {
      const flock = i < 5 ? 0 : 1, f = ((t * (flock ? .021 : .03) + flock * .5) % 1);
      const bx = (flock ? 1 - f * 2 : f * 2 - 1) * 52 + (i % 5) * 1.8, by = this.eye + 3 + flock * 3 + Math.sin(t + i) * .5 + Math.abs(i % 5 - 2) * .9;
      const flap = Math.sin(t * 9 + i * 1.7) * .8;
      const s = flock ? -.8 : .8;
      p.bird.add(bx, by, -14, s, .8, .8);
      for (const q of [-1, 1]) p.wing.add(bx, by - .1, -14 + q * .2, .8, .8, .9 * q, 0, undefined, 0, -q * flap);
    }
    if (g.plan.wind) {
      const w = g.gust();
      if (Math.abs(w) > .4 && Math.random() < Math.abs(w) * .4) this.sparks.add(-Math.sign(w) * 8 + (Math.random() - .5) * 6, this.eye + (Math.random() - .5) * this.tall, w * 9, (Math.random() - .5), Math.random() < .3 ? '#ffc070' : '#dff0ff', { life: 1, size: .1, long: 7, pull: 0, drag: 0, z: 1.2 });
    }
    for (const q of this.all) q.end();

    // ── the cat ──
    this.hero(x, y, delta, title, celebrate);
    this.sparks.draw(delta);
    this.sparks.pool.end();

    // ── water, bell, light ──
    this.water.visible = g.plan.flow > 0;
    this.water.position.y = Math.max(-30, g.water);
    const wu = this.water.material.uniforms;
    wu.t.value = t; wu.near.value = Math.max(0, 1 - (y - g.water) / 6);
    this.swing *= Math.exp(-delta * .35);
    this.bell.rotation.z = Math.sin(t * 4.2) * .62 * this.swing + Math.sin(t * .9) * .03;
    this.flash = Math.max(0, this.flash - delta * 5);
    this.woke = g.state === 'won' ? Math.min(3, this.woke + delta * .8) : Math.max(0, this.woke - delta * .3);
    shared.lit.value = this.lit * (g.plan.top ? .72 : .9) + this.woke * .62 + this.flash * .3;
    lamps.sort((a, b) => Math.abs(a[1] - this.eye) - Math.abs(b[1] - this.eye));
    this.flames[0].position.set(x, y + 1, 1.8); this.flames[0].power = 1.7; this.flames[0].radius = 4;
    const f1 = this.flames[1];
    f1.position.set(0, this.top + 5.5, 1.6); f1.radius = 11; f1.power = this.top ? 1.4 + this.woke * 1.4 : 0;
    for (let i = 2; i < 10; i++) { const l = lamps[i - 2]; if (l) this.flames[i].position.set(l[0], l[1], .7); else this.flames[i].position.y = -999; }

    // ── scenery that slides ──
    const { tiles, ground } = this.place!;
    const base = this.top ? ((this.top % TILE) + TILE) % TILE - TILE : 0;
    const first = Math.floor((low - 6 - base) / TILE);
    tiles.forEach((o, i) => { const at = base + (first + i) * TILE; o.position.y = at; o.visible = at < high + 6 && (!this.top || at < this.top - 1) && at + TILE > -1; });
    ground.visible = low < 9;
    const up = Math.max(0, this.eye - this.rest());
    const scale = this.tall / 15.5;
    this.far.position.y = this.eye - 4.6 * scale - 9 * (1 - Math.exp(-up / 70)) * scale - this.rest() * .4;
    this.roofs.position.y = up * .5 - Math.max(0, up - 40) * -.42;
    // Far off and always in view, like a real moon.
    const [mx, my] = this.place!.look.moon;
    const wide = Math.min(1, this.tall * innerWidth / innerHeight / 27);
    this.moon.position.set(mx * (wide < .75 ? .8 : 1), this.eye + my * (wide < .75 ? 1.3 : 1) - (wide < .75 ? 9 : 5), -100);
    this.moon.scale.setScalar(this.place!.look.moon[2]);
const face = world3d.project(this.moon.position); this.halo.x = face.x / innerWidth; this.halo.y = 1 - face.y / innerHeight;

    if (Math.abs(this.eye - this.shadowAt) > 2.5) { this.shadowAt = this.eye; this.stage.shadow!.center.y = this.eye; const lit = shared.lit.value; world3d.setMood({}); shared.lit.value = lit; }
  }
  private readonly halo = { x: .5, y: .5 };
  private readonly trailDog = new Map<number, number>();

  private item(g: Climb, i: Item, id: number, low: number, high: number, lamps: [number, number][]): void {
    const { pools: p, time: t } = this;
    const x = g.x(id), y = g.y(id);
    const since = t - (this.bounced.get(id) ?? -9);
    switch (i.kind) {
      case 'ledge': {
        if (id === 0) return;
        const kinds = this.place!.look.ledges;
        const h = (id * 7 + Math.round(i.y)) % (kinds[0] + kinds[1] + kinds[2]);
        const pool = h < kinds[0] ? p.tile : h < kinds[0] + kinds[1] ? p.beam : p.sill;
        const n = Math.max(1, Math.round(i.w)), w = i.w / n;
        for (let k = 0; k < n; k++) pool.add(x - i.w / 2 + (k + .5) * w, y, 0, w, 1, 1);
        this.crest(x, y, 0, i.w);
        for (const a of [-1, 1]) this.brace(x + a * (i.w / 2 - .5), y);
        if (id % 2 === 0 || i.w > 5) { const lx = x + (id % 4 ? 1 : -1) * (i.w / 2 - .9); p.lamp.add(lx, y - .5, .35); this.sparks.pool.add(lx, y - 1.02, .35, .28, .36, .28, 0, FLAME); lamps.push([lx, y - .9]); }
        break;
      }
      case 'awning': { const dip = since < .8 ? Math.sin(since * 22) * Math.exp(-since * 6) * .5 : 0; p.awning.add(x, y - dip * .3, 0, i.w, 1 + Math.max(-.6, dip * 1.6), 1); lamps.push([x, y - .8]); break; }
      case 'line': {
        const on = g.cat.on === id;
        const n = 8;
        const bend = (at: number) => { const u = (at - x) / (i.w / 2); let d = -.16 * (1 - u * u); if (on) d -= .34 * Math.max(0, 1 - Math.abs(at - g.cat.x) / (i.w * .5)); if (since < 1) d += Math.sin(since * 26) * Math.exp(-since * 5) * .4 * (1 - u * u); return d; };
        for (let k = 0; k < n; k++) { const a = x - i.w / 2 + k * i.w / n, b = a + i.w / n; const ya = y + bend(a) + .1, yb = y + bend(b) + .1; this.sparks.pool.add((a + b) / 2, (ya + yb) / 2 - .05, .22, Math.hypot(b - a, yb - ya) + .03, .13, .12, Math.atan2(yb - ya, b - a), CORD); }
        const c = Math.floor(i.w / 1.15);
        for (let k = 0; k < c; k++) { const a = x - i.w / 2 + (k + .5) * i.w / c; p.cloth.add(a, y + bend(a) + .02, -.1, 1, .8 + (k * 7 % 4) * .12, 1, Math.sin(t * 1.6 + k + id) * .07, CLOTHS[(k + id) % CLOTHS.length], 0, Math.sin(t * 2 + k * 1.3) * .16 + g.gust() * .1); }
        for (const a of [-1, 1]) this.rope(x + a * i.w / 2, y + .9, -.1, .13, 1.4, 0);
        break;
      }
      case 'crumble': {
        const mark = g.mark[id], age = g.t - mark;
        if (!mark) { p.crumble.add(x, y, 0, i.w, 1, 1); break; }
        if (age < CRACK) p.crumble.add(x + Math.sin(t * 70) * .05, y - .05, 0, i.w, 1, 1, Math.sin(t * 55) * .02);
        else { const f = (age - CRACK) / 60; if (f < 1.2) p.crumble.add(x, y - 18 * f * f, 0, i.w, 1, 1, f * .7); else if (age > CRACK + 122) { const s = Math.min(1, (age - CRACK - 122) / 18); p.crumble.add(x, y, 0, i.w * s, s, s); } }
        break;
      }
      case 'ice': { const n = Math.max(1, Math.round(i.w / 1.2)); for (let k = 0; k < n; k++) p.ice.add(x - i.w / 2 + (k + .5) * i.w / n, y, 0, i.w / n, 1, 1); for (const a of [-1, 1]) this.brace(x + a * (i.w / 2 - .5), y); if (id % 2) lamps.push([x, y - .8]); break; }
      case 'iron': {
        const q = g.charge(id);
        const hot = q === 2 ? 1 : q * (.5 + .5 * Math.sin(t * (10 + q * 30)));
        p.iron.add(x, y, 0, i.w, 1, 1, 0, TINT.setRGB(.55 + hot * .7, .6 + hot * .6, .85 + hot * .2)); this.sparks.pool.add(x, y - .02, .72, i.w, .1, .1, 0, TINT);
        if (q > 0 && q < 2 && Math.random() < q * .5) this.sparks.add(x + (Math.random() - .5) * i.w, y + .1, (Math.random() - .5) * 3, 3 + Math.random() * 4, '#bfe4ff', { life: .3, size: .1 });
        if (q === 2) { if (Math.random() < .5) this.flash = Math.max(this.flash, .5); for (let k = 0; k < 6; k++) this.sparks.add(x + i.w * .42 + Math.sin(k * 5 + g.t) * .5, y + 1 + k * 2.2, 0, 0, k % 2 ? '#ffffff' : '#9ad0ff', { life: .09, size: .34, pull: 0, z: .1, long: .7 }); this.sparks.add(x + (Math.random() - .5) * i.w, y + .15, 0, 5, '#fff2a0', { life: .2, size: .2 }); }
        break;
      }
      case 'block': { const n = Math.max(1, Math.round(i.h)), h = i.h / n; for (let k = 0; k < n; k++) if (y - k * h > low - 2 && y - (k + 1) * h < high + 2) p.block.add(x, y - k * h, 0, i.w, h, 1); p.bar.add(x, y - .12, 0, i.w * 1.12, .24, 1.95, 0, COPING); this.crest(x, y, .24, i.w * 1.12); break; }
      case 'thorn': { const across = i.h >= i.w; const n = Math.max(1, Math.round((across ? i.h : i.w) / .9)); for (let k = 0; k < n; k++) p.thorn.add(x, y + k * i.h / n, .4, 1.15, i.h / n, 1.15); break; }
      case 'pigeon': {
        const gone = !g.firm(id), age = (g.t - g.mark[id]) / 60;
        const ay = gone ? y + i.a * Math.max(0, 1 - (age - 3) * .2) : y, ax = gone ? x : x;
        if (gone) { const f = Math.min(1, Math.max(0, (g.t - g.mark[id] - (i.a / 5.4 * 60 + 104)) / 100)); const hx = i.x + i.b, hy = i.y + i.a; this.bird(hx + (i.x - hx) * f, hy + (i.y - hy) * f + Math.sin(f * Math.PI) * 1.5 - .1, .2, 12, i.x < hx ? -1 : 1, id); break; }
        this.bird(ax, ay, .2, g.mark[id] ? 14 : 3, ax > 0 ? -1 : 1, id);
        break;
      }
      case 'arm': { p.arm.add(x, y, 0, i.w, 1, 1); break; }
      case 'gear': { p.gear.add(i.x, i.y - .2, -1.1, i.a + .1, i.a + .1, 1.6, -g.t / 60 * i.b * Math.PI * 2); lamps.push([i.x, i.y]); break; }
      case 'smoke': {
        p.pot.add(i.x, i.y + .35, 0, i.w * .42, 1.2, i.w * .42); lamps.push([i.x, i.y + .4]);
        const n = Math.round(i.h * 2);
        for (let k = 0; k < n; k++) { const a = (k / n + t * .42 * 6 / i.h) % 1; const s = (.35 + a * .5) * i.w * .5 * Math.min(1, (1 - a) * 5); p.puff.add(i.x + Math.sin(k * 2.4 + a * 5) * i.w * .22, i.y + a * i.h, Math.cos(k * 3.1) * .4 - .2, s, s, s, k); }
        break;
      }
      case 'bell': {
        const a = g.swing(id) + (since < 1.4 ? Math.sin(since * 17) * Math.exp(-since * 2.6) * .5 : 0);
        const s = since < .3 ? 1.25 - since : 1;
        p.ring.add(x, y, 0, s, s, s, a);
        this.rope(i.x, i.y, 0, .1, i.a - .5, g.swing(id));
        lamps.push([x, y]);
        break;
      }
      case 'fish': if (!g.mark[id]) p.fish.add(x, y + Math.sin(t * 2.6 + id) * .12, .3, 1.15, 1.15, 1.15, Math.sin(t * 2 + id) * .15, undefined, Math.sin(t * 1.9 + id) * .7); break;
      default:
    }
  }
  /** The bright edge that says "you can stand here". */
  private crest(x: number, y: number, z: number, w: number): void { this.sparks.pool.add(x, y - .03, z + .74, w, .1, .1, 0, CREST); }
  private brace(x: number, y: number): void {
    this.pools.bar.add(x, y - .9, -.4, .14, .8, .14, 0, BRACKET);
    this.pools.bar.add(x, y - .95, 0, .11, .95, .11, 0, BRACKET, 0, -.75);
  }
  private rope(x: number, y: number, z: number, thick: number, long: number, turn: number): void {
    this.pools.bar.add(x + Math.sin(turn) * long / 2, y - Math.cos(turn) * long / 2, z, thick, long, thick, turn, HEMP);
  }
  private bird(x: number, y: number, z: number, beat: number, dir: number, id: number): void {
    const { pools: p, time: t } = this;
    const flap = beat > 5 ? Math.sin(t * beat * 1.6) * .9 : Math.sin(t * 2 + id) * .08 + .1;
    p.bird.add(x, y - .02, z, dir * 1.15, 1.05, 1.15, 0, LIT);
    this.crest(x, y, 0, 1.5);
    for (const q of [-1, 1]) p.wing.add(x - dir * .1, y - .25, z + q * .3, 1.4, 1, 1.3 * q, 0, LIT, 0, -q * flap);
  }

  private hero(x: number, y: number, delta: number, title: boolean, celebrate: number): void {
    const g = this.climb, c = g.cat;
    const a = this.actor(this.breed);
    const { mesh } = a.cat;
    mesh.visible = g.state !== 'lost';
    const side = c.dir > 0 ? 'east' : 'west';
    const riding = c.on >= 0 && ['pigeon', 'arm'].includes(g.plan.items[c.on].kind);
    let tilt = 0;
    if (celebrate > 0 && c.on >= 0) a.cat.pose('sit', 'south', delta);
    else if (c.wall) a.cat.pose(c.vy > 1 ? 'walk' : 'stand', c.wall > 0 ? 'east' : 'west', delta, 16);
    else if (c.on >= 0) a.cat.pose(c.vx && !c.dazed ? 'walk' : 'stand', side, delta, 15);
    else a.cat.pose('walk', side, delta, 5);
    if (c.wall) tilt = c.wall * Math.PI / 2;
    else if (c.on < 0 && !title) tilt = Math.max(-.6, Math.min(.65, c.vy * .036)) * c.dir;
    if (this.spin > 0) { this.spin = Math.max(0, this.spin - delta * 2.6); if (c.on >= 0 || c.wall) this.spin = 0; tilt += c.dir * (1 - this.spin) * (this.spin > 0 ? 1 : 0) * -Math.PI * 2 * (this.spin > 0 ? 1 : 0); }
    if (c.dazed && c.on >= 0) tilt = Math.sin(this.time * 24) * .12;
    this.tilt = Math.abs(tilt - this.tilt) > 2 ? tilt : this.tilt + (tilt - this.tilt) * Math.min(1, delta * 26);
    a.cat.tilt(this.tilt);
    this.squash *= Math.exp(-delta * 11);
    const s = this.squash + (riding ? Math.sin(this.time * 8) * .03 : 0);
    // Against a wall the cat's long side is up: stretch along the wall.
    const tallness = 1 + s, wide = 1 - s * .6;
    mesh.scale.set(c.wall ? tallness : wide, c.wall ? wide : tallness, 1);
    // On a wall the paws touch the stone and the body lies along it.
    mesh.position.set(c.wall ? x + c.wall * .42 : x, c.wall ? y + .62 : y, .95);
    if (c.wall) { const off = a.cat.mesh.children[0].position.y; mesh.position.x -= c.wall * off; mesh.position.y -= off * .8; }
    const blink = c.safe > 0 && Math.floor(this.time * 14) % 2 === 0;
    a.picture.visible = !blink;
    a.rim.material.uniforms.map.value = (a.picture.material as THREE.MeshLambertMaterial).map;
    a.rim.material.uniforms.tint.value.set(c.hops > 0 || c.on >= 0 || c.wall ? '#fff0cc' : '#a898c8');
    // The spot below: how high am I, and where will I come down?
    let under = -99;
    for (let id = 0; id < g.plan.items.length; id++) { const i = g.plan.items[id]; if (i.y > y + .1 || i.y < y - 12 || i.w === 0 || ['smoke', 'thorn', 'gear', 'dog'].includes(i.kind) || Math.abs(g.x(id) - x) > i.w / 2 + .3 || !g.firm(id)) continue; const top = g.y(id); if (top <= y + .1 && top > under) under = top; }
    this.shade.visible = under > -90 && !c.wall && g.state !== 'lost';
    const k = Math.max(.35, 1 - (y - under) * .1);
    this.shade.position.set(x, under + .03, .5); this.shade.scale.set(.85 * k, 1, .42 * k);
  }

  private follow(x: number, y: number, delta: number, title: boolean): void {
    const g = this.climb, c = g.cat;
    const T = this.tall;
    // The picture climbs when the cat has found its feet, and never lets it leave.
    if (c.on >= 0 || c.wall) this.anchor = y; else if (y < this.anchor || c.vy > 15) this.anchor = y;
    let want = Math.max(this.rest(), this.anchor + T * .15);
    want = Math.max(want, y - T * .2);
    if (this.top) want = Math.min(want, this.top + (g.state === 'won' ? 5.6 : 4.4));
    if (title) want = this.rest() + Math.sin(this.time * .3) * .25;
    const stiff = y > this.eye + T * .2 || y < this.eye - T * .24 ? 7 : 3.4;
    const k = 1 - Math.exp(-delta * stiff);
    this.speed += (want - this.eye - this.speed) * Math.min(1, delta * 14);
    this.eye += this.speed * k;
    this.kick *= Math.exp(-delta * 9); this.kickX *= Math.exp(-delta * 9);
    const wob = Math.sin(this.time * 55) * this.shake;
    const close = title ? .9 : g.state === 'won' ? .84 : 1;
    this.trail += (close - this.trail) * (this.trail ? 1 - Math.exp(-delta * 3) : 1);
    const d = this.dist * this.trail;
    const lean = this.tall > 18 ? 0 : x * .1;
    this.view.target.set(lean + this.kickX * wob, this.eye + this.kick * this.shake * (1 + wob * .3), 0);
    this.view.position.set(lean * 2.2 + (title ? Math.sin(this.time * .16) * 3.5 : 0), this.view.target.y + d * .1, d);
  }
}
const CLOTHS = ['#ffffff', '#ff9a90', '#90ccff', '#ffd880', '#a8f0a0', '#e8a8f8'].map(c => new THREE.Color(c).multiplyScalar(1.7));
const BRIGHT = new THREE.Color(1.9, 1.8, 1.7);
const LIT = new THREE.Color(1.5, 1.5, 1.5);
const TINT = new THREE.Color();

/** A distant house: a box, a roof, a chimney and a few windows, most of them asleep. */
function house(k: Kit, x: number, y: number, z: number, floors: number, deep = 0): void {
  const w = k.range(4, 5.6), d = k.range(3.4, 4.4), h = 1.5 + floors * 1.7;
  const turned = k.rand() < .4;
  const wall = k.shade(k.pick(PALETTE.plaster));
  k.put(x, y, z, turned ? Math.PI / 2 : 0, () => { k.box('plaster', wall, turned ? d : w, h + 3 + deep, turned ? w : d, 0, -3 - deep, 0); k.gable(turned ? d : w, turned ? w : d, k.range(2.4, 3.6), h, k.shade(k.pick(PALETTE.roof)), wall, .35); k.box('stone', '#7a6472', .6, 2.6, .6, w * .22, h + 1, -.3); });
  for (let f = 0; f < floors; f++) for (const i of [-1, 1]) if (k.rand() < .9) k.window(.75, 1, x + i * w * .24, y + 1.3 + f * 1.7, z + (turned ? w / 2 : d / 2) + .08, 0, k.rand() < .45 ? k.range(.2, .6) : k.range(1, 2));
}
