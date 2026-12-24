import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, PointLight, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp } from '../core/math';
import { createEmbers, type Embers } from '../render/embers';
import { NOISE_GLSL } from '../render/glsl';
import { createFlame, dropFlame, setFlame, type Flame } from '../render/flame';
import type { Puffs } from '../render/Puffs';
import { shared } from '../render/uniforms';
import type { PropKind } from './props/catalog';
import { makeProp, type PropInstance } from './scatter';
import type { Shelter } from './shelters/Shelters';
import type { World } from './World';
import { num } from '../game/Save';

export interface Fire {
  x: number; y: number; z: number;
  /** Seconds of burning left. */
  fuel: number;
  /** How strongly it burns right now, 0 to 1. */
  heat: number;
  logs: number;
  prop: PropInstance | null;
  /** Set when it burns in a stove rather than on the ground. */
  stove: Stove | null;
  /** One in the middle and more around it, which join in as the fire grows. */
  flames: Flame[];
  embers: Embers;
  /** How big it looks, easing towards what its fuel deserves. */
  size: number;
  coals: number;
  /** Against a full campfire: 1 up to there, then growing. */
  bulk: number;
  /** How far the ground has been cleared. */
  cleared: number;
  scorch: Mesh | null;
  /** Smoke and spark timers. */
  smoke: number;
  spark: number;
}

/** An iron stove in a shelter, and the places on it that a fire needs. */
export interface Stove {
  shelter: Shelter;
  /** Where its light comes from, where its smoke does, and somewhere to stand in front of it. */
  lamp: Vector3; chimney: Vector3; stand: { x: number; z: number };
}

/** Anything big enough on fire to light and be heard from a distance. */
export interface Blaze { x: number; y: number; z: number; heat: number; /** Against a campfire's 1. */ power: number; /** Where the light sits, if not just above it. */ lamp?: Vector3 }

/** Campfires: what burns, for how long, and the light, smoke and sparks they give off. */
/** How big a fire is against a full campfire's 1. Wood past that builds it into a bonfire. */
const bulkOf = (fuel: number) => (1 + Math.max(0, fuel - CONFIG.fire.hearty) / CONFIG.fire.growth) ** 0.6;

/** Stacks for a growing bonfire: from what size each is used, and how wide it is at scale 1. */
const STACKS = [['campfire8', 2.3, 2.3], ['campfire7', 1.6, 1.62], ['campfire6', 1.2, 1.3]] as const;

/** The pile of wood that shows how much is left, and its scale. */
function pileFor(fuel: number, logs: number): [PropKind, number] {
  const bulk = bulkOf(fuel), stack = logs > 0 && STACKS.find(([, from]) => bulk >= from);
  return stack ? [stack[0], bulk / stack[2]] : [smallPile(fuel, logs), bulk];
}

function smallPile(fuel: number, logs: number): PropKind {
  if (fuel <= 0) return 'ashes';
  if (fuel < 45) return 'campfireLow';
  if (logs === 0) return fuel < 130 ? 'campfire' : 'campfireFull';
  return `campfire${clamp(Math.ceil(fuel / 140), 1, 5) as 1 | 2 | 3 | 4 | 5}`;
}

/** Where each flame stands, how big it is, and the size of fire it needs before it appears. */
const FLAMES = [
  { out: 0, angle: 0, wide: 1.35, tall: 2.1, from: -0.12 },
  { out: 0.2, angle: 0.6, wide: 0.85, tall: 1.25, from: 0.14 },
  { out: 0.22, angle: 2.7, wide: 0.8, tall: 1.1, from: 0.26 },
  { out: 0.21, angle: 4.6, wide: 0.9, tall: 1.4, from: 0.4 },
  { out: 0.14, angle: 1.7, wide: 1, tall: 1.75, from: 0.58 },
  // These only join a bonfire.
  { out: 0.34, angle: 3.6, wide: 0.7, tall: 1.05, from: 1.1 },
  { out: 0.32, angle: 0.1, wide: 0.75, tall: 1.2, from: 1.3 },
  { out: 0.36, angle: 5.4, wide: 0.65, tall: 0.95, from: 1.6 },
  { out: 0.36, angle: 2, wide: 0.7, tall: 1.1, from: 2 },
];

/** The same inside a stove, where there is only room for a few. */
const STOVE_FLAMES = [
  { aside: 0, ahead: 0.02, wide: 0.42, tall: 0.5, from: -0.1 },
  { aside: -0.12, ahead: 0.1, wide: 0.28, tall: 0.36, from: 0.12 },
  { aside: 0.13, ahead: 0.06, wide: 0.3, tall: 0.4, from: 0.3 },
];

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
  private settled = false;
  private at = new Vector3();
  private drift = new Vector3();

  /** Rain and wind, which open fires feel and stoves do not. */
  weather = { rain: 0, wind: 0 };

  /** Whether someone is there to keep this shelter's stove in wood. */
  tended: (shelter: Shelter) => boolean = (s) => s.stock.people > 0;

  constructor(private world: World) { this.group.add(this.light); }

  enter(world: World): void {
    this.world = world;
    for (const f of this.list) this.discard(f);
    this.list.length = 0;
    this.lit = null;
    this.bright = 0;
    this.settled = false;
    for (const s of world.shelters.list) if (s.layout.stove) this.install(s, s.layout.stove);
    // Where people live, the stove is already going.
    for (const f of this.list) if (f.stove && this.tended(f.stove.shelter)) { f.fuel = CONFIG.stove.mostSeconds * 0.7; f.logs = 2; f.heat = this.burnAt(f); f.size = f.coals = 1; }
  }

  save() { return this.list.map((f) => ({ x: f.x, z: f.z, fuel: f.fuel, heat: f.heat, logs: f.logs, size: f.size, coals: f.coals, bulk: f.bulk, stove: f.stove !== null })); }
  /** Stoves are matched by where they stand; everything else is laid again. */
  load(saved: ReturnType<Fires['save']>): void {
    for (const s of saved) {
      const at = this.list.find((f) => f.stove && Math.hypot(f.x - s.x, f.z - s.z) < 0.5);
      if (s.stove && !at) continue;
      const f = at ?? this.build(num(s.x), num(s.z), true);
      f.fuel = num(s.fuel); f.heat = num(s.heat); f.logs = num(s.logs); f.size = num(s.size); f.coals = num(s.coals); f.bulk = num(s.bulk);
      this.restack(f);
    }
    this.settled = true;
  }
  /** Wood piles that belong to fires rather than to the scenery. */
  get piles(): Set<PropInstance> { return new Set(this.list.flatMap((f) => f.prop ?? [])); }

  /** Give a shelter's stove a fire to hold. It starts cold. */
  private install(shelter: Shelter, stove: { x: number; z: number }): void {
    const y = shelter.floor;
    const spot = (ahead: number, up: number, aside = 0) => { const p = shelter.toWorld(stove.x + aside, stove.z + ahead); return new Vector3(p.x, y + up, p.z); };
    const at = spot(0, 0.29);
    const flames = STOVE_FLAMES.map(({ aside, ahead, wide, tall }) => {
      const flame = createFlame(wide, tall, 0, 0.5);
      flame.position.copy(spot(ahead, 0.3, aside));
      return flame;
    });
    const embers = createEmbers(0.25);
    embers.position.copy(spot(0.04, 0.285));
    this.group.add(...flames, embers);
    const stand = spot(1.15, 0);
    this.list.push({
      x: at.x, y: at.y, z: at.z, fuel: 0, heat: 0, logs: 0, prop: null, flames, embers, size: 0, coals: 0, bulk: 1, cleared: 1, scorch: null, smoke: 0, spark: 0,
      stove: { shelter, lamp: spot(0.62, 0.62), chimney: spot(-0.12, shelter.layout.wallTop + shelter.layout.rise + 0.75), stand },
    });
  }

  /** Why a fire cannot be built here, or null if it can. */
  obstacle(x: number, z: number): string | null {
    const site = this.world.siteAt(x, z);
    const roof = this.world.shelters.at(x, z);
    if (site.indoors) return roof?.layout.stove ? 'Use the stove in here' : 'It would burn the place down';
    if (site.ice > 0 || site.waterDepth > 0) return 'Not on the ice';
    if (site.slope > 0.6) return 'Too steep for a fire';
    return null;
  }

  build(x: number, z: number, quietly = false): Fire {
    const y = this.world.heightAt(x, z);
    const flames = FLAMES.map(({ out, angle, wide, tall }, i) => {
      const flame = createFlame(wide, tall, 0, i === 0 ? 0.35 : 0.55);
      flame.position.set(x + Math.cos(angle) * out, y + 0.05, z + Math.sin(angle) * out);
      return flame;
    });
    const embers = createEmbers(0.42);
    embers.position.set(x, y + 0.055, z);
    const scorch = this.scorch(x, z);
    this.group.add(...flames, embers, scorch);
    const fire: Fire = { x, y, z, fuel: CONFIG.fire.kindlingSeconds * CONFIG.fire.kindlingToBuild, heat: 0, logs: 0, prop: this.setProp(null, 'campfire', x, y, z), flames, embers, size: 0, coals: 0, bulk: 1, cleared: 1, scorch, smoke: 0, spark: 0, stove: null };
    this.list.push(fire);
    if (!quietly) this.onFlare(fire);
    return fire;
  }

  feed(fire: Fire, kind: 'kindling' | 'round'): void {
    const { kindlingSeconds, kindlingWhenBig, roundSeconds, roundWhenSmall, roaring, mostSeconds } = CONFIG.fire;
    // Kindling flares up a small fire and is lost in a big one. Logs need a good fire to give their best.
    const size = clamp(fire.fuel / roaring);
    const gain = kind === 'round' ? roundSeconds * lerp(roundWhenSmall, 1, size) : kindlingSeconds * lerp(1, kindlingWhenBig, size);
    fire.fuel = Math.min(fire.stove ? CONFIG.stove.mostSeconds : mostSeconds, fire.fuel + gain);
    if (kind === 'round') fire.logs++;
    this.restack(fire);
    if (!fire.stove) for (let i = 0; i < 16; i++) this.throwSpark(fire, 1.6);
    this.onFlare(fire);
  }

  /** Have a fire already burning at its full height, light and all, instead of catching. */
  settle(fire: Fire): void {
    fire.heat = this.burnAt(fire);
    this.settled = true;
  }

  private burnAt(f: Fire): number { return f.fuel > 0 ? lerp(0.14, 1, clamp(f.fuel / CONFIG.fire.roaring) ** 0.6) : 0; }

  nearest(x: number, z: number, reach: number): Fire | null {
    let best: Fire | null = null, bestD = reach;
    for (const f of this.list) {
      // Measured from its edge, so a bonfire can be fed without climbing into it.
      const d = Math.hypot(f.x - x, f.z - z) - (f.bulk - 1) * 0.5;
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  /** How far around a fire animals will not come. */
  fearRadius(f: Fire): number { return f.heat < 0.08 ? 0 : lerp(3, CONFIG.fire.fearRadius, f.heat) * f.bulk ** 0.8; }

  /** Warmth felt at a spot, 0 to 1. */
  warmthAt(x: number, z: number): number {
    return this.list.reduce((most, f) => Math.max(most, f.heat * clamp(1.4 - Math.hypot(f.x - x, f.z - z) / (4.5 * f.bulk))), 0);
  }

  /** `others` are blazes that are not campfires but share the light. */
  update(viewer: Vector3, puffs: Puffs, others: Blaze[], dt: number): void {
    const time = shared.uTime.value, hurry = 1 + this.weather.rain * CONFIG.cold.rainEats + clamp((this.weather.wind - 1.4) / 4) * CONFIG.cold.windEats;
    for (const f of this.list) {
      if (f.stove && f.fuel < CONFIG.stove.mostSeconds * 0.3 && this.tended(f.stove.shelter)) f.fuel += CONFIG.stove.mostSeconds * 0.4;
      const burning = f.fuel > 0;
      // A bigger fire eats its wood faster, but still outlasts a small one by far.
      f.fuel = Math.max(0, f.fuel - dt * (f.stove ? CONFIG.stove.thrift : f.bulk ** 0.6 * hurry));
      if (!f.stove) f.bulk = damp(f.bulk, bulkOf(f.fuel), 0.9, dt);
      // Burns high with plenty of wood, sinks as the last of it goes.
      const target = this.burnAt(f);
      f.heat = damp(f.heat, target, target > f.heat ? 0.9 : 0.35, dt);
      if (burning && f.fuel === 0) {
        f.logs = 0;
        this.onOut(f);
      }
      this.restack(f);
      // Flames answer the wood at once in kind but not in haste. Coals build slowly and outlive them.
      f.size = damp(f.size, burning ? clamp(f.fuel / CONFIG.fire.hearty) ** 0.75 : 0, 0.8, dt);
      f.coals = damp(f.coals, burning ? clamp(0.45 + f.size) : 0, burning ? 0.12 : 0.035, dt);
      f.embers.material.uniforms.uGlow.value = f.coals;
      f.embers.visible = f.coals > 0.02;
      const alive = clamp(f.heat / 0.14);
      if (f.stove) STOVE_FLAMES.forEach(({ from }, i) => setFlame(f.flames[i], alive * clamp((f.size - from) * (i === 0 ? 1.1 : 2))));
      else FLAMES.forEach(({ from }, i) => {
        const flame = f.flames[i], out = FLAMES[i].out * f.bulk, angle = FLAMES[i].angle;
        flame.position.set(f.x + Math.cos(angle) * out, f.y + 0.05, f.z + Math.sin(angle) * out);
        setFlame(flame, alive * clamp((f.size + f.bulk - 1 - from) * (i === 0 ? 0.9 : 1.9)), f.bulk);
      });
      f.embers.scale.setScalar(f.bulk);
      // Chimney smoke is worth seeing from a long way off.
      if (Math.hypot(f.x - viewer.x, f.z - viewer.z) > (f.stove ? 170 : 70)) continue;
      f.smoke -= dt;
      f.spark -= dt * f.heat;
      if (f.smoke <= 0 && f.heat > 0.02) {
        f.smoke = 0.16;
        if (f.stove) this.at.copy(f.stove.chimney);
        else this.at.set(f.x + (Math.random() - 0.5) * 0.2, f.y + (0.5 + f.size * 1.3) * f.bulk, f.z + (Math.random() - 0.5) * 0.2);
        this.drift.set(0.5 * shared.uWind.value + Math.random() * 0.3, 2 + Math.random(), 0.25);
        puffs.emit(this.at, this.drift, 3, 0.42 * f.bulk, 0.1, [0.33, 0.33, 0.35], -0.12);
      }
      if (f.spark <= 0) { f.spark = (0.1 + Math.random() * 0.3) / (0.4 + f.size * f.bulk ** 2); if (f.heat > 0.1 && !f.stove) this.throwSpark(f, Math.sqrt(f.bulk)); }
    }

    // The brightest blaze from where the viewer stands gets the light and the sound.
    const glow = (b: Blaze) => (b.heat * b.power) / ((b.x - viewer.x) ** 2 + (b.z - viewer.z) ** 2 + 9);
    const best = [...this.list.map((f) => ({ x: f.x, y: f.y, z: f.z, heat: f.heat, power: f.stove ? CONFIG.stove.glow : f.bulk, lamp: f.stove?.lamp })), ...others]
      .reduce<Blaze | null>((a, b) => (b.heat > 0.03 && (!a || glow(b) > glow(a)) ? b : a), null);
    // Changing over, it dims before it moves, so nothing jumps.
    const moved = !best || !this.lit || Math.hypot(best.x - this.lit.x, best.z - this.lit.z) > 0.1;
    if (!moved) this.lit = best;
    else if (this.bright < 0.03) this.lit = best;
    this.bright = damp(this.bright, moved || !best ? 0 : best.heat * best.power, 6, dt);
    if (this.settled && best) { this.lit = best; this.bright = best.heat * best.power; this.settled = false; }
    if (!this.lit) { this.light.intensity = 0; return; }
    const { x, y, z, power } = this.lit;
    const flicker = 0.86 + 0.1 * Math.sin(time * 11.3) * Math.sin(time * 7.1) + 0.07 * Math.sin(time * 23.7) + 0.05 * Math.sin(time * 3.1);
    this.light.position.set(x + Math.sin(time * 9.1) * 0.04, y + 0.75 + this.lit.heat * 0.35 + (power - 1) * 1.2, z + Math.sin(time * 7.7) * 0.04);
    // Close walls bounce it about, which evens out the colour.
    this.light.color.set(this.lit.lamp ? 0xffb27a : 0xff8636);
    if (this.lit.lamp) this.light.position.copy(this.lit.lamp).add(this.drift.set(Math.sin(time * 9.1) * 0.03, 0, Math.sin(time * 7.7) * 0.03));
    this.light.distance = CONFIG.fire.lightRange * power ** 0.75;
    this.light.intensity = CONFIG.fire.light * this.bright * flicker;
    this.crackle -= dt;
    if (this.crackle <= 0 && this.lit.heat > 0.05) {
      this.crackle = 0.9 + Math.random() * 1.1;
      this.onCrackle(this.light.position, Math.min(1.5, this.lit.heat * power));
    }
  }

  /** The blaze being lit and heard, if any. */
  get loudest(): Blaze | null { return this.lit; }

  /** Swap the pile when enough has been added or burned. */
  private restack(f: Fire): void {
    if (f.stove) {
      f.stove.shelter.warmth = f.heat;
      const share = f.fuel / CONFIG.stove.mostSeconds;
      f.stove.shelter.model?.stoveLogs.forEach((log, i) => { log.visible = share > [0, 0.12, 0.4][i]; });
      return;
    }
    const [want, scale] = pileFor(f.fuel, f.logs);
    if (!f.prop || f.prop.kind !== want || Math.abs(f.prop.scale / scale - 1) > 0.05) f.prop = this.setProp(f.prop, want, f.x, f.y, f.z, scale);
    // It melts and scorches more ground as it grows, and that stays bare.
    if (bulkOf(f.fuel) > f.cleared * 1.12) {
      f.cleared = bulkOf(f.fuel);
      this.clearGround(f.scorch);
      f.scorch = this.scorch(f.x, f.z, f.cleared ** 0.75);
      this.group.add(f.scorch);
    }
  }

  private throwSpark(f: Fire, force: number): void {
    this.at.set(f.x + (Math.random() - 0.5) * 0.5 * f.bulk, f.y + 0.4 * f.bulk, f.z + (Math.random() - 0.5) * 0.5 * f.bulk);
    this.drift.set((Math.random() - 0.5) * 1.6 * force, (2.4 + Math.random() * 2.2) * force, (Math.random() - 0.5) * 1.6 * force);
    this.puff(0.9 + Math.random() * 0.8);
  }
  private puff(life: number): void { this.sparks?.emit(this.at, this.drift, life, 0.022, 1, [5, 1.7, 0.35], 0.3); }
  /** Set once at start-up so feeding a fire can throw sparks too. */
  sparks: Puffs | null = null;

  private setProp(old: PropInstance | null, kind: PropKind, x: number, y: number, z: number, scale = 1): PropInstance {
    if (old) this.world.remove(old);
    const prop = makeProp(kind, x, y, z, { scale, rotation: old?.rotation ?? Math.random() * 6 });
    this.world.add(prop);
    return prop;
  }

  /** Bare, blackened ground where the snow has melted, draped over the slope. */
  private scorch(x0: number, z0: number, size = 1): Mesh {
    const rings = [0, 0.4, 0.75, 1.05, 1.4, 1.75].map((r) => r * size), around = 36;
    const position: number[] = [], color: number[] = [], normal: number[] = [], index: number[] = [];
    const ash = new Color(0x14110f), earth = new Color(0x5a4836);
    rings.forEach((r, i) => {
      for (let k = 0; k < around; k++) {
        const a = (k / around) * Math.PI * 2, wobble = 1 + 0.13 * Math.sin(a * 3 + x0) + 0.08 * Math.sin(a * 7 + z0);
        const x = x0 + Math.cos(a) * r * wobble, z = z0 + Math.sin(a) * r * wobble;
        const c = ash.clone().lerp(earth, i / 4);
        position.push(x, this.world.heightAt(x, z) + 0.022, z);
        normal.push(0, 1, 0);
        color.push(c.r, c.g, c.b, [1, 1, 1, 0.9, 0.5, 0][i]);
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
    const ground = new MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    // Trodden soil: grit, clumps, a few dead stems, and snow creeping back in at a ragged edge.
    ground.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlace;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position.xz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vPlace; ${NOISE_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float clump = tFbm(vPlace * 6.0), grit = tNoise(vPlace * 55.0), patch_ = tFbm(vPlace * 1.7 + 3.0);
          diffuseColor.rgb *= (0.3 + 1.15 * clump * clump + 0.4 * grit) * (0.55 + 0.9 * patch_);
          float stem = smoothstep(0.86, 0.95, tNoise(vec2(vPlace.x * 9.0 + vPlace.y * 5.0, vPlace.y * 70.0 - vPlace.x * 40.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.11, 0.055), stem * 0.6 * step(0.05, diffuseColor.r));
          diffuseColor.a = smoothstep(0.28, 0.5, diffuseColor.a * 1.1 + (patch_ - 0.5) * 1.1 + (clump - 0.5) * 0.6 + (grit - 0.5) * 0.15);`);
    };
    const mesh = new Mesh(g, ground);
    mesh.receiveShadow = true;
    return mesh;
  }

  private discard(f: Fire): void {
    f.flames.forEach(dropFlame);
    this.clearGround(f.scorch);
    this.group.remove(f.embers);
    f.embers.geometry.dispose();
    f.embers.material.dispose();
  }

  private clearGround(scorch: Mesh | null): void {
    if (!scorch) return;
    this.group.remove(scorch);
    scorch.geometry.dispose();
    (scorch.material as MeshStandardMaterial).dispose();
  }
}
