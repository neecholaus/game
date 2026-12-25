import type { Object3D } from 'three';
import type { Rng } from '../core/random';
import type { Parts } from '../game/parts';
import type { Does } from '../vehicles/Garage';
import type { NoiseKind } from '../world/Senses';
import type { Blaze } from '../world/Fires';

/** Something the player does not see coming. One file each: add it to LIST in Surprises.ts and the seed will deal it. */
export interface Surprise {
  readonly id: string;
  /** Anything of its own to draw. */
  readonly object?: Object3D;
  /** A new world, or none of its business this run if `dealt` is false. */
  enter(g: Parts, rng: Rng, dealt: boolean): void;
  /** Runs every frame while dealt. `free` is false when another has only just happened. Returns true the moment it begins. */
  update(g: Parts, free: boolean, dt: number): boolean;
  /** A noise somewhere, before anyone reacts to it. */
  hear?(g: Parts, kind: NoiseKind, x: number, z: number): void;
  actions?(g: Parts): Does[];
  /** A light it would like, if none nearer has it. */
  blaze?(): Blaze | null;
  save(): unknown;
  load(s: never): void;
}
