import { Matrix4, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import { cellSeed, createRng } from '../core/random';
import { describeGround, type Site } from './biomes';
import { PROPS, type PropKind } from './props/catalog';
import type { WorldGen } from './WorldGen';

export interface PropInstance {
  kind: PropKind;
  variant: number;
  x: number; y: number; z: number;
  scale: number;
  rotation: number;
  /** 0 when the player can walk through it. */
  radius: number;
  /** Half length along the model's own X axis; 0 for anything round. */
  half: number;
  /** Extra scale along the model's own axes, on top of `scale`. */
  stretch?: [number, number, number];
  /** Tilt of the model's X axis above level, for logs on a slope. */
  pitch?: number;
  /** Set on a round lying on its side: how far it has turned about its own axis. Its x, y and z are then its middle. */
  roll?: number;
  /** How far over it has fallen, from 0 on end to 1 flat. */
  tip?: number;
  /** 1 where it stands on open grass, so that no snow lies on it. */
  bare?: number;
}

type Extras = Partial<Pick<PropInstance, 'scale' | 'rotation' | 'variant' | 'stretch' | 'pitch' | 'radius'>>;

/** A prop put down by the game rather than scattered. `lift` is how far its centre sits above the ground. */
export function makeProp(kind: PropKind, x: number, y: number, z: number, extras: Extras = {}): PropInstance & { lift: number } {
  const def = PROPS[kind];
  const scale = extras.scale ?? 1;
  return { kind, x, y, z, variant: 0, rotation: 0, radius: def.radius * scale, half: (def.half ?? 0) * scale, lift: def.lift ?? 0, ...extras, scale };
}

const UP = new Vector3(0, 1, 0), TILT = new Vector3(0, 0, 1);
const turn = new Quaternion(), tilt = new Quaternion(), at = new Vector3(), size = new Vector3(), offset = new Vector3();
/** Half the height of a standing round at scale 1, which is how far its middle sits above its foot. */
const ROUND_MIDDLE = 0.18;

/** Where and how a prop's model is drawn. */
export function matrixOf(p: PropInstance, out: Matrix4): Matrix4 {
  turn.setFromAxisAngle(UP, p.rotation);
  at.set(p.x, p.y, p.z);
  if (p.roll !== undefined) {
    turn.multiply(tilt.setFromAxisAngle(TILT, ((p.tip ?? 1) * Math.PI) / 2 + (p.pitch ?? 0))).multiply(tilt.setFromAxisAngle(UP, p.roll));
    at.sub(offset.set(0, ROUND_MIDDLE * p.scale, 0).applyQuaternion(turn));
  } else if (p.pitch) turn.multiply(tilt.setFromAxisAngle(TILT, p.pitch));
  size.setScalar(p.scale);
  if (p.stretch) size.set(p.scale * p.stretch[0], p.scale * p.stretch[1], p.scale * p.stretch[2]);
  return out.compose(at, turn, size);
}

/** The point on a prop's centre line closest to (x, z). Round props have only their centre. */
export function closestOn(p: PropInstance, x: number, z: number): { x: number; z: number } {
  if (p.half === 0) return p;
  const ax = Math.cos(p.rotation), az = -Math.sin(p.rotation);
  const along = Math.max(-p.half, Math.min(p.half, (x - p.x) * ax + (z - p.z) * az));
  return { x: p.x + ax * along, z: p.z + az * along };
}

export type SiteLookup = (x: number, z: number) => Site;

/** Decide what stands where in one square of the world. Deterministic per cell. */
/** Pauses after every row, so it can be spread over several frames. */
export function* scatterArea(gen: WorldGen, x0: number, z0: number, size: number, siteAt: SiteLookup): Generator<void, PropInstance[]> {
  const out: PropInstance[] = [];
  const { treeCell, coverCell, treeDensity, coverDensity } = CONFIG.scatter;
  yield* fillLayer(gen, x0, z0, size, treeCell, 'large', treeDensity, siteAt, out);
  yield* fillLayer(gen, x0, z0, size, coverCell, 'cover', coverDensity, siteAt, out);
  return out;
}

function* fillLayer(
  gen: WorldGen, x0: number, z0: number, size: number, cell: number,
  layer: 'large' | 'cover', density: number, siteAt: SiteLookup, out: PropInstance[],
): Generator<void, void> {
  for (let cz = Math.floor(z0 / cell); cz * cell < z0 + size; cz++) {
    yield;
    for (let cx = Math.floor(x0 / cell); cx * cell < x0 + size; cx++) {
      const rng = createRng(cellSeed(gen.seed, cx, cz, layer === 'large' ? 1 : 2));
      const x = (cx + 0.12 + rng() * 0.76) * cell;
      const z = (cz + 0.12 + rng() * 0.76) * cell;
      // Cells straddle chunk borders; the chunk holding the point owns it.
      if (x < x0 || z < z0 || x >= x0 + size || z >= z0 + size) continue;

      if (gen.isCleared(x, z, layer === 'large')) continue;
      const site = siteAt(x, z);
      if (site.ice > 0 || site.waterDepth > 0) continue;
      const clump = layer === 'large' ? 0.12 + 1.5 * gen.clump(x, z) ** 1.6 : 2.6 * gen.clump(x * 5, z * 5) ** 2.2;
      const { props } = describeGround(site);

      let roll = rng() / (clump * density);
      for (const key in props) {
        const kind = key as PropKind;
        const def = PROPS[kind];
        if (def.layer !== layer || site.slope > def.maxSlope || (def.surface === 'leaf' && site.bare < 0.35)) continue;
        roll -= props[kind]!;
        if (roll > 0) continue;
        const scale = def.scale[0] + (def.scale[1] - def.scale[0]) * rng();
        out.push({
          kind, x, z, scale,
          variant: Math.floor(rng() * def.variants),
          y: site.height - def.sink * scale,
          rotation: rng() * Math.PI * 2,
          radius: def.radius * scale,
          half: (def.half ?? 0) * scale,
          ...(site.bare > 0 && { bare: site.bare }),
        });
        break;
      }
    }
  }
}
