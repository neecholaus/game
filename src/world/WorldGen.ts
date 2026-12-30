import { CONFIG } from '../config';
import { clamp, lerp, smoothstep } from '../core/math';
import { Noise } from '../core/noise';
import { createRng, hashString } from '../core/random';
import { Road } from './Road';
import { lineRoad, strand, type Roadside, jackknife, scenes, strewn, wired } from './wrecks';
import { placeTents, type Tent } from './tents';
import { mineFloor, placeMine, placePlane, placeVillage, scarred, type Landmark } from './landmarks';
import { Track, type Fallen } from './Track';
import { Crags } from './crags';
import { Leaps } from './leaps';
import type { ShelterKind, ShelterPlan } from './shelters/layout';

export interface Sample {
  height: number;
  /** 0 at the southern sea, 1 at the northern edge. */
  north: number;
  moisture: number;
  /** 1 on frozen water. */
  ice: number;
  /** The same edge as a soft ramp, 0.5 at the waterline, for drawing smooth shores. */
  iceBlend: number;
  /** Water under the ice, or open water when `ice` is 0. */
  waterDepth: number;
  /** 1 beside a river or lake, fading to 0 away from it. */
  shore: number;
  /** 1 on the highway, and then how far from its middle and how far along it. */
  road: number; across: number; along: number;
  /** 1 where there is no snow, only grass. */
  bare: number;
}

export interface Lake { x: number; z: number; radius: number; level: number; id: number }
/** What kind of country this world is, dealt once from its seed. */
interface Lay {
  lakes: number; lakeSize: number; rivers: { centre: number; swing: number; long: number }[];
  shore: number; slant: number; start: { x: number; north: number };
  hills: number; mountains: number; ridges: { high: number; across: number; drawn: number; share: number; sin: number; cos: number };
}
interface RiverPoint { x: number; stretch: number; /** The same without its small bends, for the sides of the valley. */ broad: number; leans: number; level: number; width: number; strength: number }

const RIVER_STEP = 4;

/**
 * The shape of the land, as a pure function of seed and position.
 * No rendering here: chunks, the map and gameplay all read the same answers.
 */
export class WorldGen {
  readonly seed: number;
  readonly half = CONFIG.world.size / 2;
  readonly lakes: Lake[] = [];
  readonly shelters: ShelterPlan[] = [];
  /** The highway, and what stands along it. */
  road?: Road;
  readonly roadside: Roadside[] = [];
  /** Where his car came to rest. */
  car = { x: 1e9, z: 0, heading: 0, level: 0 };
  /** Little camps in the woods. */
  readonly tents: Tent[] = [];
  /** The few places worth the walk. */
  readonly landmarks: Landmark[] = [];
  /** The way from the road to the cabin. */
  track!: Track;
  /** Cliffs and great boulders. */
  crags?: Crags;
  /** Drifts to jump a snowmobile from. */
  leaps?: Leaps;
  /** Everyone lying at a particular place by the road and the track. */
  readonly fallen: Fallen[] = [];
  /** The wreck whose alarm still works. */
  alarm: Roadside | null = null;
  /** The long trailer on the road. */
  trailer: { x: number; z: number; rotation: number } | null = null;
  /** The radio tower, on high ground. */
  tower?: { x: number; z: number; level: number; rotation: number };
  /** The frozen lake they will land on. */
  private spawn: { x: number; z: number };
  private noise: Noise;
  private detail: Noise;
  private rivers: RiverPoint[][] = [];
  readonly lay: Lay;

  constructor(readonly seedText: string) {
    this.seed = hashString(seedText);
    this.noise = new Noise(this.seed);
    this.detail = new Noise(this.seed ^ 0x5bd1e995);
    this.lay = this.deal();
    this.rivers = this.lay.rivers.map((r, i) => this.traceRiver(r, i));
    this.placeLakes();
    this.spawn = this.chooseSpawn();
    this.placeShelters();
    this.placeTower();
    // Only now, so that nothing already placed has moved.
    this.road = new Road(this, this.spawn);
    const spot = strand(this.road, this.spawn);
    this.car = { ...spot, level: this.road.near(spot.x, spot.z)!.level - 0.3 };
    this.roadside.push(...lineRoad(this.seed, this.road, this.spawn, this.car));
    this.trailer = jackknife(this.seed, this.road, this.roadside, this.spawn);
    this.alarm = wired(this.roadside, this.car);
    scenes(this.seed, this.road, this.roadside, this.car, this.alarm);
    const gap = this.road.place(this.spawn.x + 1, -CONFIG.road.half - 2.5), door = this.shelters[0], home = CONFIG.shelters.nearSpawn > 0 && door ? { x: door.x + Math.sin(door.rotation) * 5, z: door.z + Math.cos(door.rotation) * 5 } : this.spawn;
    // Before the track, which then finds its way round them.
    this.crags = new Crags(this, [...this.shelters.map((s) => ({ x: s.x, z: s.z, room: 14 })), ...(this.tower ? [{ x: this.tower.x, z: this.tower.z, room: 17 }] : []), { ...this.spawn, room: 15 }, { x: this.car.x, z: this.car.z, room: 14 }, { ...gap, room: 12 }], [gap, home]);
    const track = new Track(this, gap, home);
    this.track = track;
    this.roadside.push(...track.props);
    this.fallen.push(...strewn(this.seed, this.road, this.roadside, this.car), ...track.fallen);
    // One at the far end of the trailer, and what it has been standing over.
    const t = this.trailer, deep = (a: number, b: number) => ({ x: t.x + a * Math.cos(t.rotation) + b * Math.sin(t.rotation), z: t.z - a * Math.sin(t.rotation) + b * Math.cos(t.rotation) });
    this.fallen.push({ key: 'trailer', ...deep(3.2, -0.3), heading: t.rotation - Math.PI / 2, look: this.seed & 7, lying: 1, stirs: true, waits: true });
    ([['fuel', 1, 4.3, 0.7], ['kit', 1, 4.4, 0.1], ['shells', 8, 4.2, -0.6], ['belt', CONFIG.machinegun.found, 3.6, 0.85]] as const).forEach(([what, count, a, b], i) => track.goods.push({ key: `trailer:${i}`, ...deep(a, b), what, count, turn: i * 1.3 }));
    this.tents.push(...placeTents(this));
    for (const place of [placePlane, placeVillage, placeMine]) {
      const l = place(this);
      if (!l) continue;
      if (l.huts) this.shelters.push(...l.huts);
      this.landmarks.push(l); this.roadside.push(...l.props); this.fallen.push(...l.bodies); }
    // Last, and wherever nothing else is.
    this.leaps = new Leaps(this);
  }

  private deal(): Lay {
    const rng = createRng(this.seed ^ 0x1a9d), c = CONFIG.world.lay, r = c.ridges, of = (pair: readonly number[]) => lerp(pair[0], pair[1], rng()), whole = (pair: readonly number[]) => Math.floor(pair[0] + rng() * (pair[1] - pair[0] + 1));
    const rivers: Lay['rivers'] = [], many = whole(c.rivers);
    for (let i = 0; i < 60 && rivers.length < many; i++) {
      const centre = (rng() * 2 - 1) * c.riverReach;
      if (rivers.every((o) => Math.abs(o.centre - centre) > c.riverApart)) rivers.push({ centre, swing: of(c.riverSwings), long: 330 + rng() * 330 });
    }
    const turn = rng() * Math.PI;
    return {
      lakes: whole(c.lakes), lakeSize: of(c.lakeSize), rivers, shore: of(c.shore), slant: (rng() * 2 - 1) * c.slant,
      start: { x: (rng() * 2 - 1) * c.start.wide * this.half, north: of(c.start.north) },
      hills: of(c.hills), mountains: of(c.mountains), ridges: { high: of(r.high), across: of(r.across), drawn: of(r.drawn), share: of(r.share), sin: Math.sin(turn), cos: Math.cos(turn) },
    };
  }

  sample(x: number, z: number): Sample {
    const north = this.northness(x, z);
    const moisture = clamp(0.5 + 0.6 * this.noise.fbm(x / 310 + 40, z / 310 - 70, 2));
    const s: Sample = { height: this.land(x, z, north), north, moisture, ice: 0, iceBlend: 0, waterDepth: 0, shore: 0, road: 0, across: 0, along: 0, bare: 0 };
    this.carveRivers(s, x, z);
    this.carveLakes(s, x, z);
    this.freezeSea(s, x, z);
    if (this.crags && s.ice === 0) s.height += this.crags.raise(x, z) * (1 - smoothstep(0, 0.45, s.shore));
    this.levelForShelters(s, x, z);
    this.road?.shape(s, x, z);
    for (const l of this.landmarks) if (l.level !== undefined && s.ice === 0 && Math.abs(l.x - x) < 48 && Math.abs(l.z - z) < 48) s.height = mineFloor(l, x, z, s.height);
    if (this.track && s.ice === 0) s.height += this.track.raise(x, z);
    if (this.leaps && s.ice === 0) s.height += this.leaps.raise(x, z);
    // Level enough where the car stands to sit in it, with its nose a little down in the drift.
    const d = Math.hypot(x - this.car.x, z - this.car.z);
    if (this.road && d < 9) s.height = lerp(this.car.level - 0.045 * ((x - this.car.x) * Math.sin(this.car.heading) + (z - this.car.z) * Math.cos(this.car.heading)), s.height, smoothstep(3, 9, d));
    if (s.iceBlend < 0.5) s.bare = this.bareAt(x, z) * (1 - smoothstep(0.7, 0.8, north)) * (1 - smoothstep(60, 85, s.height)) * (1 - smoothstep(0.05, 0.5, s.road)) * (1 - smoothstep(0.1, 0.4, s.iceBlend));
    return s;
  }

  private bareAt(x: number, z: number): number {
    const { across, share } = CONFIG.scatter.bare;
    if (share <= 0) return 0;
    // The noise is bell-shaped round 0, so this line leaves about the share asked for above it.
    const line = 0.62 * (0.5 - share), n = this.noise.fbm(x / across + 210, z / across + 95, 2);
    return smoothstep(line - 0.035, line + 0.035, n);
  }

  /** Clumping used by scatter to make groves and clearings, 0..1. */
  clump(x: number, z: number): number {
    return clamp(0.5 + 0.75 * this.detail.fbm(x / 48, z / 48, 2));
  }

  /** Open ground among the trees for the menu to look across, once somebody has chosen where. */
  glade: { x: number; z: number } | null = null;

  findSpawn(): { x: number; z: number } { return this.spawn; }

  /** Whether something growing here would be in the way of a shelter, or of the view to it from the start. */
  isCleared(x: number, z: number, tall: boolean): boolean { return (tall && !!this.glade && Math.hypot(this.glade.x - x, this.glade.z - z) < CONFIG.drop.glade.wide * (0.8 + 0.4 * this.clump(x * 6, z * 6))) || this.isTaken(x, z, tall) || !!this.crags?.holds(x, z, tall) || !!this.leaps?.clears(x, z, tall); }
  /** The same, but for cliffs and boulders. */
  isTaken(x: number, z: number, tall: boolean): boolean {
    if (this.tower && Math.hypot(this.tower.x - x, this.tower.z - z) < (tall ? 11 : 4.5)) return true;
    for (const s of this.shelters) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < (tall ? s.clear ?? 9.5 : s.clear ? 9 : 5.2)) return true;
      // Keep a lane open in front of the door.
      const sin = Math.sin(s.rotation), cos = Math.cos(s.rotation), out = (x - s.x) * sin + (z - s.z) * cos;
      if (tall && out > 0 && out < 17 && Math.abs((x - s.x) * cos - (z - s.z) * sin) < 4) return true;
    }
    const r = this.road?.near(x, z, 14);
    if (r && Math.abs(r.across) < (tall ? 10 + 3 * this.detail.get(x / 9, z / 9) : 5)) return true;
    if (this.track?.clears(x, z, tall)) return true;
    if (this.landmarks.some((l) => scarred(l, x, z, tall))) return true;
    // Room for a tent, and for what lies in front of it.
    for (const t of this.tents) if (Math.abs(t.x - x) < 5 && Math.hypot(t.x + Math.cos(t.rotation) * 1.2 - x, t.z - Math.sin(t.rotation) * 1.2 - z) < (tall ? 3.6 : 2.2)) return true;
    const s = this.shelters[0];
    if (!tall || !s || CONFIG.shelters.nearSpawn < 1) return false;
    const { x: ax, z: az } = this.spawn, dx = s.x - ax, dz = s.z - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < 3.2;
  }

  /** How unsuitable a spot is for a building, or null if it cannot stand there at all. */
  private roughness(x: number, z: number): number | null {
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI * 2, r = i === 8 ? 0 : 7, s = this.sample(x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (s.ice > 0 || s.waterDepth > 0 || s.iceBlend > 0) return null;
      low = Math.min(low, s.height);
      high = Math.max(high, s.height);
    }
    return high - low;
  }

  private placeShelters(): void {
    const rng = createRng(this.seed ^ 0x5e17), { nearSpawn, elsewhere, apart } = CONFIG.shelters;
    const chosen: ShelterPlan[] = [];
    const plan = (x: number, z: number, facing: number, kind: ShelterKind = 'trapperCabin'): ShelterPlan => ({ kind, x, z, rotation: facing, level: this.sample(x, z).height });
    const { x: sx, z: sz } = this.spawn, eye = this.sample(sx, sz).height + 1.6;
    if (nearSpawn > 0) {
      let best: ShelterPlan | null = null, bestScore = -Infinity;
      for (let i = 0; i < 160; i++) {
        const a = (i / 40) * Math.PI * 2 + rng() * 0.1, d = 20 + (i % 4) * 3, x = sx + Math.cos(a) * d, z = sz + Math.sin(a) * d;
        const rough = this.roughness(x, z);
        if (rough === null) continue;
        // Any rise in the ground between here and the start would hide it.
        const top = this.sample(x, z).height + 1.5;
        let hidden = 0;
        for (let t = 0.15; t < 0.8; t += 0.1) hidden = Math.max(hidden, this.sample(lerp(sx, x, t), lerp(sz, z, t)).height - lerp(eye, top, t) + 0.6);
        const score = -rough - hidden * 6 - this.clump(x, z) * 0.6;
        if (score > bestScore) { bestScore = score; best = plan(x, z, Math.atan2(sx - x, sz - z) + (rng() - 0.5) * 0.9); }
      }
      if (best) chosen.push(best);
    }
    const kinds: ShelterKind[] = ['trapperCabin', 'rangerHut', 'leanTo', 'trapperCabin', 'fallenCabin', 'rangerHut', 'huntingBlind', 'trapperCabin'], edge = this.half * 0.85;
    for (let tries = 0; tries < elsewhere * 160 && chosen.length < nearSpawn + elsewhere; tries++) {
      const x = sx + (rng() * 2 - 1) * CONFIG.shelters.furthest, z = sz + (rng() * 2 - 1) * CONFIG.shelters.furthest;
      if (Math.abs(x) > edge || Math.abs(z) > edge || Math.hypot(x - sx, z - sz) > CONFIG.shelters.furthest) continue;
      const facing = rng() * Math.PI * 2;
      if (chosen.some((s) => Math.hypot(s.x - x, s.z - z) < apart)) continue;
      const rough = this.roughness(x, z);
      if (rough !== null && rough < 1.3) chosen.push(plan(x, z, facing, kinds[(chosen.length - nearSpawn) % kinds.length]));
    }
    // Added only now, so that none of them changed the ground the others were measured on.
    this.shelters.push(...chosen);
  }

  /** One tower, standing proud of the country around it. */
  private placeTower(): void {
    const rng = createRng(this.seed ^ 0x70e3), { nearest, furthest, fromShelters } = CONFIG.tower, { x: sx, z: sz } = this.spawn, edge = this.half * 0.82;
    let best = { x: sx, z: sz }, bestScore = -Infinity;
    for (let i = 0; i < 420; i++) {
      const a = rng() * Math.PI * 2, d = nearest + rng() * (furthest - nearest), x = sx + Math.cos(a) * d, z = sz + Math.sin(a) * d;
      if (Math.abs(x) > edge || Math.abs(z) > edge || this.shelters.some((s) => Math.hypot(s.x - x, s.z - z) < fromShelters)) continue;
      const here = this.sample(x, z);
      if (here.ice > 0 || here.waterDepth > 0) continue;
      let around = 0, steep = 0;
      for (let k = 0; k < 8; k++) {
        const c = Math.cos(k * 0.785), s = Math.sin(k * 0.785);
        around += this.sample(x + c * 80, z + s * 80).height / 8;
        steep = Math.max(steep, Math.abs(this.sample(x + c * 16, z + s * 16).height - here.height) / 16);
      }
      // High, but never up among crags nobody could climb.
      const score = (here.height - around) * 1.5 + Math.min(here.height, 60) * 0.12 - Math.max(0, steep - 0.3) * 80;
      if (score <= bestScore) continue;
      const rough = this.roughness(x, z);
      if (rough !== null && rough < 3.5) { bestScore = score; best = { x, z }; }
    }
    const { x, z } = best;
    const level = this.sample(x, z).height;
    this.tower = { x, z, level, rotation: rng() * Math.PI * 2 };
  }

  /** Dig a flat pad out of the slope. */
  private levelForShelters(s: Sample, x: number, z: number): void {
    if (this.tower && s.ice === 0) {
      const d = Math.hypot(this.tower.x - x, this.tower.z - z);
      if (d < 13) s.height = lerp(this.tower.level, s.height, smoothstep(5, 13, d));
    }
    for (const h of this.shelters) {
      const d = Math.hypot(h.x - x, h.z - z);
      const flat = h.flat ?? 5.6, edge = h.flat ? h.flat * 1.8 : 12;
      if (d < edge && s.ice === 0) s.height = lerp(h.level, s.height, smoothstep(flat, edge, d));
    }
  }

  /** Open, flat ground beside a lake in the forest belt. */
  private chooseSpawn(): { x: number; z: number } {
    const { start } = this.lay;
    let best = { x: 0, z: 0 };
    let bestScore = -Infinity;
    for (const lake of this.lakes) {
      for (let a = 0; a < 24; a++) {
        const angle = (a / 24) * Math.PI * 2;
        const d = lake.radius * 1.35;
        const x = lake.x + Math.cos(angle) * d;
        const z = lake.z + Math.sin(angle) * d;
        const s = this.sample(x, z);
        if (s.ice > 0 || s.waterDepth > 0) continue;
        const slope = Math.hypot(this.sample(x + 3, z).height - s.height, this.sample(x, z + 3).height - s.height);
        const score = -slope - this.clump(x, z) * 2 - Math.hypot(x - start.x, (s.north - start.north) * CONFIG.world.size) / this.half * 7
          // The road wants one river to end at, and room before the next.
          - (this.riverX(z + 240).some((r) => Math.abs(r - x) < 170) ? 5 : 0) - Math.max(0, 0.29 - s.north) * 60 - Math.max(0, Math.abs(x) / this.half - 0.62) * 30;
        if (score > bestScore) { bestScore = score; best = { x, z }; }
      }
    }
    return best;
  }

  private northness(x: number, z: number): number {
    return 0.5 - z / CONFIG.world.size + this.lay.shore + this.lay.slant * x / this.half + 0.06 * this.noise.fbm(x / 420, z / 420, 2);
  }

  /** Dry land before any water is cut into it. */
  private land(x: number, z: number, n: number): number {
    const { hills: hillHeight, mountains: mountainHeight, ridges: r } = this.lay;
    const inland = n - 0.13;
    if (inland < 0) return inland * 170;

    const rise = 24 * smoothstep(0.13, 0.5, n) + 34 * smoothstep(0.5, 0.78, n);
    const hillAmp = hillHeight * (0.25 + 0.75 * smoothstep(0.14, 0.4, n)) * (1 - 0.35 * smoothstep(0.55, 0.7, n));
    // Hollows are gentler than hills, or the sea would find them.
    const swell = this.noise.fbm(x / 250, z / 250, 4) * hillAmp, hills = swell < 0 ? swell * 0.65 : swell;
    // Whole ridges, all running one way, in some parts of the country and not in others.
    const where = smoothstep(0.17, 0.3, n) * smoothstep(0.32 - 0.62 * r.share, 0.62 - 0.62 * r.share, 0.5 * (1 + this.noise.get(x / 830 - 61, z / 830 + 27)) - 0.2);
    let ridge = 0;
    if (where > 0) {
      const u = (x * r.cos - z * r.sin) / r.across, v = (x * r.sin + z * r.cos) / (r.across * r.drawn);
      ridge = r.high * where * smoothstep(0.12, 1, this.detail.ridged(u + 13, v - 41, 2));
    }
    const bumps = this.detail.fbm(x / 38, z / 38, 3) * 0.9;

    // Low wind-blown drifts, enough to break up flat ground.
    const drifts = 0.3 * (1 - Math.abs(this.detail.get(x / 11 + z / 26, z / 17 - x / 40)));

    const edge = smoothstep(0.8, 1.02, Math.abs(x) / this.half) * smoothstep(0.16, 0.34, n) * 0.6;
    const range = Math.max(smoothstep(0.7, 1, n), edge);
    const peaks = range > 0 ? this.noise.ridged(x / 520 + 9, z / 520 - 4, 4) * mountainHeight * range : 0;

    return 0.9 * smoothstep(0, 0.012, inland) + rise + (hills + bumps + drifts) * smoothstep(0, 0.06, inland) + ridge + peaks;
  }

  /** A river is a wandering line whose level only ever drops towards the sea. */
  private traceRiver({ centre, swing, long }: Lay['rivers'][number], index: number): RiverPoint[] {
    const points: RiverPoint[] = [];
    const wander = (z: number) =>
      centre * this.half + swing * this.noise.get(z / long, index * 50 + 3) + 34 * this.noise.get(z / 120, index * 50 + 20);
    for (let z = -this.half - 200; z <= this.half + 200; z += RIVER_STEP) {
      const x = wander(z);
      let broad = 0;
      for (let k = -6; k <= 6; k++) broad += wander(z + k * 28) / 13;
      const n = this.northness(x, z);
      const bend = (wander(z + 2) - wander(z - 2)) / 4;
      points.push({
        x, broad, leans: 1,
        stretch: Math.sqrt(1 + bend * bend),
        level: 13 * smoothstep(0.13, 0.52, n) + 26 * smoothstep(0.48, 0.8, n) + 45 * smoothstep(0.76, 0.98, n),
        width: lerp(11, 4, smoothstep(0.15, 0.9, n)),
        strength: 1 - smoothstep(0.86, 0.93, n),
      });
    }
    points.forEach((p, i) => { const a = points[Math.max(0, i - 12)], b = points[Math.min(points.length - 1, i + 12)]; p.leans = Math.hypot(1, (b.broad - a.broad) / (24 * RIVER_STEP)); });
    // Northness wobbles, so force the level downhill from source to mouth.
    for (let i = points.length - 2; i >= 0; i--) points[i].level = Math.max(points[i].level, points[i + 1].level);
    return points;
  }

  /** Where the rivers are at some place north or south. */
  riverX(z: number): number[] { return this.rivers.map((r) => r[Math.round(clamp((z + this.half + 200) / RIVER_STEP, 0, r.length - 1))].x); }

  private riverAt(river: RiverPoint[], x: number, z: number) {
    const f = clamp((z + this.half + 200) / RIVER_STEP, 0, river.length - 1.001);
    const i = Math.floor(f);
    const a = river[i], b = river[i + 1], t = f - i;
    const near = Math.abs(x - lerp(a.x, b.x, t)), k = smoothstep(18, 95, near);
    return {
      // Where a bend has left that line behind it, there is a valley floor and not a second river.
      distance: Math.max(Math.min(near, 40) / lerp(a.stretch, b.stretch, t), lerp(near / lerp(a.stretch, b.stretch, t), k > 0 ? Math.abs(x - lerp(a.broad, b.broad, t)) / lerp(a.leans, b.leans, t) : 0, k)),
      level: lerp(a.level, b.level, t),
      width: lerp(a.width, b.width, t),
      strength: lerp(a.strength, b.strength, t),
    };
  }

  private carveRivers(s: Sample, x: number, z: number): void {
    if (s.north < 0.1) return;
    for (const river of this.rivers) {
      const r = this.riverAt(river, x, z);
      const valley = 150;
      if (r.strength <= 0 || r.distance > r.width + valley) continue;
      const width = r.width + 1.6 * this.detail.get(x / 14, z / 14);
      const past = r.distance - width;
      if (r.strength > 0.5) s.iceBlend = Math.max(s.iceBlend, clamp(0.5 - past / 5));
      if (past < 0 && r.strength > 0.5) {
        s.height = r.level;
        s.ice = 1;
        s.waterDepth = Math.min(2.4, 0.3 - past * 0.4);
        s.shore = 1;
        continue;
      }
      const bank = r.level + 0.9 * smoothstep(0, 3.5, past) + 0.012 * Math.max(0, past);
      const t = smoothstep(4, valley, past) ** 0.8;
      s.height = lerp(s.height, lerp(bank, s.height, t), r.strength);
      s.shore = Math.max(s.shore, (1 - smoothstep(0, 34, past)) * r.strength);
    }
  }

  private placeLakes(): void {
    const rng = createRng(this.seed ^ 0x1a4e);
    for (let tries = 0; tries < 900 && this.lakes.length < this.lay.lakes; tries++) {
      const radius = (26 + 62 * rng() ** 1.6) * this.lay.lakeSize;
      const x = (rng() * 2 - 1) * this.half * 0.84;
      const z = (rng() * 2 - 1) * this.half * 0.84;
      const n = this.northness(x, z);
      if (n < 0.22 || n > 0.74) continue;
      if (this.lakes.some((l) => Math.hypot(l.x - x, l.z - z) < (l.radius + radius) * 2.1)) continue;
      if (this.rivers.some((r) => this.riverAt(r, x, z).distance < radius * 1.5 + 45)) continue;

      // Sit the lake at the lowest point of its rim so it never stands proud of the land.
      let level = this.land(x, z, n), high = level;
      for (let a = 0; a < 16; a++) {
        const px = x + Math.cos((a / 8) * Math.PI) * radius * 1.3;
        const pz = z + Math.sin((a / 8) * Math.PI) * radius * 1.3;
        const rim = this.sample(px, pz).height;
        level = Math.min(level, rim); high = Math.max(high, rim);
      }
      // Not halfway up a hillside.
      if (high - level > 5 + radius * 0.32) continue;
      this.lakes.push({ x, z, radius, level: level - 0.4, id: this.lakes.length });
    }
  }

  private carveLakes(s: Sample, x: number, z: number): void {
    for (const lake of this.lakes) {
      const dx = x - lake.x, dz = z - lake.z;
      const d = Math.hypot(dx, dz);
      if (d > lake.radius * 2.7) continue;
      const ux = d > 0 ? dx / d : 0, uz = d > 0 ? dz / d : 0;
      const outline = 1 + 0.28 * this.noise.fbm(ux * 0.9 + lake.id * 13, uz * 0.9 - lake.id * 7, 2);
      const q = d / (lake.radius * outline);
      s.iceBlend = Math.max(s.iceBlend, clamp(0.5 - ((q - 1) * lake.radius) / 5));
      if (q < 1) {
        s.height = lake.level;
        s.ice = 1;
        s.waterDepth = 0.2 + (1 - q) * lake.radius * 0.13;
        s.shore = 1;
        continue;
      }
      const past = (q - 1) * lake.radius;
      const bank = lake.level + 0.7 * smoothstep(0, 3.5, past);
      s.height = lerp(bank, s.height, smoothstep(1.02, 2.05, q));
      s.shore = Math.max(s.shore, 1 - smoothstep(0, 26, past));
    }
  }

  /** Shallow sea is frozen over; past a ragged edge it is open water. */
  private freezeSea(s: Sample, x: number, z: number): void {
    if (s.north > 0.2) return;
    s.iceBlend = Math.max(s.iceBlend, clamp(0.5 - s.height * 1.4));
    if (s.height >= 0) return;
    s.waterDepth = -s.height;
    s.shore = 1;
    const shelf = 8 + 4 * this.detail.fbm(x / 60, z / 60, 3) - s.waterDepth;
    s.ice = shelf > 0 ? 1 : 0;
    // Dip gradually under the water at the edge, which keeps the ice line smooth.
    s.height = clamp(shelf * 5, -2.5, 0);
  }
}
