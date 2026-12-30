import { CONFIG } from '../config';
import { clamp, lerp } from '../core/math';
import type { ShelterPlan } from './shelters/layout';
import type { WorldGen } from './WorldGen';

/**
 * Looks for somewhere to put the lab, once it is known where he came down: a long way off, level, dry, and clear of
 * everything else. Hands back control after each place it tries, so the search can be spread over many frames.
 */
export function* findLabSite(gen: WorldGen, from: { x: number; z: number }): Generator<void, ShelterPlan> {
  const { away: [least, most], nearest, flat, clear } = CONFIG.lab, edge = gen.half * 0.86;
  // A different sort of walk each time: this far, more or less.
  const wanted = lerp(least, most, Math.random()), luck = (d: number) => Math.max(0, Math.abs(d - wanted) - 90) * 0.012;
  let best: ShelterPlan | null = null, bestScore = -Infinity;
  for (let i = 0; i < 2400; i++) {
    if (bestScore === 0 && i >= 60 || i >= 700 && bestScore > -4) break;
    const a = Math.random() * Math.PI * 2, d = lerp(nearest, most, Math.sqrt(Math.random())), x = from.x + Math.sin(a) * d, z = from.z + Math.cos(a) * d, near = (s: { x: number; z: number }, r: number) => Math.hypot(s.x - x, s.z - z) < r;
    if (Math.abs(x) > edge || Math.abs(z) > edge || gen.shelters.some((s) => near(s, 65)) || gen.tents.some((t) => near(t, 45)) || gen.landmarks.some((l) => near(l, 110)) || (gen.tower && near(gen.tower, 75)) || near(gen.car, 70)) continue;
    if (gen.road?.near(x, z, 55) || gen.track.near(x, z, 45) || gen.crags?.near(x, z, 40)) continue;
    const rotation = Math.random() * Math.PI * 2;
    let low = Infinity, high = -Infinity, bad = false;
    for (let k = 0; k < 17 && !bad; k++) {
      const r = k === 0 ? 0 : k % 2 ? 12 : 27, b = k * 0.785, s = gen.sample(x + Math.sin(b) * r, z + Math.cos(b) * r);
      bad = s.ice > 0 || s.iceBlend > 0 || s.waterDepth > 0 || s.north > 0.74 || s.north < 0.17;
      low = Math.min(low, s.height); high = Math.max(high, s.height);
    }
    yield;
    if (bad) continue;
    const score = -Math.max(0, high - low - 5) - Math.max(0, least - d) * 0.05 - luck(d);
    if (score > bestScore) { bestScore = score; best = { kind: 'lab', x, z, rotation, level: clamp(gen.sample(x, z).height, low, high), flat, clear }; }
  }
  // There has always been somewhere; if not, wherever is furthest and dry.
  return best ?? { kind: 'lab', x: -Math.sign(from.x || 1) * gen.half * 0.4, z: -gen.half * 0.1, rotation: 0, level: gen.sample(-Math.sign(from.x || 1) * gen.half * 0.4, -gen.half * 0.1).height, flat, clear };
}
