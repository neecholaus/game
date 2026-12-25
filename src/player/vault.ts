import { Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, lerp, smoothstep } from '../core/math';
import { closestOn, type PropInstance } from '../world/scatter';
import { PROPS } from '../world/props/catalog';
import type { World } from '../world/World';

/** Low things are strided over, middling ones taken on one hand with the legs swung past, tall ones on both. Wide ones he runs up and across. */
export type VaultStyle = 'stride' | 'hand' | 'both' | 'across';

/** One crossing, worked out in full before he leaves the ground. */
export interface Vault {
  style: VaultStyle; way: number; from: Vector3; to: Vector3;
  /** Metres along the line: where he takes off, the near and far side of the thing, and where he lands. */
  off: number; near: number; far: number; end: number;
  /** Speed going in and coming out, and seconds for the run-up and for the crossing itself. */
  fast: number; after: number; runUp: number; flight: number;
  /** Height of the thing above where he took off, how high he is carried, and the place his hand goes. */
  top: number; lift: number; hold: Vector3;
  /** For running across: the height of his feet's way every tenth of a metre from the start, and what they stand on. */
  path: number[]; ground: ((x: number, z: number) => number) | null;
}

/** Look along a line for something he can get over. `clear` says whether he could stand somewhere. */
export function planVault(world: World, from: Vector3, way: number, speed: number): Vault | null {
  // Not quite lined up is near enough: he shifts his line a little rather than hopping into it.
  for (const turn of [0, 0.16, -0.16, 0.34, -0.34]) { const v = along(world, from, way + turn, speed); if (v) return v; }
  return null;
}

function along(world: World, from: Vector3, way: number, speed: number): Vault | null {
  const { vaultReach, vaultAhead, vaultHeight, vaultSpan, radius } = CONFIG.player;
  const { x, z } = from, sin = Math.sin(way), cos = Math.cos(way), reach = vaultReach + speed * vaultAhead;
  const solids: PropInstance[] = world.propsNear(x + sin * 2.5, z + cos * 2.5, 8).filter((p) => p.radius > 0);
  const hits = (d: number, gap: number) => solids.filter((p) => { const c = closestOn(p, x + sin * d, z + cos * d); return Math.hypot(c.x - x - sin * d, c.z - z - cos * d) < p.radius + gap; });
  const gap = 0.12;
  let near = 0;
  while (near <= reach && !hits(near, gap).length) near += 0.05;
  if (near > reach) return null;
  let far = near, high = -Infinity;
  const wide = new Set<PropInstance>();
  for (let found = hits(near, gap); found.length; found = hits((far += 0.05), gap)) {
    for (const p of found) {
      const height = PROPS[p.kind].vault;
      if (height === undefined || far - near > vaultSpan) return null;
      if (p.half === 0 && p.radius > 0.45) wide.add(p); else high = Math.max(high, world.heightAt(p.x, p.z) + height * p.scale * (p.stretch?.[1] ?? 1));
    }
  }
  // Rocks come in all shapes, so go by the rock itself.
  const surface = (px: number, pz: number) => { let y = world.heightAt(px, pz); for (const p of wide) y = Math.max(y, world.topOf(p, px, pz)); return y; };
  if (wide.size) {
    for (let d = near; d <= far; d += 0.1) high = Math.max(high, surface(x + sin * d, z + cos * d));
    const stands = (d: number) => surface(x + sin * d, z + cos * d) - world.heightAt(x + sin * d, z + cos * d) > 0.1;
    while (near < far - 0.3 && !stands(near)) near += 0.05;
    while (near > 0.3 && stands(near - 0.05)) near -= 0.05;
  }
  const off = Math.max(0, near - 0.4 - speed * 0.09), start = world.heightAt(x + sin * off, z + cos * off), top = high - start;
  if (top > vaultHeight) return null;
  // At a run he comes down further out. If there is no room there, closer in will do.
  const least = far + radius + 0.12, to = new Vector3();
  let end = 0;
  for (const more of [speed * 0.13, speed * 0.06, 0, 0.35, 0.7]) {
    const d = least + more;
    to.set(x + sin * d, 0, z + cos * d);
    to.y = world.heightAt(to.x, to.z);
    const land = world.gen.sample(to.x, to.z);
    if (Math.abs(to.y - start) > 1.3 || (land.waterDepth > 0 && land.ice === 0) || hits(d, radius).length) continue;
    end = d;
    break;
  }
  if (!end) return null;
  // Never through a wall.
  for (let d = 0; d <= end; d += 0.2) if (world.shelters.near(x + sin * d, z + cos * d)?.blocks(x + sin * d, z + cos * d, 0.1)) return null;

  const style: VaultStyle = wide.size && far - near > 0.9 ? 'across' : top < 0.5 ? 'stride' : top < 0.98 ? 'hand' : 'both';
  const fast = Math.max(speed, 1.3), after = Math.max(speed * 0.94, 1.9), far2 = end - off;
  // Speed carries him, height costs him.
  const flight = clamp(far2 / (((fast + after) / 2) * (0.98 - Math.max(0, top) * (style === 'across' ? 0.2 : 0.34))), 0.4 + Math.max(0, top) * 0.3, style === 'across' ? 2.6 : 1.3);
  const mid = style === 'across' ? near + 0.3 : lerp(near, far, style === 'hand' ? 0.42 : 0.35);
  const hold = new Vector3(x + sin * mid, high, z + cos * mid);
  const path: number[] = [];
  if (wide.size) hold.y = surface(hold.x, hold.z);
  if (style === 'across') {
    // His body takes a rounder way than his feet: rising early, and never far off the rock.
    const real: number[] = [], n = Math.ceil(end * 10) + 1;
    for (let i = 0; i <= n; i++) real.push(surface(x + sin * i * 0.1, z + cos * i * 0.1));
    let line = real;
    for (let pass = 0; pass < 3; pass++) line = line.map((_, i) => { let sum = 0, w = 0; for (let k = -3; k <= 3; k++) { const j = clamp(i + k, 0, n); sum += line[j]; w++; } return sum / w; });
    path.push(...line);
  }
  return {
    style, way, from: from.clone(), to, off, near, far, end, fast, after, runUp: off / fast, flight, top,
    // With his weight on his hands he only has to raise his hips past it, not all of him.
    lift: style === 'stride' ? Math.max(0.24, top - 0.14) : Math.max(0.16, top - 0.44),
    hold, path, ground: style === 'across' ? surface : null,
  };
}

export const vaultSeconds = (v: Vault): number => v.runUp + v.flight;

/** Where he is so many seconds in: how far along, how fast, how high off the ground beneath, and how far through the air, 0 to 1. */
export function vaultAt(v: Vault, seconds: number): { along: number; speed: number; lift: number; t: number } {
  if (seconds < v.runUp) return { along: v.fast * seconds, speed: v.fast, lift: 0, t: 0 };
  // A curve that sets off at his own speed, slows on top and lands at the speed he goes on with.
  const t = clamp((seconds - v.runUp) / v.flight), D = v.end - v.off, a = Math.min(2.4, (v.fast * v.flight) / D), b = Math.min(2.4, (v.after * v.flight) / D);
  const t2 = t * t, t3 = t2 * t;
  const share = (t3 - 2 * t2 + t) * a + (3 * t2 - 2 * t3) + (t3 - t2) * b;
  const pace = (3 * t2 - 4 * t + 1) * a + (6 * t - 6 * t2) + (3 * t2 - 2 * t) * b;
  const along = v.off + D * share;
  // Up quickly and easing over the near edge, then falling away past the far one.
  if (v.style === 'across') return { along, speed: (pace * D) / v.flight, lift: 0, t };
  const up = clamp((along - v.off) / Math.max(0.25, lerp(v.near, v.far, 0.3) - v.off)), from = lerp(v.near, v.far, 0.65), down = clamp((along - from) / Math.max(0.25, v.end - from));
  return { along, speed: (pace * D) / v.flight, lift: v.lift * (1 - (1 - up) ** 2) * (1 - down * down), t };
}

/** How much of his weight is on his hands. */
export function vaultGrip(v: Vault, along: number): number {
  // Only a steep first step wants a hand.
  if (v.style === 'across') return v.top < 0.45 ? 0 : smoothstep(v.off, v.near, along) * (1 - smoothstep(v.near + 0.25, v.near + 0.7, along));
  return v.style === 'stride' ? 0 : smoothstep(v.off - 0.05, lerp(v.off, v.near, 0.75) + 0.08, along) * (1 - smoothstep(v.far - 0.02, v.far + 0.3, along));
}

/** The height his body rides at while running across something. */
export function vaultRide(v: Vault, along: number): number {
  const i = clamp(along * 10, 0, v.path.length - 1), i0 = Math.min(v.path.length - 2, Math.floor(i));
  return lerp(v.path[i0], v.path[i0 + 1], i - i0);
}
