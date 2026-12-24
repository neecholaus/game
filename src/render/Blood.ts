import { InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { World } from '../world/World';
import { NOISE_GLSL } from './glsl';
import type { Puffs } from './Puffs';
import { shared } from './uniforms';

/** Enough red to know a blow landed: a burst of drops, and a few that stay on the snow. */
export class Blood {
  readonly mesh: InstancedMesh;
  private next = 0;
  private seeds: InstancedBufferAttribute;
  private m = new Matrix4();
  private up = new Vector3();
  private side = new Vector3();
  private forward = new Vector3();
  private drift = new Vector3();

  constructor() {
    const n = CONFIG.blood.stains, g = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.seeds = new InstancedBufferAttribute(new Float32Array(n), 1);
    g.setAttribute('seed', this.seeds);
    const material = new MeshStandardMaterial({ color: 0x8a0d08, roughness: 0.5, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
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
      puffs.emit(at, this.drift.set(way.x * throw_ + any() * 1.8, 0.5 + Math.random() * 1.9, way.z * throw_ + any() * 1.8), 0.7 + Math.random() * 0.3, 0.03 + Math.random() * 0.035, 1, [0.36, 0.014, 0.01], 8);
    }
    for (let i = 0; i < 4 + 6 * much; i++) {
      const far = Math.random() ** 1.5 * 1.3;
      this.stain(at.x + way.x * far + any() * 0.7, at.z + way.z * far + any() * 0.7, (i === 0 ? 0.34 : 0.09) + Math.random() * 0.13, world);
    }
  }

  /** One spot on the ground, such as the trail something wounded leaves. */
  stain(x: number, z: number, size: number, world: World): void {
    const h = (px: number, pz: number) => world.heightAt(px, pz), e = 0.12, a = Math.random() * 6.3, i = this.next;
    this.up.set(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize();
    this.forward.set(Math.sin(a), 0, Math.cos(a)).addScaledVector(this.up, -(Math.sin(a) * this.up.x + Math.cos(a) * this.up.z)).normalize();
    this.side.crossVectors(this.up, this.forward);
    this.m.makeBasis(this.side.multiplyScalar(size * (0.6 + Math.random() * 0.4)), this.up, this.forward.multiplyScalar(size)).setPosition(x, h(x, z) + 0.016, z);
    this.mesh.setMatrixAt(i, this.m);
    this.seeds.setX(i, Math.random() * 10);
    this.mesh.instanceMatrix.needsUpdate = this.seeds.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.next = (i + 1) % CONFIG.blood.stains;
  }

  clear(): void { this.next = 0; this.mesh.count = 0; }
}
