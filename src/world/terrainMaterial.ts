import { MeshStandardMaterial } from 'three';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../render/glsl';
import { shared } from '../render/uniforms';

const HELPERS = /* glsl */ `
  float gIce, gRock, gDrift, gGlint, gBare, gShelter, gBend, gPatchy;
  vec2 gRockUv;

  // Wind-packed snow: ridges with one steep side, running across the wind. Calm under trees.
  float tSnow(vec2 p) {
    vec2 w = vec2(dot(p, vec2(0.83, 0.56)), dot(p, vec2(-0.56, 0.83)));
    float wave = fract(w.y * 0.7 + gBend + tNoise(w * vec2(0.3, 0.9)) * 0.5);
    float ridge = smoothstep(0.0, 0.72, wave) * (1.0 - smoothstep(0.76, 1.0, wave));
    return tFbm(p * 0.45) * 0.3 + ridge * gPatchy * 0.028 + tNoise(p * 6.0) * 0.012;
  }
  float tRock(vec2 q) {
    float ledge = abs(fract(q.y * 0.55 + tFbm(q * 0.35) * 1.6) - 0.5);
    return ledge * 0.5 + tFbm(q * 1.4) * 0.45 + tFbm(q * 5.0) * 0.1;
  }
  float tHeight(vec2 p, vec2 q) {
    float h = gRock < 0.99 ? tSnow(p) : 0.0;
    if (gRock > 0.01) h = mix(h, tRock(q), gRock);
    return mix(h, h * 0.35 * gDrift, gIce);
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
export function createTerrainMaterial(): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 surface; varying vec4 vSurface; varying vec3 vWPos; varying vec3 vWNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSurface = surface; vWNormal = normal; vWPos = (modelMatrix * vec4(position, 1.0)).xyz;`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying vec4 vSurface; varying vec3 vWPos; varying vec3 vWNormal;
        ${NOISE_GLSL} ${HELPERS}`)
      .replace('#include <color_fragment>', `
        vec2 wp = vWPos.xz;
        float rough = tFbm(wp * 0.9);
        float fine = tNoise(wp * 5.3);
        // Steep faces are mapped by height, so rock never smears down a cliff.
        gRockUv = vec2(abs(vWNormal.x) > abs(vWNormal.z) ? wp.y : wp.x, vWPos.y);
        gRock = smoothstep(0.4, 0.56, vSurface.y + (rough - 0.5) * 0.9 + (fine - 0.5) * 0.12);
        gIce = smoothstep(0.46, 0.54, vSurface.x + (rough - 0.5) * 0.3);
        gDrift = smoothstep(0.5, 0.62, tFbm(wp * vec2(0.09, 0.17) + 11.0) + (fine - 0.5) * 0.025);
        gShelter = vSurface.w;
        // Broad enough to share between the height samples taken for the normal.
        gBend = tNoise(wp * 0.21) * 2.4;
        gPatchy = smoothstep(0.35, 0.7, tNoise(wp * 0.12 + 5.0)) * (1.0 - gShelter);

        float broad = tFbm(wp * 0.035);
        vec3 snow = mix(vec3(0.70, 0.78, 0.88), vec3(0.90, 0.915, 0.935), smoothstep(0.25, 0.75, broad));
        snow *= 0.95 + 0.08 * tFbm(wp * 2.3);

        // Thin snow lets frozen earth and flattened grass through, with a crisp melted edge.
        float thin = 1.0 - smoothstep(0.12, 0.36, vSurface.z);
        gBare = 0.0;
        if (thin > 0.0) gBare = smoothstep(0.75, 0.8, tFbm(wp * 0.7 + 60.0) + 0.14 * thin + (fine - 0.5) * 0.24 + (tNoise(wp * 17.0) - 0.5) * 0.12) * thin * (1.0 - gIce);
        if (gBare > 0.0) {
          float straw = tNoise(vec2(wp.x * 7.0 + wp.y * 24.0, wp.y * 5.0 - wp.x * 11.0));
          snow = mix(snow, mix(vec3(0.15, 0.115, 0.08), vec3(0.42, 0.34, 0.21), straw), gBare * 0.85);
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
        rock = mix(vec3(0.17, 0.18, 0.20), vec3(0.42, 0.39, 0.36), strata);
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
        gGlint = step(0.9965, tHash(grain)) * near * (1.0 - gIce) * (1.0 - gRock) * (1.0 - gBare);
        float roughnessFactor = mix(roughness, 0.2 + 0.18 * rough, bareIce);
        roughnessFactor = mix(roughnessFactor, 0.3, gGlint);
      `)
      .replace('#include <normal_fragment_maps>', `
        {
          vec3 nW = normalize(vWNormal);
          const float e = 0.06;
          vec3 alongX = abs(vWNormal.x) > abs(vWNormal.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
          float h0 = tHeight(wp, gRockUv);
          float hx = (tHeight(wp + vec2(e, 0.0), gRockUv + vec2(e, 0.0)) - h0) / e;
          float hy = (tHeight(wp + vec2(0.0, e), gRockUv + vec2(0.0, e)) - h0) / e;
          vec3 grad = mix(vec3(hx, 0.0, hy), alongX * hx + vec3(0.0, hy, 0.0), step(0.5, gRock));
          grad -= dot(grad, nW) * nW;
          vec3 jitter = vec3(tHash(grain + 3.0) - 0.5, 0.0, tHash(grain + 9.0) - 0.5) * 0.2 * gGlint;
          normal = normalize((viewMatrix * vec4(normalize(nW - grad + jitter), 0.0)).xyz);
        }
      `)
      .replace('#include <lights_fragment_end>', CLOUD_LIGHT_GLSL);
  };
  return mat;
}
