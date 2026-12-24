import { BufferAttribute, BufferGeometry, Color, LineSegments, ShaderMaterial, Vector3 } from 'three';
import { CONFIG } from '../config';
import { IN_SHELTER_GLSL } from './shelterLight';
import { shared } from './uniforms';

/** Streaks in a box that wraps around the camera's focus, slanting with the wind. */
export class Rain {
  readonly lines: LineSegments;
  private amount = { value: 0 };
  private centre = { value: new Vector3() };
  readonly tint = { value: new Color() };

  constructor() {
    const n = CONFIG.render.raindrops;
    const position = new Float32Array(n * 6), info = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const at = [Math.random(), Math.random(), Math.random()];
      position.set([...at, ...at], i * 6);
      info.set([i / n, 0, i / n, 1], i * 4);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('info', new BufferAttribute(info, 2));
    this.lines = new LineSegments(g, new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uShelterSize: shared.uShelterSize, uShelterFromWorld: shared.uShelterFromWorld, uTime: shared.uTime, uWind: shared.uWind, uBlown: shared.uBlown, uAmount: this.amount, uCentre: this.centre, uTint: this.tint },
      vertexShader: /* glsl */ `
        attribute vec2 info; uniform mat4 uShelterFromWorld; ${IN_SHELTER_GLSL}
        uniform float uTime, uWind, uBlown, uAmount; uniform vec3 uCentre; varying float vAlpha;
        void main() {
          vec3 box = vec3(34.0, 20.0, 34.0);
          float r = fract(info.x * 917.0), fall = 13.0 + r * 5.0;
          vec3 p = position * box + vec3(uBlown * 1.1, -uTime * fall, uBlown * 0.5);
          vec3 origin = uCentre - box * 0.5 + vec3(0.0, 6.0, 0.0);
          p = origin + mod(p - origin, box);
          p -= vec3(uWind * 1.1, -fall, uWind * 0.5) * 0.042 * info.y;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vAlpha = (inShelter((uShelterFromWorld * vec4(p, 1.0)).xyz) ? 0.0 : 1.0) * step(info.x, uAmount) * smoothstep(1.0, 4.0, -mv.z) * mix(0.75, 0.16, info.y);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint; varying float vAlpha;
        void main() { if (vAlpha < 0.01) discard; gl_FragColor = vec4(uTint, vAlpha); }`,
    }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 21;
  }

  update(focus: Vector3, amount: number): void {
    this.amount.value = amount;
    this.lines.visible = amount > 0.01;
    this.centre.value.copy(focus);
  }
}
