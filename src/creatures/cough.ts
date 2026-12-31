import { clamp, smoothstep } from '../core/math';
import type { Bones } from '../people/skeleton';

/** A coughing fit: it stops, doubles over, heaves up blood a few times, hangs there, and straightens. Seconds into it, and how hard each heave is. The last is the worst. */
export const HEAVES = [[0.75, 0.55], [1.25, 0.7], [1.65, 0.5], [2.45, 1]] as const;
export const FIT = 4.1;

/** How far doubled over, 0 to 1. */
export const doubled = (t: number): number => smoothstep(0, 0.7, t) * (1 - smoothstep(FIT - 0.95, FIT, t));
/** The jerk of a heave: a short breath in first (under 0), then thrown forward. */
function jerk(t: number): number {
  let sum = 0;
  for (const [at, hard] of HEAVES) { const d = t - at; sum += hard * (d < 0 ? -0.45 * smoothstep(-0.28, -0.08, d) * (1 - smoothstep(-0.08, 0, d)) : smoothstep(0, 0.07, d) * Math.exp(-d * 5.5)); }
  return sum;
}

/** Over whatever the rest of the body was doing. */
export function poseCough(b: Bones, t: number): void {
  const k = doubled(t), j = jerk(t);
  b.hips.position.y -= k * 0.05 + j * 0.03; b.hips.position.z -= k * 0.13;
  b.hips.rotation.x += k * 0.42 + j * 0.05;
  b.spine.rotation.x += (0.62 - b.spine.rotation.x) * k + j * 0.16;
  b.chest.rotation.x += (0.38 - b.chest.rotation.x) * k + j * 0.2;
  b.head.rotation.x += (-0.12 - b.head.rotation.x) * k + j * 0.22;
  b.head.rotation.z *= 1 - k * 0.6;
  b.jaw.rotation.x = Math.max(b.jaw.rotation.x, clamp(k * 0.2 + j * 0.6, 0, 0.62));
}
/** One arm across its belly, the other hanging, thrown about by each heave. `side` is the one it holds itself with: 1 left, -1 right. */
export function poseCoughArms(b: Bones, t: number, side: number): void {
  const k = doubled(t), j = jerk(t);
  for (const [s, sign] of [['L', 1], ['R', -1]] as const) {
    const arm = b[`arm${s}`].rotation, fore = b[`fore${s}`].rotation, held = sign === side;
    const to = held ? [-0.35 - j * 0.15, -sign * 0.55, -sign * 1.12, -1.15, -sign * 0.9] : [-1.15 - j * 0.5, 0, -sign * 1.15, -0.25 - j * 0.3, 0];
    arm.set(arm.x + (to[0] - arm.x) * k, arm.y + (to[1] - arm.y) * k, arm.z + (to[2] - arm.z) * k);
    fore.x += (to[3] - fore.x) * k; fore.y += (to[4] - fore.y) * k;
  }
}
