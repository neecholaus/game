import { BufferAttribute, BufferGeometry, Color, CustomBlending, Group, Mesh, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, PointLight, ShaderMaterial, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp } from '../core/math';
import { NOISE_GLSL } from '../render/glsl';
import type { Puffs } from '../render/Puffs';
import { shared } from '../render/uniforms';
import type { PropKind } from './props/catalog';
import { makeProp, type PropInstance } from './scatter';
import type { World } from './World';

export interface Fire {
  x: number; y: number; z: number;
  /** Seconds of burning left. */
  fuel: number;
  /** How strongly it burns right now, 0 to 1. */
  heat: number;
  logs: number;
  prop: PropInstance;
  flame: Mesh<PlaneGeometry, ShaderMaterial>;
  scorch: Mesh;
  /** Smoke and spark timers. */
  smoke: number;
  spark: number;
}

const FLAME_VERTEX = /* glsl */ `
  uniform float uHeat; varying vec2 vUv;
  void main() {
    vUv = uv;
    // Turns about its upright axis to face the camera, leaning a little when seen from above.
    vec3 origin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 away = normalize(origin - cameraPosition);
    vec3 right = normalize(cross(away, vec3(0.0, 1.0, 0.0)));
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) - away * away.y * 0.55);
    float size = 0.3 + 0.7 * uHeat;
    vec3 p = origin + right * position.x * mix(0.55, 1.0, uHeat) + up * position.y * size;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const FLAME_FRAGMENT = /* glsl */ `
  uniform float uHeat, uTime, uSeed, uWind; varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
    float t = uTime * 1.5 + uSeed;
    // Tongues rise, waver more towards the top, and tear off.
    p.x += (tNoise(vec2(p.y * 2.6 - t * 1.9, uSeed)) - 0.5) * 0.75 * p.y + 0.10 * uWind * p.y * p.y;
    float lick = tNoise(vec2(p.x * 4.6 + uSeed, p.y * 2.5 - t * 2.3)) * 0.6 + tNoise(vec2(p.x * 9.5, p.y * 5.0 - t * 4.1) + uSeed) * 0.4;
    float width = 0.62 * pow(max(0.0, 1.0 - p.y), 0.62) * smoothstep(-0.05, 0.14, p.y);
    float body = 1.0 - abs(p.x) / max(width, 0.001);
    float f = body * 1.15 + (lick - 0.6) * (1.1 + 2.7 * p.y);
    float shape = smoothstep(0.02, 0.32, f);
    float core = smoothstep(0.35, 1.0, f) * (1.0 - 0.6 * p.y);
    vec3 c = mix(vec3(1.1, 0.13, 0.01), vec3(2.2, 0.62, 0.06), smoothstep(0.08, 0.55, f));
    c = mix(c, vec3(3.0, 1.55, 0.36), core * 0.85);
    float a = shape * smoothstep(0.0, 0.25, uHeat);
    if (a < 0.01) discard;
    // Partly solid, so it still shows against bright snow.
    gl_FragColor = vec4(c * a, a * 0.72);
  }`;

/** Campfires: what burns, for how long, and the light, smoke and sparks they give off. */
export class Fires {
  readonly group = new Group();
  /** Asked for every so often by the nearest burning fire. */
  onCrackle: (at: Vector3, heat: number) => void = () => {};
  readonly list: Fire[] = [];
  /** One light, given to the closest fire: every extra one would cost time on every pixel. */
  private light = new PointLight(0xff8636, 0, CONFIG.fire.lightRange, 1.7);
  private crackle = 0;
  private at = new Vector3();
  private drift = new Vector3();

  constructor(private world: World) { this.group.add(this.light); }

  enter(world: World): void {
    this.world = world;
    for (const f of this.list) this.discard(f);
    this.list.length = 0;
  }

  /** Why a fire cannot be built here, or null if it can. */
  obstacle(x: number, z: number): string | null {
    const site = this.world.siteAt(x, z);
    if (site.ice > 0 || site.waterDepth > 0) return 'Not on the ice';
    if (site.slope > 0.6) return 'Too steep for a fire';
    return null;
  }

  build(x: number, z: number): Fire {
    const y = this.world.heightAt(x, z);
    const seed = Math.random() * 50;
    const flame = new Mesh(new PlaneGeometry(1.7, 1.6).translate(0, 0.72, 0), new ShaderMaterial({
      uniforms: { ...shared, uHeat: { value: 0 }, uSeed: { value: seed } },
      vertexShader: FLAME_VERTEX, fragmentShader: FLAME_FRAGMENT, transparent: true, depthWrite: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    flame.position.set(x, y + 0.06, z);
    flame.frustumCulled = false;
    flame.renderOrder = 20;
    const scorch = this.scorch(x, z);
    this.group.add(flame, scorch);
    const fire: Fire = { x, y, z, fuel: CONFIG.fire.kindlingSeconds * CONFIG.fire.kindlingToBuild, heat: 0, logs: 0, prop: this.setProp(null, 'campfire', x, y, z), flame, scorch, smoke: 0, spark: 0 };
    this.list.push(fire);
    return fire;
  }

  feed(fire: Fire, kind: 'kindling' | 'round'): void {
    const { kindlingSeconds, kindlingWhenBig, roundSeconds, roundWhenSmall, roaring, mostSeconds } = CONFIG.fire;
    // Kindling flares up a small fire and is lost in a big one. Logs need a good fire to give their best.
    const size = clamp(fire.fuel / roaring);
    const gain = kind === 'round' ? roundSeconds * lerp(roundWhenSmall, 1, size) : kindlingSeconds * lerp(1, kindlingWhenBig, size);
    fire.fuel = Math.min(mostSeconds, fire.fuel + gain);
    if (kind === 'round') fire.logs++;
    const want: PropKind = fire.logs > 0 ? 'campfireLogs' : 'campfire';
    if (fire.prop.kind !== want) fire.prop = this.setProp(fire.prop, want, fire.x, fire.y, fire.z);
    for (let i = 0; i < 16; i++) this.throwSpark(fire, 1.6);
  }

  nearest(x: number, z: number, reach: number): Fire | null {
    let best: Fire | null = null, bestD = reach;
    for (const f of this.list) {
      const d = Math.hypot(f.x - x, f.z - z);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  /** How far around a fire animals will not come. */
  fearRadius(f: Fire): number { return f.heat < 0.08 ? 0 : lerp(3, CONFIG.fire.fearRadius, f.heat); }

  /** Warmth felt at a spot, 0 to 1. */
  warmthAt(x: number, z: number): number {
    return this.list.reduce((most, f) => Math.max(most, f.heat * clamp(1.4 - Math.hypot(f.x - x, f.z - z) / 4.5)), 0);
  }

  update(viewer: Vector3, puffs: Puffs, dt: number): void {
    const time = shared.uTime.value;
    for (const f of this.list) {
      const burning = f.fuel > 0;
      f.fuel = Math.max(0, f.fuel - dt);
      // Burns high with plenty of wood, sinks as the last of it goes.
      const target = burning ? lerp(0.3, 1, clamp(f.fuel / CONFIG.fire.roaring) ** 0.6) : 0;
      f.heat = damp(f.heat, target, target > f.heat ? 0.9 : 0.35, dt);
      if (burning && f.fuel === 0) {
        f.logs = 0;
        f.prop = this.setProp(f.prop, 'ashes', f.x, f.y, f.z);
      }
      f.flame.material.uniforms.uHeat.value = f.heat;
      f.flame.visible = f.heat > 0.03;
      if (Math.hypot(f.x - viewer.x, f.z - viewer.z) > 70) continue;
      f.smoke -= dt;
      f.spark -= dt * f.heat;
      if (f.smoke <= 0 && f.heat > 0.02) {
        f.smoke = 0.16;
        this.at.set(f.x + (Math.random() - 0.5) * 0.2, f.y + 0.7 + f.heat * 0.7, f.z + (Math.random() - 0.5) * 0.2);
        this.drift.set(0.5 * shared.uWind.value + Math.random() * 0.3, 2 + Math.random(), 0.25);
        puffs.emit(this.at, this.drift, 3, 0.42, 0.1, [0.33, 0.33, 0.35], -0.12);
      }
      if (f.spark <= 0) { f.spark = 0.12 + Math.random() * 0.3; if (f.heat > 0.15) this.throwSpark(f, 1); }
    }

    const near = this.nearest(viewer.x, viewer.z, 90);
    if (!near) { this.light.intensity = 0; return; }
    const flicker = 0.86 + 0.1 * Math.sin(time * 11.3) * Math.sin(time * 7.1) + 0.07 * Math.sin(time * 23.7) + 0.05 * Math.sin(time * 3.1);
    this.light.position.set(near.x + Math.sin(time * 9.1) * 0.04, near.y + 0.75 + near.heat * 0.35, near.z + Math.sin(time * 7.7) * 0.04);
    this.light.intensity = CONFIG.fire.light * near.heat * flicker;
    this.crackle -= dt;
    if (this.crackle <= 0 && near.heat > 0.05) {
      this.crackle = 1.5;
      this.onCrackle(this.light.position, near.heat);
    }
  }

  private throwSpark(f: Fire, force: number): void {
    this.at.set(f.x + (Math.random() - 0.5) * 0.3, f.y + 0.4, f.z + (Math.random() - 0.5) * 0.3);
    this.drift.set((Math.random() - 0.5) * 1.6 * force, (2.4 + Math.random() * 2.2) * force, (Math.random() - 0.5) * 1.6 * force);
    this.puff(0.9 + Math.random() * 0.8);
  }
  private puff(life: number): void { this.sparks?.emit(this.at, this.drift, life, 0.022, 1, [5, 1.7, 0.35], 0.3); }
  /** Set once at start-up so feeding a fire can throw sparks too. */
  sparks: Puffs | null = null;

  private setProp(old: PropInstance | null, kind: PropKind, x: number, y: number, z: number): PropInstance {
    if (old) this.world.remove(old);
    const prop = makeProp(kind, x, y, z, { rotation: old?.rotation ?? Math.random() * 6 });
    this.world.add(prop);
    return prop;
  }

  /** Bare, blackened ground where the snow has melted, draped over the slope. */
  private scorch(x0: number, z0: number): Mesh {
    const rings = [0, 0.35, 0.62, 0.85, 1.1, 1.35], around = 28;
    const position: number[] = [], color: number[] = [], normal: number[] = [], index: number[] = [];
    const ash = new Color(0x0d0b0a), earth = new Color(0x2b221a);
    rings.forEach((r, i) => {
      for (let k = 0; k < around; k++) {
        const a = (k / around) * Math.PI * 2, wobble = 1 + 0.13 * Math.sin(a * 3 + x0) + 0.08 * Math.sin(a * 7 + z0);
        const x = x0 + Math.cos(a) * r * wobble, z = z0 + Math.sin(a) * r * wobble;
        const c = ash.clone().lerp(earth, i / 4);
        position.push(x, this.world.heightAt(x, z) + 0.022, z);
        normal.push(0, 1, 0);
        color.push(c.r, c.g, c.b, [1, 1, 1, 0.85, 0.35, 0][i]);
        if (i > 0) {
          const n = (k + 1) % around, p = (i - 1) * around, q = i * around;
          index.push(p + k, p + n, q + k, q + k, p + n, q + n);
        }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(color), 4));
    g.setIndex(index);
    const mesh = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    mesh.receiveShadow = true;
    return mesh;
  }

  private discard(f: Fire): void {
    this.group.remove(f.flame, f.scorch);
    f.flame.geometry.dispose();
    f.flame.material.dispose();
    f.scorch.geometry.dispose();
    (f.scorch.material as MeshStandardMaterial).dispose();
  }
}
