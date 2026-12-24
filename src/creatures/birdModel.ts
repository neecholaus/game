import { BufferAttribute, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, Vector3, type BufferGeometry } from 'three';
import { MeshBuilder } from '../world/props/MeshBuilder';

export interface BirdLook { back: number; side: number; belly: number; cap: number; beak: number; /** Metres from beak to tail, and across open wings. */ length: number; span: number }

export const CHICKADEE: BirdLook = { back: 0x5d5a52, side: 0x8f7d64, belly: 0xd9d3c4, cap: 0x15140f, beak: 0x1a1815, length: 0.17, span: 0.27 };
export const RAVEN: BirdLook = { back: 0x101116, side: 0x0d0e12, belly: 0x121318, cap: 0x0e0f13, beak: 0x0a0a0c, length: 0.66, span: 1.3 };

/** Many birds in one draw. Each has its own wing position: `pose` is spread (0 folded, 1 open) and stroke (-1 down to 1 up). */
export class BirdMesh {
  readonly mesh: InstancedMesh;
  readonly pose: InstancedBufferAttribute;

  constructor(look: BirdLook, count: number) {
    const geometry = build(look);
    this.pose = new InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    geometry.setAttribute('pose', this.pose);
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: 2 });
    material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float wing; attribute vec2 pose;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (wing != 0.0) {
            float side = sign(wing), out_ = abs(transformed.x), root = ${(look.length * 0.09).toFixed(4)};
            // Folded, it lies back along the body. Open, the tip lags behind the stroke.
            float open = pose.x, reach = max(0.0, out_ - root), lift = pose.y * 0.95;
            float bent = lift * (0.65 + 0.5 * abs(wing));
            vec3 spread = vec3(side * (root + reach * cos(bent)), transformed.y + reach * sin(bent), transformed.z);
            vec3 shut = vec3(side * (root + reach * 0.07), transformed.y + 0.012 - reach * 0.12, transformed.z * 0.55 - reach * 0.62);
            transformed = mix(shut, spread, open);
          }`);
    };
    this.mesh = new InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  }
}

/** Beak towards +z, feet at the origin. Wings are drawn open; the shader folds them. */
function build(look: BirdLook): BufferGeometry {
  const m = new MeshBuilder(), L = look.length, c = (hex: number) => new Color(hex), v = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(L);
  const back = c(look.back), side = c(look.side), belly = c(look.belly), cap = c(look.cap);
  // Body, head and tail as short tubes, darker above.
  const part = (a: Vector3, b: Vector3, ra: number, rb: number, low: Color, high: Color) => m.tube(a, b, ra * L, rb * L, 8, low, high);
  part(v(0, 0.23, -0.2), v(0, 0.26, 0.02), 0.085, 0.165, belly, back);
  part(v(0, 0.26, 0.02), v(0, 0.33, 0.2), 0.165, 0.115, belly, back);
  part(v(0, 0.33, 0.2), v(0, 0.4, 0.27), 0.115, 0.125, belly, cap);
  part(v(0, 0.4, 0.27), v(0, 0.42, 0.37), 0.125, 0.06, belly, cap);
  // Dark crown and bib, leaving the cheeks pale.
  part(v(0, 0.455, 0.2), v(0, 0.465, 0.35), 0.1, 0.055, cap, cap);
  part(v(0, 0.33, 0.27), v(0, 0.375, 0.36), 0.075, 0.045, cap, cap);
  part(v(0, 0.415, 0.36), v(0, 0.4, 0.47), 0.034, 0.004, c(look.beak), c(look.beak));
  part(v(0, 0.23, -0.2), v(0, 0.235, -0.27), 0.085, 0.04, side, back);
  for (const [x, w] of [[-0.035, 0], [0.035, 0]]) {
    const n = v(0, 1, 0).normalize();
    m.tri([v(x + w, 0.24, -0.2), v(x - 0.05, 0.225, -0.52), v(x + 0.05, 0.225, -0.52)], [back, back, back], [n, n, n]);
  }
  for (const s of [-1, 1]) m.tube(v(0.05 * s, 0.16, 0.03), v(0.055 * s, 0, 0.05), 0.012 * L, 0.01 * L, 4, c(look.beak));
  const bodyVerts = m.build().getAttribute('position').count;
  // Each wing is an arm and a hand, with fingered ends on anything big.
  const half = look.span / 2 / L, up = new Vector3(0, 1, 0);
  for (const s of [-1, 1]) {
    const p = (o: number, z: number) => v(s * (0.09 + (half - 0.09) * o), 0.33, z);
    const quad = (a: Vector3, b: Vector3, d: Vector3, e: Vector3, near: Color, far: Color) => { m.tri([a, b, d], [near, far, near], [up, up, up]); m.tri([b, e, d], [far, far, near], [up, up, up]); };
    quad(p(0, 0.17), p(0.45, 0.2), p(0, -0.17), p(0.45, -0.18), back, back);
    quad(p(0.45, 0.2), p(0.8, 0.09), p(0.45, -0.18), p(0.8, -0.16), back, side);
    for (let i = 0; i < 4; i++) m.tri([p(0.78, 0.09 - i * 0.06), p(1 - i * 0.05, -0.02 - i * 0.085), p(0.78, 0.03 - i * 0.06)], [side, side, side], [up, up, up]);
  }
  const g = m.build(), at = g.getAttribute('position'), wing = new Float32Array(at.count);
  for (let i = bodyVerts; i < at.count; i++) wing[i] = Math.sign(at.getX(i)) * Math.max(0.01, Math.min(1, Math.abs(at.getX(i)) / (look.span / 2)));
  g.setAttribute('wing', new BufferAttribute(wing, 1));
  return g;
}
