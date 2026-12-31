import * as THREE from 'three';
import { shared, spriteMaterial, surfaces, type Surface } from '../materials';

/** Cat position and the size of the hole cut through anything hiding it (0 = none). */
export const peek = { value: new THREE.Vector4(0, 0, 0, 0) };

const DECLARE = 'uniform vec4 uPeek;\n';
/** Cuts a round window through walls and roofs that stand between us and the cat. */
const CUT = `if(uPeek.w>0.){vec3 pd=uPeek.xyz-cameraPosition;float pl=length(pd);pd/=pl;vec3 pq=vWP-cameraPosition;float pa=dot(pq,pd);
if(pa<pl-1.3&&vWP.y>uPeek.y-.1&&length(pq-pd*pa)<uPeek.w)discard;}\n`;

let skins: Record<Surface, THREE.Material> | null = null;

/** The kit's own surfaces, plus the peek-through window and correct light on repeated things. */
export function townSkins(): Record<Surface, THREE.Material> {
  if (skins) return skins;
  const base = surfaces();
  const out = { ...base };
  for (const name of ['flat', 'roof', 'stone', 'cobble', 'plank', 'flag', 'grass', 'plaster'] as const) {
    const original = base[name] as THREE.MeshLambertMaterial;
    const skin = original.clone();
    skin.onBeforeCompile = (shader, renderer) => {
      original.onBeforeCompile(shader, renderer);
      shader.uniforms.uPeek = peek;
      shader.vertexShader = shader.vertexShader.replace('vWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;', `
#ifdef USE_INSTANCING
vWP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal;
#else
vWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;
#endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${DECLARE}`)
        .replace('#include <color_fragment>', `${CUT}#include <color_fragment>`);
    };
    skin.customProgramCacheKey = () => 'town';
    out[name] = skin;
  }
  const glass = base.window as THREE.ShaderMaterial;
  out.window = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...glass.uniforms, uPeek: peek },
    vertexShader: glass.vertexShader.replace('varying vec3 vC;', 'varying vec3 vC;varying vec3 vWP;').replace('vC=color;', 'vC=color;vWP=(modelMatrix*vec4(position,1.)).xyz;'),
    fragmentShader: DECLARE + glass.fragmentShader.replace('varying vec3 vC;void main(){', `varying vec3 vC;varying vec3 vWP;void main(){${CUT}`),
  });
  const sea = base.water as THREE.ShaderMaterial;
  // Far water must fade into the evening like the hills behind it.
  out.water = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...sea.uniforms, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } },
    vertexShader: sea.vertexShader.replace('varying vec3 w;', 'varying vec3 w;varying float vF;').replace('gl_Position=projectionMatrix*viewMatrix*p;', 'vec4 q=viewMatrix*p;vF=-q.z;gl_Position=projectionMatrix*q;'),
    fragmentShader: sea.fragmentShader.replace('varying vec3 w;', 'varying vec3 w;varying float vF;uniform vec3 fogColor;uniform float fogNear,fogFar;')
      .replace('gl_FragColor=vec4(c,1.);', 'gl_FragColor=vec4(mix(c,fogColor,smoothstep(fogNear,fogFar,vF)),1.);'),
  });
  return (skins = out);
}

/** Swap the kit's surfaces for the town's own on a finished group. */
export function dress(group: THREE.Object3D): void {
  const base = surfaces();
  const mine = townSkins();
  const names = Object.keys(base) as Surface[];
  group.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const name = names.find(k => base[k] === mesh.material);
    if (name) mesh.material = mine[name];
  });
}

export { shared, spriteMaterial };
