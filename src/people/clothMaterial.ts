import { MeshStandardMaterial } from 'three';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../render/glsl';
import { PAINT_FINISH, PAINT_GLSL } from '../render/paint';
import { shared } from '../render/uniforms';

const BARE = { value: 0 };

/** Worn cloth, painted: strokes along each limb, folds where it bends, snow on the shoulders and a cool edge light. */
export function createClothMaterial(frost: { value: number } = BARE): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, { uFrost: frost });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 grain; varying vec3 vGrain; varying vec3 vRest; varying vec3 vWPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRest = position; vGrain = grain; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uFrost; varying vec3 vGrain; varying vec3 vRest; varying vec3 vWPos; ${NOISE_GLSL} ${PAINT_GLSL}
        float tCloth(vec3 p) {
          vec2 q = vec2(p.x + p.z * 0.8, p.y);
          return tFbm(q * 22.0) * 0.012 + (tNoise(vec2(q.x * 210.0, q.y * 60.0)) + tNoise(vec2(q.x * 60.0, q.y * 210.0))) * 0.0011 * (1.0 - 0.8 * uPaint);
        }
        // Creases gathered round a joint, lying across the limb.
        float tFolds(vec3 p, vec3 joint, vec3 along, float reach) {
          vec3 d = p - joint;
          float t = dot(d, along), wander = pNoise(d * 16.0 + joint * 9.0) * 5.0;
          return smoothstep(0.35, 0.95, sin(t * 105.0 + wander)) * exp(-dot(d, d) / (reach * reach));
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grime = tFbm(vec2(vRest.x + vRest.z, vRest.y) * 13.0);
        diffuseColor.rgb *= 0.82 + 0.34 * grime;
        {
          vec3 half_ = vec3(abs(vRest.x), vRest.yz);
          float folds = tFolds(half_, vec3(0.385, 1.235, 0.03), vec3(0.707, -0.707, 0.0), 0.085) + tFolds(half_, vec3(0.1, 0.5, 0.0), vec3(0.0, 1.0, 0.0), 0.1)
            + tFolds(half_, vec3(0.08, 1.08, 0.12), vec3(0.25, 0.97, 0.0), 0.1) + tFolds(half_, vec3(0.2, 1.36, 0.06), vec3(0.8, 0.6, 0.0), 0.08) + tFolds(half_, vec3(0.09, 1.09, -0.13), vec3(-0.2, 0.98, 0.0), 0.1);
          diffuseColor.rgb *= 1.0 - 0.38 * clamp(folds, 0.0, 1.0);
        }
        paintStrokes(vRest, vGrain, 0.03);
        diffuseColor.rgb = paintColour(diffuseColor.rgb);`)
      .replace('#include <normal_fragment_maps>', `
        {
          const float e = 0.004;
          float h = tCloth(vRest);
          vec3 g = vec3(tCloth(vRest + vec3(e, 0, 0)) - h, tCloth(vRest + vec3(0, e, 0)) - h, tCloth(vRest + vec3(0, 0, e)) - h) / e;
          normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * 0.8);
          float up = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          float dust = smoothstep(0.7, 0.98, up + (grime - 0.5) * 0.7) * smoothstep(0.9, 1.3, vRest.y) * 0.55;
          float rime = uFrost * smoothstep(0.75 - 0.95 * uFrost, 1.15 - 0.8 * uFrost, up * 0.6 + pBroad * 0.75 + grime * 0.2);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.81, 0.9) * (0.86 + 0.2 * pFine), max(dust, rime * 0.92));
        }`)
      .replace('#include <lights_fragment_end>', `${CLOUD_LIGHT_GLSL}
        {
          // Light bounced from the snow, so the figure never sinks into a silhouette.
          float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
          reflectedLight.indirectDiffuse *= 1.35 + 1.6 * edge;
        }`)
      .replace('#include <opaque_fragment>', PAINT_FINISH);
  };
  return mat;
}
