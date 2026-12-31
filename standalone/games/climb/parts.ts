import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit } from '../../../src/world3d/kit';
import { surfaces, type Surface } from '../../../src/world3d/materials';

/** Finish a Kit with as few meshes as possible: everything in `plain` becomes one untextured mesh. */
export function weld(kit: Kit, plain: string[] = ['flat', 'plank', 'plaster'], keepGlow = false): THREE.Group {
  const group = kit.finish();
  if (!keepGlow) { (group.userData.glow as { texture: THREE.Texture }).texture.dispose(); delete group.userData.glow; }
  const list = group.children.filter(o => plain.includes(o.name)) as THREE.Mesh[];
  if (list.length > 1) {
    const one = new THREE.Mesh(mergeGeometries(list.map(m => m.geometry)), surfaces().flat);
    one.name = 'flat'; one.castShadow = one.receiveShadow = true;
    for (const m of list) { group.remove(m); m.geometry.dispose(); }
    group.add(one);
  }
  return group;
}
/** Pull a layer's own colours towards the evening, so it stays behind the game. */
export function fade(group: THREE.Object3D, tint: string, amount: number): void {
  const to = new THREE.Color(tint);
  group.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.name === 'window' || mesh.name === 'glow') return;
    mesh.castShadow = false;
    const c = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) + (to.r - c.getX(i)) * amount, c.getY(i) + (to.g - c.getY(i)) * amount, c.getZ(i) + (to.b - c.getZ(i)) * amount);
  });
}
export function drop(group: THREE.Object3D): void { group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); }

const many = new Map<THREE.Material, THREE.Material>();
/** The engine's lamp light needs to know where each copy stands. */
function copied(material: THREE.Material): THREE.Material {
  if (!(material instanceof THREE.MeshLambertMaterial)) return material;
  let m = many.get(material);
  if (!m) {
    m = material.clone();
    const patch = material.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
      patch.call(m, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace('vWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;',
        '#ifdef USE_INSTANCING\nvWP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal;\n#else\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;\n#endif');
    };
    m.customProgramCacheKey = () => 'copies';
    many.set(material, m);
  }
  return m;
}

const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), M = new THREE.Matrix4(), WHITE = new THREE.Color(1, 1, 1);
/** Many copies of one small thing for one draw call per surface. Refilled every frame, never rebuilt. */
export class Pool {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[] = [];
  private used = 0;
  constructor(readonly size: number, draw: (k: Kit) => void, options: { material?: THREE.Material; plain?: string[]; shadow?: boolean } = {}) {
    const k = new Kit(5);
    draw(k);
    const made = weld(k, options.plain ?? ['flat', 'plank', 'plaster']);
    for (const o of made.children as THREE.Mesh[]) {
      const mesh = new THREE.InstancedMesh(o.geometry, options.material ?? copied(surfaces()[o.name as Surface]), size);
      mesh.frustumCulled = false;
      mesh.castShadow = !!options.shadow; mesh.receiveShadow = true;
      mesh.setColorAt(0, WHITE);
      mesh.count = 0; mesh.visible = false;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
  }
  begin(): void { this.used = 0; }
  add(x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, turn = 0, tint: THREE.Color = WHITE, ry = 0, rx = 0): void {
    if (this.used >= this.size) return;
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, turn)), S.set(sx, sy, sz));
    for (const m of this.meshes) { m.setMatrixAt(this.used, M); m.setColorAt(this.used, tint); }
    this.used++;
  }
  end(): void {
    for (const m of this.meshes) {
      m.count = this.used; m.visible = this.used > 0;
      if (!this.used) continue;
      for (const a of [m.instanceMatrix, m.instanceColor!]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.used * a.itemSize); a.needsUpdate = true; }
    }
  }
}

/** Little square sparks, drops, feathers and dust, all in one draw call. */
export class Sparks {
  readonly pool: Pool;
  private readonly live: { x: number; y: number; z: number; vx: number; vy: number; pull: number; drag: number; age: number; life: number; size: number; long: number; tint: THREE.Color; on: boolean }[];
  private next = 0;
  constructor(readonly size = 170) {
    // The rest of the pool is for the view's own bright sticks: ledge edges, lamps, washing lines.
    this.pool = new Pool(size + 430, k => k.box('glow', '#fff', 1, 1, 1, 0, -.5, 0));
    this.live = Array.from({ length: size }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, pull: 0, drag: 0, age: 0, life: 0, size: 0, long: 1, tint: new THREE.Color(), on: false }));
  }
  add(x: number, y: number, vx: number, vy: number, tint: string, { life = .5, size = .16, pull = 18, drag = 1, z = .7, long = 1 } = {}): void {
    const p = this.live[this.next];
    this.next = (this.next + 1) % this.size;
    Object.assign(p, { x, y, z, vx, vy, pull, drag, age: 0, life, size, long, on: true });
    p.tint.set(tint);
  }
  burst(n: number, x: number, y: number, speed: number, tints: string[], options: Parameters<Sparks['add']>[5] = {}): void {
    for (let i = 0; i < n; i++) {
      const a = (i + Math.random()) / n * Math.PI * 2, v = speed * (.4 + Math.random() * .6);
      this.add(x, y, Math.cos(a) * v, Math.sin(a) * v, tints[i % tints.length], { ...options, life: (options.life ?? .5) * (.6 + Math.random() * .6) });
    }
  }
  draw(delta: number): void {
    for (const p of this.live) {
      if (!p.on) continue;
      p.age += delta;
      if (p.age >= p.life) { p.on = false; continue; }
      p.vy -= p.pull * delta;
      const f = Math.max(0, 1 - p.drag * delta);
      p.vx *= f; p.vy *= f;
      p.x += p.vx * delta; p.y += p.vy * delta;
      const s = p.size * Math.min(1, (1 - p.age / p.life) * 2);
      this.pool.add(p.x, p.y, p.z, s * p.long, s, s, 0, p.tint);
    }
  }
}

/** The river, risen to the rooftops: a dark body with a bright broken edge that nobody can miss. */
export function river(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const front = new THREE.PlaneGeometry(260, 60).translate(0, -29.3, 1.7);
  const top = new THREE.PlaneGeometry(260, 12, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -4.3);
  const mesh = new THREE.Mesh(mergeGeometries([top, front]), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: { value: 0 }, calm: { value: 1 }, near: { value: 0 }, sky: { value: new THREE.Color('#5a5ab0') } },
    vertexShader: 'varying vec3 p;varying vec3 n;void main(){p=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;varying vec3 n;uniform float t,near;uniform vec3 sky;
void main(){
 float w=sin(p.x*.9+t*2.1)*.22+sin(p.x*2.3-t*3.2)*.1+sin(p.x*.31+t*1.1)*.2;
 if(n.y>.5){float k=smoothstep(1.7,-10.,p.z);float g=step(.86,sin(p.z*1.7+sin(p.x*.6+t)*2.+t*1.4)*.5+.5)*step(.2,sin(p.x*.8+p.z*.4+t*.7));
  gl_FragColor=vec4(mix(vec3(.02,.16,.24),sky*.45,k)+vec3(.35,.6,.7)*g*.4*(1.-k),.9*(1.-k*k));return;}
 float d=w+.12-p.y;if(d<0.)discard;
 float foam=1.-smoothstep(.0,.2,d);float lip=1.-smoothstep(.2,.62,d+sin(p.x*3.+t*3.)*.1);
 float ray=step(.72,sin(p.x*1.4+p.y*.5+sin(p.y*.8+t)*1.2)*.5+.5)*exp(-d*.35);
 vec3 c=mix(vec3(.02,.20,.27),vec3(.0,.03,.09),smoothstep(0.,7.,d))+vec3(.05,.22,.25)*ray*.7;
 c=mix(c,vec3(.16,.62,.70),lip*.8);c=mix(c,vec3(.86,1.,.97),foam);c+=vec3(.25,.05,.0)*near*lip;
 gl_FragColor=vec4(c,mix(.93,.8,exp(-d*.6))+foam*.2);}`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.userData.keep = true;
  return mesh;
}
