import { DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry } from 'three';
import { cellSeed, createRng } from '../../core/random';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../../render/glsl';
import { shared } from '../../render/uniforms';
import type { PropInstance } from '../scatter';
import { PROPS, type PropDef, type PropKind } from './catalog';

interface Batch { mesh: InstancedMesh | null; geometry: BufferGeometry; kind: PropKind; far: boolean }

/** One instanced batch per model, refilled whenever the set of loaded chunks changes. */
export class PropRenderer {
  readonly group = new Group();
  private batches = new Map<string, Batch>();
  private materials = new Map<PropKind, MeshStandardMaterial>();

  constructor(seed: number) {
    (Object.keys(PROPS) as PropKind[]).forEach((kind, k) => {
      const def = PROPS[kind];
      this.materials.set(kind, createPropMaterial(def));
      for (let v = 0; v < def.variants; v++) {
        for (const far of [false, true]) {
          const geometry = def.build(createRng(cellSeed(seed, k, v, 77)), far);
          this.batches.set(`${kind}:${v}:${far}`, { mesh: null, geometry, kind, far });
        }
      }
    });
  }

  rebuild(chunks: Iterable<{ props: PropInstance[]; far: boolean }>): void {
    const lists = new Map<string, PropInstance[]>();
    for (const chunk of chunks) {
      for (const p of chunk.props) {
        const key = `${p.kind}:${p.variant}:${chunk.far}`;
        const list = lists.get(key);
        if (list) list.push(p); else lists.set(key, [p]);
      }
    }
    for (const [key, batch] of this.batches) this.fill(batch, lists.get(key) ?? []);
  }

  private fill(batch: Batch, list: PropInstance[]): void {
    if (!batch.mesh || batch.mesh.instanceMatrix.count < list.length) {
      if (batch.mesh) { this.group.remove(batch.mesh); batch.mesh.dispose(); }
      const mesh = new InstancedMesh(batch.geometry, this.materials.get(batch.kind)!, Math.ceil(list.length * 1.4) + 8);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = PROPS[batch.kind].castShadow && !batch.far;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      batch.mesh = mesh;
    }
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), pos = new Vector3(), scale = new Vector3();
    list.forEach((p, i) => {
      m.compose(pos.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.rotation), scale.setScalar(p.scale));
      batch.mesh!.setMatrixAt(i, m);
    });
    batch.mesh.count = list.length;
    batch.mesh.visible = list.length > 0;
    batch.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const b of this.batches.values()) { b.mesh?.dispose(); b.geometry.dispose(); }
    for (const m of this.materials.values()) m.dispose();
  }
}

const SURFACE = { bark: 0, birch: 1, rock: 2 };

/** Matte surface that sways in the wind, collects snow, and fades where it hides the player. */
function createPropMaterial(def: PropDef): MeshStandardMaterial {
  const surface = SURFACE[def.surface ?? 'bark'];
  const fades = def.layer === 'large'; // ground cover is too small to hide anyone
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: DoubleSide });
  mat.customProgramCacheKey = () => `prop:${def.thin ?? false}:${surface}:${fades}`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, { uSway: { value: def.sway } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 frond; varying vec3 vFrond; varying vec3 vWPos; varying vec3 vLocal; varying float vUp;
        uniform float uTime, uWind, uSway; uniform vec4 uHit; varying float vTint;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFrond = frond; vLocal = position; vUp = normal.y;
        #ifdef USE_INSTANCING
          vec2 origin = instanceMatrix[3].xz;
          vTint = fract(sin(dot(origin, vec2(12.9898, 78.233))) * 43758.5453);
          float gust = sin(uTime * 0.9 + origin.x * 0.07 + origin.y * 0.05) * 0.6 + 0.7;
          float bend = uSway * uWind * position.y * 0.008 * gust;
          transformed.x += bend * (0.6 + sin(uTime * 2.1 + origin.x + position.y * 0.5));
          transformed.z += bend * sin(uTime * 1.7 + origin.y + position.y * 0.6);
          float since = uTime - uHit.z;
          if (since < 1.5 && distance(origin, uHit.xy) < 0.02) {
            transformed.xz += uHit.w * 0.014 * position.y * exp(-since * 4.5) * vec2(sin(since * 34.0), cos(since * 29.0));
          }
          vWPos = (instanceMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uPlayerView; uniform vec2 uWindow; uniform float uTime;
        varying float vTint; varying vec3 vFrond; varying vec3 vWPos; varying vec3 vLocal; varying float vUp;
        ${NOISE_GLSL}
        float gOutline, gNeedle;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        {
          vec3 f = -vViewPosition;
          float ahead = f.z - uPlayerView.z;
          if (ahead > -0.2 && ${fades}) {
            // Taller than wide, to fit a standing figure.
            vec2 off = (f.xy / -f.z - uPlayerView.xy / -uPlayerView.z) * -uPlayerView.z;
            float d = length(off * vec2(1.0, 0.72));
            float hide = (1.0 - smoothstep(uWindow.x, uWindow.y, d)) * smoothstep(-0.2, 0.25, ahead);
            // Anything right in front of the lens goes too.
            hide = max(hide, 1.0 - smoothstep(0.34, 0.46, f.z / uPlayerView.z));
            float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            if (hide > dither) discard;
          }
          if (vFrond.y >= 0.0) {
            // Cut the blade into needle sprays that sweep towards the tip.
            float outline = vFrond.y < 0.62 ? vFrond.y / 0.62 : (1.0 - vFrond.y) / 0.38;
            gOutline = abs(vFrond.x) / max(outline, 0.001);
            gNeedle = abs(fract(vFrond.y * 19.0 - abs(vFrond.x) * 4.0 + vTint) * 2.0 - 1.0);
            if (gOutline > 0.45 + 0.6 * gNeedle) discard;
          }
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        const vec3 SNOW = vec3(0.76, 0.82, 0.90);
        diffuseColor.rgb *= 0.86 + 0.28 * vTint;
        if (vFrond.y >= 0.0) {
          diffuseColor.rgb *= 0.7 + 0.5 * gNeedle;
          // Snow lies in pads along the middle of each bough and breaks up towards the needles.
          float lump = tNoise(vec2(vFrond.x * 5.0, vFrond.y * 7.0) + vFrond.z * 91.0 + vTint * 37.0);
          float pad = vFrond.z * 0.95 - gOutline * 0.7 - lump * 0.75 + vFrond.y * 0.1;
          diffuseColor.rgb = mix(diffuseColor.rgb, SNOW * (0.86 + 0.16 * lump), smoothstep(-0.02, 0.2, pad) * (gl_FrontFacing ? 0.95 : 0.1));
        }
        ${SURFACE_GLSL[surface]}`)
      .replace('#include <lights_fragment_end>', CLOUD_LIGHT_GLSL);
    if (def.thin) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal *= faceDirection;`);
  };
  return mat;
}

const SURFACE_GLSL = [
  /* bark: long vertical furrows */ `
    else {
      float furrow = tNoise(vec2((vLocal.x + vLocal.z) * 26.0, vLocal.y * 2.6));
      diffuseColor.rgb *= 0.72 + 0.55 * furrow;
    }`,
  /* birch: dark dashes around a pale trunk */ `
    {
      float dash = tNoise(vec2(vLocal.x * 9.0 + vLocal.z * 7.0, vLocal.y * 17.0));
      float pale = smoothstep(0.3, 0.5, diffuseColor.r);
      diffuseColor.rgb *= mix(1.0, mix(0.22, 1.0, smoothstep(0.2, 0.34, dash)), pale);
      diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 1.1, vLocal.y));
    }`,
  /* rock: mottled stone, lichen, and a snow cap with a ragged edge */ `
    {
      vec2 q = vLocal.xz * 2.2 + vLocal.y * vec2(1.7, -1.3);
      float grain = tFbm(q * 2.4 + vTint * 20.0);
      diffuseColor.rgb *= 0.6 + 0.8 * grain;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.29, 0.17), smoothstep(0.6, 0.72, tFbm(q * 1.3 + 9.0)) * 0.4);
      float cap = smoothstep(0.5, 0.68, vUp + (grain - 0.5) * 0.55);
      diffuseColor.rgb = mix(diffuseColor.rgb, SNOW, cap);
    }`,
];
