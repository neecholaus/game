import { MeshStandardMaterial } from 'three';
import { NOISE_GLSL } from '../render/glsl';
import { shared } from '../render/uniforms';

/** Black winter water with a slow swell, carrying broken plates of pack ice. */
export function createSeaMaterial(): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ color: 0x16303b, roughness: 0.25 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying vec3 vWPos; ${NOISE_GLSL}
        float gFloe;
        float tSwell(vec2 p) {
          return tNoise(p * 0.35 + uTime * vec2(0.16, 0.1)) * 0.5 + tNoise(p * 1.1 - uTime * vec2(0.2, 0.27)) * 0.17;
        }`)
      .replace('#include <color_fragment>', `
        vec2 wp = vWPos.xz + vec2(uTime * 0.05, 0.0);
        vec2 plate = tPlates(wp * 0.24 + 0.2 * tNoise(wp * 0.5));
        float pack = smoothstep(0.3, 0.62, tFbm(wp * 0.02 + 3.0));
        float gap = mix(0.42, 0.06, pack) + plate.y * 0.12;
        gFloe = smoothstep(gap, gap + 0.025, plate.x) * step(plate.y, 0.7);
        float rim = smoothstep(gap - 0.09, gap, plate.x) * step(plate.y, 0.7);
        vec3 water = mix(diffuseColor.rgb, vec3(0.05, 0.17, 0.2), rim * 0.8);
        vec3 floe = vec3(0.68, 0.76, 0.84) * (0.82 + 0.24 * tFbm(wp * 1.2));
        diffuseColor.rgb = mix(water, floe, gFloe);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.9, gFloe);')
      .replace('#include <normal_fragment_maps>', `
        {
          float h = tSwell(vWPos.xz);
          vec3 n = vec3(h - tSwell(vWPos.xz + vec2(0.15, 0.0)), 0.4, h - tSwell(vWPos.xz + vec2(0.0, 0.15)));
          normal = normalize((viewMatrix * vec4(normalize(mix(n, vec3(0.0, 1.0, 0.0), gFloe)), 0.0)).xyz);
        }`);
  };
  return mat;
}
