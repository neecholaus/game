import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { CONFIG } from '../config';
import { shared } from './uniforms';

/** Flakes in a box that wraps around the camera's focus, so snow is always where you look. */
export class Snowfall {
  readonly points: Points;
  private amount = { value: 0.4 };
  private centre = { value: new Vector3() };
  private pixelScale = { value: 1 };

  constructor() {
    const n = CONFIG.render.snowflakes;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(Float32Array.from({ length: n * 3 }, Math.random), 3));
    g.setAttribute('seed', new BufferAttribute(Float32Array.from({ length: n }, (_, i) => i / n), 1));
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uTime: shared.uTime, uWind: shared.uWind, uAmount: this.amount, uCentre: this.centre, uScale: this.pixelScale },
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float uTime, uWind, uAmount, uScale; uniform vec3 uCentre; varying float vAlpha;
        void main() {
          vec3 box = vec3(46.0, 24.0, 46.0);
          float r = fract(seed * 917.0);
          vec3 p = position * box;
          p.y -= uTime * (0.9 + r * 0.8);
          p.x += uTime * uWind * (0.7 + r * 0.5) + sin(uTime * 0.8 + seed * 90.0) * 0.5;
          p.z += uTime * uWind * 0.35 + cos(uTime * 0.7 + seed * 70.0) * 0.5;
          vec3 origin = uCentre - box * 0.5 + vec3(0.0, 8.0, 0.0);
          p = origin + mod(p - origin, box);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((0.022 + 0.03 * r) * uScale / -mv.z, 1.0, 14.0);
          vAlpha = step(seed, uAmount) * smoothstep(1.0, 5.0, -mv.z) * (0.35 + 0.4 * r);
        }`,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float a = vAlpha * (1.0 - smoothstep(0.15, 0.5, length(gl_PointCoord - 0.5)));
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * a, a);
        }`,
    });
    this.points = new Points(g, material);
    this.points.frustumCulled = false;
  }

  set intensity(v: number) { this.amount.value = v; }

  update(focus: Vector3, viewportHeight: number): void {
    this.centre.value.copy(focus);
    this.pixelScale.value = viewportHeight / (2 * Math.tan((CONFIG.camera.fov * Math.PI) / 360));
  }
}
