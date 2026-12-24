/**
 * What a shelter is, apart from its looks. One of these drives the model, the walls you bump into,
 * where light gets in, and where the camera may go. Distances are metres from the middle of the floor:
 * x runs along the ridge, z towards the door, y up from the floorboards.
 */
export interface Opening { wall: 'front' | 'back' | 'left' | 'right'; along: number; bottom: number; width: number; height: number }
export interface Box { x0: number; x1: number; z0: number; z1: number }

/** Where something sits, and its turn about X, then Y, then Z. */
export interface Place { x: number; y: number; z: number; turn?: [number, number, number] }

export interface Layout {
  /** Middle of the floor to the middle of each wall. */
  halfX: number; halfZ: number;
  wallThick: number; wallTop: number;
  /** How far the ridge stands above the walls. */
  rise: number; eaves: number;
  /** Floor above the ground. */
  step: number;
  door: Opening;
  windows: Opening[];
  /** The mouth of the stove looks towards the door. */
  stove: { x: number; z: number };
  /** Furniture you cannot walk through. */
  furniture: Box[];
  /** Things a story can use: where a run starts, and spots for supplies. */
  places: { start: Place; axe: Place; gun: Place; shells: Place; pistol: Place; bullets: Place; kit: Place; cloth: Place; sled: Place };
}

export const TRAPPER_CABIN: Layout = {
  halfX: 3.3, halfZ: 2.6, wallThick: 0.26, wallTop: 2.3, rise: 1.35, eaves: 0.5, step: 0.14,
  door: { wall: 'front', along: -1.1, bottom: 0, width: 1.12, height: 2.02 },
  windows: [
    { wall: 'front', along: 1.45, bottom: 0.95, width: 1, height: 0.8 },
    { wall: 'back', along: -1.75, bottom: 0.95, width: 0.9, height: 0.8 },
    { wall: 'back', along: 1.75, bottom: 0.95, width: 0.9, height: 0.8 },
    { wall: 'left', along: 0.35, bottom: 0.95, width: 1, height: 0.8 },
    { wall: 'right', along: 0, bottom: 0.95, width: 1, height: 0.8 },
  ],
  stove: { x: 0, z: -1.9 },
  furniture: [
    { x0: -0.34, x1: 0.34, z0: -2.4, z1: -1.55 }, // stove
    { x0: -3.17, x1: -2.2, z0: -2.45, z1: -0.45 }, // bunk
    { x0: 2.4, x1: 3.17, z0: -0.65, z1: 0.65 }, // table
  ],
  places: {
    start: { x: -1.78, y: 0, z: -1.25 },
    axe: { x: 0.8, y: 0.01, z: 2.17, turn: [0.32, 0, 0.04] }, // leaning under the window
    gun: { x: 2.53, y: 0.808, z: -0.2, turn: [0, 0.05, Math.PI / 2] }, // on its side along the table
    shells: { x: 2.74, y: 0.785, z: -0.44, turn: [0, 0.3, 0] },
    pistol: { x: 2.78, y: 0.798, z: 0.3, turn: [0, 2.3, Math.PI / 2] },
    bullets: { x: 2.62, y: 0.785, z: 0.5, turn: [0, -0.35, 0] },
    kit: { x: -2.5, y: 0.6, z: -0.72, turn: [0, 0.4, 0] }, // at the foot of the bunk
    cloth: { x: -2.86, y: 0.6, z: -0.66, turn: [0, -0.5, 0] },
    sled: { x: 2.5, y: 0, z: 4.1, turn: [0, 0.45, 0] }, // outside, a few steps from the door
  },
};

export const LAYOUTS = { trapperCabin: TRAPPER_CABIN };
export type ShelterKind = keyof typeof LAYOUTS;

/** Where one stands. Decided by the map generator. */
export interface ShelterPlan { kind: ShelterKind; x: number; z: number; rotation: number; /** Height of the levelled ground. */ level: number }

/** Underside of the roof. */
export const ceilingAt = (l: Layout, z: number) => l.wallTop + l.rise * (1 - Math.abs(z) / l.halfZ);
