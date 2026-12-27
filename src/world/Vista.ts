import { BufferAttribute, BufferGeometry, Color, ConeGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, type Vector3 } from 'three';
import { CONFIG } from '../config';
import { smoothstep } from '../core/math';
import { createRng } from '../core/random';
import { NOISE_GLSL } from '../render/glsl';
import { shared } from '../render/uniforms';
import { describeGround } from './biomes';
import type { WorldGen } from './WorldGen';

const SNOW = new Color(0xc9d5e4), ROCK = new Color(0x4d525a), GRASS = new Color(0x5d5a35), ICE = new Color(0x8fb0c2), SEA = new Color(0x3f5a6c);
const PINE = [new Color(0x26362f), new Color(0x2e4038), new Color(0x3c4d47)], LEAF = [new Color(0x93701f), new Color(0x6d2618), new Color(0x8c481a), new Color(0x5c602f)];

/**
 * The whole country at once, for looking at from high up: rough ground and simple trees out to the last mountain.
 * It gives way to the real thing near the camera.
 */
export class Vista {
  readonly group = new Group();
  private eye = { value: [0, 0] as [number, number] };

  constructor(gen: WorldGen) {
    const { cell, west, north, south, trees } = CONFIG.drop.vista, across = Math.round((2 * west) / cell) + 1, down = Math.round((south + north) / cell) + 1;
    const position = new Float32Array(across * down * 3), color = new Float32Array(across * down * 3), index: number[] = [], c = new Color();
    const heights = new Float32Array(across * down), sites = Array.from({ length: across * down }, (_, i) => {
      const s = gen.sample(-west + (i % across) * cell, -north + Math.floor(i / across) * cell);
      heights[i] = s.height;
      return s;
    });
    const steepness = (i: number) => { const x = i % across, l = x > 0 ? i - 1 : i, r = x < across - 1 ? i + 1 : i, u = i >= across ? i - across : i, d = i < across * (down - 1) ? i + across : i; return Math.hypot(heights[r] - heights[l], heights[d] - heights[u]) / (2 * cell); };
    const slopes = new Float32Array(across * down);
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i], steep = (slopes[i] = steepness(i));
      position.set([-west + (i % across) * cell, s.height, -north + Math.floor(i / across) * cell], i * 3);
      if (s.ice > 0.4) c.copy(ICE); else if (s.waterDepth > 0 && s.height < 0) c.copy(SEA); else c.copy(SNOW).lerp(GRASS, s.bare).lerp(ROCK, smoothstep(0.5, 0.95, steep));
      c.toArray(color, i * 3);
      if (i % across < across - 1 && i < across * (down - 1)) index.push(i, i + across, i + 1, i + 1, i + across, i + across + 1);
    }
    const land = new BufferGeometry();
    land.setAttribute('position', new BufferAttribute(position, 3));
    land.setAttribute('color', new BufferAttribute(color, 3));
    land.setIndex(index);
    land.computeVertexNormals();
    this.group.add(new Mesh(land, this.material(true)));

    // One dark cone a pine and a ball of colour for the rest, thick where the woods are thick.
    const rng = createRng(gen.seed ^ 0x51a7), spots: { m: Matrix4; c: Color; leafy: boolean }[] = [], one = new Matrix4();
    for (let tries = 0; spots.length < trees && tries < trees * 6; tries++) {
      const x = (rng() * 2 - 1) * (west - cell), z = -north * 0.62 + rng() * (north * 0.62 + south * 0.72), i = Math.floor((x + west) / cell) + across * Math.floor((z + north) / cell), s = sites[i];
      if (!s || s.ice > 0 || s.waterDepth > 0 || slopes[i] > 0.75) continue;
      const { props } = describeGround({ ...s, slope: slopes[i] }), pines = (props.spruceTall ?? 0) + (props.spruce ?? 0) + (props.larch ?? 0) * 0.3, leaves = (props.aspen ?? 0) + (props.maple ?? 0) + (props.rowan ?? 0);
      if (rng() > (pines + leaves) * (0.2 + 1.8 * gen.clump(x, z) ** 1.6) * 1.6) continue;
      const leafy = rng() * (pines + leaves) < leaves, tall = leafy ? 6 + rng() * 4 : 7 + rng() * 7, wide = leafy ? 2.1 + rng() : 1.7 + rng() * 0.9;
      const fx = (x + west) / cell - (i % across), fz = (z + north) / cell - Math.floor(i / across), h = (heights[i] * (1 - fx) + heights[i + 1] * fx) * (1 - fz) + ((heights[i + across] ?? s.height) * (1 - fx) + (heights[i + across + 1] ?? s.height) * fx) * fz;
      const list = leafy ? LEAF : PINE;
      spots.push({ leafy, m: one.clone().makeScale(wide, tall, wide).setPosition(x, h - 0.6, z), c: list[Math.floor(rng() * list.length)].clone().multiplyScalar(0.85 + rng() * 0.3) });
    }
    for (const leafy of [false, true]) {
      const list = spots.filter((s) => s.leafy === leafy), shape = leafy ? new IcosahedronGeometry(0.62, 0).scale(1, 0.62, 1).translate(0, 0.6, 0) : new ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0);
      const wood = new InstancedMesh(shape, this.material(false), Math.max(1, list.length));
      list.forEach((s, i) => { wood.setMatrixAt(i, s.m); wood.setColorAt(i, s.c); });
      wood.count = list.length;
      wood.frustumCulled = false;
      this.group.add(wood);
    }
    this.group.visible = false;
  }

  /** Shown only from high up; `eye` is where it is being looked at from. */
  show(on: boolean, eye: Vector3): void { this.group.visible = on; this.eye.value[0] = eye.x; this.eye.value[1] = eye.z; }

  private material(land: boolean): MeshStandardMaterial {
    const mat = new MeshStandardMaterial({ vertexColors: land, roughness: 0.95, metalness: 0 });
    mat.customProgramCacheKey = () => `vista:${land}`;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uNoise: shared.uNoise, uLayered: shared.uLayered, uEye: this.eye });
      // Close by, the ground sinks under the real ground and the trees shrink away among the real ones.
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
          uniform vec2 uEye; varying vec3 vAt;`)
        .replace('#include <begin_vertex>', land ? `#include <begin_vertex>
          vAt = transformed; transformed.y -= 9.0 * (1.0 - smoothstep(170.0, 230.0, distance(transformed.xz, uEye))) + 0.5;` : `#include <begin_vertex>
          vAt = transformed; transformed *= smoothstep(175.0, 215.0, distance(instanceMatrix[3].xz, uEye));`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vAt; ${NOISE_GLSL}`)
        // What the weather hides altogether is left to the sky, whose clouds come down lower than the mountains reach.
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (vFogDepth > fogFar * 0.985) discard;`)
        .replace('#include <color_fragment>', land ? `#include <color_fragment>
          {
            // Break up the smooth slopes: bare ribs of rock where it is steep, blown snow elsewhere.
            float broad = tFbm(vAt.xz * 0.018), fine = tFbm(vec2(vAt.x + vAt.z * 0.4, vAt.y * 1.6 + vAt.z * 0.3) * 0.07);
            float rock = 1.0 - smoothstep(0.1, 0.34, dot(diffuseColor.rgb, vec3(0.333)));
            float ribs = smoothstep(0.5, 0.64, fine + 0.12 * (broad - 0.5)) * smoothstep(38.0, 85.0, vAt.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.092, 0.108), ribs * 0.85 * (1.0 - rock));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.7, 0.8), rock * smoothstep(0.52, 0.66, broad) * step(30.0, vAt.y) * 0.8);
            diffuseColor.rgb *= 0.88 + 0.24 * broad;
          }` : `#include <color_fragment>
          // Paler at the top, where the snow lies.
          diffuseColor.rgb *= 0.7 + 0.8 * vAt.y;`);
    };
    return mat;
  }

  dispose(): void { for (const o of this.group.children as Mesh[]) { o.geometry.dispose(); (o.material as MeshStandardMaterial).dispose(); if (o instanceof InstancedMesh) o.dispose(); } }
}
