import { Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { createRng } from '../core/random';
import type { World } from '../world/World';
import type { Mood } from './Atmosphere';
import { IN_SHELTER_GLSL } from './shelterLight';
import { shared } from './uniforms';

/** Dead leaves: gold, rust, red and plain brown. */
const COLOURS = [0xd89a28, 0xc4701c, 0xa83c1a, 0x86582c, 0xcf8c30, 0x6c4426].map((c) => new Color(c));

/** One leaf lying flat, a metre long: folded a little down the middle, curled up at the tip, with a stalk. */
function leaf(): number[] {
  const half: [number, number][] = [[-0.36, 0.1], [-0.12, 0.27], [0.16, 0.22], [0.5, 0]], bend = (z: number) => z * z * 0.45, out: number[] = [];
  const mid = (z: number) => [0, bend(z), z], edge = (s: number, [z, x]: [number, number]) => [s * x, bend(z) + x * 0.4, z];
  for (const s of [1, -1]) {
    out.push(...mid(-0.42), ...edge(s, half[0]), ...mid(-0.12), ...edge(s, half[0]), ...edge(s, half[1]), ...mid(-0.12));
    out.push(...mid(-0.12), ...edge(s, half[1]), ...edge(s, half[2]), ...mid(-0.12), ...edge(s, half[2]), ...mid(0.5));
  }
  out.push(-0.014, bend(0.42), -0.42, 0.014, bend(0.42), -0.42, 0.03, bend(0.7), -0.7);
  return out;
}

/**
 * Leaves going by on the wind: thick where the ground is bare and autumn trees stand, only now and then one out on the snow.
 * All of it is one thing to draw, and the graphics card does the moving.
 */
export class Leaves {
  readonly mesh: Mesh;
  private uniforms = {
    uShelterSize: shared.uShelterSize, uShelterFromWorld: shared.uShelterFromWorld, uTime: shared.uTime,
    uGone: { value: 0 }, uAmount: { value: 0 }, uCentre: { value: new Vector3() }, uGround: { value: new Vector3() },
    uSun: { value: new Color() }, uToSun: { value: new Vector3() }, uAir: { value: new Color() },
  };
  private geometry = new InstancedBufferGeometry();
  private most = CONFIG.leaves.most;
  private time = 0;

  constructor() {
    const rng = createRng(4177), n = this.most, g = this.geometry, where: number[] = [], roll: number[] = [], tint: number[] = [];
    for (let i = 0; i < n; i++) {
      where.push(rng(), rng(), rng(), (i + 0.5) / n); roll.push(rng(), rng(), rng());
      const c = COLOURS[Math.floor(rng() * COLOURS.length)], b = 0.75 + rng() * 0.5; tint.push(c.r * b, c.g * b, c.b * b);
    }
    g.setAttribute('position', new Float32BufferAttribute(leaf(), 3));
    g.computeVertexNormals();
    g.setAttribute('place', new InstancedBufferAttribute(new Float32Array(where), 4));
    g.setAttribute('roll', new InstancedBufferAttribute(new Float32Array(roll), 3));
    g.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(tint), 3));
    this.mesh = new Mesh(g, new ShaderMaterial({ uniforms: this.uniforms, side: DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    this.mesh.frustumCulled = false;
  }

  /** `focus` is where he is, `calm` 0 to 1 how far to thin them out, as from up in the air. */
  update(focus: Vector3, world: World, mood: Mood, rain: number, calm: number, dt: number): void {
    const u = this.uniforms, c = CONFIG.leaves, wind = shared.uWind.value;
    this.time += dt;
    // Gusts: a rush, and then a lull. Added up, so that a change never makes them jump.
    const gust = Math.max(0, Math.sin(this.time * 0.37) * 0.6 + Math.sin(this.time * 0.83 + 2) * 0.4);
    u.uGone.value += (0.5 + Math.min(wind, 4) * 1.1) * (0.7 + 0.9 * gust) * dt;
    const { x, z } = focus, s = world.gen.sample(x, z), leafy = lerp(c.onSnow, 1, smoothstep(0.05, 0.5, s.bare));
    const want = leafy * lerp(0.45, 1, smoothstep(0.3, 2, wind)) * (1 - 0.6 * clamp(rain)) * (1 - 0.7 * clamp(mood.snowfall / 2.5)) * (1 - calm);
    u.uAmount.value = damp(u.uAmount.value, want, 0.5, dt);
    this.geometry.instanceCount = Math.min(this.most, Math.ceil((u.uAmount.value + 0.04) * this.most));
    this.mesh.visible = this.most > 0 && u.uAmount.value > 0.01;
    if (!this.mesh.visible) return;
    // The lie of the land, as one slope: enough to keep them skimming over it.
    const far = 7, h = (dx: number, dz: number) => world.heightAt(x + dx, z + dz);
    u.uCentre.value.set(x, damp(u.uCentre.value.y || focus.y, h(0, 0), 6, dt), z);
    u.uGround.value.set(damp(u.uGround.value.x, (h(far, 0) - h(-far, 0)) / (2 * far), 4, dt), 0, damp(u.uGround.value.z, (h(0, far) - h(0, -far)) / (2 * far), 4, dt));
    const e = (mood.elevation * Math.PI) / 180, a = (mood.azimuth * Math.PI) / 180;
    u.uToSun.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    // No shadow falls on them, so they are lit as if half in the shade, and by the moon hardly at all.
    u.uSun.value.set(mood.sun).multiplyScalar((lerp(0.75, 0.2, mood.moon) * mood.sunPower * smoothstep(-0.5, 7, mood.elevation)) / Math.PI);
    u.uAir.value.set(mood.sky).multiplyScalar((mood.ambient * lerp(1, 0.6, mood.moon)) / Math.PI);
  }
}

const VERTEX = /* glsl */ `
  attribute vec4 place; attribute vec3 roll, tint;
  uniform float uTime, uGone, uAmount; uniform vec3 uCentre, uGround, uSun, uToSun, uAir; uniform mat4 uShelterFromWorld;
  varying vec3 vColor;
  ${IN_SHELTER_GLSL}
  mat3 turnX(float a) { float s = sin(a), c = cos(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
  mat3 turnY(float a) { float s = sin(a), c = cos(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
  void main() {
    const float WIDE = 30.0;
    float pace = 0.6 + 0.6 * roll.x, own = roll.y * 6.283, along = uGone * pace;
    vec2 at = place.xy * WIDE + vec2(0.944, 0.33) * along;
    // Carried round in eddies as they go.
    at += vec2(sin(along * 0.55 + own), cos(along * 0.7 + own * 3.0)) * (0.5 + roll.z);
    at = mod(at - uCentre.xz + WIDE * 0.5, WIDE) - WIDE * 0.5;
    // Two in three skip along the ground, and the rest ride high.
    float hop = abs(sin(along * (0.45 + 0.5 * roll.z) + own));
    float high = place.z < 0.66 ? 0.04 + hop * (0.25 + 1.1 * roll.z) : 1.1 + place.z * 2.4 + 0.8 * sin(along * 0.4 + own);
    vec3 p = vec3(uCentre.x + at.x, uCentre.y + dot(at, uGround.xz) + high, uCentre.z + at.y);
    // Over and over, faster the faster it goes.
    float spin = along * (1.6 + 2.2 * roll.z) + own;
    mat3 turn = turnY(own * 5.0 + along * (roll.x - 0.5) * 1.4) * turnX(spin + 0.8 * sin(spin * 0.6));
    // They shrink away at the edge of their patch, right by the lens, and indoors, so none is seen to come or go.
    vec4 seen = viewMatrix * vec4(p, 1.0);
    float size = (0.075 + 0.06 * roll.y) * (1.0 - smoothstep(0.38, 0.49, max(abs(at.x), abs(at.y)) / WIDE)) * smoothstep(0.5, 1.4, -seen.z) * smoothstep(place.w, place.w + 0.04, uAmount + 0.04);
    if (inShelter((uShelterFromWorld * vec4(p, 1.0)).xyz)) size = 0.0;
    vec3 n = turn * normal;
    // Light comes through a leaf as well as off it.
    float facing = dot(n, uToSun);
    vColor = tint * (uAir * (0.8 + 0.2 * n.y) + uSun * (0.25 + 0.75 * abs(facing)));
    gl_Position = projectionMatrix * viewMatrix * vec4(p + turn * position * size, 1.0);
  }`;
const FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  void main() { gl_FragColor = vec4(vColor, 1.0); }`;
