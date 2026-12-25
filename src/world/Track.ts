import { CONFIG } from '../config';
import { clamp, lerp, smoothstep } from '../core/math';
import { createRng } from '../core/random';
import type { Roadside } from './wrecks';
import type { WorldGen } from './WorldGen';

interface Spot { x: number; z: number }
/** Somebody lying where they fell. `stirs` if they may get up, and `waits` if only a noise or their cue will do it. */
export interface Fallen extends Spot { key: string; heading: number; look: number; lying: number; stirs: boolean; waits?: boolean; /** Held fast where it stands. */ stuck?: boolean }
const CELL = 6, STEP = 2;

/** The old track from the road to the cabin: where it runs, and what is left along it. It comes and goes under the snow. */
export class Track {
  readonly points: Spot[] = [];
  /** Things standing beside it, who lies there, and what they had on them. */
  readonly props: Roadside[] = [];
  readonly fallen: Fallen[] = [];
  readonly goods: { key: string; x: number; z: number; what: 'cartridges' | 'bullets' | 'shells' | 'tin' | 'bandage' | 'flare' | 'fuel' | 'kit' | 'belt'; count: number; turn: number }[] = [];
  /** The snowmobile somebody left, and the way its rider walked off. */
  readonly machine: Spot & { heading: number; along: number };
  readonly rider: Spot & { bearing: number; far: number };
  /** A bank to jump. */
  private bank: Spot & { heading: number };
  /** Metres along at which wolves are heard, or null if they are not. */
  readonly wolves: number | null;

  constructor(private gen: WorldGen, from: Spot, to: Spot) {
    this.trace(from, to);
    const rng = createRng(gen.seed ^ 0x7ac4), c = CONFIG.track, far = this.length, sides = () => (rng() < 0.5 ? -1 : 1);
    const beside = (d: number, off: number) => { const p = this.at(d); return { x: p.x + Math.cos(p.heading) * off, z: p.z - Math.sin(p.heading) * off, heading: p.heading }; };
    const put = (kind: Roadside['kind'], p: Spot, rotation: number, more: Partial<Roadside> = {}) => this.props.push({ kind, x: p.x, z: p.z, rotation, variant: 0, ...more });

    // Where it leaves the road.
    const gate = beside(1.5, 2.1); put('mailbox', gate, gate.heading + 0.5, { pitch: 0.16 });
    // Marks, close enough together to follow by, if he looks for them.
    let side = sides(), n = 0, mitten = false;
    for (let d = 15; d < far - 16; d += c.marks[0] + rng() * (c.marks[1] - c.marks[0]), n++, side = -side) {
      const p = beside(d, side * (1.9 + rng() * 0.5)), late: boolean = !mitten && d > far * 0.32;
      put(late ? 'postMitten' : n % 3 === 1 ? 'blaze' : 'trailPost', p, p.heading + (rng() - 0.5) * 0.8, { variant: Math.floor(rng() * 2), pitch: (rng() - 0.5) * 0.3 });
      mitten ||= late;
    }
    // The machine, nose out of a drift.
    const along = clamp(far * c.machineAt, Math.min(150, far * 0.7), 230), s = sides(), m = beside(along, s * 3.4);
    this.machine = { x: m.x, z: m.z, heading: m.heading - s * 0.45, along };
    const away = m.heading + s * (1.25 + rng() * 0.5), gone = 20 + rng() * 8;
    this.rider = { x: m.x, z: m.z, bearing: away, far: gone };
    const lie = { x: m.x + Math.sin(away) * gone, z: m.z + Math.cos(away) * gone };
    this.fallen.push({ key: 'rider', ...lie, heading: away, look: Math.floor(rng() * 8), lying: 1, stirs: false });
    this.goods.push({ key: 'rider:0', x: lie.x + 0.6, z: lie.z + 0.3, what: (['cartridges', 'bullets', 'shells'] as const)[Math.floor(rng() * 3)], count: 4 + Math.floor(rng() * 3), turn: 1 });
    this.bank = { ...this.at(Math.min(far - 30, along + c.jumpAfter)) };

    // Two of these three on any one walk.
    const skip = Math.floor(rng() * 3);
    this.wolves = skip === 0 ? null : far * (0.2 + rng() * 0.15);
    if (skip !== 1) {
      const o = sides(), b = beside(far * 0.36, o * 8.5), turn = b.heading + (o > 0 ? -Math.PI / 2 : Math.PI / 2);
      put('blind', b, turn);
      const inside = (what: (typeof this.goods)[number]['what'], count: number, k: number) => this.goods.push({ key: `blind:${k}`, x: b.x + Math.cos(turn) * (k - 0.5) * 0.7, z: b.z - Math.sin(turn) * (k - 0.5) * 0.7, what, count, turn: k });
      inside('cartridges', 3 + Math.floor(rng() * 3), 0); inside(rng() < 0.5 ? 'tin' : 'bandage', 1, 1);
    }
    if (skip !== 2) {
      const o = -s, d = Math.min(far - 34, along + 24), f = beside(d, o * 4.2);
      for (let i = -2; i <= 2; i++) { const p = beside(d + i * 2.4, o * 4.2); put('fence', p, p.heading - Math.PI / 2, { variant: i === 0 ? 1 : 0 }); }
      this.fallen.push({ key: 'stuck', x: f.x + Math.cos(f.heading) * o * 0.45, z: f.z - Math.sin(f.heading) * o * 0.45, heading: f.heading - o * Math.PI / 2, look: Math.floor(rng() * 8), lying: 0, stirs: true, stuck: true });
    }
  }

  get length(): number { return (this.points.length - 1) * STEP; }
  /** A place so many metres from the road, and the way on from there. */
  at(d: number): Spot & { heading: number } {
    const f = clamp(d / STEP, 0, this.points.length - 1.001), i = Math.floor(f), a = this.points[i], b = this.points[i + 1], t = f - i, p = this.points[Math.max(0, i - 2)], q = this.points[Math.min(this.points.length - 1, i + 3)];
    return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), heading: Math.atan2(q.x - p.x, q.z - p.z) };
  }
  private box = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
  /** How far off it a place is, and how far along that is, if it is within `reach`. */
  near(x: number, z: number, reach: number): { off: number; along: number } | null {
    const { box } = this;
    if (x < box.x0 - reach || x > box.x1 + reach || z < box.z0 - reach || z > box.z1 + reach) return null;
    let best = reach * reach, at = -1;
    for (let i = 0; i < this.points.length; i++) { const p = this.points[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; at = i; } }
    return at < 0 ? null : { off: Math.sqrt(best), along: at * STEP };
  }
  /** Too close to it, or to something beside it, for anything to grow. */
  clears(x: number, z: number, tall: boolean): boolean {
    const t = this.near(x, z, 9);
    if (!t) return false;
    if (t.off < (tall ? (t.along < 14 ? 5 : CONFIG.track.half + 0.9) : 0.9)) return true;
    return Math.hypot(x - this.machine.x, z - this.machine.z) < (tall ? 4.2 : 2) || this.props.some((p) => (p.kind === 'blind' || p.kind === 'fence') && Math.hypot(p.x - x, p.z - z) < (tall ? 3 : 1.4));
  }
  /** Snow heaped across it: a long way up, and a short way down. */
  raise(x: number, z: number): number {
    const { bank: b } = this, dx = x - b.x, dz = z - b.z;
    if (Math.abs(dx) > 11 || Math.abs(dz) > 11) return 0;
    const sin = Math.sin(b.heading), cos = Math.cos(b.heading), u = dx * sin + dz * cos, v = Math.abs(dx * cos - dz * sin);
    return CONFIG.track.jumpHigh * smoothstep(-8, -0.3, u) * (1 - smoothstep(0, 2, u)) * (1 - smoothstep(2, 4.2, v));
  }

  /** The easiest way there on foot: round water and steep places, with a wander to it. */
  private trace(from: Spot, to: Spot): void {
    const { gen } = this, pad = 60, x0 = Math.min(from.x, to.x) - pad, z0 = Math.min(from.z, to.z) - pad, w = Math.ceil((Math.max(from.x, to.x) + pad - x0) / CELL) + 1, h = Math.ceil((Math.max(from.z, to.z) + pad - z0) / CELL) + 1;
    const height = new Float32Array(w * h).fill(NaN), toll = new Float32Array(w * h), cost = new Float32Array(w * h).fill(Infinity), back = new Int32Array(w * h).fill(-1), id = (p: Spot) => Math.round((p.z - z0) / CELL) * w + Math.round((p.x - x0) / CELL);
    const look = (k: number) => {
      if (!Number.isNaN(height[k])) return;
      const x = x0 + (k % w) * CELL, z = z0 + Math.floor(k / w) * CELL, s = gen.sample(x, z);
      height[k] = s.height;
      toll[k] = 1 + (gen.crags?.near(x, z, 5) ? 40 : 0) + (s.ice > 0 || s.waterDepth > 0 ? 9 : s.iceBlend > 0 ? 4 : 0) + 1.1 * gen.clump(x * 0.6, z * 0.6) + (gen.shelters.some((o, i) => Math.hypot(o.x - x, o.z - z) < (i || CONFIG.shelters.nearSpawn < 1 ? 24 : 7.5) && Math.hypot(to.x - x, to.z - z) > 4) ? 30 : 0);
    };
    const start = id(from), goal = id(to), heap: [number, number][] = [[0, start]];
    cost[start] = 0;
    while (heap.length) {
      let least = 0;
      for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[least][0]) least = i;
      const [, k] = heap[least];
      heap[least] = heap[heap.length - 1]; heap.pop();
      if (k === goal) break;
      look(k);
      const kx = k % w, kz = Math.floor(k / w);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = kx + dx, nz = kz + dz, q = nz * w + nx, l = Math.hypot(dx, dz) * CELL;
        if (!l || nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
        look(q);
        const climb = (height[q] - height[k]) / l, c = cost[k] + l * (toll[q] + 26 * climb * climb);
        if (c >= cost[q] - 1e-4) continue;
        cost[q] = c; back[q] = k;
        heap.push([c + Math.hypot(nx * CELL + x0 - to.x, nz * CELL + z0 - to.z), q]);
      }
    }
    let line: Spot[] = [];
    for (let k = goal; k >= 0; k = back[k]) line.push({ x: x0 + (k % w) * CELL, z: z0 + Math.floor(k / w) * CELL });
    line.reverse();
    line[0] = { ...from }; line[line.length - 1] = { ...to };
    if (line.length < 2) line = [{ ...from }, { ...to }];
    for (let t = 0; t < 4; t++) line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : { x: (line[i - 1].x + 2 * p.x + line[i + 1].x) / 4, z: (line[i - 1].z + 2 * p.z + line[i + 1].z) / 4 }));
    // Then evenly spaced.
    let left = 0;
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      for (; left < l; left += STEP) this.points.push({ x: lerp(a.x, b.x, left / l), z: lerp(a.z, b.z, left / l) });
      left -= l;
    }
    this.points.push({ ...to });
    for (const p of this.points) { const b = this.box; b.x0 = Math.min(b.x0, p.x); b.x1 = Math.max(b.x1, p.x); b.z0 = Math.min(b.z0, p.z); b.z1 = Math.max(b.z1, p.z); }
  }
}
