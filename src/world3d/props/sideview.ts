import Phaser from 'phaser';
import * as THREE from 'three';
import { DPR } from '../../utils/constants';
import { world3d, type BoardView, type Stage } from '../engine';
import type { Kit, Tint } from '../kit';
import { PALETTE } from '../kit';
import { lightFor, DEFAULT_MOOD, type Mood } from '../mood';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shared, surfaces } from '../materials';

/**
 * Help for scenes that are seen from the side. The game plane is upright here:
 * X runs along the screen, Y is height, and z = 0 is where the sprites live.
 */
export class SideBoard {
  readonly view: BoardView;
  readonly sin: number;
  readonly cos: number;
  /** (x, y) is the game position of the world origin; a small pitch shows a sliver of every top. */
  constructor(readonly unit: number, x: number, y: number, pitch = .2) {
    this.view = { kind: 'board', unit, x, y, pitch };
    this.sin = Math.sin(pitch);
    this.cos = Math.cos(pitch);
    this.homeX = x;
    this.homeY = y;
  }
  readonly homeX: number;
  readonly homeY: number;
  x(gameX: number): number { return (gameX - this.homeX) / this.unit; }
  /** Height that lands on this game y, for something standing at depth z. */
  y(gameY: number, z = 0): number { return ((this.homeY - gameY) / this.unit + z * this.sin) / this.cos; }
  /** Depth on the floor that lands on this game y. */
  z(gameY: number): number { return (gameY - this.homeY) / (this.unit * this.sin); }
  w(pixels: number): number { return pixels / this.unit; }
  h(pixels: number): number { return pixels / (this.unit * this.cos); }
}

/**
 * Draw the stage straight after each Phaser frame, looking exactly where the
 * scene's camera looks (scroll and shake included). `origin` is the game-world
 * position of the 3D origin at this moment.
 */
export function driveStage(scene: Phaser.Scene, stage: Stage, origin: () => { x: number; y: number }): void {
  const view = stage.view as BoardView;
  const camera = scene.cameras.main;
  stage.driven = true;
  const draw = () => {
    if (world3d.active !== stage) return;
    const o = origin();
    const m = (camera as unknown as { matrix: Phaser.GameObjects.Components.TransformMatrix }).matrix;
    view.x = (m.a * (o.x - camera.scrollX) + m.tx) / DPR;
    view.y = (m.d * (o.y - camera.scrollY) + m.ty) / DPR;
    world3d.step();
  };
  scene.game.events.on(Phaser.Core.Events.POST_RENDER, draw);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.game.events.off(Phaser.Core.Events.POST_RENDER, draw));
}

const SCREEN = 'uniform float z;varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,z,1.);}';
const NOISE = `float hs(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}`;

function screen(depth: number, uniforms: Record<string, THREE.IUniform>, fragmentShader: string, transparent: boolean): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...uniforms, z: { value: (depth - 1) / 159 * 2 - 1 } }, vertexShader: SCREEN, fragmentShader, transparent, depthWrite: !transparent,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Sky for board views, which the engine draws without one, and thin veils of
 * evening air between layers so that far things stay far.
 */
export class Air {
  readonly group = new THREE.Group();
  /** Game position and radius of the moon, and the horizon's game y. */
  readonly moon = { x: 285, y: 150, r: 26 };
  horizon = 420;
  private readonly top = new THREE.Color();
  private readonly mid = new THREE.Color();
  private readonly low = new THREE.Color();
  private readonly fog = new THREE.Color();
  private readonly at = new THREE.Vector4();
  private readonly shape = new THREE.Vector3();
  private readonly night = { value: 0 };
  private readonly made: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];

  constructor() {
    this.make(screen(159.5, {
      top: { value: this.top }, mid: { value: this.mid }, low: { value: this.low }, moon: { value: this.at }, shape: { value: this.shape }, night: this.night, t: shared.time,
    }, `varying vec2 u;uniform vec3 top,mid,low,shape;uniform vec4 moon;uniform float night,t;${NOISE}
void main(){vec2 p=vec2(u.x*shape.x,u.y);float k=clamp((u.y-shape.y)/max(.2,1.-shape.y),0.,1.);
vec3 s=mix(low,mid,smoothstep(0.,.42,k));s=mix(s,top,smoothstep(.3,1.,k));
float cl=ns(p*vec2(1.6,11.)+vec2(t*.02,0.))*.6+ns(p*vec2(6.,24.)+vec2(t*.03,3.))*.4;cl=smoothstep(.52,.74,cl);
float md=length(p-vec2(moon.x*shape.x,moon.y));
vec2 g=floor(p*420.);float star=step(.9972,hs(g))*night*(1.-cl)*smoothstep(.1,.5,k)*(.55+.45*sin(t*1.5+hs(g+2.)*40.));
s+=vec3(.8,.85,1.)*star*hs(g+3.);
if(moon.w>0.){float disc=smoothstep(moon.z,moon.z-.0025,md);vec2 q=(p-vec2(moon.x*shape.x,moon.y))/moon.z;
 float sea=smoothstep(.45,.62,ns(q*2.3+7.))*.16+smoothstep(.55,.6,ns(q*4.7+2.))*.08;
 s+=moon.w*vec3(.42,.36,.46)*exp(-md*7.)*.7;s=mix(s,vec3(1.,.93,.74)*(1.-sea),disc*moon.w);}
s=mix(s,mix(low*1.1,mid*1.3,k),cl*.55);
gl_FragColor=vec4(s,1.);}`, false));
  }

  private make(mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>): void { this.made.push(mesh); this.group.add(mesh); }

  /** Air in front of everything further than `depth`; `bottom` is how thick it lies at the foot of the screen. */
  veil(depth: number, top: number, bottom: number): void {
    const mesh = screen(depth, { fog: { value: this.fog }, a: { value: new THREE.Vector2(top, bottom) }, shape: { value: this.shape } },
      'varying vec2 u;uniform vec3 fog,shape;uniform vec2 a;void main(){gl_FragColor=vec4(fog,mix(a.y,a.x,smoothstep(shape.y-.25,shape.y+.3,u.y)));}', true);
    mesh.renderOrder = -depth;
    this.make(mesh);
  }

  /** Match the hour. Call again whenever the mood changes. */
  light(change: Partial<Mood>): void {
    const mood = { ...DEFAULT_MOOD, ...change };
    const L = lightFor(mood);
    this.top.copy(L.top); this.mid.copy(L.mid); this.low.copy(L.bot); this.fog.copy(L.fog);
    this.night.value = L.night;
    this.at.w = Math.min(1, Math.max(0, (mood.time - .4) / .25)) * (1 - mood.fog * .5);
  }

  /** Follow the window: the moon and horizon are given in game coordinates. */
  update(): void {
    const m = world3d.toWindow(this.moon.x, this.moon.y);
    const e = world3d.toWindow(this.moon.x + this.moon.r, this.horizon);
    this.at.set(m.x / window.innerWidth, 1 - m.y / window.innerHeight, (e.x - m.x) / window.innerHeight, this.at.w);
    this.shape.set(window.innerWidth / window.innerHeight, 1 - e.y / window.innerHeight, 0);
  }

  dispose(): void { for (const m of this.made) m.material.dispose(); }
}

/** Pull a layer's own colours towards the evening, so it sits behind the game. */
export function fade(group: THREE.Object3D, tint: Tint, amount: number): void {
  const to = new THREE.Color(tint);
  group.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.name === 'window' || mesh.name === 'glow' || mesh.name === 'smoke') return;
    mesh.castShadow = false;
    const c = mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (!c) return;
    for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) + (to.r - c.getX(i)) * amount, c.getY(i) + (to.g - c.getY(i)) * amount, c.getZ(i) + (to.b - c.getZ(i)) * amount);
  });
}

/**
 * Finish a Kit whose lamps are not wanted, giving up the grain of wood and
 * plaster: on small or far things nobody sees it, and it saves draw calls.
 */
export function finishPlain(kit: Kit, plain: string[] = ['plank', 'plaster', 'flat']): THREE.Group {
  const group = kit.finish();
  (group.userData.glow as { texture: THREE.Texture }).texture.dispose();
  delete group.userData.glow;
  const meshes = group.children.filter(o => plain.includes(o.name)) as THREE.Mesh[];
  if (meshes.length) {
    const one = new THREE.Mesh(mergeGeometries(meshes.map(m => m.geometry)), surfaces().flat);
    one.name = 'flat';
    one.castShadow = one.receiveShadow = true;
    for (const m of meshes) { group.remove(m); m.geometry.dispose(); }
    group.add(one);
  }
  return group;
}

/** A house for the distance: the same shape as the Kit's, for a twentieth of the triangles. */
export function farHouse(kit: Kit, x: number, y: number, z: number, w = kit.range(3, 4.6), floors = kit.pick([1, 2, 2, 3])): void {
  const d = kit.range(3, 4);
  const h = 1.5 + floors * 1.6;
  const turned = kit.rand() < .4;
  kit.put(x, y, z, turned ? Math.PI / 2 : 0, () => {
    const wall = kit.shade(kit.pick(PALETTE.plaster));
    kit.box('plaster', wall, turned ? d : w, h + 6, turned ? w : d, 0, -6, 0);
    kit.gable(turned ? d : w, turned ? w : d, kit.range(2, 3), h, kit.shade(kit.pick(PALETTE.roof)), wall, .35);
    kit.box('stone', '#7a6472', .55, 2.4, .55, w * .22, h + .8, -.3);
  });
  for (let f = 0; f < floors; f++) for (let i = -1; i <= 1; i += 2) if (kit.rand() < .8) kit.window(.62, .85, x + i * w * .24, y + 1.2 + f * 1.6, z + (turned ? w / 2 : d / 2) + .06, 0, kit.range(.3, 1.9));
  kit.box('flat', PALETTE.timber, w + .06, .16, .1, x, y + 2.5, z + d / 2 + .04);
}

/** The town's cathedral, seen from far off: two towers, a long nave and a rose window. */
export function cathedral(kit: Kit, x: number, y: number, z: number, s = 1): void {
  kit.put(x, y, z, 0, () => {
    const stone = '#a498b0';
    kit.box('stone', stone, 13, 13, 6, 6, -4, -2);
    kit.gable(13, 6, 4.5, 9, '#5f5a80', stone, .4);
    // The nave runs along X behind the two towers, which face the player.
    for (let i = 0; i < 5; i++) { kit.window(.9, 3.2, 3.2 + i * 2, 3, 1.05, 0, .3, false); kit.box('stone', '#8a7f98', .5, 9, .9, 2.2 + i * 2, 0, 1.2); }
    for (const a of [-1, 1]) kit.put(a * 3, 0, 0, 0, () => {
      kit.box('stone', kit.shade(stone, .02), 3.4, 21, 3.4, 0, -4, 1);
      for (const h of [6, 12]) kit.box('stone', '#beb2c4', 3.8, .4, 3.8, 0, h, 1);
      for (const q of [-.7, .7]) { kit.window(.7, 2.6, q, 13, 2.74, 0, .2, false); kit.window(.6, 1.8, q, 8, 2.74, 0, .5, false); }
      kit.cone('roof', '#585078', 2.7, 9, 4, 0, 17, 1, Math.PI / 4);
      for (const b of [-1, 1]) for (const c of [-1, 1]) kit.cone('stone', '#beb2c4', .4, 2.4, 4, b * 1.5, 17, 1 + c * 1.5, Math.PI / 4);
      kit.box('flat', PALETTE.gold, .12, 1.8, .12, 0, 25.6, 1); kit.box('flat', PALETTE.gold, .8, .12, .12, 0, 26.6, 1);
    });
    kit.box('stone', stone, 3, 12, 2.6, 0, -4, 1);
    kit.gable(3, 2.6, 2, 8, '#5f5a80', stone, .2);
    kit.add('window', new THREE.CircleGeometry(1.15, 12), new THREE.Color(.1, .8, 1), new THREE.Matrix4().setPosition(0, 5.8, 2.4), true);
    kit.box('flat', '#3a2834', 1.5, 2.6, .1, 0, 0, 2.36);
  }, s);
}

/** Soft round patches on the floor that follow the pieces: contact shadows, warnings and a shine under a prize. */
export class Patches {
  readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly c = new THREE.Color();
  private used = 0;
  constructor(readonly size: number) {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 u;varying vec3 c;void main(){u=uv*2.-1.;c=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u;varying vec3 c;void main(){float r=length(u);if(r>1.)discard;float rim=smoothstep(.72,.8,r)*(1.-smoothstep(.92,1.,r));float lum=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*(1.+rim*.9),lum<.05?.5*(1.-r*r):.38*(1.-r*.6)+rim*.55);}',
    }), size);
    this.mesh.setColorAt(0, this.c.set('#000'));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  begin(): void { this.used = 0; }
  add(x: number, y: number, z: number, w: number, d: number, tint: THREE.Color): void {
    if (this.used >= this.size) return;
    this.m.makeRotationX(-Math.PI / 2).scale(SCALE.set(w, d, 1)).setPosition(x, y, z);
    this.mesh.setMatrixAt(this.used, this.m);
    this.mesh.setColorAt(this.used++, tint);
  }
  end(): void {
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
  dispose(): void { (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
const SCALE = new THREE.Vector3();
