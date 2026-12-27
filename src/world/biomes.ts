import { clamp, smoothstep } from '../core/math';
import type { Sample } from './WorldGen';
import type { PropKind } from './props/catalog';

export interface Site extends Sample {
  /** Rise over run. */
  slope: number;
}

export interface Biome {
  name: string;
  /** How strongly this biome claims a site. The strongest wins the name; all of them blend. */
  weight(s: Site): number;
  /** Chance per scatter cell for each prop. */
  props: Partial<Record<PropKind, number>>;
  /** Typical snow depth in metres. */
  snow: number;
  mapColor: [number, number, number];
}

const band = (v: number, a: number, b: number, fade: number) =>
  smoothstep(a - fade, a + fade, v) * (1 - smoothstep(b - fade, b + fade, v));

/** Add a biome by adding an entry. Weights overlap on purpose, which keeps borders soft. */
export const BIOMES: Biome[] = [
  {
    name: 'Frozen coast',
    weight: (s) => band(s.north, -1, 0.19, 0.03),
    props: { boulder: 0.05, driftwood: 0.05, spruceYoung: 0.03, grass: 0.24, stone: 0.12 },
    snow: 0.16,
    mapColor: [214, 211, 203],
  },
  {
    name: 'Spruce forest',
    weight: (s) => band(s.north, 0.19, 0.64, 0.04) * smoothstep(0.3, 0.55, s.moisture) * (1 - 0.7 * s.shore),
    props: { spruceTall: 0.38, spruce: 0.3, spruceYoung: 0.12, snag: 0.035, larch: 0.07, alder: 0.03, log: 0.025, boulder: 0.012, twigs: 0.07, stone: 0.02 },
    snow: 0.3,
    mapColor: [112, 134, 128],
  },
  {
    name: 'Open muskeg',
    weight: (s) => band(s.north, 0.18, 0.64, 0.04) * (1 - smoothstep(0.32, 0.52, s.moisture)),
    props: { spruceYoung: 0.09, snag: 0.035, spruce: 0.02, larch: 0.05, alder: 0.07, grass: 0.3, twigs: 0.12 },
    snow: 0.42,
    mapColor: [205, 207, 200],
  },
  {
    name: 'River valley',
    weight: (s) => band(s.north, 0.17, 0.7, 0.04) * s.shore * 1.1,
    props: { birch: 0.17, alder: 0.12, larch: 0.03, spruceYoung: 0.05, spruce: 0.05, log: 0.03, boulder: 0.03, twigs: 0.24, grass: 0.22, stone: 0.05 },
    snow: 0.26,
    mapColor: [176, 180, 168],
  },
  {
    name: 'Tundra',
    weight: (s) => band(s.north, 0.64, 0.82, 0.04),
    props: { boulder: 0.05, spruceYoung: 0.012, grass: 0.13, twigs: 0.04, stone: 0.08 },
    snow: 0.22,
    mapColor: [222, 226, 230],
  },
  {
    name: 'High mountains',
    weight: (s) => Math.max(smoothstep(0.78, 0.86, s.north), smoothstep(75, 110, s.height)) * 1.4,
    props: { boulder: 0.06, stone: 0.08 },
    snow: 0.5,
    mapColor: [240, 244, 250],
  },
  {
    // Blown and thawed clear. It outweighs whatever country it lies in, which keeps the odd spruce among trees in autumn leaf.
    name: 'Bare meadow',
    weight: (s) => s.bare * 4,
    props: { aspen: 0.13, maple: 0.09, rowan: 0.08, willow: 0.1, meadow: 1.7, grass: 0.35, twigs: 0.05, stone: 0.05, boulder: 0.02 },
    snow: 0,
    mapColor: [138, 134, 92],
  },
];

export interface Ground {
  biome: Biome;
  snowDepth: number;
  rock: number;
  /** 1 on open grass with no snow. */
  bare: number;
  props: Partial<Record<PropKind, number>>;
}

/** Blend every biome that claims this site into one description of the ground. */
export function describeGround(site: Site): Ground {
  let total = 0, best = -1, snow = 0;
  let biome = BIOMES[0];
  const props: Partial<Record<PropKind, number>> = {};
  for (const b of BIOMES) {
    const w = Math.max(0, b.weight(site));
    if (w === 0) continue;
    total += w;
    snow += b.snow * w;
    if (w > best) { best = w; biome = b; }
    for (const k in b.props) props[k as PropKind] = (props[k as PropKind] ?? 0) + b.props[k as PropKind]! * w;
  }
  total = total || 1;
  for (const k in props) props[k as PropKind]! /= total;
  const rock = smoothstep(0.72, 1.15, site.slope);
  const snowDepth = site.ice > 0 ? 0.02 : (1 - 0.8 * site.road * (1 - smoothstep(4, 6, Math.abs(site.across)))) * (snow / total) * clamp(1.15 - site.slope) * (1 - rock) * (1 - site.bare);
  return { biome, snowDepth, rock, bare: site.bare, props };
}
