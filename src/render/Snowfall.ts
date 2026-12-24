import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Vector3 } from 'three';
import { CONFIG } from '../config';
import { IN_SHELTER_GLSL } from './shelterLight';
import { shared } from './uniforms';

/** Flakes in the air in a steady fall. */
const STEADY = 3500;

/** Flakes in a box that wraps around the camera's focus, so snow is always where you look. */
export class Snowfall {
  readonly points: Points;
  private amount = { value: 0.4 };
  private centre = { value: new Vector3() };
  /** Flakes take on the colour of the air. */
  readonly tint = { value: new Color(0.85, 0.9, 1) };
  private pixelScale = { value: 1 };

  constructor() {
    const n = CONFIG.render.snowflakes;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(Float32Array.from({ length: n * 3 }, Math.random), 3));
    g.setAttribute('seed', new BufferAttribute(Float32Array.from({ length: n }, (_, i) => i / n), 1));
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uShelterSize: shared.uShelterSize, uShelterFromWorld: shared.uShelterFromWorld, uTime: shared.uTime, uWind: shared.uWind, uBlown: shared.uBlown, uTint: this.tint, uAmount: this.amount, uCentre: this.centre, uScale: this.pixelScale },
      vertexShader: /* glsl */ `
        attribute float seed; uniform mat4 uShelterFromWorld; ${IN_SHELTER_GLSL}
        uniform float uTime, uWind, uBlown, uAmount, uScale; uniform vec3 uCentre; varying float vAlpha; varying vec3 vStreak;
        void main() {
          vec3 box = vec3(46.0, 24.0, 46.0);
          float r = fract(seed * 917.0);
          vec3 p = position * box;
          p.y -= uTime * (0.9 + r * 0.8);
          p.x += uBlown * (0.7 + r * 0.5) + sin(uTime * 0.8 + seed * 90.0) * 0.5;
          p.z += uBlown * 0.35 + cos(uTime * 0.7 + seed * 70.0) * 0.5;
          vec3 origin = uCentre - box * 0.5 + vec3(0.0, 8.0, 0.0);
          p = origin + mod(p - origin, box);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          // In a gale each flake smears along its path across the screen.
          vec3 path = mat3(viewMatrix) * vec3(uWind * (0.7 + r * 0.5), -(0.9 + r * 0.8), uWind * 0.35);
          vStreak = vec3(normalize(path.xy + 1e-4) * vec2(1.0, -1.0), 1.0 + 0.7 * max(0.0, length(path.xy) - 1.5));
          gl_PointSize = clamp((0.022 + 0.03 * r) * (1.0 + 1.1 * smoothstep(0.4, 1.0, uAmount)) * uScale / -mv.z * vStreak.z, 1.0, 40.0);
          vAlpha = (inShelter((uShelterFromWorld * vec4(p, 1.0)).xyz) ? 0.0 : 1.0) * step(seed, uAmount) * smoothstep(1.0, 5.0, -mv.z) * (0.35 + 0.4 * r + 0.3 * smoothstep(0.4, 1.0, uAmount));
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint; varying float vAlpha; varying vec3 vStreak;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          q = vec2(dot(q, vStreak.xy), dot(q, vec2(-vStreak.y, vStreak.x)) * vStreak.z);
          float a = vAlpha * (1.0 - smoothstep(0.15, 0.5, length(q)));
          if (a < 0.01) discard;
          gl_FragColor = vec4(uTint * a, a);
        }`,
    });
    this.points = new Points(g, material);
    this.points.frustumCulled = false;
  }

  /** 1 is a steady fall; a blizzard goes past 2. */
  set intensity(v: number) { this.amount.value = (v * STEADY) / CONFIG.render.snowflakes; }

  update(focus: Vector3, viewportHeight: number): void {
    this.centre.value.copy(focus);
    this.pixelScale.value = viewportHeight / (2 * Math.tan((CONFIG.camera.fov * Math.PI) / 360));
  }
}
