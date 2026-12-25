import { createRng } from '../core/random';
import type { FindId } from '../items/Pickups';
import type { Fallen } from './Track';
import type { Roadside } from './wrecks';
import type { ShelterPlan } from './shelters/layout';
import type { WorldGen } from './WorldGen';

interface Spot { x: number; z: number }
/** A place worth the walk. Its props, finds and bodies are laid out once, from the seed. */
export interface Landmark extends Spot {
  id: 'plane' | 'village'; name: string; rotation: number;
  props: Roadside[];
  goods: (Spot & { what: FindId; count: number; turn: number })[];
  bodies: Fallen[];
  /** Kept clear of trees: the way it came in. */
  scar?: { from: Spot; to: Spot; wide: number };
  /** The light on its tail that still works, metres above the ground. */
  light?: Spot & { up: number };
  /** A bell that can be rung. */
  bell?: Spot & { rotation: number };
  /** Huts that belong to it. */
  huts?: ShelterPlan[];
}

/** Point (along, across) of something turned by `rotation`, in the world. */
const from = (at: Spot, rotation: number, a: number, b: number): Spot => ({ x: at.x + a * Math.cos(rotation) + b * Math.sin(rotation), z: at.z - a * Math.sin(rotation) + b * Math.cos(rotation) });

/** An airliner's small cousin that did not get over the hills. It came in along +X, lost its tail, and slid on. From a stream of its own. */
export function placePlane(gen: WorldGen): Landmark | null {
  const rng = createRng(gen.seed ^ 0xa1c4), start = gen.findSpawn(), edge = gen.half * 0.8;
  let best: (Spot & { rotation: number }) | null = null, least = 9;
  for (let i = 0; i < 500; i++) {
    const a = rng() * Math.PI * 2, d = 260 + rng() * 330, x = start.x + Math.cos(a) * d, z = start.z + Math.sin(a) * d, rotation = rng() * Math.PI * 2;
    if (Math.abs(x) > edge || Math.abs(z) > edge || gen.sample(x, z).north < 0.22) continue;
    if (gen.shelters.some((s) => Math.hypot(s.x - x, s.z - z) < 75) || gen.tents.some((t) => Math.hypot(t.x - x, t.z - z) < 45) || (gen.tower && Math.hypot(gen.tower.x - x, gen.tower.z - z) < 90)) continue;
    // Dry and fairly level all the way it slid.
    let rough = 0, last = NaN;
    for (let k = -34; k <= 16; k += 5) {
      const p = from({ x, z }, rotation, k, 0), s = gen.sample(p.x, p.z);
      if (s.ice > 0 || s.waterDepth > 0 || s.iceBlend > 0 || gen.road?.near(p.x, p.z, 30) || gen.track?.near(p.x, p.z, 25)) { rough = 9; break; }
      if (!Number.isNaN(last)) rough = Math.max(rough, Math.abs(s.height - last) / 5);
      last = s.height;
    }
    if (rough < least) { least = rough; best = { x, z, rotation }; }
    if (least < 0.1) break;
  }
  if (!best) return null;
  const { rotation: r } = best, at = (a: number, b: number) => from(best!, r, a, b);
  const put = (kind: Roadside['kind'], a: number, b: number, turn = 0, lift = -0.1, scale?: number): Roadside => ({ kind, ...at(a, b), rotation: r + turn, variant: kind === 'luggage' ? Math.floor(rng() * 4) : 0, lift, ...(scale ? { scale } : {}) });
  const props = [put('planeNose', 7.5, 0.6, 0.16, -0.35), put('planeTail', -7, -0.8, -0.34, -0.3), put('planeWing', 3.5, 7.8, 1.25, -0.05), put('planeWing', -19, -5.5, -0.7, -0.15), put('planeEngine', -13, 3.6, 0.8, -0.2)];
  // Everybody's luggage, all the way back along the scar.
  for (let i = 0; i < 9; i++) props.push(put('luggage', -30 + i * 3.7 + rng() * 2, (rng() - 0.5) * 9, rng() * 6.28, -0.03));
  const goods = ([['kit', 1, -1.6, 0.2], ['kit', 1, 2.4, -2.1], ['bandage', 3, -1.1, -1.3], ['flare', 4, 1, 0.9], ['tin', 2, -15.5, 1.4], ['bottle', 2, -24, -1.2], ['fuel', 1, 4.4, -2.6]] as const).map(([what, count, a, b], i) => ({ what: what as FindId, count, turn: i * 1.7, ...at(a, b) }));
  // Some were thrown clear. Two of them only look dead.
  const bodies: Fallen[] = [[-26, 2.8, 0], [-17.5, -2.2, 1], [-3.2, 3.2, 0], [1.6, 2.7, 1], [11.5, 3.1, 0]].map(([a, b, stirs], i) => ({ key: `plane:${i}`, ...at(a, b), heading: rng() * 6.28, look: Math.floor(rng() * 100), lying: rng() < 0.5 ? 1 : -1, stirs: stirs === 1 }));
  return { id: 'plane', name: 'A crashed plane', ...best, props, goods, bodies, scar: { from: at(-38, 0), to: at(13, 0), wide: 6 }, light: { ...at(-12.7, -2.8), up: 5.3 } };
}
/** Whether something growing here would be standing where it went through. */
export function scarred(l: Landmark, x: number, z: number, tall: boolean): boolean {
  if (!l.scar) return tall && Math.hypot(l.x - x, (l.z - z) * 1.3) < 44;
  const { from: a, to: b, wide } = l.scar, dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < (tall ? wide + 1.5 : wide * 0.75);
}

/** Six huts on the southern shore, a jetty and a trawler the ice closed round. Whoever lived here is still here, standing where the cold caught them. */
export function placeVillage(gen: WorldGen): Landmark | null {
  const rng = createRng(gen.seed ^ 0x5ea5), start = gen.findSpawn(), kinds = ['fishingHutRed', 'fishingHutOchre', 'fishingHutBlue'] as const;
  const plots: [x: number, z: number, faces: number][] = [[-29, -15, 0.15], [-10, -13, -0.1], [10, -14, 0.1], [29, -16, -0.2], [-19, -35, 0.1], [4, -36, -0.12]];
  let best: (Spot & { cost: number }) | null = null;
  for (let i = 0; i < 160; i++) {
    const x = start.x + (rng() * 2 - 1) * 520;
    if (Math.abs(x) > gen.half * 0.72) continue;
    // Down to where the land gives out.
    let z = gen.half * 0.45;
    while (z < gen.half * 0.95 && gen.sample(x, z).height > 0.35) z += 4;
    if (z >= gen.half * 0.95 || gen.sample(x, z + 26).ice < 1 || gen.riverX(z).some((r) => Math.abs(r - x) < 95) || gen.shelters.some((s) => Math.hypot(s.x - x, s.z - z) < 90)) continue;
    let cost = Math.hypot(x - start.x, z - start.z) * 0.004, dry = true;
    for (const [a, b] of plots) {
      const hs = [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].map(([u, v]) => gen.sample(x + a + u, z + b + v));
      if (hs.some((s) => s.ice > 0 || s.waterDepth > 0)) { dry = false; break; }
      cost += Math.max(...hs.map((s) => s.height)) - Math.min(...hs.map((s) => s.height));
    }
    if (dry && (!best || cost < best.cost)) best = { x, z, cost };
  }
  if (!best) return null;
  const at = (a: number, b: number): Spot => ({ x: best!.x + a, z: best!.z + b });
  const put = (kind: Roadside['kind'], a: number, b: number, rotation = 0, lift = -0.05, variant = 0): Roadside => ({ kind, ...at(a, b), rotation, variant, lift });
  const huts = plots.map(([a, b, faces], i): ShelterPlan => { const p = at(a, b); return { kind: kinds[i % 3], ...p, rotation: faces + (i > 3 ? 0 : i % 2 ? Math.PI : 0), level: gen.sample(p.x, p.z).height, village: true }; });
  const props = [put('jetty', 0, 7, -Math.PI / 2), put('trawler', 8.5, 14, -Math.PI / 2 + 0.22, -0.35), put('bell', -1, -24, 0.3),
    put('dinghy', -17, 1, 0.7), put('dinghy', 19, -3, 2.3), put('fishRack', -20, -22, 0.15), put('fishRack', 16, -26, -0.2), put('fishRack', 12, -29.5, -0.2), put('creels', -4.5, -3, 0.5), put('creels', 22.5, -11, 1.9), put('creels', -14, -29, 3), put('icehole', -13, 27, 0.4), put('icehole', 21, 31, 2)];
  // Outside, some on their feet and some down; and one behind the door in four of the huts.
  const out: [a: number, b: number, lying: number][] = [[-13, 25.4, 0], [3.6, 12, 1], [-6, -8, 0], [-22, -24, 0], [15, -23.5, 0], [17, -8, -1], [-2.5, -26, 0], [24, -24, 0], [-24, -7, 1], [6, -22, 0], [20.4, 29.6, 0], [-9, -30, -1]];
  const bodies: Fallen[] = out.map(([a, b, lying], i) => ({ key: `village:${i}`, ...at(a + rng() - 0.5, b + rng() - 0.5), heading: rng() * 6.28, look: Math.floor(rng() * 100), lying, stirs: true, waits: true }));
  huts.forEach((h, i) => { if (i % 3 !== 1) bodies.push({ key: `hut:${i}`, x: h.x + 0.5 * Math.cos(h.rotation), z: h.z - 0.5 * Math.sin(h.rotation), heading: rng() * 6.28, look: Math.floor(rng() * 100), lying: 0, stirs: true, waits: true }); });
  const goods = ([['belt', 80, 5.4, 13.5], ['bottle', 2, -4, -1.6], ['tin', 3, -12.2, 26], ['kindling', 4, 22, -9.4]] as const).map(([what, count, a, b], i) => ({ what: what as FindId, count, turn: i * 2.1, ...at(a, b) }));
  return { id: 'village', name: 'A fishing village', ...at(0, -14), rotation: 0, props, goods, bodies, huts, bell: { ...at(-1, -24), rotation: 0.3 } };
}
