import { InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { World } from '../world/World';
import { NOISE_GLSL } from './glsl';
import type { Puffs } from './Puffs';
import { shared } from './uniforms';

interface Bleeder { readonly position: Vector3; readonly alive: boolean; readonly wound?: { x: number; z: number } }
interface Slot { i: number; id: number; shape: Matrix4 }

/** Drops that fly from a blow and stain the snow where they land, trails behind the wounded, and pools under the fallen. */
export class Blood {
  readonly mesh: InstancedMesh;
  private next = 0;
  private seeds: InstancedBufferAttribute;
  private m = new Matrix4();
  private up = new Vector3();
  private side = new Vector3();
  private forward = new Vector3();
  private drift = new Vector3();
  private at = new Vector3();
  private falling: { x: number; z: number; size: number; wait: number }[] = [];
  private wounds = new Map<Bleeder, { left: number; due: number; x: number; z: number }>();
  private pools: { slot: Slot; size: number; age: number }[] = [];
  /** Which stain holds each place, since the oldest are used again. */
  private born: number[] = [];
  private gushes: { at: () => Vector3; age: number; seconds: number }[] = [];
  private made = 0;

  constructor() {
    const n = CONFIG.blood.stains, g = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.born = new Array(n).fill(0);
    this.seeds = new InstancedBufferAttribute(new Float32Array(n), 1);
    g.setAttribute('seed', this.seeds);
    const material = new MeshStandardMaterial({ color: 0x6f0805, roughness: 0.42, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float seed; varying float vSeed; varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeed = seed; vP = position.xz * 2.0;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vSeed; varying vec2 vP; ${NOISE_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float edge = length(vP) + (tFbm(vP * 1.7 + vSeed * 17.0) - 0.5) * 0.9;
          // It soaks into snow, so it is darkest in the middle and pink at the rim.
          float soak = 1.0 - smoothstep(0.1, 0.78, edge);
          diffuseColor.a = soak * 0.92;
          diffuseColor.rgb = mix(vec3(0.62, 0.12, 0.09), diffuseColor.rgb, smoothstep(0.1, 0.7, soak));
          if (diffuseColor.a < 0.02) discard;`);
    };
    this.mesh = new InstancedMesh(g, material, n);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2;
  }

  /** `way` is the direction it is thrown, away from the blow. `amount` is 1 for a solid hit. */
  spill(at: Vector3, way: { x: number; z: number }, amount: number, world: World, puffs: Puffs): void {
    const much = amount * CONFIG.blood.drops;
    if (much <= 0) return;
    const any = () => Math.random() - 0.5;
    // A fine mist, then heavier drops that arc and fall.
    for (let i = 0; i < 9 * much; i++) puffs.emit(at, this.drift.set(way.x * 1.2 + any(), 0.4 + Math.random() * 0.7, way.z * 1.2 + any()), 0.5, 0.15 + Math.random() * 0.14, 0.6, [0.3, 0.012, 0.01], 1.5);
    for (let i = 0; i < 22 * much; i++) {
      const throw_ = 0.6 + Math.random() * 2.6;
      this.drop(at, this.drift.set(way.x * throw_ + any() * 1.8, 0.5 + Math.random() * 1.9, way.z * throw_ + any() * 1.8), 0.05 + Math.random() ** 2 * 0.16, world, puffs);
    }
    // And what runs straight down.
    for (let i = 0; i < 1 + 2 * much; i++) this.later(at.x + way.x * 0.25 + any() * 0.5, at.z + way.z * 0.25 + any() * 0.5, 0.2 + Math.random() * 0.26, 0.3 + Math.random() * 0.4);
  }

  /** One drop in the air, and the spot it leaves where it lands. */
  private drop(at: Vector3, v: Vector3, size: number, world: World, puffs: Puffs): void {
    // The same path the particles fly.
    const x = (t: number) => at.x + v.x * (1 - Math.exp(-t * 2.5)) / 2.5, z = (t: number) => at.z + v.z * (1 - Math.exp(-t * 2.5)) / 2.5;
    let t = 0.1;
    while (t < 1.4 && at.y + v.y * (1 - Math.exp(-t * 2.5)) / 2.5 - 4 * t * t > world.heightAt(x(t), z(t))) t += 0.06;
    puffs.emit(at, v, t * 1.5, 0.03 + size * 0.2, 1, [0.36, 0.014, 0.01], 8);
    this.later(x(t), z(t), size, t);
  }

  private later(x: number, z: number, size: number, wait: number): void { this.falling.push({ x, z, size, wait }); }

  /** Something wounded, which drips as it goes and leaves a pool where it drops. */
  open(who: Bleeder, amount: number): void {
    const left = amount * CONFIG.blood.trail, w = this.wounds.get(who);
    if (w) w.left = Math.max(w.left, left); else this.wounds.set(who, { left, due: 0, x: who.position.x, z: who.position.z });
  }

  /** Pumping from a fresh cut: `at` says where it is now. */
  gush(at: () => Vector3, seconds = 1.6): void { if (CONFIG.blood.drops > 0) this.gushes.push({ at, age: 0, seconds }); }

  close(who: Bleeder): void { this.wounds.delete(who); }

  update(dt: number, world: World, puffs: Puffs): void {
    const c = CONFIG.blood, any = () => Math.random() - 0.5;
    this.falling = this.falling.filter((f) => { if ((f.wait -= dt) > 0) return true; this.stain(f.x, f.z, f.size, world); return false; });
    this.gushes = this.gushes.filter((g) => {
      const beat = Math.max(0, Math.sin(g.age * 15)) * (1 - g.age / g.seconds), from = g.at();
      for (let n = beat * c.drops * dt * 150; Math.random() < n; n--) this.drop(from, this.drift.set(any() * 2.4, 0.6 + beat * 2.4 * Math.random(), any() * 2.4), 0.05 + Math.random() * 0.12, world, puffs);
      return (g.age += dt) < g.seconds;
    });
    for (const [who, w] of this.wounds) {
      const { x, y, z } = who.position;
      if (!who.alive) {
        this.wounds.delete(who);
        // Many small spots spreading outwards, so it follows the ground.
        const from = who.wound ?? who.position, squash = 0.65 + Math.random() * 0.35, turn = Math.random() * 6.3;
        if (c.pool * c.drops > 0) for (let i = 0; i < 26; i++) {
          const out = Math.sqrt(i / 26), a = i * 2.4 + any() * 0.7, u = Math.cos(a) * out, v = Math.sin(a) * out * squash, r = 0.52 * c.pool;
          this.pools.push({ slot: this.stain(from.x + (u * Math.cos(turn) - v * Math.sin(turn)) * r, from.z + (u * Math.sin(turn) + v * Math.cos(turn)) * r, 0.01, world), size: c.pool * (0.5 - out * 0.12) * (0.8 + Math.random() * 0.4), age: -out * out * c.poolSeconds * 0.7 });
        }
        continue;
      }
      if ((w.left -= dt) <= 0) { this.wounds.delete(who); continue; }
      // It slows as it goes, unless he keeps moving.
      w.due += c.drops * (dt * c.drips * Math.min(1, w.left / 12) + Math.min(1, Math.hypot(x - w.x, z - w.z)) * c.dripsPerMetre);
      w.x = x; w.z = z;
      for (; w.due > 1; w.due -= 0.5 + Math.random()) {
        this.at.set(x + any() * 0.34, y + 0.7, z + any() * 0.34);
        this.drop(this.at, this.drift.set(any() * 0.3, 0, any() * 0.3), Math.random() < 0.14 ? 0.2 + Math.random() * 0.12 : 0.05 + Math.random() * 0.1, world, puffs);
      }
    }
    this.pools = this.pools.filter((p) => {
      // Gone once its place in the ring has been used again.
      if (this.born[p.slot.i] !== p.slot.id) return false;
      const t = Math.min(1, Math.max(0, (p.age += dt) / (c.poolSeconds * 0.3))), size = Math.max(0.01, p.size * (1 - (1 - t) ** 2.4));
      this.mesh.setMatrixAt(p.slot.i, this.m.copy(p.slot.shape).scale(this.up.set(size, 1, size)));
      this.mesh.instanceMatrix.needsUpdate = true;
      return t < 1;
    });
  }

  /** One spot on the ground, such as the trail something wounded leaves. */
  stain(x: number, z: number, size: number, world: World): Slot {
    const h = (px: number, pz: number) => world.heightAt(px, pz), e = 0.12, a = Math.random() * 6.3, i = this.next;
    this.up.set(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize();
    this.forward.set(Math.sin(a), 0, Math.cos(a)).addScaledVector(this.up, -(Math.sin(a) * this.up.x + Math.cos(a) * this.up.z)).normalize();
    this.side.crossVectors(this.up, this.forward);
    this.m.makeBasis(this.side.multiplyScalar(0.6 + Math.random() * 0.4), this.up, this.forward).setPosition(x, h(x, z) + 0.016, z);
    const slot = { i, id: ++this.made, shape: this.m.clone() };
    this.born[i] = slot.id;
    this.mesh.setMatrixAt(i, this.m.scale(this.up.set(size, 1, size)));
    this.seeds.setX(i, Math.random() * 10);
    this.mesh.instanceMatrix.needsUpdate = this.seeds.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.next = (i + 1) % this.born.length;
    return slot;
  }

  clear(): void { this.next = 0; this.mesh.count = 0; this.falling = []; this.pools = []; this.gushes = []; this.wounds.clear(); }
}
