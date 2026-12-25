import { CONFIG } from '../config';
import { clamp, lerp, smoothstep } from '../core/math';
import type { Sample } from './WorldGen';

/** Metres between points of the finished line. */
const STEP = 4;
/** And between the columns and rows it is first looked for on. */
const COLUMN = 12, ROW = 4, MOST = 2;

interface Land {
  sample(x: number, z: number): Sample;
  readonly half: number;
  readonly shelters: { x: number; z: number }[];
  readonly tower?: { x: number; z: number };
  /** Where each river is at some place north or south. */
  riverX(z: number): number[];
}
export interface OnRoad { /** Metres from the middle, plus to the south. */ across: number; along: number; level: number; /** 0 where it has gone, to 1. */ there: number }

/**
 * One two-lane highway, east to west through the forest south of the cabin. A river has taken the bridge at one end, and a slide has
 * come down across the other. Like the rivers it is a line worked out once from the seed, and then only asked about.
 */
export class Road {
  /** One point every few metres, from west to east. */
  private z: number[] = [];
  private level: number[] = [];
  private length: number[] = [];
  private x0 = 0;
  /** Where the bridge is down, and where the slide lies. */
  readonly bridge: { x: number; z: number };
  readonly slide: { x: number; z: number };
  /** Which way along the road the slide is from the bridge: 1 east, -1 west. */
  readonly way: number;
  /** Half the gap the bridge left. */
  private gap = 0;
  private x1: number;

  constructor(land: Land, spawn: { x: number; z: number }) {
    const c = CONFIG.road;
    // As far south as it can go and still be in the trees.
    let south = c.nearest;
    for (let d = c.nearest; d <= c.furthest; d += 10) if (land.sample(spawn.x, spawn.z + d).north > 0.218) south = d;
    const middle = spawn.z + south, rivers = land.riverX(middle).sort((a, b) => Math.abs(a - spawn.x) - Math.abs(b - spawn.x)), river = rivers[0];
    this.way = river < spawn.x ? 1 : -1;
    const beyond = rivers.slice(1).filter((x) => (x - spawn.x) * this.way > 0).map((x) => Math.abs(x - spawn.x) - 130);
    const end = spawn.x + this.way * Math.min(c.toSlide, ...beyond, land.half * 0.83 - spawn.x * this.way), far = river - this.way * c.past, near = end + this.way * c.past;
    this.x0 = Math.min(far, near);
    this.x1 = Math.max(far, near);
    this.trace(land, middle, river);
    this.bridge = { x: river, z: this.zAt(river) };
    this.slide = { x: end, z: this.zAt(end) };
    this.grade(land, river);
  }

  /** The cheapest line from one side to the other: level, dry, and never turning sharply. */
  private trace(land: Land, middle: number, river: number): void {
    const cols = Math.ceil((this.x1 - this.x0) / COLUMN) + 1, rows = Math.round((CONFIG.road.wanders * 2) / ROW) + 1, dirs = MOST * 2 + 1;
    const height = new Float32Array(cols * rows), toll = new Float32Array(cols * rows);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = this.x0 + i * COLUMN, z = middle + j * ROW - CONFIG.road.wanders, s = land.sample(x, z), k = i * rows + j, crossing = Math.abs(x - river) < 45;
      height[k] = s.height;
      let cost = ((z - middle) / CONFIG.road.wanders) ** 2 * 3 + (s.north < 0.17 ? 60 : 0);
      if (!crossing) cost += s.ice > 0 || s.waterDepth > 0 ? 5000 : s.iceBlend > 0 ? 400 : s.shore * 6;
      for (const p of land.shelters) { const d = Math.hypot(p.x - x, p.z - z); if (d < 60) cost += d < 42 ? 5000 : 40; }
      if (land.tower && Math.hypot(land.tower.x - x, land.tower.z - z) < 60) cost += 5000;
      toll[k] = cost;
    }
    const best = new Float32Array(cols * rows * dirs).fill(Infinity), from = new Int8Array(cols * rows * dirs), at = (i: number, j: number, d: number) => (i * rows + j) * dirs + d;
    for (let j = 0; j < rows; j++) best[at(0, j, MOST)] = toll[j];
    for (let i = 1; i < cols; i++) for (let j = 0; j < rows; j++) for (let d = 0; d < dirs; d++) {
      const p = j - (d - MOST);
      if (p < 0 || p >= rows) continue;
      const climb = Math.abs(height[i * rows + j] - height[(i - 1) * rows + p]) / COLUMN, here = toll[i * rows + j] + climb * climb * 260 + Math.abs(d - MOST) * 0.12;
      for (let e = Math.max(0, d - 1); e <= Math.min(dirs - 1, d + 1); e++) {
        const cost = best[at(i - 1, p, e)] + here + (e === d ? 0 : 0.7);
        if (cost < best[at(i, j, d)]) { best[at(i, j, d)] = cost; from[at(i, j, d)] = e; }
      }
    }
    let j = 0, d = MOST, least = Infinity;
    for (let r = 0; r < rows; r++) for (let e = 0; e < dirs; e++) if (best[at(cols - 1, r, e)] < least) { least = best[at(cols - 1, r, e)]; j = r; d = e; }
    const line = new Array<number>(cols);
    for (let i = cols - 1; i >= 0; i--) { line[i] = middle + j * ROW - CONFIG.road.wanders; if (!i) break; const e = from[at(i, j, d)]; j -= d - MOST; d = e; }
    const n = Math.floor((this.x1 - this.x0) / STEP) + 1;
    for (let i = 0; i < n; i++) { const f = Math.min(cols - 1.001, (i * STEP) / COLUMN), k = Math.floor(f); this.z.push(lerp(line[k], line[k + 1], f - k)); }
    this.z = smooth(this.z, 5, 3);
    let s = 0;
    this.length = this.z.map((z, i) => (s += i ? Math.hypot(STEP, z - this.z[i - 1]) : 0));
  }

  /** An even bed: it cuts through humps, fills hollows, and stands above the river where the bridge was. */
  private grade(land: Land, river: number): void {
    const wet: boolean[] = [], raw = this.z.map((z, i) => { const s = land.sample(this.x0 + i * STEP, z); wet.push(s.ice > 0 || s.waterDepth > 0); return s.height + 0.25; });
    for (let i = 0; i < raw.length; i++) {
      if (!wet[i]) continue;
      if (Math.abs(this.x0 + i * STEP - river) < 60) this.gap = Math.max(this.gap, Math.abs(this.x0 + i * STEP - river) + STEP / 2);
      let a = i, b = i;
      while (a > 0 && wet[a]) a--;
      while (b < raw.length - 1 && wet[b]) b++;
      raw[i] = Math.max(raw[a], raw[b]);
    }
    for (let i = 0; i < raw.length; i++) raw[i] += 1.5 * (1 - smoothstep(this.gap, this.gap + 45, Math.abs(this.x0 + i * STEP - river)));
    this.level = smooth(raw, 6, 3);
  }

  private zAt(x: number): number { return mid(this.z, (x - this.x0) / STEP); }
  /** How much of it is left at some place along: none where the bridge was, and it is lost under the snow at both far ends. */
  private left(x: number): number {
    return smoothstep(0, 40, Math.min(x - this.x0, this.x1 - x)) * (Math.abs(x - this.bridge.x) < this.gap ? 0 : 1);
  }

  /** Where a place is against the road, or null if that is nowhere near. */
  near(x: number, z: number, reach = 30): OnRoad | null {
    if (!this.level.length || x < this.x0 || x > this.x1) return null;
    const f = (x - this.x0) / STEP, off = z - mid(this.z, f);
    if (Math.abs(off) > reach * 1.4) return null;
    const bend = (mid(this.z, f + 1) - mid(this.z, f - 1)) / (2 * STEP), k = 1 + bend * bend, beside = clamp(x + (off * bend) / k, this.x0, this.x1), g = (beside - this.x0) / STEP;
    const across = off / Math.sqrt(k);
    return Math.abs(across) > reach ? null : { across, along: mid(this.length, g), level: mid(this.level, g), there: this.left(beside) };
  }

  /** A place on it: `x` along the map, and metres from the middle. `heading` looks east along it. */
  place(x: number, across: number): { x: number; z: number; heading: number } {
    const f = (x - this.x0) / STEP, bend = (mid(this.z, f + 1) - mid(this.z, f - 1)) / (2 * STEP), k = Math.sqrt(1 + bend * bend);
    return { x: x - (bend / k) * across, z: mid(this.z, f) + across / k, heading: Math.atan2(1, bend) };
  }
  /** Metres from the middle of the river to where the road breaks off. */
  get brink(): number { return this.gap; }
  get ends(): [number, number] { return [this.x0, this.x1]; }

  /** Cut it into the land. */
  shape(s: Sample, x: number, z: number): void {
    const r = this.near(x, z);
    if (!r) return;
    const { half, bank } = CONFIG.road, a = Math.abs(r.across), wander = half + 0.5;
    const heap = this.heap(x, r.across);
    if (s.ice === 0 && r.there > 0) {
      const ditch = 0.5 * smoothstep(wander, wander + 1.6, a) * (1 - smoothstep(wander + 2.4, wander + 5, a)), bed = r.level - 0.018 * Math.min(a, wander) ** 1.4 - ditch;
      s.height = lerp(s.height, bed, (1 - smoothstep(wander + 2.5, bank, a)) * r.there);
      s.iceBlend *= smoothstep(wander, wander + 4, a);
    }
    s.height += heap;
    s.across = r.across;
    s.along = r.along;
    s.road = s.ice > 0 ? 0 : r.there * (1 - smoothstep(0.3, 1.1, heap));
  }
  /** Snow, earth and trees come down from the high side. */
  private heap(x: number, across: number): number {
    const d = Math.abs(x - this.slide.x);
    if (d > 34) return 0;
    const lump = 0.5 + 0.5 * Math.sin(x * 0.47) * Math.sin(across * 0.38 + x * 0.21);
    return CONFIG.road.slideHigh * (1 - smoothstep(4, 32, d + 5 * lump)) * (0.72 + 0.5 * lump) * (1 - smoothstep(9, 27, Math.abs(across + 5)));
  }
}

/** A list read between its points, and past its ends. */
function mid(list: number[], f: number): number { const g = clamp(f, 0, list.length - 1.001), i = Math.floor(g); return lerp(list[i], list[i + 1], g - i); }
function smooth(list: number[], reach: number, times: number): number[] {
  for (let t = 0; t < times; t++) list = list.map((_, i) => { let sum = 0, n = 0; for (let k = -reach; k <= reach; k++) { const v = list[i + k]; if (v !== undefined) { sum += v; n++; } } return sum / n; });
  return list;
}
