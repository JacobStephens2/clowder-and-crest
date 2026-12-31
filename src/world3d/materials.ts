import * as THREE from 'three';

/** Small seeded random generator: a stage must look the same every visit. */
export function seeded(seed: number): () => number {
  let s = Math.max(1, Math.floor(seed) % 2147483646);
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

export const MAX_FLAMES = 10;

/** Uniforms shared by every material, so one write relights the whole view. */
export const shared = {
  snow: { value: 0 },
  time: { value: 0 },
  lit: { value: 1 },
  windowDay: { value: new THREE.Color('#8fb0d0') },
  lampPower: { value: 1 },
  /** Baked top-down lamp light: rgb = colour, a = ground height / 32. */
  glowMap: { value: null as THREE.Texture | null },
  /** x0, z0, 1/width, 1/depth of the area the lamp map covers. */
  glowRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** Moving lights: xyz + radius, and colour * strength. */
  flamePos: { value: Array.from({ length: MAX_FLAMES }, () => new THREE.Vector4(0, -999, 0, 1)) },
  flameColor: { value: Array.from({ length: MAX_FLAMES }, () => new THREE.Color(0, 0, 0)) },
  deep: { value: new THREE.Color('#0c1440') },
  mid: { value: new THREE.Color('#1f2a62') },
  glint: { value: new THREE.Color('#a0b8f0') },
};

const grey = (v: number) => `rgb(${v | 0},${v | 0},${v | 0})`;

/** Painted-in-code tiles. They are grey so that vertex colour does the tinting. */
function tile(size: number, paint: (g: CanvasRenderingContext2D, r: () => number) => void): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d')!, seeded(size * 7 + 13));
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const range = (r: () => number, a: number, b: number) => a + (b - a) * r();

function paintRoof(g: CanvasRenderingContext2D, r: () => number) {
  for (let y = 0; y < 8; y++) for (let x = -1; x < 9; x++) {
    const o = (y % 2) * 4;
    g.fillStyle = grey(range(r, 175, 255)); g.fillRect(x * 8 + o, y * 8, 8, 8);
    g.fillStyle = grey(105); g.fillRect(x * 8 + o, y * 8 + 6, 8, 2); g.fillRect(x * 8 + o, y * 8, 1, 8);
  }
}
function paintStone(g: CanvasRenderingContext2D, r: () => number) {
  g.fillStyle = grey(120); g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) {
    g.fillStyle = grey(range(r, 185, 255)); g.fillRect(x * 16 + (y % 2) * 8 + 1, y * 8 + 1, 14, 6);
  }
}
function paintCobble(g: CanvasRenderingContext2D, r: () => number) {
  g.fillStyle = grey(120); g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 16; y++) for (let x = -1; x < 13; x++) {
    g.fillStyle = grey(range(r, 165, 255)); g.beginPath();
    g.ellipse(x * 10.67 + (y % 2) * 5 + 5, y * 8 + 4, 4.6, 3.2, 0, 0, 7); g.fill();
  }
}
function paintPlank(g: CanvasRenderingContext2D, r: () => number) {
  for (let y = 0; y < 8; y++) {
    const v = range(r, 185, 245);
    g.fillStyle = grey(v); g.fillRect(0, y * 8, 64, 8);
    g.fillStyle = grey(v * .88); for (let i = 0; i < 5; i++) g.fillRect(range(r, 0, 60), y * 8 + 1 + (range(r, 0, 5) | 0), range(r, 6, 20), 1);
    g.fillStyle = grey(110); g.fillRect(0, y * 8 + 7, 64, 1); g.fillRect((range(r, 0, 60) | 0), y * 8, 1, 8);
  }
}
function paintFlag(g: CanvasRenderingContext2D, r: () => number) {
  g.fillStyle = grey(125); g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const v = range(r, 190, 250);
    g.fillStyle = grey(v); g.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
    g.fillStyle = grey(v * .93); g.fillRect(x * 16 + 2 + range(r, 0, 8), y * 16 + 2 + range(r, 0, 9), 4, 2);
  }
}
function paintGrass(g: CanvasRenderingContext2D, r: () => number) {
  g.fillStyle = grey(215); g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 150; i++) {
    const v = r() < .5 ? range(r, 165, 195) : range(r, 230, 255);
    g.fillStyle = grey(v); g.fillRect(range(r, 0, 64) | 0, range(r, 0, 64) | 0, 1, 2 + (r() * 2 | 0));
  }
}
function paintPlaster(g: CanvasRenderingContext2D, r: () => number) {
  g.fillStyle = grey(240); g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 40; i++) { g.fillStyle = grey(range(r, 222, 252)); g.fillRect(range(r, 0, 60), range(r, 0, 60), range(r, 3, 12), range(r, 1, 4)); }
}

export type Surface = 'flat' | 'roof' | 'stone' | 'cobble' | 'plank' | 'flag' | 'grass' | 'plaster' | 'window' | 'glow' | 'water';

/** Texture repeats per world unit, per surface. */
export const UV_SCALE: Record<string, number> = { cobble: .16, roof: .22, stone: .22, plank: .3, flag: .25, grass: .2, plaster: .2, flat: .2 };

function lit(map: THREE.Texture | null, extra: THREE.MeshLambertMaterialParameters = {}, snowy = 1): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map, side: THREE.DoubleSide, ...extra });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      uSnow: shared.snow, uGlow: shared.glowMap, uGlowRect: shared.glowRect, uLamp: shared.lampPower,
      uFlameP: shared.flamePos, uFlameC: shared.flameColor,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN;
uniform float uSnow,uLamp; uniform sampler2D uGlow; uniform vec4 uGlowRect;
uniform vec4 uFlameP[${MAX_FLAMES}]; uniform vec3 uFlameC[${MAX_FLAMES}];`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 wn=normalize(vWN)*(gl_FrontFacing?1.:-1.);
float nn=.5+.25*sin(vWP.x*1.7+sin(vWP.z*1.3)*2.)+.25*sin(vWP.z*2.1+vWP.y*1.9+sin(vWP.x*.9)*2.);
float sn=smoothstep(.3,.62,wn.y)*smoothstep(1.-uSnow*1.6,1.25-uSnow*1.6,nn)*${snowy.toFixed(2)};
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.70,.86)*(.75+.25*diffuseColor.g/(diffuseColor.g+.12)),sn*.92);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
vec4 gl=texture2D(uGlow,(vWP.xz+wn.xz*.9-uGlowRect.xy)*uGlowRect.zw);
float up=max(0.,vWP.y-gl.a*32.);
vec3 warm=gl.rgb*gl.rgb*4.*exp(-up*.30)*uLamp*(.55+.45*max(0.,1.-abs(wn.y-.35)));
for(int i=0;i<${MAX_FLAMES};i++){vec3 d=uFlameP[i].xyz-vWP;float r=length(d)/uFlameP[i].w;if(r<1.){float q=1.-r;warm+=uFlameC[i]*q*q*(.45+.55*max(0.,dot(wn,normalize(d))));}}
totalEmissiveRadiance+=diffuseColor.rgb*warm;`);
  };
  return m;
}

/** Window glass: vertex colour r = when it lights up, g = tint, b = 1 for crossbars. */
function glass(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uLit: shared.lit, uDay: shared.windowDay },
    vertexShader: 'attribute vec3 color;varying vec2 vU;varying vec3 vC;void main(){vU=uv;vC=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uLit;uniform vec3 uDay;varying vec2 vU;varying vec3 vC;void main(){
float on=smoothstep(vC.x-.06,vC.x+.06,uLit);vec3 w=mix(vec3(1.,.50,.12),vec3(1.,.80,.36),clamp(vU.y*.7+vC.y*.5,0.,1.));
vec3 c=mix(uDay*(.25+.35*vU.y),w*1.15,on);if(vC.z>.5&&(abs(vU.x-.5)<.07||abs(vU.y-.55)<.05))c*=.42;gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`,
  });
}

function water(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { t: shared.time, uDeep: shared.deep, uMid: shared.mid, uHi: shared.glint, uGlow: shared.glowMap, uGlowRect: shared.glowRect, uLamp: shared.lampPower },
    vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `uniform float t,uLamp;uniform vec3 uDeep,uMid,uHi;uniform sampler2D uGlow;uniform vec4 uGlowRect;varying vec3 w;void main(){
float a=sin(w.z*3.1+sin(w.x*.55+t*1.1)*1.6+t*1.7),b=sin(w.x*1.3-w.z*1.9-t*1.2);
vec3 c=mix(uDeep,uMid,.34+.12*a+.06*b);
vec3 g=vec3(0.);for(int i=0;i<5;i++){vec2 q=w.xz+vec2(a*.5+b*.2,-float(i)*1.1+b*.4);vec3 s=texture2D(uGlow,(q-uGlowRect.xy)*uGlowRect.zw).rgb;g+=s*s;}
c+=g*uLamp*(.28+.35*step(.2,a));
float k=step(.93,sin(w.z*2.3+sin(w.x*.7+t)*2.+t)*.5+.5)*step(.35,sin(w.x*.9+w.z*.35+t*.6)*sin(w.x*.23-w.z*.6));
c+=uHi*k*.16;gl_FragColor=vec4(c,1.);}`,
  });
}

let library: Record<Surface, THREE.Material> | null = null;

/** Built once, on first use, and shared by every stage. */
export function surfaces(): Record<Surface, THREE.Material> {
  library ??= {
    flat: lit(null),
    roof: lit(tile(64, paintRoof)),
    stone: lit(tile(64, paintStone)),
    cobble: lit(tile(128, paintCobble)),
    plank: lit(tile(64, paintPlank)),
    flag: lit(tile(64, paintFlag)),
    grass: lit(tile(64, paintGrass)),
    plaster: lit(tile(64, paintPlaster)),
    window: glass(),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    water: water(),
  };
  return library;
}

const sprites = new Map<string, THREE.MeshLambertMaterial>();
/** Existing pixel sprites, lit by the same lamps as the town. */
export function spriteMaterial(url: string): THREE.MeshLambertMaterial {
  let m = sprites.get(url);
  if (!m) {
    const map = new THREE.TextureLoader().load(url);
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    map.colorSpace = THREE.SRGBColorSpace;
    m = lit(map, { alphaTest: .5, vertexColors: false, emissive: 0x2a2430, emissiveMap: map }, 0);
    sprites.set(url, m);
  }
  return m;
}
