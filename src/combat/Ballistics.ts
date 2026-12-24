import { Vector3 } from 'three';
import type { Wolves } from '../creatures/Wolves';
import { PROPS } from '../world/props/catalog';
import { closestOn, type PropInstance } from '../world/scatter';
import type { World } from '../world/World';

type Wolf = Wolves['list'][number];
export type Struck = { at: Vector3; distance: number } & (
  | { what: 'animal'; wolf: Wolf } | { what: 'prop'; prop: PropInstance } | { what: 'ground' | 'building' });

const STEP = 0.11;

/** Follow a straight line until it meets something. Costs nothing between shots. */
export function trace(world: World, wolves: Wolves, from: Vector3, dir: Vector3, range: number): Struck | null {
  // Only what stands near the line is worth testing at each step.
  const near = (x: number, z: number, room: number) => {
    const dx = x - from.x, dz = z - from.z, flat = Math.hypot(dir.x, dir.z) || 1e-6, along = Math.max(0, Math.min(range, (dx * dir.x + dz * dir.z) / flat));
    return Math.hypot(dx - (dir.x / flat) * along, dz - (dir.z / flat) * along) < room;
  };
  const props = world.propsNear(from.x + dir.x * range * 0.5, from.z + dir.z * range * 0.5, range * 0.5 + 3).filter((p) => p.radius > 0 && near(p.x, p.z, p.radius + p.half + 0.1));
  const animals = wolves.list.filter((w) => w.mood !== 'dead' && near(w.position.x, w.position.z, 1.3));
  const at = new Vector3();
  for (let distance = 0; distance < range; distance += STEP) {
    at.copy(from).addScaledVector(dir, distance);
    const wolf = wolves.bodyAt(at, animals);
    if (wolf) return { what: 'animal', wolf, at, distance };
    if (at.y < world.heightAt(at.x, at.z)) return { what: 'ground', at, distance };
    if (world.shelters.near(at.x, at.z)?.stops(at)) return { what: 'building', at, distance };
    for (const prop of props) {
      const c = closestOn(prop, at.x, at.z), low = PROPS[prop.kind].vault;
      const top = low === undefined ? 14 : low * prop.scale * (prop.stretch?.[1] ?? 1);
      if (Math.hypot(at.x - c.x, at.z - c.z) < prop.radius && at.y < world.heightAt(prop.x, prop.z) + top) return { what: 'prop', prop, at, distance };
    }
  }
  return null;
}
