import { MeshStandardMaterial } from 'three';
import { CONFIG } from '../config';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../render/glsl';
import { shared } from '../render/uniforms';

const HELPERS = /* glsl */ `
  /** Metres of ground under one pixel. What is finer than that is left out: it could only flicker. */
  float gPixel;
  /** 1 on bare asphalt, and 1 on anything driven flat. */
  float gTar, gPacked;
  float gIce, gRock, gDrift, gGlint, gBare, gShelter, gBend, gPatchy;
  vec2 gRockUv;

  // Wind-packed snow: ridges with one steep side, running across the wind. Calm under trees.
  // Gives only the slope, which is all the light needs: height would be fbm(p * 0.45) * 0.3 + ridge * 0.028 + noise(p * 6) * 0.012.
  vec2 tSnowSlope(vec2 p) {
    const vec2 ALONG = vec2(0.83, 0.56), ACROSS = vec2(-0.56, 0.83);
    vec2 slope = 0.3 * 0.45 * tFbmSlope(p * 0.45);
    if (gPixel < 0.14) slope += tNoiseD(p * 6.0).yz * 0.072 * (1.0 - smoothstep(0.07, 0.14, gPixel));
    if (gPatchy > 0.0) {
      vec2 w = vec2(dot(p, ALONG), dot(p, ACROSS));
      vec3 n = tNoiseD(w * vec2(0.3, 0.9));
      float wave = fract(w.y * 0.7 + gBend + n.x * 0.5), a = min(wave / 0.72, 1.0), b = clamp((wave - 0.76) / 0.24, 0.0, 1.0);
      float climb = 6.0 * a * (1.0 - a) / 0.72 * (1.0 - b * b * (3.0 - 2.0 * b)) - a * a * (3.0 - 2.0 * a) * 6.0 * b * (1.0 - b) / 0.24;
      slope += climb * gPatchy * 0.028 * (ALONG * n.y * 0.15 + ACROSS * (0.7 + n.z * 0.45));
    }
    return slope;
  }
  float tRock(vec2 q) {
    float ledge = abs(fract(q.y * 0.55 + tFbm(q * 0.35) * 1.6) - 0.5);
    return ledge * 0.5 + tFbm(q * 1.4) * 0.45 + tFbm(q * 5.0) * 0.1;
  }
  vec2 tSlope(vec2 p, vec2 q) {
    vec2 slope = gRock < 0.99 ? tSnowSlope(p) : vec2(0.0);
    if (gRock > 0.01) {
      const float e = 0.06;
      float h = tRock(q);
      slope = mix(slope, vec2(tRock(q + vec2(e, 0.0)) - h, tRock(q + vec2(0.0, e)) - h) / e, gRock);
    }
    return slope * mix(1.0, 0.35 * gDrift, gIce) * (1.0 - 0.85 * gTar - 0.3 * gPacked * (1.0 - gTar));
  }
  vec3 tIce(vec2 p) {
    float deep = tFbm(p * 0.09);
    vec3 c = mix(vec3(0.045, 0.115, 0.15), vec3(0.17, 0.31, 0.36), deep);
    // Pressure cracks: long plates, then finer ones inside some of them.
    vec2 warp = 0.22 * vec2(tNoise(p * 0.5), tNoise(p * 0.5 + 30.0));
    vec2 big = tPlates(p * 0.11 + warp * 0.6);
    float fine = big.y > 0.55 ? 1.0 - smoothstep(0.0, 0.012, tPlates(p * 0.42 + warp).x) : 0.0;
    float line = 1.0 - smoothstep(0.0, 0.003 + 0.006 * tNoise(p * 1.3), big.x);
    float halo = 1.0 - smoothstep(0.0, 0.11, big.x);
    c *= 0.88 + 0.24 * big.y;
    c += vec3(0.42, 0.52, 0.56) * (line * 0.75 + halo * 0.07 + fine * 0.2);
    // Clouds of trapped bubbles.
    float bubbles = smoothstep(0.62, 0.85, tNoise(p * 24.0)) * smoothstep(0.5, 0.75, tNoise(p * 0.6 + 80.0));
    return c + bubbles * 0.07;
  }
`;

/** Snow, rock and ice, painted per pixel from the vertex mix (ice, rock, snow depth, tree cover). */
const ROAD = HELPERS.replace('float gTar,', `const float ROAD_BARE = ${(0.72 - 0.4 * CONFIG.road.swept).toFixed(3)};\n  float gTar,`);

export function createTerrainMaterial(): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 surface; attribute vec3 road; varying vec4 vSurface; varying vec3 vRoad; varying vec3 vWPos; varying vec3 vWNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSurface = surface; vRoad = road; vWNormal = normal; vWPos = (modelMatrix * vec4(position, 1.0)).xyz;`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying vec4 vSurface; varying vec3 vRoad; varying vec3 vWPos; varying vec3 vWNormal;
        ${NOISE_GLSL} ${ROAD}`)
      .replace('#include <color_fragment>', `
        vec2 wp = vWPos.xz;
        gPixel = length(fwidth(wp));
        float rough = tFbm(wp * 0.9);
        float fine = gPixel < 0.16 ? mix(tNoise(wp * 5.3), 0.5, smoothstep(0.08, 0.16, gPixel)) : 0.5;
        // Steep faces are mapped by height, so rock never smears down a cliff.
        gRockUv = vec2(abs(vWNormal.x) > abs(vWNormal.z) ? wp.y : wp.x, vWPos.y);
        gRock = smoothstep(0.4, 0.56, vSurface.y + (rough - 0.5) * 0.9 + (fine - 0.5) * 0.12);
        gIce = smoothstep(0.46, 0.54, vSurface.x + (rough - 0.5) * 0.3);
        gDrift = gIce < 0.001 ? 0.0 : smoothstep(0.5, 0.62, tFbm(wp * vec2(0.09, 0.17) + 11.0) + (fine - 0.5) * 0.025);
        gShelter = vSurface.w;
        // Broad enough to share between the height samples taken for the normal.
        gBend = tNoise(wp * 0.21) * 2.4;
        gPatchy = smoothstep(0.35, 0.7, tNoise(wp * 0.12 + 5.0)) * (1.0 - gShelter);

        bool under = vSurface.z < -0.9 && gIce == 0.0;
        float broad = under ? 0.5 : tFbm(wp * 0.035);
        vec3 snow = mix(vec3(0.70, 0.78, 0.88), vec3(0.90, 0.915, 0.935), smoothstep(0.25, 0.75, broad));
        snow *= gPixel < 0.3 && !under ? 0.95 + 0.08 * mix(tFbm(wp * 2.3), 0.5, smoothstep(0.15, 0.3, gPixel)) : 0.99;

        // Thin snow lets frozen earth and flattened grass through, with a crisp melted edge.
        float thin = 1.0 - smoothstep(0.12, 0.36, vSurface.z);
        gBare = 0.0;
        // Well inside a meadow the grass hides all of this.
        if (thin > 0.0 && !under) gBare = smoothstep(0.75, 0.8, tFbm(wp * 0.7 + 60.0) + 0.14 * thin + (fine - 0.5) * 0.24 + (tNoise(wp * 17.0) - 0.5) * 0.12) * thin * (1.0 - gIce);
        if (gBare > 0.0) {
          float straw = tNoise(vec2(wp.x * 7.0 + wp.y * 24.0, wp.y * 5.0 - wp.x * 11.0));
          snow = mix(snow, mix(vec3(0.15, 0.115, 0.08), vec3(0.42, 0.34, 0.21), straw), gBare * 0.85);
        }

        // Open grass, with the snow lying on in rags along its edge.
        if (vSurface.z < 0.1) {
          float grass = smoothstep(0.0, 0.07, -vSurface.z - 0.42 + (rough - 0.5) * 0.9 + (fine - 0.5) * 0.16) * (1.0 - gIce);
          if (grass > 0.0) {
            float blade = gPixel < 0.1 ? tNoise(vec2(wp.x * 9.0 + wp.y * 31.0, wp.y * 7.0 - wp.x * 14.0)) : 0.5;
            float dry = clamp(tNoise(wp * 0.2 + 20.0) * 1.1 - 0.1 + (rough - 0.5) * 0.5, 0.0, 1.0);
            vec3 turf = mix(vec3(0.085, 0.105, 0.04), vec3(0.27, 0.225, 0.115), dry) * (0.7 + 0.6 * blade);
            turf = mix(turf, vec3(0.1, 0.075, 0.05), smoothstep(0.8, 0.9, tNoise(wp * 0.55 + 7.0) + (rough - 0.5) * 0.4) * 0.45);
            snow = mix(snow, turf, grass);
            gBare = max(gBare, grass);
            // No drifts to shape.
            gPatchy *= 1.0 - grass;
          }
        }

        gTar = gPacked = 0.0;
        if (vRoad.z > 0.01 && abs(vRoad.x) < 6.0) {
          float across = vRoad.x, along = vRoad.y, edge = abs(across) + (fine - 0.5) * 0.5;
          float on = (1.0 - smoothstep(3.7, 4.2, edge)) * vRoad.z;
          gPacked = on;
          snow *= 1.0 - 0.07 * on;
          // The wind keeps long strips of it bare, most of all where wheels once ran.
          float rut = 0.1 * exp(-pow((abs(abs(across) - 1.85) - 0.8) * 2.6, 2.0));
          float swept = tFbm(vec2(along * 0.045 + across * 0.05, across * 0.42) + 31.0) + rut + (rough - 0.5) * 0.22 + (fine - 0.5) * 0.07;
          gTar = smoothstep(ROAD_BARE, ROAD_BARE + 0.045, swept) * on;
          if (gTar > 0.0) {
            float crack = 1.0 - smoothstep(0.0, 0.05, abs(tNoise(vec2(along, across) * 0.62 + rough) - 0.5));
            vec3 tar = vec3(0.075, 0.078, 0.084) * (0.8 + 0.45 * fine) * (1.0 - 0.55 * crack);
            float paint = max((1.0 - smoothstep(0.05, 0.08, abs(abs(across) - 3.55))), 0.0), worn = smoothstep(0.3, 0.55, rough + (fine - 0.5) * 0.4);
            tar = mix(tar, vec3(0.46, 0.46, 0.44), paint * worn);
            float dash = (1.0 - smoothstep(0.05, 0.08, abs(abs(across) - 0.11))) * (across > 0.0 ? 1.0 : step(0.4, fract(along / 12.0)));
            tar = mix(tar, vec3(0.5, 0.33, 0.07), dash * worn);
            snow = mix(snow, tar, gTar);
          }
        }

        // Beneath trees: less light, fallen needles.
        if (gShelter > 0.01) {
          float litter = smoothstep(0.6, 0.75, tNoise(wp * 13.0) * 0.6 + tNoise(wp * 2.0) * 0.5) * gShelter;
          snow = mix(snow, vec3(0.20, 0.17, 0.12), litter * 0.55);
          snow *= mix(vec3(1.0), vec3(0.50, 0.57, 0.68), gShelter * 0.75);
        }

        vec3 rock = vec3(0.0);
        if (gRock > 0.0) {
        float strata = tFbm(vec2(gRockUv.x * 0.12, gRockUv.y * 0.9));
        rock = mix(vec3(0.13, 0.14, 0.16), vec3(0.32, 0.30, 0.285), strata);
        rock *= 0.65 + 0.7 * tFbm(gRockUv * vec2(1.1, 2.2));
        // Snow settles on the ledges.
        float ledge = fract(gRockUv.y * 0.55 + tFbm(gRockUv * 0.35) * 1.6);
        rock = mix(rock, snow, smoothstep(0.62, 0.8, ledge) * (1.0 - smoothstep(0.9, 1.0, ledge)) * smoothstep(0.35, 0.6, rough) * 0.9);
        }

        diffuseColor.rgb = mix(snow, rock, gRock);
        if (gIce > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, mix(tIce(wp), snow, gDrift * 0.94), gIce);
        // A dark damp seam where ice meets the bank.
        diffuseColor.rgb *= 1.0 - 0.28 * (1.0 - smoothstep(0.0, 0.09, abs(vSurface.x + (rough - 0.5) * 0.3 - 0.52))) * step(0.01, vSurface.x);
      `)
      .replace('#include <roughnessmap_fragment>', `
        float bareIce = gIce * (1.0 - gDrift);
        // A few grains per patch catch the sun.
        float near = 1.0 - smoothstep(12.0, 34.0, length(vViewPosition));
        vec2 grain = floor(wp * 42.0);
        gGlint = step(0.9965, tHash(grain)) * near * (1.0 - gIce) * (1.0 - gRock) * (1.0 - gBare) * (1.0 - gTar);
        float roughnessFactor = mix(roughness, 0.2 + 0.18 * rough, bareIce);
        roughnessFactor = mix(roughnessFactor, 0.3, gGlint);
      `)
      .replace('#include <normal_fragment_maps>', `
        {
          vec3 nW = normalize(vWNormal);
          vec3 alongX = abs(vWNormal.x) > abs(vWNormal.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
          vec2 slope = tSlope(wp, gRockUv);
          vec3 grad = mix(vec3(slope.x, 0.0, slope.y), alongX * slope.x + vec3(0.0, slope.y, 0.0), step(0.5, gRock));
          grad -= dot(grad, nW) * nW;
          vec3 jitter = vec3(tHash(grain + 3.0) - 0.5, 0.0, tHash(grain + 9.0) - 0.5) * 0.2 * gGlint;
          normal = normalize((viewMatrix * vec4(normalize(nW - grad + jitter), 0.0)).xyz);
        }
      `)
      .replace('#include <lights_fragment_end>', CLOUD_LIGHT_GLSL);
  };
  return mat;
}
