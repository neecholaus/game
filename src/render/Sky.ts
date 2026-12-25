import { BufferAttribute, BufferGeometry, Color, type ColorRepresentation, Mesh, ShaderMaterial, Vector3 } from 'three';
import { NOISE_GLSL } from './glsl';
import { shared } from './uniforms';

export interface SkyLook {
  /** Colour overhead. The horizon always matches the fog, so far hills melt into it. */
  zenith: ColorRepresentation;
  cloudLit: ColorRepresentation;
  cloudDark: ColorRepresentation;
  /** All 0 to 1. */
  clouds: number;
  stars: number;
  aurora: number;
  /** 1 when the light in the sky is the moon. */
  moon: number;
  /** Colour along the horizon where the sun has just been or is about to be, how strong, and in which direction. */
  afterglow: ColorRepresentation;
  glow: number;
  glowFrom: number;
}

/** Everything above the land: gradient, sun or moon, drifting clouds, stars and northern lights. */
export class Sky {
  readonly mesh: Mesh;
  private uniforms = {
    uNoise: shared.uNoise, uLayered: shared.uLayered, uTime: shared.uTime, uBlown: shared.uBlown, uFlash: shared.uFlash,
    uHorizon: { value: new Color() }, uZenith: { value: new Color() },
    uCloudLit: { value: new Color() }, uCloudDark: { value: new Color() },
    uSunColor: { value: new Color() }, uToSun: { value: new Vector3(0, 1, 0) },
    uClouds: { value: 0 }, uStars: { value: 0 }, uAurora: { value: 0 }, uMoon: { value: 0 }, uRisen: { value: 1 },
    uAfterglow: { value: new Color() }, uGlow: { value: 0 }, uGlowFrom: { value: new Vector3(1, 0, 0) },
  };

  constructor() {
    // One triangle over the whole screen at the far plane, drawn last so hidden sky costs nothing.
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new Mesh(g, new ShaderMaterial({ uniforms: this.uniforms, depthWrite: false, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  apply(look: SkyLook, horizon: ColorRepresentation, sunColor: ColorRepresentation, toSun: Vector3, risen: number, glowFrom: Vector3): void {
    const u = this.uniforms;
    u.uHorizon.value.set(horizon);
    u.uZenith.value.set(look.zenith);
    u.uCloudLit.value.set(look.cloudLit);
    u.uCloudDark.value.set(look.cloudDark);
    u.uSunColor.value.set(sunColor);
    u.uToSun.value.copy(toSun);
    u.uClouds.value = look.clouds;
    u.uStars.value = look.stars;
    u.uAurora.value = look.aurora;
    u.uMoon.value = look.moon;
    u.uRisen.value = risen;
    u.uAfterglow.value.set(look.afterglow);
    u.uGlow.value = look.glow;
    u.uGlowFrom.value.copy(glowFrom);
  }
}

const VERTEX = /* glsl */ `
  varying vec3 vRay;
  void main() {
    vec4 far = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
    vRay = transpose(mat3(viewMatrix)) * (far.xyz / far.w);
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }`;

const FRAGMENT = /* glsl */ `
  varying vec3 vRay;
  uniform float uTime, uBlown, uFlash, uClouds, uStars, uAurora, uMoon, uRisen, uGlow;
  uniform vec3 uHorizon, uZenith, uCloudLit, uCloudDark, uSunColor, uToSun, uAfterglow, uGlowFrom;
  ${NOISE_GLSL}

  float billow(vec2 p) {
    const mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < 5; i++) { sum += tNoise(p) * size; p = turn * p * 2.07 + 5.1; size *= 0.5; }
    return sum;
  }

  // Each cell of a flattened sky holds at most one star.
  float starLayer(vec2 p, float rarity) {
    vec2 cell = floor(p);
    float roll = tHash(cell);
    if (roll < rarity) return 0.0;
    vec2 at = vec2(tHash(cell + 17.0), tHash(cell + 43.0)) * 0.7 + 0.15;
    float pixel = length(fwidth(p));
    float size = max(0.045, pixel * 0.75);
    float bright = pow(tHash(cell + 71.0), 5.0) * 2.2 + 0.16;
    float twinkle = 0.75 + 0.25 * sin(uTime * (1.5 + roll * 3.0) + roll * 400.0);
    return bright * twinkle * smoothstep(size, 0.0, length(p - cell - at));
  }

  // Curtains of light: a folded line drawn on ever higher sheets, green below and violet above.
  vec3 aurora(vec3 dir) {
    vec3 sum = vec3(0.0);
    float jitter = tHash(gl_FragCoord.xy);
    for (int i = 0; i < 22; i++) {
      float t = (float(i) + jitter) / 22.0;
      vec2 p = dir.xz / (dir.y + 0.1) * (1.0 + t * 0.42);
      vec2 fold = vec2(tNoise(p * 1.3 + uTime * 0.035), tNoise(p * 1.3 + 40.0 - uTime * 0.03)) - 0.5;
      vec2 q = p + fold * 1.1;
      float line = 1.0 - abs(tNoise(q * vec2(0.6, 1.7) + vec2(uTime * 0.015, 3.0)) * 2.0 - 1.0);
      // Fine rays run up each curtain, and whole stretches of it brighten and fade.
      float rays = 0.35 + 0.65 * tNoise(q * vec2(13.0, 4.0) + uTime * 0.25);
      line = pow(line, 16.0) * rays * smoothstep(0.2, 0.65, tNoise(p * 0.7 + 80.0 + uTime * 0.02));
      vec3 tint = mix(vec3(0.06, 0.85, 0.42), vec3(0.42, 0.16, 0.75), smoothstep(0.1, 0.95, t));
      sum += tint * line * smoothstep(0.0, 0.08, t) * exp(-t * 2.4);
    }
    // Strongest to the north.
    return sum * 0.4 * smoothstep(0.05, 0.3, dir.y) * smoothstep(-1.1, 0.5, -dir.z);
  }

  void main() {
    vec3 dir = normalize(vRay);
    float high = max(dir.y, 0.0);
    float clear = smoothstep(0.02, 0.24, high); // haze swallows everything near the horizon
    vec3 color = mix(uHorizon, uZenith, 1.0 - exp(-max(high - 0.03, 0.0) * 3.8));

    // Low sun lights the haze in a wide band, warm at the bottom and pink above it.
    float side = dot(normalize(dir.xz + 1e-4), uGlowFrom.xz) * 0.5 + 0.5;
    float band = uGlow * (0.12 + 0.88 * pow(side, 5.0));
    vec3 blush = mix(uAfterglow, vec3(0.62, 0.30, 0.46), smoothstep(0.04, 0.3, high));
    color = mix(color, blush, band * exp(-high * 5.5) * smoothstep(-0.02, 0.05, dir.y));

    if (uStars > 0.0 && high > 0.0) {
      vec2 flat2 = dir.xz / (1.0 + dir.y);
      float stars = starLayer(flat2 * 75.0, 0.72) + starLayer(flat2 * 140.0 + 9.0, 0.6) * 0.45;
      float river = smoothstep(0.34, 0.0, abs(dot(dir, normalize(vec3(0.75, 0.25, 0.6))))) * tFbm(flat2 * 7.0);
      color += (vec3(0.85, 0.92, 1.0) * stars * (1.0 + river * 2.0) + vec3(0.03, 0.036, 0.055) * river) * uStars * clear;
    }
    if (uAurora > 0.0 && high > 0.0) color += aurora(dir) * uAurora;

    float toward = max(dot(dir, uToSun), 0.0);
    color += uSunColor * (pow(toward, 7.0) * 0.1 + pow(toward, 90.0) * 0.25 + pow(toward, 1500.0) * 0.8) * clear * (1.0 - uClouds * 0.6) * mix(1.0, 0.35, uMoon) * uRisen;
    float disc = smoothstep(0.99990, 0.99994, toward) * (1.0 - smoothstep(0.7, 0.95, uClouds));
    float face = mix(1.0, 0.65 + 0.5 * tFbm(dir.xz * 90.0), uMoon); // the moon is mottled
    color = mix(color, uSunColor * mix(7.0, 1.5, uMoon) * face, disc * uRisen);

    if (uClouds > 0.0 && high > 0.0) {
      vec2 p = dir.xz / (high + 0.16);
      vec2 drift = uTime * vec2(0.002, 0.001) + uBlown * vec2(0.006, 0.0035);
      vec2 q = p * 2.1 + drift;
      q += (tNoise(q * 1.7 + 4.0) - 0.5) * 0.5;
      float edge = mix(0.74, 0.16, uClouds);
      float body = billow(q);
      float cover = smoothstep(edge, edge + 0.13, body);
      // Thinner towards the sun means that side catches the light.
      float shade = billow(q + uToSun.xz * 0.22 * uRisen);
      float lit = clamp(0.55 + (body - shade) * 2.6 - (body - edge) * 0.7, 0.0, 1.0);
      vec3 cloud = mix(uCloudDark, uCloudLit, lit);
      cloud += uAfterglow * band * exp(-high * 3.0) * 0.5;
      cloud += uRisen * uSunColor * pow(toward, 14.0) * (1.0 - cover * 0.8) * 0.4;
      // Wisps far above the main layer.
      float wisp = smoothstep(0.42, 0.85, billow(p * vec2(0.5, 2.1) - drift * 0.4 + 30.0)) * 0.5 * min(1.0, uClouds * 2.0);
      color = mix(color, mix(uZenith, uCloudLit, 0.75), wisp * clear);
      color = mix(color, cloud, cover * clear * 0.94);
    }
    color += vec3(0.62, 0.70, 1.0) * uFlash * (0.25 + 0.75 * uClouds) * (0.35 + 0.9 * tFbm(dir.xz * 3.0 + 7.0));
    gl_FragColor = vec4(color, 1.0);
  }`;
