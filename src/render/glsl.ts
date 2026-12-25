import { ShaderChunk } from 'three';
import { LAYERED } from './noiseTexture';

// Note how much light the lamps gave before the sun is added, so drifting clouds only dim the sun.
ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace('#if ( NUM_SUN_LIGHTS > 0 )', `
  vec3 lampDiffuse = reflectedLight.directDiffuse, lampSpecular = reflectedLight.directSpecular;
#if ( NUM_SUN_LIGHTS > 0 )`);

/** Shader helpers shared by the terrain, props, sea and character. Needs the `shared` uniforms. */
export const NOISE_GLSL = /* glsl */ `
  uniform sampler2D uNoise, uLayered;
  float tHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float tNoise(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    vec4 c = texelFetch(uNoise, ivec2(i) & 255, 0);
    return mix(mix(c.x, c.y, f.x), mix(c.z, c.w, f.x), f.y);
  }
  // The same, with how steeply it climbs along x and y in the last two: one read where comparing neighbours takes three.
  vec3 tNoiseD(vec2 p) {
    vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
    vec4 c = texelFetch(uNoise, ivec2(i) & 255, 0);
    float b = c.y - c.x, d = c.z - c.x, k = c.x - c.y - c.z + c.w;
    return vec3(c.x + b * u.x + d * u.y + k * u.x * u.y, du * (vec2(b, d) + k * u.yx));
  }
  float tRandom(vec2 cell) { return texelFetch(uNoise, ivec2(cell) & 255, 0).x; }
  // Three layers of it, baked: one read. See noiseTexture.ts.
  float tFbm(vec2 p) { return textureLod(uLayered, p / ${LAYERED.cells}.0, 0.0).x; }
  vec2 tFbmSlope(vec2 p) { return textureLod(uLayered, p / ${LAYERED.cells}.0, 0.0).yz; }
  // Irregular plates. x: distance to the nearest border, y: a random value for the plate.
  vec2 tPlates(vec2 p) {
    vec2 cell = floor(p), f = fract(p), nearest = vec2(0.0), id = vec2(0.0);
    float best = 8.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(i, j), o = vec2(tRandom(cell + g), tRandom(cell + g + 57.0));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < best) { best = d; nearest = r; id = cell + g; }
    }
    float border = 8.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(i, j), o = vec2(tRandom(cell + g), tRandom(cell + g + 57.0));
      vec2 r = g + o - f, away = r - nearest;
      if (dot(away, away) > 0.0001) border = min(border, dot(0.5 * (r + nearest), normalize(away)));
    }
    return vec2(border, tRandom(id + 11.0));
  }
  // Slow cloud shadows drifting over everything outdoors.
  float tClouds(vec2 p, float time) {
    return mix(0.5, 1.0, smoothstep(0.3, 0.56, tFbm(p * 0.009 + time * vec2(0.012, 0.007))));
  }
`;

/** Paste after the lights so clouds dim the sun but not the sky. */
export const CLOUD_LIGHT_GLSL = /* glsl */ `#include <lights_fragment_end>
  { float cloud = tClouds(vWPos.xz, uTime); reflectedLight.directDiffuse = mix(lampDiffuse, reflectedLight.directDiffuse, cloud); reflectedLight.directSpecular = mix(lampSpecular, reflectedLight.directSpecular, cloud); }`;
