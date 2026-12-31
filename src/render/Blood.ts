import { InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { World } from '../world/World';
import { NOISE_GLSL } from './glsl';
import { LIQUID, type Puffs } from './Puffs';
import { shared } from './uniforms';

interface Bleeder { readonly position: Vector3; readonly alive: boolean; readonly wound?: { x: number; z: number } }
/** Thick blood and thin, as light passes through them. */
const DARK: [number, number, number] = [0.13, 0.004, 0.004], THIN: [number, number, number] = [0.25, 0.008, 0.007];
/** How far past the drop itself its square reaches, for the spatter round it. */
const ROOM = 2.1;

interface Slot { i: number; id: number; shape: Matrix4 }

/** Drops that fly from a blow and stain the snow where they land, trails behind the wounded, and pools under the fallen. */
export class Blood {
  readonly mesh: InstancedMesh;
  /** How much light there is to see drops in the air by, 0 to 1. */
  light = 1;
  private tint: [number, number, number] = [0, 0, 0];
  private next = 0;
  /** A random number, how drawn out it is (under 0 for part of a pool), and when it fell. */
  private seeds: InstancedBufferAttribute;
  private m = new Matrix4();
  private up = new Vector3();
  private side = new Vector3();
  private forward = new Vector3();
  private drift = new Vector3();
  private at = new Vector3();
  private falling: { x: number; z: number; size: number; wait: number; way?: number; long?: number }[] = [];
  private wounds = new Map<Bleeder, { left: number; due: number; x: number; z: number }>();
  private pools: { slot: Slot; size: number; age: number }[] = [];
  /** Which stain holds each place, since the oldest are used again. */
  private born: number[] = [];
  private gushes: { at: () => Vector3; age: number; seconds: number }[] = [];
  private made = 0;

  constructor() {
    const n = CONFIG.blood.stains, g = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.born = new Array(n).fill(0);
    this.seeds = new InstancedBufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('seed', this.seeds);
    const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, { uDries: { value: CONFIG.blood.dries } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 seed; varying vec3 vSeed; varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeed = seed; vP = position.xz * 2.0;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSeed; varying vec2 vP; uniform float uTime, uDries; ${NOISE_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float depth, halo, s = vSeed.x, dry = clamp((uTime - vSeed.z) / uDries, 0.0, 1.0);
          vec2 q = vP;
          if (vSeed.y < 0.0) {
            // Part of a pool: lobed where it has crept between the grains.
            float edge = length(q) + (tFbm(q * 1.9 + s * 17.0) - 0.5) * 0.75 + (tNoise(q * 11.0 + s * 9.0) - 0.5) * 0.1;
            depth = 1.0 - smoothstep(0.3, 0.72, edge);
            halo = 1.0 - smoothstep(0.62, 0.86, edge);
          } else {
            // A drop: ragged round the rim, with a tail pointing the way it was going, and flecks thrown past it.
            float turn = atan(q.x, q.y), pull = vSeed.y;
            vec2 rim = vec2(cos(turn), sin(turn));
            float ragged = 0.72 + 0.5 * tNoise(rim * 1.3 + s * 13.0) + 0.22 * (tNoise(rim * 3.6 + s * 5.0) - 0.5) + 0.14 * (tNoise(q * 9.0 + s * 3.0) - 0.5);
            vec2 body = vec2(q.x, q.y + 0.3 * pull);
            float edge = length(body) / (0.46 * ragged);
            float reach = clamp((q.y + 0.3 * pull) / (1.15 * pull + 0.01), 0.0, 1.0);
            float tail = q.y + 0.3 * pull > 0.0 ? abs(q.x + (tNoise(vec2(q.y * 4.0, s * 7.0)) - 0.5) * 0.12) / (0.34 * pow(1.0 - reach, 1.6) + 0.001) : 9.0;
            edge = min(edge, mix(9.0, max(tail, 0.45), step(0.12, pull)));
            for (int i = 0; i < 6; i++) {
              vec2 r = vec2(tHash(vec2(s * 31.0, float(i))), tHash(vec2(float(i) + 9.0, s * 23.0)));
              float a = (r.x - 0.5) * mix(6.28, 1.1, min(1.0, pull * 1.6)), far = mix(0.55, 0.92, r.y);
              edge = min(edge, length((q - vec2(sin(a), cos(a)) * far) * vec2(1.0, 1.0 - 0.45 * pull)) / (0.025 + 0.055 * r.x * r.y));
            }
            depth = 1.0 - smoothstep(0.5, 1.02, edge);
            halo = 1.0 - smoothstep(0.9, 1.3, edge);
          }
          // Vivid where it is thin on the snow, near black where it is deep, with a narrow stain wicking out.
          vec3 wet = mix(vec3(0.25, 0.009, 0.007), vec3(0.14, 0.005, 0.004), smoothstep(0.15, 0.95, depth));
          // Pieces of a pool run together, so they are all one colour and only thin out at its rim.
          if (vSeed.y < 0.0) wet = vec3(0.17, 0.006, 0.005);
          wet = mix(wet, wet * vec3(0.5, 0.62, 0.6) + vec3(0.012, 0.004, 0.003), dry);
          diffuseColor.rgb = mix(vec3(0.27, 0.01, 0.008), wet, smoothstep(0.0, 0.22, depth));
          if (vSeed.y < 0.0) { diffuseColor.rgb = wet; diffuseColor.a = depth * 0.8 + halo * 0.08; }
          else diffuseColor.a = max(halo * 0.3 * (0.6 + 0.4 * tNoise(q * 14.0 + s * 3.0)), smoothstep(0.0, 0.3, depth) * 0.96);
          if (diffuseColor.a < 0.02) discard;`)
        // It shines while it is wet.
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(0.85, mix(0.36, 0.7, dry), smoothstep(0.2, 0.8, depth));`);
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
    // A fine mist hangs for a moment where it was struck.
    for (let i = 0; i < 12 * much; i++) { const v = 0.6 + Math.random() * 2.6; puffs.emit(at, this.drift.set(way.x * v + any() * 1.1, 0.2 + Math.random() * 0.9, way.z * v + any() * 1.1), 0.3 + Math.random() * 0.3, 0.05 + Math.random() * 0.13, 0.42, this.shade(THIN), 1.5); }
    // Mostly specks, with a few heavy drops that do not carry as far.
    for (let i = 0; i < 30 * much; i++) {
      const heavy = Math.random() ** 4, v = 0.5 + Math.random() ** 1.5 * (5.2 - heavy * 2.4), wide = 0.35 + v * 0.22;
      this.drop(at, this.drift.set(way.x * v + any() * wide * 2, 0.3 + Math.random() * 2.1, way.z * v + any() * wide * 2), 0.022 + heavy * 0.15, world, puffs);
    }
    // Strands: a run of drops flung along one line, each a little further than the last.
    for (let i = 0; i < Math.round(1 + 1.3 * much); i++) {
      const a = Math.atan2(way.x, way.z) + any() * 1.3, rise = 0.7 + Math.random() * 1.6, n = 6 + Math.floor(Math.random() * 6);
      for (let k = 0; k < n; k++) { const v = 1 + (k / n) * 4.2; this.drop(at, this.drift.set(Math.sin(a) * v + any() * 0.12, rise + any() * 0.15, Math.cos(a) * v + any() * 0.12), 0.075 - (k / n) * 0.045 + Math.random() * 0.02, world, puffs); }
    }
    // And what runs straight down.
    for (let i = 0; i < 2 + 3 * much; i++) this.later(at.x + way.x * 0.2 + any() * 0.45, at.z + way.z * 0.2 + any() * 0.45, 0.07 + Math.random() ** 2 * 0.2, 0.3 + Math.random() * 0.5);
  }

  /** Brought up out of a mouth: thick, and mostly straight down in front. `hard` is 0 to 1. */
  retch(at: Vector3, way: { x: number; z: number }, hard: number, world: World, puffs: Puffs): void {
    const much = hard * CONFIG.blood.drops, any = () => Math.random() - 0.5;
    for (let i = 0; i < 16 * much; i++) { const v = 0.35 + Math.random() * 1.5 * hard; this.drop(at, this.drift.set(way.x * v + any() * 0.5, any() * 0.7, way.z * v + any() * 0.5), 0.03 + Math.random() ** 3 * 0.15, world, puffs); }
    for (let i = 0; i < 5 * much; i++) puffs.emit(at, this.drift.set(way.x * 1.2 + any() * 0.6, any() * 0.4, way.z * 1.2 + any() * 0.6), 0.35, 0.05 + Math.random() * 0.06, 0.4, this.shade(THIN), 2);
  }

  private shade(c: [number, number, number]): [number, number, number] { for (let i = 0; i < 3; i++) this.tint[i] = c[i] * this.light; return this.tint; }

  /** One drop in the air, and the spot it leaves where it lands. */
  private drop(at: Vector3, v: Vector3, size: number, world: World, puffs: Puffs): void {
    // The same path the particles fly.
    const x = (t: number) => at.x + v.x * (1 - Math.exp(-t * 2.5)) / 2.5, z = (t: number) => at.z + v.z * (1 - Math.exp(-t * 2.5)) / 2.5;
    let t = 0.1;
    while (t < 1.4 && at.y + v.y * (1 - Math.exp(-t * 2.5)) / 2.5 - 4 * t * t > world.heightAt(x(t), z(t))) t += 0.06;
    puffs.emit(at, v, t * 1.18, 0.006 + size * 0.11, LIQUID, this.shade(size > 0.06 ? DARK : THIN), 8);
    // The flatter it comes in, the longer the mark.
    const along = Math.hypot(v.x, v.z) * Math.exp(-t * 2.5), down = Math.abs(v.y * Math.exp(-t * 2.5) - 8 * t);
    this.later(x(t), z(t), size, t, Math.atan2(v.x, v.z), Math.min(1, (along / down) * 1.5));
  }

  private later(x: number, z: number, size: number, wait: number, way?: number, long = 0): void { this.falling.push({ x, z, size, wait, way, long }); }

  /** Something wounded, which drips as it goes and leaves a pool where it drops. */
  open(who: Bleeder, amount: number): void {
    const left = amount * CONFIG.blood.trail, w = this.wounds.get(who);
    if (w) w.left = Math.max(w.left, left); else this.wounds.set(who, { left, due: 0, x: who.position.x, z: who.position.z });
  }

  /** Pumping from a fresh cut: `at` says where it is now. */
  gush(at: () => Vector3, seconds = 1.6): void { if (CONFIG.blood.drops > 0 && this.gushes.length < 7) this.gushes.push({ at, age: 0, seconds }); }

  close(who: Bleeder): void { this.wounds.delete(who); }

  update(dt: number, world: World, puffs: Puffs): void {
    const c = CONFIG.blood, any = () => Math.random() - 0.5;
    this.falling = this.falling.filter((f) => { if ((f.wait -= dt) > 0) return true; this.stain(f.x, f.z, f.size, world, f.way, f.long); return false; });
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
          this.pools.push({ slot: this.stain(from.x + (u * Math.cos(turn) - v * Math.sin(turn)) * r, from.z + (u * Math.sin(turn) + v * Math.cos(turn)) * r, 0.01, world, undefined, -1), size: c.pool * (0.5 - out * 0.12) * (0.8 + Math.random() * 0.4), age: -out * out * c.poolSeconds * 0.7 });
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
  stain(x: number, z: number, size: number, world: World, way = Math.random() * 6.3, long = 0): Slot {
    const h = (px: number, pz: number) => world.heightAt(px, pz), e = 0.12, a = way, i = this.next;
    this.up.set(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize();
    this.forward.set(Math.sin(a), 0, Math.cos(a)).addScaledVector(this.up, -(Math.sin(a) * this.up.x + Math.cos(a) * this.up.z)).normalize();
    this.side.crossVectors(this.up, this.forward);
    this.m.makeBasis(this.side.multiplyScalar(long < 0 ? 0.6 + Math.random() * 0.4 : (0.85 + Math.random() * 0.15) * (1 - 0.3 * long)), this.up, this.forward.multiplyScalar(1 + 0.9 * Math.max(0, long))).setPosition(x, h(x, z) + 0.016, z);
    const slot = { i, id: ++this.made, shape: this.m.clone() };
    this.born[i] = slot.id;
    if (long >= 0) size *= ROOM;
    this.mesh.setMatrixAt(i, this.m.scale(this.up.set(size, 1, size)));
    this.seeds.setXYZ(i, Math.random() * 10, long, shared.uTime.value);
    this.mesh.instanceMatrix.needsUpdate = this.seeds.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.next = (i + 1) % this.born.length;
    return slot;
  }

  clear(): void { this.next = 0; this.mesh.count = 0; this.falling = []; this.pools = []; this.gushes = []; this.wounds.clear(); }
}
