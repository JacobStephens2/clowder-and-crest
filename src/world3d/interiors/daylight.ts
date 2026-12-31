import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shared } from '../materials';
import { DEFAULT_MOOD, lightFor, type Mood } from '../mood';

/** What stands outside a window. */
export type Outlook = 'town' | 'sea' | 'fields';

/**
 * Everything the weather does to a room: the view through the panes, the
 * slanting beams, the bright patches on the floor and the dust in the air.
 *
 * Rain, snow and fog are drawn here and not by the engine, because the engine
 * would let them fall on the furniture.
 */
export class Daylight {
  private readonly uniforms = {
    uTop: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() },
    uBeam: { value: new THREE.Color() }, uNight: { value: 0 }, uSnow: { value: 0 }, uFlakes: { value: 0 }, uRain: { value: 0 }, uMist: { value: 0 },
    uGlass: { value: 1 }, uDot: { value: 2 }, t: shared.time,
  };
  private readonly panes: THREE.BufferGeometry[] = [];
  private readonly beams: THREE.BufferGeometry[] = [];
  private readonly patches: THREE.BufferGeometry[] = [];
  private readonly glass: THREE.BufferGeometry[] = [];
  private readonly tinted: THREE.BufferGeometry[] = [];
  private readonly pools: THREE.BufferGeometry[] = [];
  private readonly dust: number[] = [];
  private readonly trash: { dispose(): void }[] = [];
  private picture?: THREE.Texture;
  /** Colour of the light coming in, for a room's own cool fill light. */
  readonly beam = this.uniforms.uBeam.value;

  pane(geometry: THREE.BufferGeometry, at: THREE.Matrix4, w: number, h: number, seed: number, outlook: Outlook, lattice: boolean): void {
    const kind = (outlook === 'town' ? 0 : outlook === 'sea' ? 1 : 2) + (lattice ? .5 : 0);
    this.panes.push(tagged(geometry, at, [w, h, seed, kind]));
  }
  /** Coloured glass showing one part (u0, v0, u1, v1) of the painted picture. */
  stained(geometry: THREE.BufferGeometry, at: THREE.Matrix4, part: [number, number, number, number]): void { this.glass.push(tagged(geometry, at, part)); }
  /** Harbour or mill stream. The town's own water shines like noon, which drowns a lamplit room. */
  water(w: number, d: number, x: number, y: number, z: number): void { this.pools.push(tagged(new THREE.PlaneGeometry(w, d), new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, y, z), [0, 0, 0, 0])); }
  usePicture(texture: THREE.Texture): void { this.picture = texture; this.trash.push(texture); }

  /**
   * A beam through a window `w` x `h` whose middle is at `from`, falling along
   * `way` until it meets the floor. `across` is the window's own sideways axis.
   */
  shaft(from: THREE.Vector3, w: number, h: number, way: THREE.Vector3, across = new THREE.Vector3(1, 0, 0), part?: [number, number, number, number], lattice = true): void {
    const land = (p: THREE.Vector3) => p.clone().addScaledVector(way, (p.y - .05) / -way.y);
    const corner = (sx: number, sy: number) => from.clone().addScaledVector(across, sx * w / 2).add(new THREE.Vector3(0, sy * h / 2, 0));
    const slices = 5;
    for (let i = 0; i < slices; i++) {
      const s = -1 + 2 * (i + .5) / slices;
      const a = corner(-1, s);
      const b = corner(1, s);
      this.beams.push(quad(a, b, land(b), land(a), [1, 0, 0, 0]));
    }
    const floor = quad(land(corner(-1, 1)), land(corner(1, 1)), land(corner(1, -1)), land(corner(-1, -1)), part ?? [w, h, lattice ? 1 : 0, 0]);
    (part ? this.tinted : this.patches).push(floor);
    for (let i = 0; i < 26; i++) {
      const p = corner(Math.sin(i * 7.1), Math.sin(i * 3.7)).lerp(land(corner(Math.sin(i * 7.1), Math.sin(i * 3.7))), (i * .381) % 1);
      this.dust.push(p.x, p.y, p.z);
    }
  }
  /** Specks in open air, away from any beam. */
  motes(count: number, w: number, h: number, d: number, rand: () => number): void {
    for (let i = 0; i < count; i++) this.dust.push((rand() - .5) * w, .5 + rand() * h, (rand() - .5) * d);
  }

  build(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    const mesh = (list: THREE.BufferGeometry[], fragment: string, glow: boolean, extra: Record<string, THREE.IUniform> = {}) => {
      if (!list.length) return;
      const material = new THREE.ShaderMaterial({
        uniforms: { ...this.uniforms, ...extra }, vertexShader: VERTEX, fragmentShader: fragment, side: THREE.DoubleSide,
        ...(glow ? { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } : {}),
      });
      this.trash.push(material);
      const m = new THREE.Mesh(mergeGeometries(list), material);
      m.renderOrder = glow ? 5 : 0;
      for (const g of list) g.dispose();
      out.push(m);
    };
    mesh(this.panes, PANE, false);
    mesh(this.pools, WATER, false, { uGlow: shared.glowMap, uRect: shared.glowRect });
    if (this.picture) {
      mesh(this.glass, STAINED, false, { uMap: { value: this.picture } });
      mesh(this.tinted, TINTED, true, { uMap: { value: this.picture } });
    }
    mesh(this.patches, PATCH, true);
    mesh(this.beams, BEAM, true);
    if (this.dust.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.dust, 3));
      const material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: DUST, fragmentShader: 'uniform vec3 uBeam;varying float a;void main(){gl_FragColor=vec4(uBeam*.6+vec3(.5,.32,.14),a);}', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      this.trash.push(material);
      const points = new THREE.Points(g, material);
      points.frustumCulled = false;
      points.renderOrder = 6;
      this.trash.push(g);
      out.push(points);
    }
    return out;
  }

  /** Repaint the outdoors for a new hour or new weather. */
  relight(sky: Partial<Mood>): void {
    const mood = { ...DEFAULT_MOOD, ...sky, indoor: false };
    const L = lightFor(mood);
    const u = this.uniforms;
    const wet = Math.max(mood.rain, mood.fog * .8, mood.flakes * .7);
    u.uTop.value.copy(L.top).lerp(L.fog, wet * .6);
    u.uBot.value.copy(L.bot).lerp(L.fog, wet * .4);
    u.uHaze.value.copy(L.fog);
    if (mood.plague) for (const c of [u.uTop.value, u.uBot.value, u.uHaze.value]) c.lerp(new THREE.Color('#7f9c48'), .5);
    u.uNight.value = Math.max(L.lit, wet * .4);
    u.uSnow.value = mood.snow; u.uFlakes.value = mood.flakes; u.uRain.value = mood.rain; u.uMist.value = mood.fog;
    // Moonbeams are really much weaker, but a room with no beam at all is only half as lovely.
    const strength = (1 - .55 * L.night) * (1 - .45 * wet);
    u.uBeam.value.copy(L.sun).lerp(L.sky, wet * .7 + mood.snow * .25).multiplyScalar(strength);
    if (mood.plague) u.uBeam.value.lerp(new THREE.Color('#9fc050').multiplyScalar(strength), .65);
    u.uGlass.value = (1.15 - .72 * L.night) * (1 - .3 * wet);
  }
  /** Specks stay one picture-pixel wide when a slow phone draws fewer of them. */
  set grain(samples: number) { this.uniforms.uDot.value = samples; }
  dispose(): void { for (const t of this.trash) t.dispose(); }
}

function tagged(geometry: THREE.BufferGeometry, at: THREE.Matrix4, tag: number[]): THREE.BufferGeometry {
  const g = (geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(at);
  g.deleteAttribute('normal');
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set(tag, i * 4);
  g.setAttribute('tag', new THREE.BufferAttribute(a, 4));
  return g;
}
/** Corners in order: left top, right top, right bottom, left bottom. */
function quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, tag: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([a, d, c, a, c, b].flatMap(p => [p.x, p.y, p.z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1], 2));
  return tagged(g, new THREE.Matrix4(), tag);
}

const VERTEX = 'attribute vec4 tag;varying vec2 u;varying vec4 k;varying vec3 w;void main(){u=uv;k=tag;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}';
const HEAD = `varying vec2 u;varying vec4 k;varying vec3 w;uniform vec3 uTop,uBot,uHaze,uBeam;uniform float uNight,uSnow,uFlakes,uRain,uMist,uGlass,t;
float h1(float n){return fract(sin(n*91.7+3.1)*4375.5);}
float h2(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
float lead(vec2 p){vec2 q=vec2(p.x+p.y*.72,p.x-p.y*.72)*1.55;vec2 f=abs(fract(q)-.5);return step(.44,max(f.x,f.y));}
`;
const PANE = `${HEAD}void main(){
vec2 p=vec2(u.x*k.x+k.z*17.,u.y*k.y);float kind=floor(k.w);
vec3 c=mix(uBot,uTop,smoothstep(.15,1.,u.y));
if(kind>.5&&kind<1.5){float hz=k.y*.46;if(p.y<hz){float s=sin(p.y*26.+sin(p.x*3.+t)*1.5+t*1.6);c=mix(uTop*.35,uHaze*.7,.3+.25*s);c+=uBot*step(.93,s*.5+.5)*.35;}}
else for(int i=0;i<2;i++){float j=float(i),s=1.55+j*.6,X=p.x/s+j*5.3,id=floor(X)+j*31.+k.z*7.,f=fract(X)-.5;
 float base=k.y*(.46-.16*j)+h1(id)*.45,top=base+(.5-abs(f))*1.15*step(.25,h1(id+2.));
 if(kind>1.5){base=0.;top=k.y*(.42-.14*j)+sin(p.x*(1.1+j*.6)+j*2.)*.22;}
 if(p.y<top){float day=dot(uHaze,vec3(.42));vec3 r=p.y>base?mix(vec3(.62,.20,.11),vec3(.22,.24,.42),h1(id+9.)):mix(vec3(.85,.66,.42),vec3(.62,.46,.36),h1(id+4.));
  if(kind>1.5)r=mix(vec3(.30,.42,.13),vec3(.55,.42,.12),h1(j+k.z));else if(p.y<base&&(abs(f)>.44||fract(p.y*1.1)<.09))r*=.35;
  r=mix(r*day*mix(1.,.8,j)*1.7,uHaze*.8,.42-.26*j);r=mix(r,vec3(.62,.72,.92)*(.35+.65*(1.-uNight*.6)),uSnow*step(top-p.y,.26));
  if(kind<.5){vec2 q=vec2(f*5.,p.y*2.6);if(p.y<base-.12&&h2(floor(q)+id)>.62&&abs(fract(q.x)-.5)<.24&&abs(fract(q.y)-.5)<.3)r=mix(r*.7,vec3(1.,.55,.14),clamp(uNight,0.,1.));}
  c=r;}}
c=mix(c,uHaze,uMist*.45);
for(int i=0;i<2;i++){float j=float(i);
 if(uFlakes+uSnow*.25>.05){vec2 q=p*(4.+j*2.5);q.y+=t*(1.3+j);q.x+=sin(t*.7+q.y*.6+j)*.5;vec2 g=floor(q);if(h2(g+j*7.)<.12+uFlakes*.16&&length(fract(q)-.5)<.2)c=vec3(.85,.9,1.);}
 if(uRain>.05){vec2 q=vec2(p.x*9.+p.y*1.2,p.y*1.7);q.y+=t*(6.+j*3.);vec2 g=floor(q);if(h2(g+j*3.)<uRain*.3&&fract(q.x)<.16&&fract(q.y)<.6)c+=vec3(.12,.15,.2);}}
if(fract(k.w)>.2&&lead(vec2(u.x-.5,u.y)*k.xy)>.5)c*=.3;
gl_FragColor=vec4(c,1.);}`;
const STAINED = `${HEAD}uniform sampler2D uMap;void main(){vec3 c=texture2D(uMap,mix(k.xy,k.zw,u)).rgb;gl_FragColor=vec4(c*c*(uGlass*1.9)+c*.05,1.);}`;
const TINTED = `${HEAD}uniform sampler2D uMap;void main(){vec3 c=texture2D(uMap,mix(k.xy,k.zw,u)).rgb;vec2 e=smoothstep(0.,.08,u)*smoothstep(0.,.08,1.-u);gl_FragColor=vec4(c*c*(.35+.75*uBeam),e.x*e.y*.8);}`;
const PATCH = `${HEAD}void main(){vec2 e=smoothstep(0.,.1,u)*smoothstep(0.,.1,1.-u);float l=1.-.75*k.z*lead(vec2(u.x-.5,u.y)*k.xy);gl_FragColor=vec4(uBeam,e.x*e.y*l*.30);}`;
const BEAM = `${HEAD}void main(){float e=smoothstep(0.,.18,u.x)*smoothstep(0.,.18,1.-u.x);float s=.7+.3*sin(u.x*17.+t*.13);gl_FragColor=vec4(uBeam,e*s*(.035+.11*pow(u.y,1.6)));}`;
const WATER = `${HEAD}uniform sampler2D uGlow;uniform vec4 uRect;void main(){
float a=sin(w.z*3.1+sin(w.x*.8+t*1.1)*1.4+t*1.5),b=sin(w.x*1.5-w.z*2.1-t*1.1);
vec3 sky=mix(uTop,uHaze,.4);vec3 c=mix(vec3(.012,.055,.075)+sky*.06,vec3(.03,.13,.15)+sky*.16,.45+.3*a+.2*b);
vec3 g=vec3(0.);for(int i=0;i<4;i++){vec3 s=texture2D(uGlow,(w.xz+vec2(a*.4+b*.2,-float(i)*.9)-uRect.xy)*uRect.zw).rgb;g+=s*s;}
c+=g*vec3(.16,.10,.05)*(.35+.65*step(.45,a));
c+=(uBeam*.16+sky*.16)*step(.93,sin(w.z*2.7+sin(w.x*.9+t)*2.+t)*.5+.5)*step(.3,b);
gl_FragColor=vec4(c,1.);}`;
const DUST = `uniform float t,uDot;varying float a;void main(){vec3 p=position;float s=p.x*3.7+p.z*5.1;p+=vec3(sin(t*.21+s)*.6,sin(t*.17+s*1.3)*.5,cos(t*.19+s)*.5);
a=.25+.35*sin(t*.8+s*2.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=uDot*(fract(s*7.)>.75?1.5:1.);a*=uDot>1.5?1.:.55;}`;
