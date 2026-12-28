import { CONFIG } from '../config';
import { createRng, type Rng } from '../core/random';
import type { FindId } from '../items/Pickups';
import { describeGround } from './biomes';
import { makeProp, type PropInstance } from './scatter';
import type { WorldGen } from './WorldGen';

interface Spot { x: number; z: number }
/** A camp somebody did not walk away from, or did in a hurry. */
export interface Tent extends Spot {
  /** The way its mouth looks, downhill, and how steeply the ground falls that way. */
  rotation: number; pitch: number;
  /** Fallen in under the snow. */
  down: boolean; variant: number;
  /** Where the last fire was. */
  ashes: Spot;
  goods: (Spot & { what: FindId; count: number })[];
  /** `stirs` if it is one of the dead lying frozen, and not only a body. */
  body: (Spot & { heading: number; look: number; lying: number; stirs: boolean }) | null;
}

/** What may lie about a camp: how likely, and how many. Add a line to add a find. */
const LEFT: [what: FindId, weight: number, least: number, most: number][] = [
  ['tin', 5, 1, 2], ['kindling', 4, 1, 3], ['bandage', 4, 1, 2], ['bottle', 3, 1, 2], ['bullets', 3, 3, 8], ['shells', 3, 2, 4], ['flare', 3, 1, 3],
  ['cartridges', 1.2, 6, 12], ['molotov', 1, 1, 1], ['kit', 1, 1, 1], ['fuel', 1, 1, 1],
];

/** Point (along, across) of a tent, in the world. The mouth is at the far end of `along`. */
const from = (t: Spot & { rotation: number }, along: number, across: number): Spot => {
  const sin = Math.sin(t.rotation), cos = Math.cos(t.rotation);
  return { x: t.x + along * cos + across * sin, z: t.z - along * sin + across * cos };
};

/** Little tents among the trees. They have a stream of their own, so nothing else in a world moves when these change. */
export function placeTents(gen: WorldGen): Tent[] {
  const rng = createRng(gen.seed ^ 0x7e27), c = CONFIG.tents, out: Tent[] = [], start = gen.findSpawn(), edge = gen.half * 0.9;
  for (let tries = 0; tries < c.count * 90 && out.length < c.count; tries++) {
    // The first is near enough to come upon early on.
    const reach = out.length ? c.furthest : c.firstWithin, a = rng() * Math.PI * 2, d = c.nearest + Math.sqrt(rng()) * (reach - c.nearest), x = start.x + Math.cos(a) * d, z = start.z + Math.sin(a) * d;
    if (Math.abs(x) > edge || Math.abs(z) > edge) continue;
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < c.apart) || gen.shelters.some((s) => Math.hypot(s.x - x, s.z - z) < c.fromShelters)) continue;
    if (gen.tower && Math.hypot(gen.tower.x - x, gen.tower.z - z) < c.fromShelters) continue;
    if (gen.clump(x, z) < 0.42 || gen.road?.near(x, z, 28) || gen.track?.near(x, z, 12) || gen.crags?.near(x, z, 9)) continue;
    const here = gen.sample(x, z);
    if (here.ice > 0 || here.iceBlend > 0 || here.waterDepth > 0) continue;
    const h = (dx: number, dz: number) => gen.sample(x + dx, z + dz).height, gx = (h(1.2, 0) - h(-1.2, 0)) / 2.4, gz = (h(0, 1.2) - h(0, -1.2)) / 2.4, slope = Math.hypot(gx, gz);
    if (slope > 0.3) continue;
    const { props } = describeGround({ ...here, slope });
    if ((props.spruce ?? 0) + (props.spruceTall ?? 0) < 0.35) continue;
    out.push(camp(rng, { x, z, rotation: slope > 0.04 ? Math.atan2(gz, -gx) : rng() * Math.PI * 2, pitch: -Math.atan(slope) }));
  }
  return out;
}

function camp(rng: Rng, at: Spot & { rotation: number; pitch: number }): Tent {
  const c = CONFIG.tents, side = rng() < 0.5 ? 1 : -1, pool = [...LEFT], goods: Tent['goods'] = [];
  const spots = [[1.12, 0.12], [1.9, side * 0.75], [0.5, side * 1.25], [2.6, side * 1.7], [1.3, side * -1.5]].map(([along, across]) => from(at, along + (rng() - 0.5) * 0.3, across + (rng() - 0.5) * 0.3));
  const down = rng() < c.fallen;
  // Nothing can be got at inside one that has come down.
  if (down) spots.shift();
  const wanted = c.finds[0] + Math.floor(rng() * (c.finds[1] - c.finds[0] + 1));
  for (let i = 0; i < wanted && i < spots.length; i++) {
    let roll = rng() * pool.reduce((n, p) => n + p[1], 0);
    const k = Math.max(0, pool.findIndex((p) => (roll -= p[1]) <= 0)), [[what, , least, most]] = pool.splice(k, 1);
    goods.push({ ...spots[i], what, count: least + Math.floor(rng() * (most - least + 1)) });
  }
  const has = rng() < c.body, body = has ? { ...from(at, 2.3 + rng() * 1.2, side * -(1.1 + rng() * 0.8)), heading: rng() * Math.PI * 2, look: Math.floor(rng() * 100), lying: rng() < 0.6 ? 1 : -1, stirs: rng() < c.stirs } : null;
  return { ...at, down, variant: Math.floor(rng() * 4), ashes: from(at, 2.5, side * 0.35), goods, body };
}

/** What of a camp stands on one square of land. */
export function tentProps(gen: WorldGen, x0: number, z0: number, size: number, heightAt: (x: number, z: number) => number): PropInstance[] {
  const out: PropInstance[] = [], put = (p: Spot, make: (y: number) => PropInstance) => { if (p.x >= x0 && p.z >= z0 && p.x < x0 + size && p.z < z0 + size) out.push(make(heightAt(p.x, p.z))); };
  for (const t of gen.tents) {
    put(t, (y) => makeProp(t.down ? 'tentDown' : 'tent', t.x, y, t.z, { rotation: t.rotation, pitch: t.pitch, variant: t.variant }));
    put(t.ashes, (y) => makeProp('ashes', t.ashes.x, y, t.ashes.z, { rotation: t.rotation }));
  }
  return out;
}
