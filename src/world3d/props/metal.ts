import * as THREE from 'three';
import { shared } from '../materials';

/**
 * Turned metal under candlelight. The shared surfaces are matt, and a lock that
 * does not shine does not look like metal. Highlights sweep around `centre` the
 * way they do on anything cut on a lathe.
 */
export function turnedMetal(centre: THREE.Vector3, stretch: number, view: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { t: shared.time, uC: { value: centre }, uS: { value: stretch }, uV: { value: view }, uFlameP: shared.flamePos, uFlameC: shared.flameColor },
    vertexShader: `attribute vec3 color;varying vec3 w,n,c;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=mat3(modelMatrix)*normal;c=color;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `uniform float t,uS;uniform vec3 uC,uV;uniform vec4 uFlameP[10];uniform vec3 uFlameC[10];varying vec3 w,n,c;
float hs(float x){return fract(sin(x*91.7)*4375.5);}
void main(){vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);vec2 q=vec2(w.x-uC.x,(w.z-uC.z)/uS);float r=length(q);
vec3 T=normalize(vec3(-q.y,0.,q.x)+1e-4);float flat_=smoothstep(.6,.9,N.y);
vec3 sum=vec3(.17,.17,.26)*(.55+.45*N.y),shine=vec3(0.);
for(int i=0;i<10;i++){vec3 d=uFlameP[i].xyz-w;float l=length(d),k=max(0.,1.-l/uFlameP[i].w);if(k<=0.)continue;d/=l;
 sum+=uFlameC[i]*k*(.25+.75*max(0.,dot(N,d)));vec3 H=normalize(d+uV);float a=dot(T,H);
 shine+=uFlameC[i]*k*mix(pow(max(0.,dot(N,H)),22.),pow(max(0.,1.-a*a),26.)*max(0.,dot(N,H)),flat_);}
float groove=mix(1.,.9+.2*hs(floor(r*34.)),flat_);
vec3 o=(c*sum*1.15+mix(c,vec3(1.,.93,.82),.35)*shine*1.5)*groove;
float m=max(o.r,max(o.g,o.b));if(m>.8)o=mix(o*.8/m,vec3(1.,.97,.86),min(.75,(m-.8)*.5)); // bright spots go white, never green
gl_FragColor=vec4(o,1.);}`,
  });
}

/** Block bent round the origin: Phaser's angles (0 right, clockwise), radii in world units. */
export function bent(r0: number, r1: number, a0: number, a1: number, y: number, h: number, tint: THREE.ColorRepresentation, bevel = 0): THREE.BufferGeometry {
  const steps = Math.max(1, Math.ceil((a1 - a0) / .12));
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const at = (r: number, a: number, up: number) => [Math.cos(a) * r, up, Math.sin(a) * r];
  const top = y + h;
  const i0 = r0 + bevel;
  const i1 = r1 - bevel;
  for (let i = 0; i < steps; i++) {
    const a = a0 + (a1 - a0) * i / steps;
    const b = a0 + (a1 - a0) * (i + 1) / steps;
    quad(at(i0, a, top), at(i0, b, top), at(i1, b, top), at(i1, a, top));
    if (h > 0) {
      quad(at(i1, a, top), at(i1, b, top), at(r1, b, y), at(r1, a, y));
      quad(at(i0, b, top), at(i0, a, top), at(r0, a, y), at(r0, b, y));
    }
  }
  if (h > 0 && a1 - a0 < 6.28) {
    quad(at(i0, a0, top), at(i1, a0, top), at(r1, a0, y), at(r0, a0, y));
    quad(at(i1, a1, top), at(i0, a1, top), at(r0, a1, y), at(r1, a1, y));
  }
  // Wound clockwise seen from above; turn every triangle over so tops face up.
  for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const s = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = s; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const c = new THREE.Color(tint);
  const colors = new Float32Array(pos.length);
  for (let i = 0; i < colors.length; i += 3) { colors[i] = c.r; colors[i + 1] = c.g; colors[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}
