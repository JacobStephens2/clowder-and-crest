import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAX_FLAMES, shared } from '../../../src/world3d/materials';
import type { Breed } from './rules';

/** Animals and moving props. Many of a kind are one draw call. Everything faces +X and stands on 0. */
let paint: THREE.MeshLambertMaterial | null = null;
export function actorPaint(): THREE.MeshLambertMaterial {
  if (paint) return paint;
  // Nudged towards the camera, so an eave in front never hides a paw.
  const m = paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -60000 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uGlow: shared.glowMap, uGlowRect: shared.glowRect, uLamp: shared.lampPower, uFlameP: shared.flamePos, uFlameC: shared.flameColor });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;varying vec3 vWN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
vec4 wp=vec4(transformed,1.);vec3 wn0=objectNormal;
#ifdef USE_INSTANCING
wp=instanceMatrix*wp;wn0=mat3(instanceMatrix)*wn0;
#endif
vWP=(modelMatrix*wp).xyz;vWN=mat3(modelMatrix)*wn0;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP;varying vec3 vWN;uniform float uLamp;uniform sampler2D uGlow;uniform vec4 uGlowRect;uniform vec4 uFlameP[${MAX_FLAMES}];uniform vec3 uFlameC[${MAX_FLAMES}];`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
vec3 wn=normalize(vWN)*(gl_FrontFacing?1.:-1.);vec4 gl=texture2D(uGlow,(vWP.xz-uGlowRect.xy)*uGlowRect.zw);
vec3 warm=gl.rgb*gl.rgb*2.6*uLamp+vec3(.34,.31,.40);
for(int i=0;i<${MAX_FLAMES};i++){vec3 d=uFlameP[i].xyz-vWP;float r=length(d)/uFlameP[i].w;if(r<1.){float q=1.-r;warm+=uFlameC[i]*q*q*(.5+.5*max(0.,dot(wn,normalize(d))));}}
totalEmissiveRadiance+=diffuseColor.rgb*warm;`);
  };
  return m;
}
type V3 = [number, number, number];
class Clay {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: string, [x, y, z]: V3, [sx, sy, sz]: V3 = [1, 1, 1], [rx, ry, rz]: V3 = [0, 0, 0]): this {
    let k = g.index ? g.toNonIndexed() : g;
    k = k.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    const c = new THREE.Color(color);
    const n = k.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    k.setAttribute('color', new THREE.BufferAttribute(a, 3));
    k.deleteAttribute('uv');
    this.parts.push(k);
    return this;
  }
  ball(color: string, r: number, at: V3, stretch: V3 = [1, 1, 1], turn: V3 = [0, 0, 0], detail = 1): this { return this.add(new THREE.IcosahedronGeometry(r, detail), color, at, stretch, turn); }
  box(color: string, size: V3, at: V3, turn: V3 = [0, 0, 0]): this { return this.add(new THREE.BoxGeometry(...size), color, at, [1, 1, 1], turn); }
  cone(color: string, r: number, h: number, at: V3, turn: V3 = [0, 0, 0], sides = 4, top = 0): this { return this.add(new THREE.CylinderGeometry(top, r, h, sides), color, at, [1, 1, 1], turn); }
  done(): THREE.BufferGeometry { const g = mergeGeometries(this.parts); g.computeVertexNormals(); return g; }
}

const COATS: Record<Breed, { fur: string; light: string; dark: string; ear: string; eye: string; mark: 'stripes' | 'spots' | 'points' | 'bib' | 'plain' | 'ruff'; big?: number }> = {
  wildcat: { fur: '#c48a52', light: '#f2dcb4', dark: '#6b4028', ear: '#e59a86', eye: '#b8f060', mark: 'stripes' },
  russian_blue: { fur: '#8496b8', light: '#a9b8d2', dark: '#66779a', ear: '#c79fb4', eye: '#8dff9a', mark: 'plain' },
  tuxedo: { fur: '#343045', light: '#fbf6ee', dark: '#24202f', ear: '#d58f9c', eye: '#ffe45c', mark: 'bib' },
  maine_coon: { fur: '#a85a30', light: '#f0cfa0', dark: '#5c2f22', ear: '#d98f7a', eye: '#ffd24a', mark: 'ruff', big: 1.12 },
  siamese: { fur: '#f3e4c8', light: '#fff6e4', dark: '#5a4038', ear: '#6b4a42', eye: '#63ccff', mark: 'points' },
  bengal: { fur: '#e8a03c', light: '#fff0cc', dark: '#7a3f1c', ear: '#e59a76', eye: '#7dffb0', mark: 'spots' },
};
export const coat = (b: Breed) => COATS[b];
/** Big head, big ears, small body: she must read as a cat from above, at the size of a thumbnail. */
export function catBody(b: Breed): THREE.BufferGeometry {
  const k = COATS[b]; const c = new Clay(); const mask = k.mark === 'points' ? k.dark : k.fur;
  c.ball(k.fur, .2, [-.06, .32, 0], [1.45, .92, 1.02]);
  c.ball(k.light, .15, [.1, .28, 0], [.95, .95, 1.02]);
  c.ball(k.fur, .235, [.27, .5, 0], [.95, .9, 1.12]);
  c.ball(k.light, .1, [.46, .43, 0], [.8, .7, 1.25]);
  c.box('#e88a94', [.05, .045, .07], [.545, .47, 0]);
  for (const s of [-1, 1]) {
    c.cone(k.mark === 'points' ? k.dark : k.fur, .125, .25, [.24, .74, s * .15], [s * .28, Math.PI / 4, .1]);
    c.cone(k.ear, .075, .17, [.275, .735, s * .152], [s * .28, Math.PI / 4, .1]);
    c.ball(k.eye, .058, [.45, .53, s * .115], [.55, 1.15, 1]);
    c.box('#140c1c', [.03, .085, .028], [.483, .53, s * .118]);
    c.box(k.light, [.02, .016, .22], [.47, .43, s * .22], [0, s * .3, 0]);
  }
  if (k.mark === 'points') { c.ball(mask, .13, [.4, .47, 0], [.75, .8, 1.15]); }
  if (k.mark === 'bib') { c.ball(k.light, .1, [.44, .42, 0], [1, .9, 1.35]); c.box(k.light, [.12, .02, .05], [.38, .69, 0], [0, 0, -.55]); }
  if (k.mark === 'ruff') { c.ball(k.light, .23, [.12, .36, 0], [.8, .95, 1.2]); for (const s of [-1, 1]) c.cone(k.light, .04, .12, [.22, .9, s * .18]); }
  if (k.mark === 'stripes' || k.mark === 'ruff') { for (const x of [-.28, -.16, -.04]) c.box(k.dark, [.055, .05, .3], [x, .49, 0]); for (const z of [-.07, 0, .07]) c.box(k.dark, [.16, .03, .03], [.27, .705, z]); }
  if (k.mark === 'spots') for (const [x, z] of [[-.28, .06], [-.2, -.09], [-.12, .09], [-.05, -.06], [.03, .1]]) c.ball(k.dark, .045, [x, .485, z], [1, .5, 1], [0, 0, 0], 0);
  if (k.mark === 'spots') for (const z of [-.08, .08]) c.box(k.dark, [.16, .03, .035], [.27, .7, z]);
  return c.done();
}
export function hound(): THREE.BufferGeometry {
  const c = new Clay();
  c.ball('#b5713c', .24, [-.1, .42, 0], [1.6, .85, .92]).ball('#f4e4c4', .19, [.16, .38, 0], [.9, 1, 1]);
  c.ball('#b5713c', .2, [.42, .62, 0], [1.05, .95, 1.02]).ball('#f4e4c4', .13, [.62, .55, 0], [1.35, .8, .9]).ball('#20131c', .055, [.79, .59, 0]);
  c.box('#d63b34', [.09, .1, .36], [.24, .52, 0], [0, 0, -.5]).ball('#ffd24a', .05, [.34, .41, 0]);
  for (const s of [-1, 1]) c.ball('#6d3a22', .13, [.38, .56, s * .21], [.75, 1.5, .45], [s * .25, 0, 0]).ball('#fff', .045, [.56, .68, s * .1]).ball('#20131c', .03, [.6, .685, s * .105]);
  c.ball('#6d3a22', .2, [-.16, .53, 0], [1.1, .5, .8]);
  c.cone('#b5713c', .055, .42, [-.56, .66, 0], [0, 0, .75], 5, .02);
  return c.done();
}
export function bulldog(): THREE.BufferGeometry {
  const c = new Clay();
  c.ball('#8f8794', .29, [-.08, .4, 0], [1.3, .88, 1.12]).ball('#f1e8e2', .26, [.18, .38, 0], [.9, 1, 1.15]);
  c.ball('#8f8794', .25, [.42, .52, 0], [.95, .92, 1.2]).ball('#f1e8e2', .19, [.58, .43, 0], [.9, .75, 1.35]).ball('#20131c', .065, [.75, .52, 0], [1, .8, 1.3]);
  c.box('#20131c', [.03, .035, .32], [.74, .38, 0]);
  c.cone('#5b2a78', .3, .11, [.24, .44, 0], [0, 0, 1.35], 9, .3);
  for (let i = 0; i < 7; i++) { const a = -1.4 + i * .47; c.cone('#ffe28a', .035, .12, [.24 + .02, .46 + Math.cos(a) * .33, Math.sin(a) * .35], [a, 0, 0]); }
  for (const s of [-1, 1]) c.cone('#6d6474', .09, .14, [.36, .76, s * .2], [s * .5, 0, 0]).ball('#fff', .05, [.6, .62, s * .13]).ball('#20131c', .032, [.645, .62, s * .13]).cone('#fff', .03, .08, [.73, .43, s * .13]).box('#5d5566', [.13, .035, .05], [.6, .695, s * .13], [0, s * -.4, 0]);
  c.ball('#8f8794', .07, [-.48, .5, 0]);
  return c.done();
}
export function collie(): THREE.BufferGeometry {
  const c = new Clay();
  c.ball('#2f2a3c', .22, [-.1, .44, 0], [1.6, .95, 1]).ball('#fff8ee', .22, [.2, .42, 0], [.8, 1.1, 1.05]);
  c.ball('#2f2a3c', .185, [.44, .66, 0], [1, .95, 1]).cone('#fff8ee', .1, .34, [.64, .6, 0], [0, 0, -1.65], 6, .05).ball('#16101e', .045, [.81, .59, 0]).box('#fff8ee', [.26, .03, .07], [.46, .83, 0], [0, 0, -.2]);
  for (const s of [-1, 1]) c.cone('#2f2a3c', .085, .2, [.36, .88, s * .13], [s * .15, 0, 0]).ball('#c9f4ff', .042, [.57, .7, s * .1]).ball('#16101e', .027, [.605, .7, s * .103]);
  c.cone('#3fa7c4', .23, .12, [.26, .52, 0], [0, 0, 1.15], 8, .2);
  c.ball('#2f2a3c', .13, [-.55, .55, 0], [1.6, .8, .8], [0, 0, -.5]).ball('#fff8ee', .09, [-.74, .66, 0], [1.2, .9, .9]);
  return c.done();
}
export function ratBody(): THREE.BufferGeometry {
  const c = new Clay();
  c.ball('#f0e4da', .2, [-.03, .2, 0], [1.35, .95, 1]).ball('#fff6ec', .13, [.22, .2, 0], [1.35, .9, .95]).ball('#ff8f9e', .045, [.41, .21, 0]);
  for (const s of [-1, 1]) c.ball('#ffb3b3', .1, [.12, .37, s * .13], [.4, 1, 1]).ball('#1a1020', .035, [.29, .27, s * .08]);
  for (let i = 0; i < 5; i++) c.ball('#ff9fa4', .038 - i * .004, [-.3 - i * .085, .12 + Math.sin(i * 1.2) * .03, Math.sin(i * 1.4) * .07], [1.6, 1, 1], [0, 0, 0], 0);
  return c.done();
}
export function crown(): THREE.BufferGeometry {
  const c = new Clay(); c.cone('#ffcf3f', .13, .09, [.12, .44, 0], [0, 0, 0], 8, .15);
  for (let i = 0; i < 6; i++) c.cone('#ffe27a', .04, .13, [.12 + Math.cos(i * 1.047) * .13, .53, Math.sin(i * 1.047) * .13]);
  return c.ball('#ff4f5e', .035, [.26, .45, 0]).done();
}
export function fishBody(): THREE.BufferGeometry {
  const c = new Clay();
  c.ball('#7fdcff', .19, [.02, 0, 0], [1.5, .8, .55]).ball('#eafaff', .15, [.05, -.045, 0], [1.4, .65, .58]).cone('#4bb4ee', .15, .2, [-.32, 0, 0], [0, 0, -Math.PI / 2], 3).ball('#10203a', .032, [.2, .04, .075]).ball('#10203a', .032, [.2, .04, -.075]).cone('#4bb4ee', .07, .12, [0, .17, 0]);
  return c.done();
}
export function gooseBody(): THREE.BufferGeometry {
  const c = new Clay();
  c.ball('#fffaf0', .24, [-.05, .27, 0], [1.4, .85, 1]).ball('#e6dfe6', .17, [-.1, .34, .16], [1.4, .6, .4]).ball('#e6dfe6', .17, [-.1, .34, -.16], [1.4, .6, .4]);
  c.cone('#fffaf0', .075, .36, [.24, .5, 0], [0, 0, -.2], 6, .06).ball('#fffaf0', .1, [.29, .7, 0], [1.2, 1, 1]).cone('#ff9a2e', .055, .17, [.45, .69, 0], [0, 0, -Math.PI / 2], 5);
  for (const s of [-1, 1]) c.ball('#1a1020', .022, [.35, .73, s * .075]).box('#ff9a2e', [.12, .03, .08], [0, .02, s * .09]);
  return c.done();
}
export function leg(): THREE.BufferGeometry { return new Clay().cone('#ffffff', .06, .26, [0, -.12, 0], [0, 0, 0], 6, .075).ball('#ffffff', .07, [.02, -.24, 0], [1.25, .7, 1]).done(); }
export function ball(): THREE.BufferGeometry { return new Clay().ball('#ffffff', .5, [0, 0, 0]).done(); }
function cloth(lift: (u: number, v: number) => V3): THREE.BufferGeometry {
  const c = new Clay(); const N = 7;
  for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) {
    const g = new THREE.BufferGeometry(); const q = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap(([a, b]) => lift((i + a) / N - .5, (j + b) / 4 - .5)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2));
    c.add(g, i % 2 ? '#fff4e2' : '#e0484e', [0, 0, 0]);
  }
  return c.done();
}
/** Hung over a line, lying in the street, and over somebody's head. */
export const sheetUp = () => cloth((u, v) => [u * .84, .98 - Math.abs(v) * 1.05, v * .42]);
export const sheetDown = () => cloth((u, v) => [u * .86, .06 + Math.sin(u * 9 + v * 5) * .025, v * .8]);
export const sheetOn = () => cloth((u, v) => { const r = Math.hypot(u, v) * 1.5; return [u * 1.35 + .08, Math.max(.1, .95 - r * r * .95), v * 1.1]; });
export function bars(): THREE.BufferGeometry {
  const c = new Clay(); for (let i = -3; i <= 3; i++) c.box('#8b93ad', [.055, .8, .055], [0, .4, i * .135]).cone('#d6dcf0', .05, .12, [0, 0, i * .135], [Math.PI, 0, 0]);
  for (const y of [.25, .62]) c.box('#6b7390', [.06, .06, .92], [0, y, 0]); return c.done();
}
export function bellBody(): THREE.BufferGeometry { return new Clay().cone('#ffc93c', .2, .28, [0, -.18, 0], [0, 0, 0], 10, .09).cone('#ffe28a', .235, .06, [0, -.33, 0], [0, 0, 0], 10, .21).ball('#8a5a20', .06, [0, -.37, 0]).done(); }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), Z = new THREE.Vector3(), C = new THREE.Color();
/** A crowd of one shape. */
export class Flock {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(shape: THREE.BufferGeometry, private readonly max: number) {
    this.mesh = new THREE.InstancedMesh(shape, actorPaint(), max);
    this.mesh.frustumCulled = false; this.mesh.userData.keep = true; this.mesh.renderOrder = 5;
    this.mesh.setColorAt(0, C.set('#fff')); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  begin(): void { this.n = 0; }
  add(x: number, y: number, z: number, turn = 0, sx = 1, sy = sx, sz = sx, tilt = 0, roll = 0, color = '#ffffff'): void {
    if (this.n >= this.max) return;
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(roll, turn, tilt)), Z.set(sx, sy, sz));
    this.mesh.setMatrixAt(this.n, M); this.mesh.setColorAt(this.n, C.set(color)); this.n++;
  }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
}
