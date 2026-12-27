import { Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, lerp, smoothstep } from '../core/math';
import type { Bones } from '../people/skeleton';
import { planVault, type Vault } from '../player/vault';
import { PROPS } from '../world/props/catalog';
import { closestOn, type PropInstance } from '../world/scatter';
import type { World } from '../world/World';
import type { Spot } from './Walker';

/** Something in the way of one of the dead, and it getting past: chest first over a fence, clambering across a rock or a log, or under a rail if it can only crawl. */
export interface Haul {
  how: 'over' | 'across' | 'under';
  plan: Vault;
  /** What is being crossed, which it no longer bumps into. */
  things: Set<PropInstance>;
  /** Metres along the line, and for going over, how far through it is, 0 to 1. */
  along: number; t: number; seconds: number;
}

/** Is there something between it and where it is going that it could get past? */
export function planHaul(world: World, from: Vector3, goal: Spot, stuck: number, hurry: number, crawls: boolean): Haul | null {
  const plan = planVault(world, from, Math.atan2(goal.x - from.x, goal.z - from.z), 0);
  if (!plan || plan.near > 0.5) return null;
  // Not if what it wants is on this side.
  if (Math.hypot(goal.x - from.x, goal.z - from.z) < plan.near) return null;
  const sin = Math.sin(plan.way), cos = Math.cos(plan.way), things = new Set<PropInstance>();
  for (const p of world.propsNear(from.x + sin * plan.far, from.z + cos * plan.far, 8)) {
    if (p.radius <= 0 || PROPS[p.kind].vault === undefined) continue;
    for (let d = plan.near; d <= plan.far; d += 0.1) { const x = from.x + sin * d, z = from.z + cos * d, c = closestOn(p, x, z); if (Math.hypot(c.x - x, c.z - z) < p.radius + 0.4) { things.add(p); break; } }
  }
  const thin = plan.far - plan.near < 1.1 && plan.top > 0.6, how = crawls ? 'under' : thin ? 'over' : 'across';
  // A rail has room beneath it; nothing else does.
  if (crawls && ![...things].every((p) => p.kind === 'fence' || p.kind === 'guardrail')) return null;
  // Rocks and logs it may yet find its way round.
  if (how === 'across' && stuck < 0.45) return null;
  return { how, plan, things, along: 0, t: 0, seconds: CONFIG.zombies.haulsIn * lerp(1, 0.6, hurry) };
}

/** Move it on. True once it is past, or, going over, once there is more of it on the far side than on this one. */
export function haulOn(h: Haul, world: World, at: Vector3, pace: number, dt: number): boolean {
  const { plan: v } = h;
  if (h.how === 'over') {
    h.t = Math.min(1, h.t + dt / h.seconds);
    // Up against it, then dragged on to it and past the middle.
    h.along = lerp(0, Math.max(0, v.near - 0.02), smoothstep(0, 0.22, h.t)) + (lerp(v.near, v.far, 0.65) - Math.max(0, v.near - 0.02)) * smoothstep(0.35, 1, h.t);
  } else h.along += Math.max(0.5, pace * (h.how === 'across' ? 0.7 : 1)) * dt;
  at.x = v.from.x + Math.sin(v.way) * h.along; at.z = v.from.z + Math.cos(v.way) * h.along;
  at.y = world.heightAt(at.x, at.z);
  return h.how === 'over' ? h.t >= 1 : h.along >= v.end;
}

/** What its feet find: the thing itself, if it is walking across it. */
export function underfoot(h: Haul, world: World, x: number, z: number): number {
  let y = world.heightAt(x, z);
  if (h.how === 'across') for (const p of h.things) y = Math.max(y, world.topOf(p, x, z));
  return y;
}

/** What it falls on once it has tipped over: the rail holds it up from below, and does not stop it going on. */
export function beyond(world: World, h: Haul, held: boolean) {
  const { plan: v } = h, top = v.hold.y;
  return {
    heightAt: (x: number, z: number) => world.heightAt(x, z),
    resolveBody(p: Vector3, radius: number): void {
      world.resolveBody(p, radius, h.things);
      const d = (p.x - v.from.x) * Math.sin(v.way) + (p.z - v.from.z) * Math.cos(v.way);
      if (held && d > v.near - 0.05 && d < v.far + 0.05 && p.y < top + radius && p.y > top - 0.3) p.y = top + radius;
    },
  };
}

/** Chest down across it, arms hanging and clawing on the far side, legs dragged up after. `feet` are moved too. */
export function poseHaul(bones: Bones, feet: { x: number; y: number; z: number; pitch: number }[], h: Haul, time: number): void {
  const { t } = h, much = smoothstep(0, 0.2, t), fold = smoothstep(0.08, 0.42, t), up = smoothstep(0.3, 0.9, t), kick = Math.sin(time * 13) * smoothstep(0.3, 0.55, t);
  const hips = lerp(0.8, Math.max(0.8, h.plan.top + 0.2), up);
  bones.hips.position.y = lerp(bones.hips.position.y, hips, much);
  bones.hips.rotation.set(lerp(bones.hips.rotation.x, lerp(0.25, 1.95, up) + kick * 0.05, much), bones.hips.rotation.y * (1 - much), kick * 0.1);
  bones.spine.rotation.set(lerp(bones.spine.rotation.x, lerp(0.55, 0.25, up) * fold, much), 0, kick * 0.12);
  bones.chest.rotation.set(lerp(bones.chest.rotation.x, lerp(0.65, 0.2, up) * fold, much), kick * 0.14, 0);
  bones.head.rotation.x = lerp(bones.head.rotation.x, -0.75 * fold, much);
  feet.forEach((f, i) => {
    const leaves = smoothstep(0.3 + i * 0.14, 0.8 + i * 0.12, t);
    f.z = lerp(f.z, lerp(-0.12, -0.78, leaves) + bones.hips.position.z, much);
    f.y = lerp(f.y, lerp(0.09, hips + 0.12 + (i ? 1 : -1) * kick * 0.16, leaves), much);
    f.pitch = lerp(f.pitch, 0.9 + leaves, much);
  });
}
export function poseHaulArms(bones: Bones, h: Haul, time: number): void {
  const much = smoothstep(0.02, 0.25, h.t), up = smoothstep(0.3, 0.9, h.t);
  for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
    const claw = Math.sin(time * 9 + sign) * 0.35, arm = bones[`arm${side}`].rotation, fore = bones[`fore${side}`].rotation;
    // Thrown over the top, then reaching for the ground.
    arm.set(lerp(arm.x, lerp(-1.9, -2.5, up) + claw, much), lerp(arm.y, 0, much), lerp(arm.z, -sign * 0.75, much));
    fore.set(lerp(fore.x, -0.35 - clamp(claw), much), fore.y * (1 - much), fore.z * (1 - much));
  }
}
