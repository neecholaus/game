import { CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial } from 'three';
import { NOISE_GLSL } from './glsl';
import { shared } from './uniforms';

const FLAME_VERTEX = /* glsl */ `
  uniform float uHeat, uPush, uSize; varying vec2 vUv;
  void main() {
    vUv = uv;
    // Turns about its upright axis to face the camera, leaning a little when seen from above.
    vec3 origin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 away = normalize(origin - cameraPosition);
    vec3 right = normalize(cross(away, vec3(0.0, 1.0, 0.0)));
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) - away * away.y * 0.55);
    float size = (0.18 + 0.82 * uHeat) * uSize;
    vec3 p = origin + right * position.x * mix(0.55, 1.0, uHeat) * uSize + up * position.y * size - away * uPush;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const FLAME_FRAGMENT = /* glsl */ `
  uniform float uHeat, uTime, uSeed, uWind, uRagged; varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
    float t = uTime * 1.5 + uSeed;
    // Tongues rise, waver more towards the top, and tear off.
    p.x += (tNoise(vec2(p.y * 2.6 - t * 1.9, uSeed)) - 0.5) * 0.75 * p.y + 0.10 * uWind * p.y * p.y;
    float lick = tNoise(vec2(p.x * 4.6 * (1.0 + 0.5 * uRagged) + uSeed, p.y * 2.5 - t * 2.3)) * 0.6 + tNoise(vec2(p.x * 9.5, p.y * 5.0 - t * 4.1) + uSeed) * 0.4;
    float width = 0.62 * pow(max(0.0, 1.0 - p.y), 0.62) * smoothstep(-0.05, 0.14, p.y);
    float body = 1.0 - abs(p.x) / max(width, 0.001);
    float f = body * 1.15 + (lick - 0.6 - 0.1 * uRagged) * (1.1 + 2.7 * p.y + 2.6 * uRagged);
    float shape = smoothstep(0.02, 0.32, f);
    float core = smoothstep(0.35, 1.0, f) * (1.0 - 0.6 * p.y);
    vec3 c = mix(vec3(0.85, 0.07, 0.004), vec3(2.1, 0.46, 0.03), smoothstep(0.08, 0.55, f));
    c = mix(c, vec3(2.9, 1.3, 0.2), core * 0.8);
    c *= 1.0 - 0.5 * uRagged;
    float a = (1.0 - 0.25 * uRagged) * shape * smoothstep(0.0, 0.25, uHeat);
    if (a < 0.01) discard;
    // Partly solid, so it still shows against bright snow.
    gl_FragColor = vec4(c * a, a * 0.72);
  }`;

export type Flame = Mesh<PlaneGeometry, ShaderMaterial>;

/** One tongue of fire that always faces the camera. `push` brings it forward, out of whatever it burns.
 *  `ragged` tears it into separate licks, for big fires. */
export function createFlame(width: number, height: number, push = 0, ragged = 0): Flame {
  const flame = new Mesh(new PlaneGeometry(width, height).translate(0, height * 0.45, 0), new ShaderMaterial({
    uniforms: { ...shared, uHeat: { value: 0 }, uSeed: { value: Math.random() * 50 }, uPush: { value: push }, uRagged: { value: ragged }, uSize: { value: 1 } },
    vertexShader: FLAME_VERTEX, fragmentShader: FLAME_FRAGMENT, transparent: true, depthWrite: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  }));
  flame.frustumCulled = false;
  flame.renderOrder = 20;
  return flame;
}

/** How high it burns, 0 to 1, and how much bigger than it was made. */
export function setFlame(flame: Flame, heat: number, size = 1): void {
  flame.material.uniforms.uSize.value = size;
  flame.material.uniforms.uHeat.value = heat;
  flame.visible = heat > 0.03;
}

export function dropFlame(flame: Flame): void {
  flame.removeFromParent();
  flame.geometry.dispose();
  flame.material.dispose();
}
