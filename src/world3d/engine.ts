import * as THREE from 'three';
import { GAME_HEIGHT, GAME_WIDTH } from '../utils/constants';
import type { Flame } from './kit';
import { DEFAULT_MOOD, lightFor, type Mood } from './mood';
import { MAX_FLAMES, shared } from './materials';

/**
 * Looking straight at a play board. The floor of the 3D scene lines up exactly
 * with Phaser's 390 x 844 game coordinates, so rules, hit boxes and touch
 * targets never move: the miniature is only what the board is standing in.
 */
export interface BoardView {
  kind: 'board';
  /** Game pixels per world unit. */
  unit: number;
  /** Game position of the world origin. */
  x: number;
  y: number;
  /** Camera angle above the floor in radians. Higher = flatter board. */
  pitch: number;
}
/** A free camera, for walking around the town. The stage moves it. */
export interface FreeView { kind: 'free'; fov: number; position: THREE.Vector3; target: THREE.Vector3 }

export interface Stage {
  group: THREE.Group;
  view: BoardView | FreeView;
  mood: Partial<Mood>;
  flames?: Flame[];
  /** Half-size in world units that sun shadows must cover, and its centre. */
  shadow?: { center: THREE.Vector3; size: number };
  /** Game rectangle kept bright; what lies outside is dimmed by `dim` (0..1). */
  focus?: { x: number; y: number; w: number; h: number; dim: number };
  /** Colour behind everything where there is no sky to see. */
  backdrop?: string;
  /**
   * Set when the scene draws this stage itself with `world3d.step()`, right
   * after its own frame. Scenery that scrolls under live sprites needs this:
   * the engine's own slower clock would let the two slip against each other.
   */
  driven?: boolean;
  /** Keep geometry and lamp light when hidden, for a stage that is shown again. */
  keep?: boolean;
  /** Where the moon hangs, as parts of the window from its lower left corner. */
  moon?: { x: number; y: number };
  update?: (seconds: number, delta: number) => void;
  dispose?: () => void;
}

const FULLSCREEN = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const FINISH = `varying vec2 u;uniform sampler2D tC,tD;uniform vec2 px,sh,res;uniform vec3 top,mid,bot,moon,fogC;uniform vec4 clip,focus;
uniform float night,asp,t,uF,ortho,dim,flakes,rain,mist,sky;
float D(vec2 o){float d=texture2D(tD,u+o*px).r;return ortho>.5?clip.x+d*(clip.y-clip.x):clip.x*clip.y/(clip.y-d*(clip.y-clip.x));}
float hs(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float bayer(vec2 p){vec2 q=mod(floor(p),4.);float a=mod(q.x,2.),b=mod(q.y,2.),c=floor(q.x/2.),d=floor(q.y/2.);
 float lo=a*2.+b*3.-4.*a*b,hi=c*2.+d*3.-4.*c*d;return (lo*4.+hi)/16.-.47;}
vec3 finish(vec3 c,vec2 cell){
 if(mist>0.){float m=ns(vec2(u.x*asp*3.+t*.05,u.y*5.-t*.02))*.6+ns(vec2(u.x*asp*7.-t*.07,u.y*11.))*.4;c=mix(c,fogC,mist*smoothstep(.25,.85,m)*.6);}
 c=pow(max(c,0.),vec3(1./2.2));
 float l=dot(c,vec3(.3,.59,.11));c=clamp(mix(vec3(l),c,1.14),0.,1.);c=mix(c,c*c*(3.-2.*c),.35);
 c+=mix(vec3(.012,.0,.03),vec3(.018,.008,-.01),smoothstep(.1,.8,l));
 vec2 f=max(max(focus.xy-u,u-focus.zw),0.)*vec2(asp,1.);c*=1.-dim*smoothstep(0.,.16,length(f));
 for(int i=0;i<3;i++){float k=float(i),s=28.+k*26.;
  if(flakes>0.){vec2 q=vec2(u.x*asp,u.y)*s;q.y+=t*(3.+k*1.5);q.x+=sin(t*.6+q.y*.35+k*2.)*.7;vec2 g=floor(q);vec2 r=vec2(hs(g+k*7.),hs(g+k*13.+5.));if(hs(g+k*3.)<flakes*.16&&all(lessThan(abs(fract(q)-.2-r*.6),vec2(.09+.02*k))))c=mix(c,vec3(.93,.95,1.),.85-.2*k);}
  if(rain>0.){vec2 q=vec2(u.x*asp*s*1.6+u.y*s*.22,u.y*s*.32);q.y+=t*(7.+k*3.);vec2 g=floor(q);if(hs(g+k*3.)<rain*.13&&fract(q.x)<.13&&fract(q.y)<.55)c+=vec3(.13,.16,.24)*(1.-.25*k);}}
 return floor(c*22.+.5+bayer(cell)*.8)/22.;}
void main(){vec2 cell=floor(u*res);vec3 c=texture2D(tC,u).rgb;float d=D(vec2(0));
 if(d>clip.y*.985&&sky>.5){float y=u.y+sh.y;float k=(y-.62)/.38;vec3 s=mix(bot,mid,smoothstep(0.,.45,k));s=mix(s,top,smoothstep(.35,1.,k));
  vec2 q=vec2((u.x+sh.x)*asp,y);float cl=ns(q*vec2(2.2,19.)+vec2(t*.05,0.))*.6+ns(q*vec2(9.,34.))*.4;cl=smoothstep(.5,.72,cl);s=mix(s,mix(bot*1.12,mid*1.25,clamp(k,0.,1.)),cl*.6);
  if(hs(cell)>.9965)s+=night*vec3(.8,.85,1.)*hs(cell+3.)*(1.-cl);
  float md=length(vec2((u.x-moon.x)*asp,u.y-moon.y));if(moon.z>0.){s=mix(s,vec3(1.,.95,.78),step(md,.03)*moon.z);s+=moon.z*vec3(.35,.3,.4)*exp(-md*9.)*.6;}
  gl_FragColor=vec4(finish(s,cell),1.);return;}
 float n1=D(vec2(1,0)),n2=D(vec2(-1,0)),n3=D(vec2(0,1)),n4=D(vec2(0,-1));
 float m=max(max(n1-d,n2-d),max(n3-d,n4-d));float e=smoothstep(uF*.35,uF,min(m,12.));float l=(n1+n2-2.*d)+(n3+n4-2.*d);
 if(ortho<.5)e*=1.-.85*smoothstep(clip.z,clip.z+45.,d);
 c=mix(c,c*vec3(.30,.26,.40),e*.8);if(e<.1)c*=1.+clamp(l,-.25,.5)*.55;
 gl_FragColor=vec4(finish(c,cell),1.);}`;

/** Draws one stage at a time on a canvas that sits behind the whole game. */
class World3D {
  private renderer?: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  private readonly lens = new THREE.PerspectiveCamera(22, 1, 10, 300);
  private readonly sun = new THREE.DirectionalLight('#fff', 1);
  private readonly hemi = new THREE.HemisphereLight('#fff', '#fff', 1);
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadScene = new THREE.Scene();
  private target?: THREE.WebGLRenderTarget;
  private finish?: THREE.ShaderMaterial;
  private stage: Stage | null = null;
  private mood: Mood = { ...DEFAULT_MOOD };
  private failed = false;
  private frame = 0;
  private last = 0;
  private started = 0;
  private slow = 0;
  private cost = { calls: 0, triangles: 0 };
  /** CSS pixels per miniature pixel, before the device rounds it. */
  private grain = 1.5;
  private samples = 2;
  /** The 390 x 844 playfield in window pixels. The page stretches it to its column, so each axis has its own scale. */
  private field = { x: 0, y: 0, sx: 1, sy: 1 };
  private w = 0;
  private h = 0;
  canvas?: HTMLCanvasElement;

  /** False when the device has no usable WebGL: every scene then keeps its flat look. */
  get available(): boolean { return this.boot(); }
  get active(): Stage | null { return this.stage; }

  private boot(): boolean {
    if (this.renderer) return !this.renderer.getContext().isContextLost();
    if (this.failed) return false;
    try {
      const canvas = document.createElement('canvas');
      canvas.id = 'world3d';
      canvas.setAttribute('aria-hidden', 'true');
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
      this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
      this.canvas = canvas;
      document.body.prepend(canvas);
      canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); window.setTimeout(this.renew, 1500); });
      canvas.addEventListener('webglcontextrestored', () => { this.refreshShadows(); this.wake(); });
    } catch {
      this.failed = true;
      return false;
    }
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -.002;
    this.sun.shadow.normalBias = .06;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.scene.fog = new THREE.Fog('#fff', 110, 230);
    const color = () => ({ value: new THREE.Color() });
    this.finish = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, vertexShader: FULLSCREEN, fragmentShader: FINISH,
      uniforms: {
        tC: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2() }, sh: { value: new THREE.Vector2() },
        top: color(), mid: color(), bot: color(), fogC: color(), moon: { value: new THREE.Vector3(.78, .88, 1) },
        clip: { value: new THREE.Vector4() }, focus: { value: new THREE.Vector4(0, 0, 1, 1) }, night: { value: 0 }, asp: { value: 1 }, t: shared.time,
        uF: { value: 1.6 }, ortho: { value: 0 }, dim: { value: 0 }, flakes: { value: 0 }, rain: { value: 0 }, mist: { value: 0 }, sky: { value: 1 },
      },
    });
    this.quad.material = this.finish;
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.wake);
    return true;
  }

  /** The device took the graphics away and never gave them back: carry on with the same stage on a new canvas. */
  private readonly renew = (): void => {
    if (!this.renderer?.getContext().isContextLost()) return;
    this.renderer.dispose();
    this.canvas?.remove();
    this.renderer = this.target = undefined;
    if (!this.boot()) { this.hide(); return; }
    if (!this.stage) return;
    this.resize();
    this.setMood(this.stage.mood);
    this.wake();
  };

  show(stage: Stage): boolean {
    if (!this.boot()) return false;
    this.clear();
    this.stage = stage;
    this.scene.add(stage.group);
    const glow = stage.group.userData.glow as { texture: THREE.Texture; rect: THREE.Vector4 } | undefined;
    if (glow) { shared.glowMap.value = glow.texture; shared.glowRect.value.copy(glow.rect); }
    document.body.classList.add('world3d');
    this.started = performance.now();
    this.resize();
    this.setMood(stage.mood);
    this.wake();
    return true;
  }

  /** Leave the miniature. Pass the stage to ignore a call from a scene that already lost the screen. */
  hide(stage?: Stage): void {
    if (stage && stage !== this.stage) return;
    this.clear();
    document.body.classList.remove('world3d');
  }

  private clear(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    const old = this.stage;
    this.stage = null;
    if (!old) return;
    this.scene.remove(old.group);
    old.dispose?.();
    if (old.keep) return;
    (old.group.userData.glow as { texture: THREE.Texture } | undefined)?.texture.dispose();
    old.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData.keep) m.geometry.dispose(); });
  }

  /** Change the weather or the hour of the current stage. */
  setMood(change: Partial<Mood>): void {
    this.mood = { ...DEFAULT_MOOD, ...this.stage?.mood, ...change };
    if (this.stage) this.stage.mood = this.mood;
    const L = lightFor(this.mood);
    this.sun.color.copy(L.sun);
    this.sun.intensity = L.sunPower;
    const center = this.stage?.shadow?.center ?? new THREE.Vector3();
    const size = this.stage?.shadow?.size ?? 16;
    const far = size * 4;
    this.sun.target.position.copy(center);
    this.sun.position.set(Math.sin(L.azimuth) * Math.cos(L.elevation), Math.sin(L.elevation), Math.cos(L.azimuth) * Math.cos(L.elevation) * .8 + .1).multiplyScalar(far / 2).add(center);
    Object.assign(this.sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: .5, far });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.refreshShadows();
    this.hemi.color.copy(L.sky);
    this.hemi.groundColor.copy(L.ground);
    this.hemi.intensity = L.hemi;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(L.fog);
    shared.snow.value = this.mood.snow;
    shared.lit.value = L.lit;
    shared.windowDay.value.copy(L.sky);
    shared.lampPower.value = L.lamp;
    shared.deep.value.copy(L.deep);
    shared.mid.value.copy(L.mid);
    shared.glint.value.copy(L.glint);
    const u = this.finish!.uniforms;
    u.top.value.copy(L.top); u.mid.value.copy(L.mid); u.bot.value.copy(L.bot); u.fogC.value.copy(L.fog);
    u.night.value = L.night;
    u.moon.value.x = this.stage?.moon?.x ?? .78;
    u.moon.value.y = this.stage?.moon?.y ?? .88;
    u.moon.value.z = Math.max(0, (this.mood.time - .6) / .25);
    if (u.moon.value.z > 1) u.moon.value.z = 1;
    u.flakes.value = this.mood.flakes; u.rain.value = this.mood.rain; u.mist.value = this.mood.fog;
    const sky = this.stage?.view.kind === 'free' && !this.mood.indoor;
    u.sky.value = sky ? 1 : 0;
    this.renderer!.setClearColor(this.stage?.backdrop ? new THREE.Color(this.stage.backdrop) : sky ? L.fog : new THREE.Color('#0d0a14'), 1);
  }

  /** Call after moving anything that casts a sun shadow. */
  refreshShadows(): void { if (this.renderer) this.renderer.shadowMap.needsUpdate = true; }

  private wake = (): void => {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.stage && !document.hidden) { this.last = performance.now(); this.frame = requestAnimationFrame(this.tick); }
  };

  private readonly tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const stage = this.stage;
    if (!stage || stage.driven) return;
    // A board barely moves behind the game: thirty frames a second saves the battery.
    const budget = stage.view.kind === 'board' ? 31 : 14;
    if (now - this.last >= budget) this.advance(now, budget);
  };

  /** Draw the next frame of a `driven` stage, in step with the scene that owns it. */
  step(): void { if (this.stage?.driven && !document.hidden) this.advance(performance.now(), 14); }

  private advance(now: number, budget: number): void {
    const delta = Math.max(0, now - this.last);
    this.last = now;
    this.adapt(delta, budget);
    this.draw(Math.min(delta, 100) / 1000, (now - this.started) / 1000);
  }

  /** Ordinary phones get coarser pixels before they ever get a slideshow. */
  private adapt(delta: number, budget: number): void {
    this.slow = this.slow * .95 + (delta > budget + 20 ? .05 : 0);
    if (this.slow < .6 || delta > 1000) return;
    this.slow = 0;
    if (this.samples > 1) this.samples = 1;
    else if (this.grain < 2.4) this.grain += .4;
    else return;
    this.resize();
  }

  /** Render exactly one frame. Used by the loop, tests and screenshots. */
  draw(delta = 0, seconds = shared.time.value): void {
    const stage = this.stage;
    if (!stage || !this.renderer || !this.target || !this.finish) return;
    shared.time.value = seconds;
    stage.update?.(seconds, delta);
    stage.group.traverse(o => { if (o.userData.tick) (o.userData.tick as (t: number) => void)(seconds); });
    for (let i = 0; i < MAX_FLAMES; i++) {
      const f = stage.flames?.[i];
      const p = shared.flamePos.value[i];
      const c = shared.flameColor.value[i];
      if (!f || !f.on) { p.set(0, -999, 0, .01); c.setRGB(0, 0, 0); continue; }
      p.set(f.position.x, f.position.y, f.position.z, f.radius);
      c.copy(f.color).multiplyScalar(f.power * (1 + f.flicker * Math.sin(seconds * 9 + i * 2.1) * Math.sin(seconds * 5.3 + i)));
    }
    const camera = this.aim(stage.view);
    const u = this.finish.uniforms;
    u.clip.value.set(camera.near, camera.far, stage.view.kind === 'free' ? stage.view.position.distanceTo(stage.view.target) + 22 : 0, 0);
    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(this.scene, camera);
    this.cost = { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  private aim(view: BoardView | FreeView): THREE.OrthographicCamera | THREE.PerspectiveCamera {
    const u = this.finish!.uniforms;
    const fog = this.scene.fog as THREE.Fog;
    if (view.kind === 'free') {
      this.lens.fov = view.fov;
      const d = view.position.distanceTo(view.target);
      this.lens.near = Math.max(1, d * .12);
      this.lens.far = d + 190;
      this.lens.aspect = this.w / this.h;
      this.lens.position.copy(view.position);
      this.lens.lookAt(view.target);
      this.lens.updateProjectionMatrix();
      this.lens.updateMatrixWorld();
      fog.near = d + 18 - this.mood.fog * d * .55;
      fog.far = d + 95 - this.mood.fog * (d * .3 + 55);
      u.ortho.value = 0;
      u.uF.value = Math.max(.7, d / 55);
      return this.lens;
    }
    const { x: fx, y: fy, sx, sy } = this.field;
    const cam = this.ortho;
    // Window edges expressed in world units, measured from the board's origin.
    cam.left = ((0 - fx) / sx - view.x) / view.unit;
    cam.right = ((window.innerWidth - fx) / sx - view.x) / view.unit;
    cam.top = -((0 - fy) / sy - view.y) / view.unit;
    cam.bottom = -((window.innerHeight - fy) / sy - view.y) / view.unit;
    const back = 60;
    cam.near = 1;
    cam.far = 160;
    cam.position.set(0, Math.sin(view.pitch) * back, Math.cos(view.pitch) * back);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    fog.near = 900;
    fog.far = 1000;
    u.ortho.value = 1;
    u.uF.value = .9;
    return cam;
  }

  private readonly resize = (): void => {
    if (!this.renderer || !this.canvas) return;
    const box = document.getElementById('game-container')?.getBoundingClientRect();
    if (box?.width) {
      // The page's CSS stretches the game's canvas over the whole container, unevenly on tall windows.
      this.field = { x: box.left, y: box.top, sx: box.width / GAME_WIDTH, sy: box.height / GAME_HEIGHT };
    }
    const dpr = window.devicePixelRatio || 1;
    const cell = Math.max(1, Math.round(this.grain * dpr * Math.min(1.5, Math.max(1, Math.min(this.field.sx, this.field.sy))))) / dpr;
    this.w = Math.ceil(window.innerWidth / cell);
    this.h = Math.ceil(window.innerHeight / cell);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.w, this.h, false);
    this.canvas.style.width = `${this.w * cell}px`;
    this.canvas.style.height = `${this.h * cell}px`;
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    const W = this.w * this.samples;
    const H = this.h * this.samples;
    this.target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    this.target.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    const u = this.finish!.uniforms;
    u.tC.value = this.target.texture;
    u.tD.value = this.target.depthTexture;
    u.px.value.set(1 / this.w, 1 / this.h);
    u.res.value.set(this.w, this.h);
    u.asp.value = this.w / this.h;
    const f = this.stage?.focus;
    u.dim.value = f?.dim ?? 0;
    if (f) {
      const a = this.toWindow(f.x, f.y);
      const b = this.toWindow(f.x + f.w, f.y + f.h);
      u.focus.value.set(a.x / window.innerWidth, 1 - b.y / window.innerHeight, b.x / window.innerWidth, 1 - a.y / window.innerHeight);
    }
  };
  /** Re-measure after the page layout changed without a window resize. */
  relayout(): void { this.resize(); }

  // ── coordinates ──
  toWindow(gameX: number, gameY: number): { x: number; y: number } {
    return { x: this.field.x + gameX * this.field.sx, y: this.field.y + gameY * this.field.sy };
  }
  toGame(windowX: number, windowY: number): { x: number; y: number } {
    return { x: (windowX - this.field.x) / this.field.sx, y: (windowY - this.field.y) / this.field.sy };
  }
  /** Where a world point lands in the window. `behind` is true off camera. */
  project(point: THREE.Vector3): { x: number; y: number; behind: boolean } {
    const v = point.clone().project(this.stage ? this.aim(this.stage.view) : this.lens);
    return { x: (v.x + 1) / 2 * window.innerWidth, y: (1 - v.y) / 2 * window.innerHeight, behind: v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2 };
  }
  /** Ray through a window point, for tapping things in the town. */
  ray(windowX: number, windowY: number): THREE.Raycaster {
    const caster = new THREE.Raycaster();
    caster.setFromCamera(new THREE.Vector2(windowX / window.innerWidth * 2 - 1, 1 - windowY / window.innerHeight * 2), this.stage ? this.aim(this.stage.view) : this.lens);
    return caster;
  }
  /** Numbers for performance tests. */
  stats(): { calls: number; triangles: number; width: number; height: number; samples: number } {
    return { ...this.cost, width: this.w, height: this.h, samples: this.samples };
  }
}

export const world3d = new World3D();

/** Turns game pixels into spots on the floor of a board. */
export class Board {
  readonly view: BoardView;
  private readonly squash: number;
  constructor(unit: number, x: number, y: number, pitch = 1.02) {
    this.view = { kind: 'board', unit, x, y, pitch };
    this.squash = Math.sin(pitch);
  }
  x(gameX: number): number { return (gameX - this.view.x) / this.view.unit; }
  z(gameY: number): number { return (gameY - this.view.y) / (this.view.unit * this.squash); }
  /** Length of a horizontal span. */
  w(gamePixels: number): number { return gamePixels / this.view.unit; }
  /** Depth of a vertical span on the floor. */
  d(gamePixels: number): number { return gamePixels / (this.view.unit * this.squash); }
  /** World height that rises `gamePixels` up the screen. */
  h(gamePixels: number): number { return gamePixels / (this.view.unit * Math.cos(this.view.pitch)); }
}
