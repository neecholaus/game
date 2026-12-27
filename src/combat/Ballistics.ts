import { Vector3 } from 'three';
import { PROPS } from '../world/props/catalog';
import { closestOn, type PropInstance } from '../world/scatter';
import type { World } from '../world/World';
import type { Foe, Foes } from './Foes';

export type Struck = { at: Vector3; distance: number } & (
  | { what: 'body'; foe: Foe } | { what: 'prop'; prop: PropInstance } | { what: 'ground' | 'building' });

const STEP = 0.11;

/** Follow a straight line until it meets something. Costs nothing between shots. */
export function trace(world: World, foes: Pick<Foes, 'near'>, from: Vector3, dir: Vector3, range: number): Struck | null {
  // Only what stands near the line is worth testing at each step.
  const near = (x: number, z: number, room: number) => {
    const dx = x - from.x, dz = z - from.z, flat = Math.hypot(dir.x, dir.z) || 1e-6, along = Math.max(0, Math.min(range, (dx * dir.x + dz * dir.z) / flat));
    return Math.hypot(dx - (dir.x / flat) * along, dz - (dir.z / flat) * along) < room;
  };
  const props = world.propsNear(from.x + dir.x * range * 0.5, from.z + dir.z * range * 0.5, range * 0.5 + 3).filter((p) => p.radius > 0 && near(p.x, p.z, p.radius + p.half + 0.1));
  const bodies = foes.near(near);
  const at = new Vector3();
  for (let distance = 0; distance < range; distance += STEP) {
    at.copy(from).addScaledVector(dir, distance);
    const foe = bodies.find((f) => f.holds(at));
    if (foe) return { what: 'body', foe, at, distance };
    if (at.y < world.heightAt(at.x, at.z)) return { what: 'ground', at, distance };
    if (world.shelters.near(at.x, at.z)?.stops(at)) return { what: 'building', at, distance };
    for (const prop of props) {
      // Rock stops only what goes into the rock itself, however it stands against a slope.
      if (PROPS[prop.kind].surface === 'rock') { if (at.y > prop.y - 0.5 && at.y < world.topOf(prop, at.x, at.z)) return { what: 'prop', prop, at, distance }; continue; }
      const c = closestOn(prop, at.x, at.z), low = PROPS[prop.kind].vault ?? PROPS[prop.kind].height;
      const top = low === undefined ? 14 : low * prop.scale * (prop.stretch?.[1] ?? 1);
      if (Math.hypot(at.x - c.x, at.z - c.z) < prop.radius && at.y < world.heightAt(prop.x, prop.z) + top) return { what: 'prop', prop, at, distance };
    }
  }
  return null;
}

const NOBODY = { near: () => [] };
/**
 * Where a shot sets out from. Usually his shoulder; but when that is behind the edge of a cliff or the top of a rock that his
 * eye can see over, it goes from beside his eye instead, along the very line he is looking down.
 */
export function startOf(world: World, by: { shoulderPoint(out: Vector3): Vector3; readonly mark3: Vector3; readonly eyeline?: Vector3 | null }): Vector3 {
  const from = by.shoulderPoint(new Vector3());
  if (!by.eyeline) return from;
  const way = by.mark3.clone().sub(from), far = way.length(), hit = trace(world, NOBODY, from, way.divideScalar(far || 1), Math.min(6, far - 0.4));
  return hit && hit.what !== 'building' ? from.copy(by.eyeline) : from;
}
