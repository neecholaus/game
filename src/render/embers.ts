import { AdditiveBlending, CircleGeometry, Mesh, ShaderMaterial } from 'three';
import { NOISE_GLSL } from './glsl';
import { shared } from './uniforms';

export type Embers = Mesh<CircleGeometry, ShaderMaterial>;

/** A bed of coals glowing under and between the wood. Set `uGlow` from 0 to 1. */
export function createEmbers(radius: number): Embers {
  const bed = new Mesh(new CircleGeometry(radius, 24).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: { ...shared, uGlow: { value: 0 } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vAt; varying vec2 vPlace;
      void main() { vAt = uv * 2.0 - 1.0; vec4 w = modelMatrix * vec4(position, 1.0); vPlace = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uGlow, uTime; varying vec2 vAt; varying vec2 vPlace;
      ${NOISE_GLSL}
      void main() {
        // Separate coals with dark cracks between, each breathing at its own pace.
        vec2 coal = tPlates(vPlace * 27.0 + tNoise(vPlace * 40.0) * 0.8);
        float breath = 0.6 + 0.4 * sin(uTime * (0.7 + coal.y * 1.6) + coal.y * 40.0);
        float edge = 1.0 - smoothstep(0.35, 1.0, length(vAt) + (tNoise(vPlace * 9.0) - 0.5) * 0.5);
        float hot = smoothstep(0.02, 0.4, coal.x) * 1.5 * smoothstep(0.1, 0.0, coal.y - 0.15 - 0.5 * uGlow) * breath * edge * uGlow;
        gl_FragColor = vec4((vec3(1.5, 0.17, 0.015) + vec3(1.2, 0.55, 0.08) * hot * hot) * hot * 1.6 + vec3(0.35, 0.05, 0.0) * edge * uGlow * 0.5, 1.0);
      }`,
  }));
  bed.renderOrder = 19;
  return bed;
}
