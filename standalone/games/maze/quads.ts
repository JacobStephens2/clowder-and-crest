import * as THREE from 'three';

/** Small painted marks: paw prints, rings, thought marks, sparks. All of them share one picture and one draw call. */
export const GLYPHS = ['paw', 'bang', 'ask', 'zzz', 'star', 'ring', 'dot', 'note', 'feather', 'arrow', 'heart', 'eyes', 'monster', 'stripe', 'puff', 'glow'] as const;
export type Glyph = typeof GLYPHS[number];
const CELL = 96;

function atlas(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = CELL * 4;
  const g = c.getContext('2d')!;
  const round = (x: number, y: number, r: number, ry = r) => { g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 7); g.fill(); };
  const text = (t: string, size: number) => {
    g.font = `900 ${size}px Georgia,serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#1b1026'; g.strokeText(t, 48, 51); g.fillText(t, 48, 51);
  };
  const paint: Record<Glyph, () => void> = {
    paw: () => { round(48, 60, 23, 19); round(20, 40, 10, 13); round(38, 23, 10, 13); round(59, 23, 10, 13); round(77, 40, 10, 13); },
    bang: () => text('!', 88), ask: () => text('?', 80), zzz: () => text('z', 74),
    star: () => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 17 : 42; g.lineTo(48 + Math.cos(a) * r, 50 + Math.sin(a) * r); } g.closePath(); g.fill(); },
    ring: () => { g.lineWidth = 8; g.beginPath(); g.arc(48, 48, 38, 0, 7); g.stroke(); },
    dot: () => round(48, 48, 40),
    note: () => { round(32, 70, 15, 12); round(68, 62, 15, 12); g.fillRect(40, 20, 8, 50); g.fillRect(76, 14, 7, 48); g.beginPath(); g.moveTo(40, 14); g.lineTo(83, 6); g.lineTo(83, 24); g.lineTo(40, 32); g.fill(); },
    feather: () => { g.beginPath(); g.moveTo(14, 82); g.quadraticCurveTo(12, 28, 82, 12); g.quadraticCurveTo(78, 66, 28, 74); g.fill(); },
    arrow: () => { for (const y of [14, 44]) { g.beginPath(); g.moveTo(48, y); g.lineTo(82, y + 30); g.lineTo(82, y + 44); g.lineTo(48, y + 16); g.lineTo(14, y + 44); g.lineTo(14, y + 30); g.fill(); } },
    heart: () => { g.beginPath(); g.moveTo(48, 84); g.bezierCurveTo(-16, 40, 22, -4, 48, 28); g.bezierCurveTo(74, -4, 112, 40, 48, 84); g.fill(); },
    eyes: () => { for (const x of [28, 68]) { g.beginPath(); g.moveTo(x - 17, 48); g.quadraticCurveTo(x, 22, x + 17, 48); g.quadraticCurveTo(x, 74, x - 17, 48); g.fill(); g.save(); g.globalCompositeOperation = 'destination-out'; round(x, 48, 4, 13); g.restore(); } },
    // The puffed-up cat as the dogs see her: arched back, spiked fur, a tail like a chimney brush.
    monster: () => {
      g.beginPath(); g.moveTo(16, 92); g.lineTo(22, 60);
      const spikes = [[14, 50], [24, 46], [18, 34], [30, 34], [27, 20], [39, 27], [40, 12], [50, 23], [55, 11], [60, 24]];
      for (const [x, y] of spikes) g.lineTo(x, y);
      g.lineTo(62, 30); g.lineTo(60, 12); g.lineTo(70, 24); g.lineTo(80, 24); g.lineTo(90, 12); g.lineTo(90, 36); g.quadraticCurveTo(88, 50, 76, 50); g.lineTo(80, 92); g.lineTo(68, 92); g.lineTo(62, 66); g.lineTo(38, 66); g.lineTo(32, 92); g.fill();
      g.beginPath(); g.moveTo(24, 62); g.quadraticCurveTo(-4, 46, 10, 4); g.lineTo(18, 8); g.quadraticCurveTo(12, 40, 30, 50); g.fill();
      g.save(); g.globalCompositeOperation = 'destination-out'; for (const x of [69, 82]) { g.beginPath(); g.moveTo(x - 5, 33); g.lineTo(x + 5, 36); g.lineTo(x, 41); g.fill(); } g.restore();
    },
    stripe: () => { g.fillRect(0, 10, 96, 76); },
    puff: () => { round(48, 52, 28); round(28, 58, 18); round(68, 56, 20); round(50, 32, 18); },
    glow: () => { const s = g.createRadialGradient(48, 48, 2, 48, 48, 47); s.addColorStop(0, '#fff'); s.addColorStop(.35, 'rgba(255,255,255,.55)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, 96, 96); },
  };
  GLYPHS.forEach((name, i) => {
    g.save(); g.translate((i % 4) * CELL, Math.floor(i / 4) * CELL);
    g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip();
    g.fillStyle = g.strokeStyle = '#fff'; paint[name](); g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
}

let picture: THREE.Texture | null = null;
const tint = new THREE.Color();

export class Quads {
  readonly mesh: THREE.Mesh;
  private readonly at: Float32Array; private readonly uv: Float32Array; private readonly rgba: Float32Array;
  private n = 0;
  private readonly geometry = new THREE.BufferGeometry();
  /** `flat` marks lie on the paving; the others face the viewer and are never covered. */
  constructor(private readonly max: number, readonly flat: boolean, private readonly lean = .95) {
    picture ??= atlas();
    this.at = new Float32Array(max * 12); this.uv = new Float32Array(max * 8); this.rgba = new Float32Array(max * 16);
    const index = new Uint16Array(max * 6);
    for (let i = 0; i < max; i++) index.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6);
    const g = this.geometry;
    for (const [name, a, size] of [['position', this.at, 3], ['uv', this.uv, 2], ['rgba', this.rgba, 4]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, size).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: flat, side: THREE.DoubleSide, uniforms: { map: { value: picture } },
      polygonOffset: flat, polygonOffsetUnits: -42000, polygonOffsetFactor: 0,
      vertexShader: 'attribute vec4 rgba;varying vec4 c;varying vec2 u;void main(){c=rgba;u=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform sampler2D map;varying vec4 c;varying vec2 u;void main(){vec4 t=texture2D(map,u);if(t.a*c.a<.01)discard;gl_FragColor=vec4(t.rgb*c.rgb,t.a*c.a);}',
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = flat ? 1 : 20; this.mesh.userData.keep = true;
  }
  begin(): void { this.n = 0; }
  /** Colours are as painted; above 1 they glow. */
  add(glyph: Glyph, x: number, y: number, z: number, w: number, color: string, alpha = 1, turn = 0, h = w, shine = 1): void {
    if (this.n >= this.max || alpha <= .01) return;
    const i = this.n++;
    const c = Math.cos(turn), s = Math.sin(turn);
    // Marks in the air lean back so that they face a camera looking down.
    const uy = this.flat ? 0 : Math.cos(this.lean), uz = this.flat ? -1 : -Math.sin(this.lean);
    let k = i * 12;
    for (const [a, b] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) {
      const px = a * w * c - b * h * s, py = a * w * s + b * h * c;
      this.at[k++] = x + px; this.at[k++] = y + py * uy; this.at[k++] = z + py * uz;
    }
    const g = GLYPHS.indexOf(glyph);
    const u0 = (g % 4) / 4 + .003, v0 = 1 - Math.floor(g / 4) / 4 - .003, q = .244;
    this.uv.set([u0, v0 - q, u0 + q, v0 - q, u0 + q, v0, u0, v0], i * 8);
    tint.set(color);
    for (let v = 0; v < 4; v++) this.rgba.set([tint.r * shine, tint.g * shine, tint.b * shine, alpha], i * 16 + v * 4);
  }
  end(): void {
    this.geometry.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
    for (const name of ['position', 'uv', 'rgba']) { const a = this.geometry.getAttribute(name) as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true; }
  }
}
