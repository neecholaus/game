import type { Vector3 } from 'three';
import { PROPS } from '../world/props/catalog';
import type { PropInstance } from '../world/scatter';
import type { World } from '../world/World';

/** The speed that carries something from one place down onto another. Lobbed, and flatter when it is not going far. */
export function lob(from: { x: number; y: number; z: number }, to: Vector3, v: Vector3): Vector3 {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.max(0.6, Math.hypot(dx, dz)), g = 9.8;
  // The angle has to clear whatever rise there is.
  const slope = Math.max(0.62, (to.y - from.y) / d + 0.35), across = Math.min(17, Math.sqrt((g * d) / (2 * (slope - (to.y - from.y) / d))));
  return v.set((dx / d) * across, across * slope, (dz / d) * across);
}

/** What something thrown meets on its way from `p` to `next`: a wall, a trunk or rock, or nothing. */
export function meets(world: World, p: Vector3, next: Vector3): 'wall' | PropInstance | null {
  if (world.shelters.list.some((s) => Math.hypot(s.plan.x - next.x, s.plan.z - next.z) < 12 && s.stops(next))) return 'wall';
  return world.propsNear(next.x, next.z, 1.2).find((o) => {
    const def = PROPS[o.kind];
    return def.layer === 'large' && def.half === undefined && next.y < world.heightAt(o.x, o.z) + (def.vault ?? 6) * o.scale && Math.hypot(o.x - next.x, o.z - next.z) < o.radius && Math.hypot(o.x - p.x, o.z - p.z) >= o.radius;
  }) ?? null;
}
