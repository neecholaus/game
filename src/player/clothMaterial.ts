import { MeshStandardMaterial } from 'three';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../render/glsl';
import { shared } from '../render/uniforms';

/** Worn cloth: visible weave and grime up close, snow on the shoulders, a cool edge light. */
export function createClothMaterial(): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vWPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRest = position; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying vec3 vRest; varying vec3 vWPos; ${NOISE_GLSL}
        float tCloth(vec3 p) {
          vec2 q = vec2(p.x + p.z * 0.8, p.y);
          return tFbm(q * 22.0) * 0.012 + tNoise(vec2(q.x * 210.0, q.y * 60.0)) * 0.0011 + tNoise(vec2(q.x * 60.0, q.y * 210.0)) * 0.0011;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grime = tFbm(vec2(vRest.x + vRest.z, vRest.y) * 13.0);
        diffuseColor.rgb *= 0.78 + 0.42 * grime;`)
      .replace('#include <normal_fragment_maps>', `
        {
          const float e = 0.004;
          float h = tCloth(vRest);
          vec3 g = vec3(tCloth(vRest + vec3(e, 0, 0)) - h, tCloth(vRest + vec3(0, e, 0)) - h, tCloth(vRest + vec3(0, 0, e)) - h) / e;
          normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * 0.8);
          float up = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          float dust = smoothstep(0.7, 0.98, up + (grime - 0.5) * 0.7) * smoothstep(0.9, 1.3, vRest.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.92), dust * 0.55);
        }`)
      .replace('#include <lights_fragment_end>', `${CLOUD_LIGHT_GLSL}
        {
          // Light bounced from the snow, so the figure never sinks into a silhouette.
          float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
          reflectedLight.indirectDiffuse *= 1.35 + 1.6 * edge;
        }`);
  };
  return mat;
}
