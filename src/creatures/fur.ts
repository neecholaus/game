import { BufferAttribute, BufferGeometry, MeshStandardMaterial } from 'three';
import type { Shape } from '../people/sculpt';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../render/glsl';
import { PAINT_FINISH, PAINT_GLSL } from '../render/paint';
import { shared } from '../render/uniforms';

/** A part of an animal. `fur` is how long the coat grows there, against the longest. */
export type Part = Shape & { fur: number };

/** Added to a shell's place in the coat, this makes it a whole skin coloured like the hair at that height, for animals too far off to show any. */
const SOLID = 2;
/** The whole coat for something in the distance: a solid middle, and a few stray hairs to break up its edge. */
export const FROM_AFAR = [0.8, SOLID + 0.55];

/** Fur is drawn as thin shells stacked outwards, each keeping only the hairs that reach it. */
/** Stack copies of the skin into one mesh, so a whole coat is a single draw. */
export function coat(skin: BufferGeometry, parts: Part[], shells: number | number[]): BufferGeometry {
  const layers = typeof shells === 'number' ? Array.from({ length: shells }, (_, k) => (shells - 1 - k) / (shells - 1)) : shells, SHELLS = layers.length;
  const position = skin.getAttribute('position'), n = position.count, lengths = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // Blend the lengths of whichever parts are closest, so the coat never ends in a line.
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    let sum = 0, weight = 0;
    for (const s of parts) {
      const bx = s.b.x - s.a.x, by = s.b.y - s.a.y, bz = s.b.z - s.a.z, len = bx * bx + by * by + bz * bz;
      const t = len > 0 ? Math.min(1, Math.max(0, ((x - s.a.x) * bx + (y - s.a.y) * by + (z - s.a.z) * bz) / len)) : 0;
      const d = Math.hypot(x - s.a.x - bx * t, y - s.a.y - by * t, z - s.a.z - bz * t) - (s.ra + (s.rb - s.ra) * t);
      const w = Math.exp(-Math.max(0, d) / 0.006);
      sum += s.fur * w; weight += w;
    }
    lengths[i] = weight > 1e-6 ? sum / weight : 0.3;
  }
  const g = new BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) {
    const from = skin.getAttribute(name) as BufferAttribute, array = from.array as Float32Array, all = new (array.constructor as typeof Float32Array)(array.length * SHELLS);
    for (let k = 0; k < SHELLS; k++) all.set(array, k * array.length);
    g.setAttribute(name, new BufferAttribute(all, from.itemSize));
  }
  const fur = new Float32Array(n * SHELLS * 2), base = skin.getIndex()!, index: number[] = [];
  // Outermost first, so the hidden skin beneath costs little.
  for (let k = 0; k < SHELLS; k++) {
    const layer = layers[k];
    for (let i = 0; i < n; i++) { fur[(k * n + i) * 2] = lengths[i]; fur[(k * n + i) * 2 + 1] = layer; }
    for (let i = 0; i < base.count; i += 3) {
      const [a, b, c] = [base.getX(i), base.getX(i + 1), base.getX(i + 2)];
      // Noses, claws and eyelids are bare.
      if (layer === 0 || layer >= SOLID || Math.max(lengths[a], lengths[b], lengths[c]) > 0.04) index.push(a + k * n, b + k * n, c + k * n);
    }
  }
  g.setAttribute('fur', new BufferAttribute(fur, 2));
  g.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  return g;
}

/** `longest` is the length of the longest hair in metres, and snow lies on whatever is above `snowFrom`. */
export function furMaterial({ longest, snowFrom }: { longest: number; snowFrom: number }): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  mat.customProgramCacheKey = () => `fur ${longest} ${snowFrom}`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 fur; uniform float uTime, uWind; varying vec3 vRest; varying vec3 vWPos; varying vec2 vFur;')
      // Hairs lie back along the body, droop, and stir in the wind.
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float high = mod(fur.y, 2.0), reach = fur.x * high * ${longest.toFixed(3)};
          vec3 lie = vec3(0.0, -0.45 - 0.35 * high, -1.0);
          lie.x += 0.16 * uWind * sin(uTime * 3.1 + position.z * 9.0 + position.y * 6.0) * high;
          lie -= normal * dot(lie, normal);
          transformed += (normal * (0.75 - 0.2 * high) + lie * 0.75 * high) * reach;
        }`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRest = position; vFur = fur; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying vec3 vRest; varying vec3 vWPos; varying vec2 vFur; ${NOISE_GLSL} ${PAINT_GLSL}
        // One hair per cell on whichever two axes face outwards most: its height, and where in the clump it stands.
        float tHairs(vec3 p, vec3 n, float cells) {
          vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
          return tNoise(p.yz * cells) * w.x + tNoise(p.xz * cells) * w.y + tNoise(p.xy * cells) * w.z;
        }
        varying vec3 vSkinNormal;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float h = mod(vFur.y, 2.0), clump = tHairs(vRest, vSkinNormal, 42.0), hair = tHairs(vRest + 3.0, vSkinNormal, 215.0) * 0.72 + clump * 0.5;
        // Fewer hairs reach each shell; the rest of the shell is empty air.
        if (h > 0.0 && vFur.y < 1.9 && (vFur.x < 0.03 || hair < 0.34 + 0.5 * pow(h, 0.8))) discard;
        // Grey-black guard hairs over paler underfur, dark down at the roots.
        float band = tFbm(vec2(vRest.z * 7.0 + vRest.x * 3.0, vRest.y * 10.0));
        diffuseColor.rgb *= 0.72 + 0.55 * band;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(0.4, 1.32, h), clamp(vFur.x * 4.0, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.028, 0.026), smoothstep(0.62, 0.95, h) * step(0.55, clump) * 0.55 * clamp(vFur.x * 1.5, 0.0, 1.0));
        // Snow caught along the back.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.92), smoothstep(${snowFrom.toFixed(3)}, ${(snowFrom + 0.1).toFixed(3)}, vRest.y) * smoothstep(0.6, 0.8, tNoise(vRest.xz * 24.0)) * smoothstep(0.5, 1.0, h) * 0.55 * step(vRest.z, 0.4));
        paintStrokes(vRest, vec3(0.0, 0.3, 0.95), 0.045);
        diffuseColor.rgb = paintColour(diffuseColor.rgb);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vFur.x < 0.03) roughnessFactor = 0.42;')
      .replace('#include <normal_fragment_maps>', `
        // Clumps part and catch the light.
        normal = normalize(normal + (vec3(clump, hair, clump * hair) - 0.45) * 0.75 * clamp(vFur.x * 2.5, 0.0, 1.0));`)
      .replace('#include <lights_fragment_end>', `${CLOUD_LIGHT_GLSL}
        {
          float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);
          reflectedLight.indirectDiffuse *= 1.15 + 1.1 * edge;
        }`)
      .replace('#include <opaque_fragment>', PAINT_FINISH);
    shader.vertexShader = shader.vertexShader.replace('attribute vec2 fur;', 'attribute vec2 fur; varying vec3 vSkinNormal;').replace('vRest = position;', 'vRest = position; vSkinNormal = normal;');
  };
  return mat;
}
