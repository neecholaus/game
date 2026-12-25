import { CONFIG } from '../config';
import { clamp, lerp, smoothstep } from '../core/math';
import { Noise } from '../core/noise';
import { cellSeed, createRng, type Rng } from '../core/random';
import { makeProp, type PropInstance } from './scatter';
import type { WorldGen } from './WorldGen';

interface Spot { x: number; z: number }
/** A long step in the land: sheer on one side, a gentle rise behind it, and low enough to walk over at both ends. Or, where `wide` is set, a gully: two of them face to face, that much apart, walked into at either end. */
interface Cliff { points: Spot[]; wide: number; /** Metres along a gully at which its sides come closest. */ narrow: number; long: number; high: number; /** Metres along at which it breaks, to let people through. */ gap: number; box: [x0: number, z0: number, x1: number, z1: number] }
interface Giant extends Spot { scale: number; variant: number; rotation: number }
/** A chain of great boulders. `runs` are the stretches with no way between them, and where to go round. */
interface Field { giants: Giant[]; runs: { line: Spot[]; ends: [Spot, Spot] }[] }
/** Where on a cliff face a place is: metres back from the middle of the drop, how high it is there, and the way up. */
export interface Face { off: number; high: number; ux: number; uz: number }

const STEP = 4, CELL = 64;
/** Half the width of the face itself, and how much of a step nobody can climb. */
const HALF = 1.3, SHEER = 1.7;
/** Radius of a great boulder at scale 1. See `giant` in the prop catalog. */
const GIANT = 2.2;
/** And of one of the columns a cliff is faced with. */
const CRAG = 0.95;

/** Cliffs, gullies and great boulders: what makes a straight line the wrong way to go. */
export class Crags {
  readonly cliffs: Cliff[] = [];
  private cells = new Map<string, Cliff[]>();
  private fields = new Map<string, Field | null>();
  private rough: Noise;

  /** `keep` are places the ground must stay as it is, and `across` a walk that one of them has to stand in the way of. */
  constructor(private gen: WorldGen, private keep: (Spot & { room: number })[], across: [Spot, Spot] | null) {
    this.rough = new Noise(gen.seed ^ 0x3c1f);
    const c = CONFIG.crags, rng = createRng(gen.seed ^ 0x1cf7);
    if (!c.enabled) return;
    if (across) {
      const [a, b] = across, way = Math.atan2(b.x - a.x, b.z - a.z);
      for (let i = 0; i < 60 && !this.cliffs.length; i++) {
        const t = 0.3 + rng() * 0.4;
        this.raiseOne(rng, lerp(a.x, b.x, t), lerp(a.z, b.z, t), way + Math.PI / 2 + (rng() - 0.5) * 0.7, 50 + rng() * 45, false);
      }
    }
    const n = Math.floor((gen.half * 0.93) / c.every);
    for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) for (let tries = 0; tries < 3; tries++) {
      const x = (i + rng()) * c.every, z = (j + rng()) * c.every, long = lerp(c.long[0], c.long[1], rng() ** 1.4), turn = rng() * Math.PI * 2;
      if (rng() > c.often) break;
      if (this.raiseOne(rng, x, z, turn, long, true)) break;
    }
    // After every cliff, so that none of those moves when these are changed.
    const g = Math.floor((gen.half * 0.9) / c.gullyEvery), dig = createRng(gen.seed ^ 0x66e1);
    for (let j = -g; j < g; j++) for (let i = -g; i < g; i++) for (let tries = 0; tries < 6; tries++) {
      const x = (i + dig()) * c.gullyEvery, z = (j + dig()) * c.gullyEvery, long = lerp(c.gullyLong[0], c.gullyLong[1], dig()), turn = dig() * Math.PI * 2;
      if (dig() > c.gullyOften) break;
      if (this.raiseOne(dig, x, z, turn, long, true, lerp(c.gullyWide[0], c.gullyWide[1], dig()) / 2)) break;
    }
  }

  /** Try to stand one here, across the slope if there is one. */
  private raiseOne(rng: Rng, x: number, z: number, turn: number, long: number, natural: boolean, wide = 0): boolean {
    const { gen } = this, c = CONFIG.crags, here = gen.sample(x, z);
    if (here.north < 0.2 || here.north > 0.8 || here.height > 80) return false;
    const h = (dx: number, dz: number) => gen.sample(x + dx, z + dz).height, gx = (h(14, 0) - h(-14, 0)) / 28, gz = (h(0, 14) - h(0, -14)) / 28;
    if (Math.hypot(gx, gz) > 0.45) return false;
    // Water cut the gullies, so they run downhill.
    if (wide) turn = Math.hypot(gx, gz) > 0.04 ? Math.atan2(gx, gz) + (rng() - 0.5) * 0.7 : turn;
    // The high side is to the left of the way it runs, looking down the map. Uphill, so that it looks as if the land broke there.
    else if (natural && Math.hypot(gx, gz) > 0.05) turn = Math.atan2(-gz, gx) + (rng() - 0.5) * 0.5;
    else if (!natural && Math.cos(turn) * gx - Math.sin(turn) * gz < 0) turn += Math.PI;
    const n = Math.round(long / STEP), points: Spot[] = [], bend = (rng() - 0.5) * 0.022, wave = rng() * 6.28;
    for (const way of [-1, 1]) {
      const p = { x, z };
      for (let i = way < 0 ? 0 : 1; i <= n / 2; i++) {
        if (i) { const a = turn + bend * i * STEP * way + 0.4 * Math.sin(wave + (i * way) * 0.42); p.x += Math.sin(a) * STEP * way; p.z += Math.cos(a) * STEP * way; }
        if (way < 0) points.unshift({ ...p }); else points.push({ ...p });
      }
    }
    const far = wide ? wide + 6 : c.back + 4, xs = points.map((p) => p.x), zs = points.map((p) => p.z), l = (points.length - 1) * STEP;
    const deep = wide ? c.gullyDeep : c.high, cliff: Cliff = { points, wide, narrow: wide ? l * (0.35 + rng() * 0.3) : -1e3, long: l, high: lerp(deep[0], deep[1], rng()), gap: wide ? (l > c.breaksOver ? l * (rng() < 0.5 ? 0.18 : 0.8) : -1e3) : l > c.breaksOver ? l * (0.35 + rng() * 0.3) : -1e3, box: [Math.min(...xs) - far, Math.min(...zs) - far, Math.max(...xs) + far, Math.max(...zs) + far] };
    if (!this.fits(cliff)) return false;
    this.cliffs.push(cliff);
    for (let j = Math.floor(cliff.box[1] / CELL); j <= Math.floor(cliff.box[3] / CELL); j++) for (let i = Math.floor(cliff.box[0] / CELL); i <= Math.floor(cliff.box[2] / CELL); i++) {
      const key = `${i},${j}`, list = this.cells.get(key);
      if (list) list.push(cliff); else this.cells.set(key, [cliff]);
    }
    return true;
  }

  private fits(c: Cliff): boolean {
    const { gen } = this;
    for (const k of this.keep) if (Math.abs(this.lifts(c, k.x, k.z)) > 0.05 || Math.abs(this.foot(c, k.x, k.z)?.off ?? 99) < k.room) return false;
    for (const k of this.keep) for (let a = 0; a < 6.2; a += 0.785) if (Math.abs(this.lifts(c, k.x + Math.sin(a) * k.room, k.z + Math.cos(a) * k.room)) > 0.08) return false;
    for (let i = 0; i < c.points.length; i += 2) {
      const p = c.points[i], q = c.points[Math.min(i + 1, c.points.length - 1)], o = c.points[Math.max(0, i - 1)], d = Math.hypot(q.x - o.x, q.z - o.z) || 1, nx = (q.z - o.z) / d, nz = -(q.x - o.x) / d;
      for (const off of c.wide ? GULLY_LOOKS : CLIFF_LOOKS) {
        const x = p.x + nx * off, z = p.z + nz * off;
        if (gen.road?.near(x, z, 25)) return false;
        if (off > 12) continue;
        const s = gen.sample(x, z);
        if (s.ice > 0 || s.iceBlend > 0 || s.waterDepth > 0 || s.shore > 0.12) return false;
        // Not a second one straight after the first.
        for (const other of this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) if (Math.abs(this.foot(other, x, z)?.off ?? 99) < 24) return false;
      }
    }
    return true;
  }

  /** The nearest place on a cliff's line: how far along, and how far back from it on the high side. */
  private foot(c: Cliff, x: number, z: number): { off: number; along: number; ux: number; uz: number; side: number } | null {
    if (x < c.box[0] || z < c.box[1] || x > c.box[2] || z > c.box[3]) return null;
    let best = 1e9, k = 0;
    for (let i = 0; i < c.points.length; i++) { const p = c.points[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; k = i; } }
    let least = 1e9, found = { off: 0, along: 0, ux: 0, uz: 0, side: 1 };
    for (const i of [k - 1, k]) {
      const a = c.points[i], b = c.points[i + 1];
      if (!a || !b) continue;
      const dx = (b.x - a.x) / STEP, dz = (b.z - a.z) / STEP, t = clamp((x - a.x) * dx + (z - a.z) * dz, 0, STEP), ox = x - a.x - dx * t, oz = z - a.z - dz * t, d = Math.hypot(ox, oz);
      if (d < least) { least = d; found = { off: ox * dz - oz * dx >= 0 ? d : -d, along: i * STEP + t, ux: dz, uz: -dx, side: 1 }; }
    }
    // From the middle of a gully, up and out is away from it on either side.
    if (c.wide) { found.side = found.off < 0 ? -1 : 1; found.off = Math.abs(found.off) - this.halfAt(c, found.along); found.ux *= found.side; found.uz *= found.side; }
    return found;
  }
  /** Half the width of a gully's floor. */
  private halfAt(c: Cliff, along: number): number { return lerp(Math.min(c.wide, CONFIG.crags.gullyNarrow / 2), c.wide, smoothstep(5, 17, Math.abs(along - c.narrow))); }
  private highAt(c: Cliff, along: number): number {
    const ramp = Math.min(CONFIG.crags.ramp, c.long * 0.3);
    return c.high * smoothstep(0, ramp, along) * smoothstep(0, ramp, c.long - along) * smoothstep(2.5, 15, Math.abs(along - c.gap));
  }
  /** How much one cliff raises the land, or a gully lowers it. */
  private lifts(c: Cliff, x: number, z: number): number {
    const f = this.foot(c, x, z);
    if (!f || (c.wide ? f.off > HALF + 2.1 : f.off < -HALF - 2.1)) return 0;
    const off = f.off + this.jag(c, x, z);
    if (c.wide) return -this.highAt(c, f.along) * (1 - smoothstep(-HALF, HALF, off));
    return this.highAt(c, f.along) * smoothstep(-HALF, HALF, off) * (1 - smoothstep(6, CONFIG.crags.back, off));
  }
  /** The edge is broken, never a ruled line. */
  private jag(c: Cliff, x: number, z: number): number { return (this.rough.get(x / 10, z / 10) * 1.5 + this.rough.get(x / 3.6, z / 3.6) * 0.55) * (c.wide ? 0.4 : 1); }

  private at(x: number, z: number): readonly Cliff[] { return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? NONE; }
  /** Metres to add to the land here. */
  raise(x: number, z: number): number {
    let most = 0, least = 0;
    for (const c of this.at(x, z)) { const by = this.lifts(c, x, z); if (by > most) most = by; else if (by < least) least = by; }
    return most + least;
  }
  /** The face of a cliff too high to climb, if this place is on one. */
  face(x: number, z: number, wide = 0): Face | null {
    for (const c of this.at(x, z)) {
      const f = this.foot(c, x, z);
      if (!f || Math.abs(f.off) > HALF + 2.1 + wide) continue;
      const off = f.off + this.jag(c, x, z), high = this.highAt(c, f.along);
      if (high > SHEER && Math.abs(off) < HALF + wide) return { off, high, ux: f.ux, uz: f.uz };
    }
    return null;
  }
  /** 0 out in the open to 1 down in a gully, out of the wind. */
  below(x: number, z: number): number {
    let most = 0;
    for (const c of this.at(x, z)) if (c.wide) most = Math.max(most, -this.lifts(c, x, z));
    return smoothstep(1, 3, most);
  }
  /** Try places along each gully for a crossing, narrowing it there, until one suits. `suits` is given the middle, the way across, and how far the edge is from the middle. */
  cross(suits: (place: Spot & { heading: number; half: number }) => boolean): void {
    for (const c of this.cliffs) if (c.wide) {
      const was = c.narrow;
      const found = [0.5, 0.42, 0.58, 0.34, 0.66, 0.27, 0.73].some((share) => {
        c.narrow = c.long * share;
        if (this.highAt(c, c.narrow) < SHEER + 0.8) return false;
        const i = clamp(Math.floor(c.narrow / STEP), 0, c.points.length - 2), p = c.points[i], q = c.points[i + 1];
        return suits({ ...this.on(c, c.narrow, 0), heading: Math.atan2(q.z - p.z, p.x - q.x), half: this.halfAt(c, c.narrow) + HALF });
      });
      if (!found) c.narrow = was;
    }
  }
  /** Whether a great boulder stands within so many metres. */
  stony(x: number, z: number, reach: number): boolean { return this.fieldsNear(x, z, 0).some((f) => f.giants.some((g) => Math.hypot(g.x - x, g.z - z) < GIANT * g.scale + reach)); }
  /** Whether a cliff stands within so many metres. */
  near(x: number, z: number, reach: number): boolean {
    for (let j = -reach; j <= reach; j += Math.min(reach, CELL * 0.7) || 1) for (let i = -reach; i <= reach; i += Math.min(reach, CELL * 0.7) || 1) for (const c of this.at(x + i, z + j)) {
      const f = this.foot(c, x, z);
      if (f && Math.abs(f.off) < reach && this.highAt(c, f.along) > 1) return true;
    }
    return false;
  }
  /** What a step comes up against: 1 a wall to climb, -1 a drop, 0 neither. Whoever is on the face already may only go down. */
  bars(x: number, z: number, toX: number, toZ: number): number {
    const f = this.face(toX, toZ);
    if (!f) return 0;
    const d = Math.hypot(toX - x, toZ - z), up = d > 1e-5 ? ((toX - x) * f.ux + (toZ - z) * f.uz) / d : 0;
    return up > 0.12 ? 1 : up < -0.12 && f.off > 0 ? -1 : 0;
  }

  /** Where to make for on the way there: the goal itself, or the end of whatever stands between. `leaps` if it would sooner go over an edge than round. */
  way(from: Spot, to: Spot, leaps = false): Spot {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz), t = Math.min(1, 45 / (d || 1)), end = { x: from.x + dx * t, z: from.z + dz * t };
    const middle = { x: from.x + dx * t * 0.5, z: from.z + dz * t * 0.5 };
    const total = (p: Spot) => Math.hypot(p.x - from.x, p.z - from.z) + Math.hypot(p.x - to.x, p.z - to.z);
    for (const c of new Set([...this.at(from.x, from.z), ...this.at(middle.x, middle.z), ...this.at(end.x, end.z)])) {
      if (c.wide) { const by = this.gullyWay(c, from, to, end, leaps); if (by) return by; continue; }
      const met = meets(c.points, from, end);
      if (met === null || this.highAt(c, met) <= SHEER || (leaps && (this.foot(c, from.x, from.z)?.off ?? -1) > 0)) continue;
      const spot = (way: 1 | -1): Spot => {
        let a = met;
        while (a > 0 && a < c.long && this.highAt(c, a) > SHEER * 0.6) a += way * 1.5;
        const i = clamp(Math.floor(a / STEP), 0, c.points.length - 2), p = c.points[i], q = c.points[i + 1], k = a / STEP - i;
        return { x: lerp(p.x, q.x, k), z: lerp(p.z, q.z, k) };
      };
      const one = spot(1), two = spot(-1);
      return total(one) < total(two) ? one : two;
    }
    const near = { x: from.x + dx * Math.min(1, 22 / (d || 1)), z: from.z + dz * Math.min(1, 22 / (d || 1)) };
    for (const f of this.fieldsNear(from.x, from.z, 26)) for (const r of f.runs) if (meets(r.line, from, near) !== null) return total(r.ends[0]) < total(r.ends[1]) ? r.ends[0] : r.ends[1];
    return to;
  }

  /** In by one end and out by one end, keeping to the floor or well back from the edge. */
  private gullyWay(c: Cliff, from: Spot, to: Spot, end: Spot, leaps: boolean): Spot | null {
    const here = this.foot(c, from.x, from.z), there = this.foot(c, to.x, to.z), deep = (a: number) => this.highAt(c, a) > SHEER * 0.6;
    const inside = !!here && here.off < 0 && deep(here.along), within = !!there && there.off < 0 && deep(there.along), met = meets(c.points, from, end);
    if (inside && within) return this.alongGully(c, here.along, there.along, 0);
    if (!inside && ((met === null && !within) || leaps)) return null;
    const at = inside ? here.along : met ?? here?.along ?? there?.along ?? 0;
    if (!deep(at)) return null;
    const out = (way: 1 | -1) => { let a = at; while (a > 0 && a < c.long && deep(a)) a += way * 1.5; return a; };
    const ends = [out(1), out(-1)], cost = ends.map((a) => { const p = this.on(c, a, 0); return Math.hypot(p.x - from.x, p.z - from.z) + Math.hypot(p.x - to.x, p.z - to.z); }), goal = cost[0] < cost[1] ? ends[0] : ends[1];
    if (inside) return this.alongGully(c, here.along, goal, 0);
    // Outside it he keeps along the edge, on whichever side he is.
    return here && Math.abs(here.along - goal) > 9 ? this.alongGully(c, here.along, goal, here.side * (this.halfAt(c, here.along) + HALF + 2.6)) : this.on(c, goal, 0);
  }
  private alongGully(c: Cliff, from: number, to: number, aside: number): Spot { return this.on(c, from + clamp(to - from, -7, 7), aside); }
  private on(c: Cliff, along: number, aside: number): Spot {
    const i = clamp(Math.floor(along / STEP), 0, c.points.length - 2), p = c.points[i], q = c.points[i + 1], k = along / STEP - i;
    return { x: lerp(p.x, q.x, k) + ((q.z - p.z) / STEP) * aside, z: lerp(p.z, q.z, k) - ((q.x - p.x) / STEP) * aside };
  }

  /** Chains of great boulders whose cell touches this place. */
  private fieldsNear(x: number, z: number, reach: number): Field[] {
    const size = CONFIG.crags.fieldEvery, out: Field[] = [];
    if (!CONFIG.crags.enabled) return out;
    for (let j = Math.floor((z - reach) / size); j <= Math.floor((z + reach) / size); j++) for (let i = Math.floor((x - reach) / size); i <= Math.floor((x + reach) / size); i++) {
      const key = `${i},${j}`;
      let f = this.fields.get(key);
      if (f === undefined) this.fields.set(key, (f = this.field(i, j)));
      if (f) out.push(f);
    }
    return out;
  }
  /** Made only when somebody comes near, and always the same. */
  private field(i: number, j: number): Field | null {
    const { gen } = this, c = CONFIG.crags, size = c.fieldEvery, rng = createRng(cellSeed(gen.seed, i, j, 7));
    if (rng() > c.fieldOften) return null;
    // Kept inside its own square, so that only its own square need know of it.
    const inside = (p: Spot) => p.x > i * size + 4 && p.z > j * size + 4 && p.x < (i + 1) * size - 4 && p.z < (j + 1) * size - 4;
    const p = { x: (i + 0.2 + rng() * 0.6) * size, z: (j + 0.2 + rng() * 0.6) * size }, giants: Giant[] = [], runs: Field['runs'] = [];
    let turn = rng() * Math.PI * 2, line: Giant[] = [];
    const close = () => {
      if (line.length > 1) {
        const out = (a: Giant, b: Giant): Spot => { const d = Math.hypot(a.x - b.x, a.z - b.z) || 1, r = GIANT * a.scale + 0.9; return { x: a.x + ((a.x - b.x) / d) * r, z: a.z + ((a.z - b.z) / d) * r }; };
        runs.push({ line: [...line], ends: [out(line[0], line[1]), out(line[line.length - 1], line[line.length - 2])] });
      }
      line = [];
    };
    const count = Math.round(lerp(c.giants[0], c.giants[1], rng()));
    let last = 0;
    for (let k = 0; k < count; k++) {
      const scale = 0.6 + rng() ** 1.3 * 0.75, r = GIANT * scale, gap = rng() < c.gaps ? c.gapWide[0] + rng() * (c.gapWide[1] - c.gapWide[0]) : -0.25 * Math.min(r, last || r);
      if (k) { p.x += Math.sin(turn) * (last + r + gap); p.z += Math.cos(turn) * (last + r + gap); turn += (rng() - 0.5) * 1.1; }
      const g = { ...p, scale, variant: Math.floor(rng() * 5), rotation: rng() * Math.PI * 2 };
      last = r;
      if (gap > 0) close();
      if (!inside(p) || !this.stands(p, r)) { close(); continue; }
      giants.push(g); line.push(g);
    }
    close();
    return giants.length ? { giants, runs } : null;
  }
  /** Room for a great boulder: nothing of anyone's within reach of it, and ground that will hold it. */
  private stands(p: Spot, r: number): boolean {
    const { gen } = this, s = gen.sample(p.x, p.z);
    if (s.ice > 0 || s.iceBlend > 0 || s.waterDepth > 0 || s.north < 0.17 || this.near(p.x, p.z, r + 4)) return false;
    if (Math.hypot(p.x - gen.findSpawn().x, p.z - gen.findSpawn().z) < 14) return false;
    for (let a = 0; a < 6.2; a += 0.785) { const x = p.x + Math.sin(a) * (r + 0.8), z = p.z + Math.cos(a) * (r + 0.8); if (gen.isTaken(x, z, true) || Math.abs(gen.sample(x, z).height - s.height) > r * 0.8) return false; }
    return !gen.isTaken(p.x, p.z, true);
  }

  /** Whether nothing can grow here. */
  holds(x: number, z: number, tall: boolean): boolean {
    if (this.face(x, z, tall ? 0.8 : 0) || (tall && this.below(x, z) > 0)) return true;
    return this.fieldsNear(x, z, 0).some((f) => f.giants.some((g) => Math.hypot(g.x - x, g.z - z) < GIANT * g.scale + (tall ? 0.7 : 0.1)));
  }

  /** Great boulders, and the broken rock along the cliffs, on one square of land. */
  props(x0: number, z0: number, size: number, heightAt: (x: number, z: number) => number): PropInstance[] {
    const out: PropInstance[] = [], here = (p: Spot) => p.x >= x0 && p.z >= z0 && p.x < x0 + size && p.z < z0 + size;
    for (const f of this.fieldsNear(x0 + size / 2, z0 + size / 2, size / 2)) for (const g of f.giants) if (here(g)) {
      // Bedded in at the lowest side of it.
      let low = 1e9;
      for (let a = 0; a < 6.2; a += 1.05) low = Math.min(low, heightAt(clamp(g.x + Math.sin(a) * GIANT * g.scale * 0.8, x0, x0 + size), clamp(g.z + Math.cos(a) * GIANT * g.scale * 0.8, z0, z0 + size)));
      out.push(makeProp('giant', g.x, Math.min(low + 0.25, heightAt(g.x, g.z)) - 0.35 * g.scale, g.z, { rotation: g.rotation, scale: g.scale, variant: g.variant }));
    }
    const seen = new Set<Cliff>();
    for (let j = 0; j <= 1; j++) for (let i = 0; i <= 1; i++) for (const c of this.at(x0 + i * (size - 0.01), z0 + j * (size - 0.01))) seen.add(c);
    for (const c of seen) {
      const rng = createRng(cellSeed(this.gen.seed, Math.round(c.points[0].x), Math.round(c.points[0].z), 9));
      for (const side of c.wide ? [1, -1] : [1]) for (let a = 4; a < c.long - 4; a += 1.9 + rng() * 2.4) {
        const i = Math.floor(a / STEP), p = c.points[i], q = c.points[i + 1], k = a / STEP - i, ux = ((q.z - p.z) / STEP) * side, uz = (-(q.x - p.x) / STEP) * side, high = this.highAt(c, a), half = c.wide ? this.halfAt(c, a) : 0;
        const spot = (off: number): Spot => { const x = lerp(p.x, q.x, k), z = lerp(p.z, q.z, k), o = off + half - this.jag(c, x, z); return { x: x + ux * o, z: z + uz * o }; };
        // Every draw is taken whether it is used or not, so neighbouring squares agree.
        const [stand, big, turn, kind, tumbled, out1, small, lean] = Array.from({ length: 8 }, rng);
        if (high > 2.2 && stand < 0.8) {
          const scale = clamp((high / 3.6) * (0.62 + big * 0.5), 0.55, c.wide ? 1.7 : 2.3), set = -1.35 + big * 0.45;
          // Down in a gully there is always room to get by.
          const s = spot(c.wide ? Math.max(set, CRAG * scale + 1.75 - half) : set), at = spot(c.wide ? -1.8 : -2.8);
          if (here(s)) out.push(makeProp('crag', s.x, this.gen.sample(at.x, at.z).height - 0.4, s.z, { rotation: Math.atan2(ux, uz) + (turn - 0.5) * 0.7, scale, variant: Math.floor(kind * 4) }));
        }
        if (high > 1.2 && tumbled < (c.wide ? (half > 3 ? 0.16 : 0) : 0.5)) {
          const s = spot(c.wide ? -1.9 : -2.8 - out1 * 3.6), scale = c.wide ? 0.3 + small * 0.25 : 0.35 + small * small * 0.95;
          if (here(s) && !this.gen.isTaken(s.x, s.z, true)) out.push(makeProp('boulder', s.x, heightAt(s.x, s.z) - 0.35 * scale, s.z, { rotation: lean * 6.28, scale, variant: Math.floor(kind * 4) }));
        }
      }
    }
    return out;
  }
}
const NONE: readonly Cliff[] = [];
/** How far to either side of its line the ground has to suit it. */
const CLIFF_LOOKS = [-12, 0, 12, 28, 44], GULLY_LOOKS = [-10, 0, 10];

/** Metres along a line of points at which a straight walk crosses it, or null. */
function meets(line: readonly Spot[], a: Spot, b: Spot): number | null {
  const dx = b.x - a.x, dz = b.z - a.z;
  let first = 2, at: number | null = null, along = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const p = line[i], ex = line[i + 1].x - p.x, ez = line[i + 1].z - p.z, long = Math.hypot(ex, ez), cross = dx * ez - dz * ex;
    if (Math.abs(cross) > 1e-9) {
      const t = ((p.x - a.x) * ez - (p.z - a.z) * ex) / cross, u = ((p.x - a.x) * dz - (p.z - a.z) * dx) / cross;
      if (t > 0.001 && t <= 1 && u >= 0 && u <= 1 && t < first) { first = t; at = along + u * long; }
    }
    along += long;
  }
  return at;
}
