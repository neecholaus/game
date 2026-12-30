import { CONFIG } from '../config';
import { smoothstep } from '../core/math';
import { createRng } from '../core/random';
import type { WorldGen } from './WorldGen';

/**
 * Somewhere to stand at the start: a place in thick woods, level, dry and out of sight of anything built, anywhere in the country.
 * `way` is the way to look from it. `luck`, 0 to 1, chooses another in the same world.
 */
export function findGlade(gen: WorldGen, luck: number): { x: number; z: number; way: number } {
  const { glade } = CONFIG.drop, rng = createRng((gen.seed ^ 0x61ade) + Math.floor(luck * 1e6)), reach = gen.half * glade.within;
  let best = { x: gen.findSpawn().x, z: gen.findSpawn().z, way: 0 }, most = -Infinity, seen = 0;
  // The first two dozen places that will do at all, wherever they fall, and the best of those.
  for (let i = 0; i < 900 && seen < 24; i++) {
    const x = (rng() * 2 - 1) * reach, z = (rng() * 2 - 1) * reach, here = gen.sample(x, z);
    if (here.north < 0.23 || here.north > 0.62 || here.height > 70 || here.ice > 0 || here.waterDepth > 0 || here.road > 0.05 || gen.clump(x, z) < 0.35) continue;
    if (gen.isTaken(x, z, true) || gen.crags?.near(x, z, 16)) continue;
    // Turned so that high country stands up behind the trees.
    let way = 0, high = -Infinity;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + rng() * 0.3, rise = Math.max(gen.sample(x + Math.sin(a) * 260, z + Math.cos(a) * 260).height * 1.4, gen.sample(x + Math.sin(a) * 480, z + Math.cos(a) * 480).height) + rng() * 14;
      if (rise > high) { high = rise; way = a - glade.aside; }
    }
    let score = Math.min(high - here.height, 90) * 0.06, autumn = 0;
    for (let k = 0; k < 40; k++) {
      // Mostly what lies ahead.
      const off = (k % 8 - 3.5) * 0.16 + way, d = 9 + Math.floor(k / 8) * 8, px = x + Math.sin(off) * d, pz = z + Math.cos(off) * d, s = gen.sample(px, pz);
      score += (s.ice > 0 || s.waterDepth > 0 ? -1.5 : 0) + gen.clump(px, pz) * smoothstep(0.35, 0.6, s.moisture) * 2 - Math.max(0, Math.abs(s.height - here.height) / d - 0.12) * 6 - s.road * 2;
      autumn += s.bare;
    }
    // Dry and level where he comes down, too.
    const land = gen.sample(x + Math.sin(way) * glade.lands, z + Math.cos(way) * glade.lands);
    if (land.ice > 0 || land.waterDepth > 0) continue;
    seen++;
    score -= Math.max(0, Math.abs(land.height - here.height) - 0.6) * 20;
    // A little colour among the dark trees.
    score += 14 * Math.min(autumn / 40, 0.3) - Math.max(0, autumn / 40 - 0.5) * 30 - here.bare * 4;
    if (score > most) { most = score; best = { x, z, way }; }
  }
  return best;
}
