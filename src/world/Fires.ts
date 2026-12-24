import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, PointLight, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp } from '../core/math';
import { createFlame, dropFlame, setFlame, type Flame } from '../render/flame';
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
  flame: Flame;
  scorch: Mesh;
  /** Smoke and spark timers. */
  smoke: number;
  spark: number;
}

/** Anything big enough on fire to light and be heard from a distance. */
export interface Blaze { x: number; y: number; z: number; heat: number; /** Against a campfire's 1. */ power: number }

/** Campfires: what burns, for how long, and the light, smoke and sparks they give off. */
export class Fires {
  readonly group = new Group();
  /** Asked for every so often by the nearest burning fire. */
  onCrackle: (at: Vector3, heat: number) => void = () => {};
  /** Fresh fuel catching, or a fire dying out. */
  onFlare: (at: Fire) => void = () => {};
  onOut: (at: Fire) => void = () => {};
  readonly list: Fire[] = [];
  /** One light, given to the closest fire: every extra one would cost time on every pixel. */
  private light = new PointLight(0xff8636, 0, CONFIG.fire.lightRange, 1.7);
  private crackle = 0;
  private lit: Blaze | null = null;
  private bright = 0;
  private at = new Vector3();
  private drift = new Vector3();

  constructor(private world: World) { this.group.add(this.light); }

  enter(world: World): void {
    this.world = world;
    for (const f of this.list) this.discard(f);
    this.list.length = 0;
    this.lit = null;
    this.bright = 0;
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
    const flame = createFlame(1.7, 1.6);
    flame.position.set(x, y + 0.06, z);
    const scorch = this.scorch(x, z);
    this.group.add(flame, scorch);
    const fire: Fire = { x, y, z, fuel: CONFIG.fire.kindlingSeconds * CONFIG.fire.kindlingToBuild, heat: 0, logs: 0, prop: this.setProp(null, 'campfire', x, y, z), flame, scorch, smoke: 0, spark: 0 };
    this.list.push(fire);
    this.onFlare(fire);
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
    this.onFlare(fire);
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

  /** `others` are blazes that are not campfires but share the light. */
  update(viewer: Vector3, puffs: Puffs, others: Blaze[], dt: number): void {
    const time = shared.uTime.value;
    for (const f of this.list) {
      const burning = f.fuel > 0;
      f.fuel = Math.max(0, f.fuel - dt);
      // Burns high with plenty of wood, sinks as the last of it goes.
      const target = burning ? lerp(0.3, 1, clamp(f.fuel / CONFIG.fire.roaring) ** 0.6) : 0;
      f.heat = damp(f.heat, target, target > f.heat ? 0.9 : 0.35, dt);
      if (burning && f.fuel === 0) {
        f.logs = 0;
        this.onOut(f);
        f.prop = this.setProp(f.prop, 'ashes', f.x, f.y, f.z);
      }
      setFlame(f.flame, f.heat);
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

    // The brightest blaze from where the viewer stands gets the light and the sound.
    const glow = (b: Blaze) => (b.heat * b.power) / ((b.x - viewer.x) ** 2 + (b.z - viewer.z) ** 2 + 9);
    const best = [...this.list.map((f) => ({ x: f.x, y: f.y, z: f.z, heat: f.heat, power: 1 })), ...others]
      .reduce<Blaze | null>((a, b) => (b.heat > 0.03 && (!a || glow(b) > glow(a)) ? b : a), null);
    // Changing over, it dims before it moves, so nothing jumps.
    const moved = !best || !this.lit || Math.hypot(best.x - this.lit.x, best.z - this.lit.z) > 0.1;
    if (!moved) this.lit = best;
    else if (this.bright < 0.03) this.lit = best;
    this.bright = damp(this.bright, moved || !best ? 0 : best.heat * best.power, 6, dt);
    if (!this.lit) { this.light.intensity = 0; return; }
    const { x, y, z, power } = this.lit;
    const flicker = 0.86 + 0.1 * Math.sin(time * 11.3) * Math.sin(time * 7.1) + 0.07 * Math.sin(time * 23.7) + 0.05 * Math.sin(time * 3.1);
    this.light.position.set(x + Math.sin(time * 9.1) * 0.04, y + 0.75 + this.lit.heat * 0.35 + (power - 1) * 1.2, z + Math.sin(time * 7.7) * 0.04);
    this.light.distance = CONFIG.fire.lightRange * Math.sqrt(power);
    this.light.intensity = CONFIG.fire.light * this.bright * flicker;
    this.crackle -= dt;
    if (this.crackle <= 0 && this.lit.heat > 0.05) {
      this.crackle = 0.9 + Math.random() * 1.1;
      this.onCrackle(this.light.position, Math.min(1.5, this.lit.heat * power));
    }
  }

  /** The blaze being lit and heard, if any. */
  get loudest(): Blaze | null { return this.lit; }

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
    dropFlame(f.flame);
    this.group.remove(f.scorch);
    f.scorch.geometry.dispose();
    (f.scorch.material as MeshStandardMaterial).dispose();
  }
}
