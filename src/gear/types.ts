import type { Object3D, Quaternion, Vector3 } from 'three';

import type { FirearmId } from './firearms';

export type GearId = 'axe' | FirearmId;

/** Where a model's own origin goes, in the chest's space (+X left, +Y up, +Z forward). */
export interface Pose { at: Vector3; turn: Quaternion }

/** What a hold may ask of the body. All places are in the chest's space. */
export interface Arms {
  /** Bring a hand to a place. `amount` mixes it over what the arm was doing; `elbow` is the way the elbow points. */
  reach(side: 'L' | 'R', target: Vector3, amount: number, elbow?: number | Vector3): void;
  palm(side: 'L' | 'R'): Vector3;
  /** The way the right forearm points, elbow to hand. */
  forearm(): Vector3;
  /** How the right hand is turned from how it is at rest, wrist and all. */
  wrist(): Quaternion;
}

/** How the body is moving, for a hold to answer. */
export interface Body {
  arms: Arms;
  move: number;
  run: number;
  bob: number;
  time: number;
  dt: number;
  /** The left hand is taken, by a torch or a rope: 0 to 1. */
  leftBusy: number;
  /** Where to point, and which way is up. */
  aim: Vector3;
  up: Vector3;
  /** Lying flat, 0 to 1. */
  flat: number;
  /** Curled up in a roll, 0 to 1. */
  tucked: number;
  /** Between his eyes. */
  eye: Vector3;
  /** How far a place is above the snow under it. */
  above(place: Vector3): number;
}

/** Works out where something in the hand goes. Kept apart from the model, so either can be swapped alone. */
export interface Hold {
  /** For guns: 0 carried, 1 on target, set from outside; and recoil now, for the body to rock with. */
  raise?: number;
  kick?: number;
  /** How far he has turned to loading it, and each knock of it. */
  loading?: number;
  jolt?: number;
  /** `share` is how much the arms belong to it, rising from 0 to 1 as it is drawn. */
  pose(body: Body, share: number): Pose;
}

export interface GearDef {
  name: string;
  /** What the button does with it. */
  use: 'swing' | 'shoot';
  twoHanded: boolean;
  /** Modelled standing up, along Y, where a gun points along Z. */
  tall?: boolean;
  create(): Object3D;
  /** On the back. `via` is a place it swings through on the way to the hands. */
  slung: Pose & { via: Vector3; /** Hung from the hips rather than the back. */ belt?: boolean };
  /** How far the body turns side-on to use it, in radians. */
  bladed: number;
  /** In the model's own space: where the right hand takes hold on the back, and where it ends up. */
  drawBy: Vector3;
  grip: Vector3;
  /** Which way the elbow points while reaching back for it. */
  drawElbow: Vector3;
  drawSeconds: number;
}
