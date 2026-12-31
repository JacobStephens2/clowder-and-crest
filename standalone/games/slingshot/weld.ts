import * as THREE from 'three';
import { Kit } from '../../../src/world3d/kit';
import { surfaces } from '../../../src/world3d/materials';

const LAYERS = ['plank', 'stone', 'flat', 'glow', 'pane'] as const;
type Layer = (typeof LAYERS)[number];
interface Piece { position: Float32Array; normal: Float32Array; uv: Float32Array; color: Float32Array; count: number }
/** A shape ready to be stamped any number of times in any place. */
export type Shape = Partial<Record<Layer, Piece>>;

export function shape(draw: (kit: Kit) => void): Shape {
  const kit = new Kit(9);
  draw(kit);
  const group = kit.finish();
  (group.userData.glow as { texture: THREE.Texture }).texture.dispose();
  const out: Shape = {};
  for (const m of group.children as THREE.Mesh[]) {
    const g = m.geometry;
    out[(m.name in { plank: 1, stone: 1, glow: 1 } ? m.name : 'flat') as Layer] = pick(g);
    g.dispose();
  }
  return out;
}
const pick = (g: THREE.BufferGeometry): Piece => ({
  position: g.attributes.position.array as Float32Array, normal: g.attributes.normal.array as Float32Array,
  uv: g.attributes.uv.array as Float32Array, color: g.attributes.color.array as Float32Array, count: g.attributes.position.count,
});
/** Glass knows its own size, so its bright rim is as thin on a long sheet as on a pane. */
export function pane(w: number, h: number, ice: boolean): Shape {
  const g = new THREE.BoxGeometry(w, h, .86).toNonIndexed();
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = w; c[i * 3 + 1] = h; c[i * 3 + 2] = ice ? 1 : 0; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const p = pick(g);
  g.dispose();
  return { pane: p };
}
const paneMaterial = () => new THREE.ShaderMaterial({
  transparent: true,
  vertexShader: 'attribute vec3 color;varying vec2 u;varying float s;varying vec3 k;void main(){u=uv;k=color;s=.74+.3*max(0.,normal.y)+.08*normal.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u;varying float s;varying vec3 k;void main(){vec2 e=min(u,1.-u)*k.xy;float rim=1.-smoothstep(.07,.1,min(e.x,e.y));
float d=u.x*k.x+u.y*k.y;d=fract(d*.5+.1);float shine=step(.42,d)*step(d,.56)+step(.63,d)*step(d,.67);
vec3 c=mix(vec3(.10,.42,.58),vec3(.55,.95,1.),max(rim,shine*.8));float a=.5+.42*max(rim,shine*.7);
if(k.z>.5){c=mix(vec3(.38,.60,.86),vec3(.86,.95,1.),max(rim,shine*.6));c=mix(c,vec3(.93,.97,1.),smoothstep(.1,.0,(1.-u.y)*k.y-.1));a=.93;}
gl_FragColor=vec4(c*s,a);}`,
});

/** Many moving things welded into one mesh per surface again every frame: a whole town for five draw calls. */
export class Weld {
  readonly group = new THREE.Group();
  private readonly layer = {} as Record<Layer, { mesh: THREE.Mesh; size: number; used: number; a: Record<'position' | 'normal' | 'uv' | 'color', Float32Array> }>;
  constructor(shadows = true) {
    const lib = surfaces();
    for (const name of LAYERS) {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), name === 'pane' ? paneMaterial() : lib[name]);
      mesh.name = name;
      mesh.userData.keep = true;
      mesh.frustumCulled = false;
      mesh.castShadow = shadows && (name === 'plank' || name === 'stone' || name === 'flat');
      mesh.receiveShadow = true;
      this.layer[name] = { mesh, size: 0, used: 0, a: { position: new Float32Array(0), normal: new Float32Array(0), uv: new Float32Array(0), color: new Float32Array(0) } };
      this.group.add(mesh);
      this.grow(name, 1800);
    }
  }
  private grow(name: Layer, size: number): void {
    const l = this.layer[name];
    const g = l.mesh.geometry;
    for (const key of ['position', 'normal', 'uv', 'color'] as const) {
      const wide = new Float32Array(size * (key === 'uv' ? 2 : 3));
      wide.set(l.a[key]);
      l.a[key] = wide;
    }
    g.dispose();
    const fresh = new THREE.BufferGeometry();
    for (const key of ['position', 'normal', 'uv', 'color'] as const) fresh.setAttribute(key, new THREE.BufferAttribute(l.a[key], key === 'uv' ? 2 : 3).setUsage(THREE.DynamicDrawUsage));
    l.mesh.geometry = fresh;
    l.size = size;
  }
  begin(): void { for (const n of LAYERS) this.layer[n].used = 0; }
  stamp(s: Shape, x: number, y: number, z = 0, angle = 0, sx = 1, sy = 1, light = 1): void {
    const c = Math.cos(angle), q = Math.sin(angle);
    for (const name of LAYERS) {
      const p = s[name];
      if (!p) continue;
      const l = this.layer[name];
      if (l.used + p.count > l.size) this.grow(name, Math.max(l.size * 2, l.used + p.count));
      const { position: P, normal: N, uv: T, color: C } = l.a;
      let i = l.used * 3;
      for (let k = 0; k < p.count * 3; k += 3, i += 3) {
        const vx = p.position[k] * sx, vy = p.position[k + 1] * sy;
        P[i] = x + vx * c - vy * q; P[i + 1] = y + vx * q + vy * c; P[i + 2] = z + p.position[k + 2];
        const nx = p.normal[k], ny = p.normal[k + 1];
        N[i] = nx * c - ny * q; N[i + 1] = nx * q + ny * c; N[i + 2] = p.normal[k + 2];
      }
      T.set(p.uv, l.used * 2);
      if (light === 1) C.set(p.color, l.used * 3);
      else for (let k = 0, o = l.used * 3; k < p.count * 3; k++) C[o + k] = p.color[k] * light;
      l.used += p.count;
    }
  }
  end(): void {
    for (const n of LAYERS) {
      const l = this.layer[n];
      l.mesh.visible = l.used > 0;
      l.mesh.geometry.setDrawRange(0, l.used);
      for (const key of ['position', 'normal', 'uv', 'color'] as const) {
        const a = l.mesh.geometry.attributes[key] as THREE.BufferAttribute;
        a.clearUpdateRanges(); a.addUpdateRange(0, l.used * a.itemSize); a.needsUpdate = true;
      }
    }
  }
}
