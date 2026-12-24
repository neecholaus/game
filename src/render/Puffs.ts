import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { shared } from './uniforms';

const MAX = 1200;
const SNOW: [number, number, number] = [0.82, 0.87, 0.94];

/** Give this as the opacity for something wet: hard-edged, and drawn out along the way it flies. */
export const LIQUID = 2;

/** Short-lived soft particles: breath, kicked-up snow, wood chips. */
export class Puffs {
  readonly points: Points;
  private next = 0;
  private start = new BufferAttribute(new Float32Array(MAX * 3), 3);
  private velocity = new BufferAttribute(new Float32Array(MAX * 3), 3);
  /** Birth time, lifetime, size, opacity. */
  private info = new BufferAttribute(new Float32Array(MAX * 4).fill(-100), 4);
  /** Colour, then gravity. */
  private look = new BufferAttribute(new Float32Array(MAX * 4), 4);
  private scale = { value: 1 };

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', this.start);
    g.setAttribute('velocity', this.velocity);
    g.setAttribute('info', this.info);
    g.setAttribute('look', this.look);
    this.points = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: shared.uTime, uScale: this.scale },
      vertexShader: /* glsl */ `
        attribute vec3 velocity; attribute vec4 info; attribute vec4 look; uniform float uTime, uScale; varying float vA; varying vec3 vColor; varying vec3 vDraw;
        void main() {
          float age = uTime - info.x, t = age / max(info.y, 0.001);
          vec3 p = position + velocity * (1.0 - exp(-age * 2.5)) / 2.5;
          p.y -= 0.5 * look.w * age * age;
          vColor = look.rgb;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          bool alive = t >= 0.0 && t < 1.0;
          bool wet = info.w > 1.5;
          vec2 going = (viewMatrix * vec4(velocity * exp(-age * 2.5) - vec3(0.0, look.w * age, 0.0), 0.0)).xy;
          float pace = length(going);
          vDraw = wet ? vec3(pace > 0.01 ? going / pace : vec2(1.0, 0.0), 1.0 + min(pace * 0.6, 2.4)) : vec3(0.0);
          gl_PointSize = alive ? info.z * (wet ? vDraw.z : 0.4 + 1.6 * sqrt(t)) * uScale / -mv.z : 0.0;
          vA = alive ? (wet ? 1.0 - smoothstep(0.85, 1.0, t) : info.w * (1.0 - t) * smoothstep(0.0, 0.12, t)) : 0.0;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vColor; varying vec3 vDraw;
        void main() {
          vec2 c = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y);
          // Fat at the front, thinning to nothing behind.
          float along = dot(c, vDraw.xy), over = abs(dot(c, vec2(-vDraw.y, vDraw.x))) * vDraw.z / mix(0.45, 1.0, smoothstep(-0.5, 0.3, along));
          float a = vDraw.z > 0.5 ? vA * (1.0 - smoothstep(0.3, 0.5, length(vec2(along, over)))) : vA * (1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5)));
          if (a < 0.004) discard;
          gl_FragColor = vec4(vColor, a);
        }`,
    }));
    this.points.frustumCulled = false;
  }

  emit(at: Vector3, velocity: Vector3, life: number, size: number, opacity: number, color = SNOW, gravity = 0): void {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.start.setXYZ(i, at.x, at.y, at.z);
    this.velocity.setXYZ(i, velocity.x, velocity.y, velocity.z);
    this.info.setXYZW(i, shared.uTime.value, life, size, opacity);
    this.look.setXYZW(i, ...color, gravity);
    this.look.needsUpdate = true;
    this.start.needsUpdate = this.velocity.needsUpdate = this.info.needsUpdate = true;
  }

  resize(viewportHeight: number, fov: number): void {
    this.scale.value = viewportHeight / (2 * Math.tan((fov * Math.PI) / 360));
  }
}
