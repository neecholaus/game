import { CONFIG } from '../config';
import { createRng } from '../core/random';
import type { Road } from './Road';
import type { Fallen } from './Track';
import { makeProp, type PropInstance } from './scatter';
import type { PropKind } from './props/catalog';

/** One thing standing or lying by the road. Its height waits until the ground is there. */
export interface Roadside { kind: PropKind; x: number; z: number; rotation: number; variant: number; pitch?: number; scale?: number; /** Sunk or lifted, metres. */ lift?: number }

const CARS: [kind: PropKind, variants: number, share: number, half: number][] = [['sedan', 4, 5, 2.4], ['pickup', 3, 3, 2.7], ['van', 3, 2, 2.6], ['burnt', 2, 2, 2.4]];

/** Off the lane on the side the trees are, short of the jam. He was driving east, so his own door is that side too. */
export function strand(road: Road, spawn: { x: number }): { x: number; z: number; heading: number } {
  const p = road.place(spawn.x + 11, -CONFIG.car.aside);
  return { ...p, heading: p.heading + CONFIG.car.askew };
}

/** Everything along the highway: wrecks in small groups, rails, poles, signs, and what the slide brought down. From a stream of its own. */
export function lineRoad(seed: number, road: Road, spawn: { x: number }, car: { x: number; z: number; heading: number }): Roadside[] {
  const rng = createRng(seed ^ 0x40ad), c = CONFIG.road, out: Roadside[] = [], { bridge, slide, way } = road, cars: { x: number; z: number; r: number }[] = [{ x: car.x, z: car.z, r: 4.5 }];
  out.push({ kind: 'ownCar', x: car.x, z: car.z, rotation: car.heading - Math.PI / 2, variant: 0 });
  /** Turns a heading along the road into the turn of a model whose length is its X axis. */
  const lengthways = (heading: number) => heading - Math.PI / 2;
  const park = (x: number, across: number, turn: number, pick?: PropKind): boolean => {
    let roll = rng() * CARS.reduce((n, k) => n + k[2], 0);
    const [kind, variants, , half] = pick ? ([pick, 1, 0, 6] as const) : CARS.find((k) => (roll -= k[2]) <= 0) ?? CARS[0], p = road.place(x, across), variant = Math.floor(rng() * variants);
    if (cars.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + half - 0.2)) return false;
    cars.push({ x: p.x, z: p.z, r: half });
    out.push({ kind, x: p.x, z: p.z, rotation: lengthways(p.heading) + turn, variant, lift: -0.06 - rng() * 0.2 });
    return true;
  };
  const from = bridge.x + way * 45, to = slide.x - way * 40, span = to - from, groups = c.groups[0] + Math.floor(rng() * (c.groups[1] - c.groups[0] + 1));
  // The one in his way is close to where he stops, and has the bus in it.
  const knots = [spawn.x + 36, ...Array.from({ length: groups }, (_, i) => from + span * ((i + 0.25 + rng() * 0.5) / groups))].filter((x) => (x - from) * way > 0 && (to - x) * way > 0);
  knots.forEach((x, g) => {
    if (g && Math.abs(x - knots[0]) < 55) return;
    const n = g ? 2 + Math.floor(rng() * 3) : 6;
    if (!g) park(x, 0.4, 0.95, 'bus');
    for (let i = 0; i < n; i++) for (let t = 0; t < 6; t++) {
      const lane = rng() < 0.5 ? 1 : -1, off = rng() < 0.3, across = lane * (off ? 5.2 + rng() * 2.4 : 1.5 + rng() * 0.8);
      if (park(x + (rng() - 0.5) * (g ? 26 : 34) + (g ? 0 : 7), across, (rng() < 0.5 ? Math.PI : 0) + (rng() - 0.5) * (off ? 1.3 : 0.7))) break;
    }
  });
  // Rails where the road stands over the river, and here and there on a bend.
  const rail = (x: number, side: number) => { const p = road.place(x, side * (c.half + 0.9)); if (Math.hypot(p.x - car.x, p.z - car.z) < 9) return; out.push({ kind: 'guardrail', x: p.x, z: p.z, rotation: lengthways(p.heading), variant: Math.floor(rng() * 2) }); };
  for (const side of [1, -1]) for (const s of [1, -1]) for (let i = 0; i < 9; i++) if (rng() > 0.12) rail(bridge.x + s * (road.brink + 2.5 + i * 4), side);
  for (let k = 0; k < 4; k++) { const x = from + span * (0.12 + 0.2 * k + rng() * 0.12), side = rng() < 0.5 ? 1 : -1; for (let i = 0; i < 6; i++) if (rng() > 0.15) rail(x + i * 4, side); }
  // The wire has long since come down. Some of the poles are going the same way.
  const [x0, x1] = road.ends;
  for (let x = x0 + 30; x < x1 - 20; x += 36 + rng() * 6) {
    if (Math.abs(x - bridge.x) < road.brink + 6 || Math.abs(x - slide.x) < 30 || rng() < 0.1) continue;
    const p = road.place(x, -(c.half + 7.5));
    out.push({ kind: rng() < 0.14 ? 'poleDown' : 'powerPole', x: p.x, z: p.z, rotation: lengthways(p.heading) + (rng() - 0.5) * 0.5, variant: Math.floor(rng() * 3) });
  }
  const sign = (kind: PropKind, x: number, side: number, facing: number) => { const p = road.place(x, side * (c.half + 2.2)); out.push({ kind, x: p.x, z: p.z, rotation: lengthways(p.heading) + (facing > 0 ? Math.PI : 0) + (rng() - 0.5) * 0.3, variant: 0 }); };
  sign('signDiamond', bridge.x + way * (road.brink + 70), way, way);
  sign('signGreen', spawn.x - way * 95, way, -way);
  sign('signDiamond', slide.x - way * 85, -way, -way);
  // What was left of the bridge, on both banks.
  for (const s of [1, -1]) { const p = road.place(bridge.x + s * (road.brink + 0.5), 0); out.push({ kind: 'brokenSpan', x: p.x, z: p.z, rotation: lengthways(p.heading) + (s > 0 ? Math.PI : 0), variant: 0, lift: 0.02 }); }
  // Whole trees came down with it, and lie or lean every way in the heap.
  for (let i = 0; i < 16; i++) {
    const p = road.place(slide.x + (rng() - 0.5) * 30, (i / 15 - 0.62) * 30), lies = rng() < 0.6;
    out.push({ kind: 'spruce', x: p.x, z: p.z, rotation: rng() * 6.28, variant: Math.floor(rng() * 3), scale: 0.6 + rng() * 0.5, pitch: (lies ? 1.05 + rng() * 0.35 : 0.3 + rng() * 0.5) * (rng() < 0.5 ? 1 : -1), lift: lies ? 0.4 : -0.5 });
  }
  for (let i = 0; i < 18; i++) {
    const p = road.place(slide.x + (rng() - 0.5) * 42, (rng() - 0.6) * 30), kind = (['log', 'boulder', 'boulder', 'snag', 'log'] as const)[i % 5];
    out.push({ kind, x: p.x, z: p.z, rotation: rng() * 6.28, variant: 0, scale: kind === 'boulder' ? 0.7 + rng() * 0.8 : 1 + rng() * 0.4, pitch: kind === 'log' ? (rng() - 0.5) * 0.7 : undefined, lift: kind === 'boulder' ? -0.3 : 0.1 });
  }
  return out;
}

/** The long trailer, folded against its tractor and half across the road, a little way back from where he stops. Whatever was parked there is not. */
export function jackknife(seed: number, road: Road, list: Roadside[], spawn: { x: number }): { x: number; z: number; rotation: number } {
  const rng = createRng(seed ^ 0x18e1), { bridge, slide } = road, clear = (x: number) => Math.min(Math.abs(x - bridge.x) - road.brink, Math.abs(x - slide.x)) > 34 && (x - bridge.x) * (x - slide.x) < 0;
  const x = [-62, 104, -90, 130].map((d) => spawn.x + d).find(clear) ?? spawn.x - 48, p = road.place(x, -1.2), rotation = p.heading - Math.PI / 2 + 0.24 + rng() * 0.16, cos = Math.cos(rotation), sin = Math.sin(rotation);
  const at = (a: number, b: number) => ({ x: p.x + a * cos + b * sin, z: p.z - a * sin + b * cos });
  for (let i = list.length - 1; i >= 0; i--) if (Math.hypot(list[i].x - p.x, list[i].z - p.z) < 11.5 && list[i].kind !== 'powerPole') list.splice(i, 1);
  const cab = at(7.3, 3.1);
  list.push({ kind: 'trailer', x: p.x, z: p.z, rotation, variant: 0 }, { kind: 'trailerInside', x: p.x, z: p.z, rotation, variant: 0 }, { kind: 'trailerSide', ...at(0, 1.3), rotation, variant: 0 }, { kind: 'trailerSide', ...at(0, -1.3), rotation, variant: 0 },
    { kind: 'trailerEnd', ...at(5, 0), rotation: rotation + Math.PI / 2, variant: 0 }, { kind: 'trailerDoor', ...at(-5, 0.68), rotation: rotation + Math.PI / 2, variant: 0 }, { kind: 'tractor', ...cab, rotation: rotation - 1.05, variant: 0 });
  return { x: p.x, z: p.z, rotation };
}

/** Small scenes among the wrecks. Nobody is there, and nothing explains them. */
export function scenes(seed: number, road: Road, list: Roadside[], car: { x: number; z: number }, wiredUp: Roadside | null): void {
  const rng = createRng(seed ^ 0x5ce9), far = (p: Roadside) => Math.hypot(p.x - car.x, p.z - car.z), free = (x: number, z: number, r: number) => !list.some((o) => Math.hypot(o.x - x, o.z - z) < r) && Math.hypot(car.x - x, car.z - z) > 9;
  const bride = list.filter((p) => p.kind === 'sedan' && p !== wiredUp).sort((a, b) => far(a) - far(b))[1 + Math.floor(rng() * 3)];
  if (bride) list.push({ ...bride, kind: 'wedding', variant: 0 });
  const beside = (kind: PropKind, from: number, across: number, room: number) => {
    for (let t = 0; t < 30; t++) { const p = road.place(car.x + (rng() < 0.5 ? -1 : 1) * (from + rng() * 40), (rng() < 0.5 ? -1 : 1) * across); if (!free(p.x, p.z, room)) continue; list.push({ kind, x: p.x, z: p.z, rotation: rng() * 6.28, variant: 0 }); return p; }
    return null;
  };
  const ring = beside('cases', 26, 7.4, 4.6);
  if (ring) list.push({ kind: 'ashes', x: ring.x, z: ring.z, rotation: 0, variant: 0 });
  beside('leash', 18, 5.2, 3);
}

/** The wreck with some charge left in it: a sedan close to where he stops, though not at his bumper. */
export function wired(list: Roadside[], car: { x: number; z: number }): Roadside | null {
  const far = (p: Roadside) => Math.hypot(p.x - car.x, p.z - car.z);
  return list.filter((p) => p.kind === 'sedan' && far(p) > 11).sort((a, b) => far(a) - far(b))[0] ?? null;
}

/** Those who lie on the road between the cars, out of sight to either side of his, but near enough to be there when he looks. They get up when their time comes. */
export function strewn(seed: number, road: Road, list: Roadside[], car: { x: number; z: number }): Fallen[] {
  const rng = createRng(seed ^ 0x3bd7), out: Fallen[] = [], { clearFor } = CONFIG.road, { bridge, slide } = road;
  for (let tries = 0; tries < 600 && out.length < CONFIG.road.lying; tries++) {
    // The nearest is up first. Any further off than `appear` would not be there to get up.
    const x = car.x + (rng() < 0.5 ? -1 : 1) * (clearFor * 0.8 + rng() * 32), p = road.place(x, (rng() - 0.5) * 7), far = Math.hypot(p.x - car.x, p.z - car.z), least = clearFor + 1 + out.length * 2.2;
    if ((x - bridge.x) * (x - slide.x) > 0 || Math.abs(x - bridge.x) < road.brink + 6 || Math.abs(x - slide.x) < 26 || far < least || far > Math.min(clearFor + 15, least + 9) || list.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 3.4) || out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 4)) continue;
    out.push({ key: `road${out.length}`, x: p.x, z: p.z, heading: rng() * 6.28, look: Math.floor(rng() * 8), lying: rng() < 0.6 ? 1 : -1, stirs: true, waits: true });
  }
  return out;
}

/** Those standing on one square of land. */
export function roadProps(list: Roadside[], x0: number, z0: number, size: number, heightAt: (x: number, z: number) => number): PropInstance[] {
  return list.filter((p) => p.x >= x0 && p.z >= z0 && p.x < x0 + size && p.z < z0 + size)
    .map((p) => makeProp(p.kind, p.x, heightAt(p.x, p.z) + (p.lift ?? 0), p.z, { rotation: p.rotation, variant: p.variant, ...(p.pitch === undefined ? {} : { pitch: p.pitch }), ...(p.scale ? { scale: p.scale } : {}) }));
}
