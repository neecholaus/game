import type { Quaternion, Vector3 } from 'three';

/** Where a seated body goes, from the place it sits: hips, feet, hands, and the starting cord if there is one. */
export interface Rests { seat: Vector3; board: Record<'L' | 'R', Vector3>; grip: Record<'L' | 'R', Vector3>; cord?: Vector3 }
/** Anything he can sit on or in. It does the moving. */
export interface Mount {
  readonly position: Vector3;
  readonly velocity: Vector3;
  heading: number;
  readonly turn: Quaternion;
  readonly rests: Rests;
  /** Where a rope is tied. */
  hitched(out: Vector3): Vector3;
  /** Upright with his back against something, rather than bent to a pair of bars. */
  readonly upright?: boolean;
}
