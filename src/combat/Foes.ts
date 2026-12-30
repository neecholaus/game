import type { Object3D, Vector3 } from 'three';
import type { Takes } from './impact';
import { wrapAngle } from '../core/math';

/** One blow, however it was struck. `power` is against a full axe swing's 1. */
export interface Blow { power: number; from: Vector3; at: Vector3; by: 'axe' | 'shot' | 'teeth' | 'hands';
  /** The way the weapon was moving, if not straight from `from`. */
  way?: { x: number; z: number };
  /** Share of a load of shot that landed, 0 to 1. */
  tears?: number;
  /** What it may take off them. Teeth and hands leave it out. */
  takes?: Takes;
  /** Metres it throws them back, if not by its power alone. */
  drives?: number;
  /** Struck so softly that whoever it kills makes no sound. */
  quiet?: boolean;
  /** Struck by someone other than him. */
  theirs?: boolean;
  /** The middle of where a load of shot landed, when `at` is only the highest of it. */
  centre?: Vector3;
}

/** Anything alive or once alive that can be hit. */
export interface Foe {
  readonly position: Vector3;
  readonly alive: boolean;
  /** Knows nothing of him yet, and stands open to a blow. */
  readonly unaware?: boolean;
  /** Its body, for anything that sticks in it. */
  readonly rig?: { object: Object3D } | null;
  /** Dead, but still there to be hit. */
  readonly remains?: boolean;
  /** Where its chest lies once it has fallen, if that is not over its feet. */
  readonly wound?: { x: number; z: number };
  /** How close its front is to its middle, so a swing meets it where it really is. */
  readonly girth: number;
  /** Height above its feet to aim at. */
  readonly middle: number;
  /** Whether a point is inside its body. */
  holds(p: Vector3): boolean;
  hit(blow: Blow): void;
  /** Alight for a moment: `share` is of all the health one of the dead has. Without this it cannot catch fire. */
  burn?(share: number): void;
  /** How heavy it is against a person, for whatever runs into it. */
  readonly bulk?: number;
  /** Sent staggering that way. */
  knock?(x: number, z: number, metres: number): void;
}
export interface FoeGroup { readonly list: readonly Foe[] }

/** Everyone who can be fought, whatever they are. */
export class Foes {
  constructor(private groups: FoeGroup[]) {}

  near(test: (x: number, z: number, room: number) => boolean): Foe[] {
    return this.groups.flatMap((g) => g.list.filter((f) => (f.alive || f.remains) && test(f.position.x, f.position.z, 1.3)));
  }

  /** Someone lying dead within reach, for a blow aimed down at them. */
  fallen(from: Vector3, heading: number, reach: number): Foe | null {
    let best: Foe | null = null, least = reach;
    for (const g of this.groups) for (const f of g.list) {
      if (f.alive || !f.remains) continue;
      const at = f.wound ?? f.position, dx = at.x - from.x, dz = at.z - from.z, d = Math.hypot(dx, dz);
      if (d < least && Math.abs(f.position.y - from.y) < 1 && (d < 0.5 || Math.abs(wrapAngle(Math.atan2(dx, dz) - heading)) < 0.8)) { least = d; best = f; }
    }
    return best;
  }

  /** The one most in the way of a swing or a shot, or null. */
  inReach(from: Vector3, heading: number, reach: number, arc = 1.15): Foe | null {
    let best: Foe | null = null, least = Infinity;
    for (const g of this.groups) for (const f of g.list) {
      if (!f.alive) continue;
      const dx = f.position.x - from.x, dz = f.position.z - from.z, d = Math.max(0, Math.hypot(dx, dz) - f.girth);
      if (d > reach || Math.abs(f.position.y - from.y) > 3 + reach * 0.4) continue;
      const off = Math.abs(wrapAngle(Math.atan2(dx, dz) - heading));
      if (off > arc && d > 0.7) continue;
      const score = d + off * Math.max(1, reach * 0.3);
      if (score < least) { least = score; best = f; }
    }
    return best;
  }
}
