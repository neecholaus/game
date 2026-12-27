/**
 * What a shelter is, apart from its looks. One of these drives the model, the walls you bump into,
 * where light gets in, and where the camera may go. Distances are metres from the middle of the floor:
 * x runs along the ridge, z towards the door, y up from the floorboards.
 */
export interface Opening { wall: 'front' | 'back' | 'left' | 'right'; along: number; bottom: number; width: number; height: number }
export interface Box { x0: number; x1: number; z0: number; z1: number }

/** Where something sits, and its turn about X, then Y, then Z. */
export interface Place { x: number; y: number; z: number; turn?: [number, number, number] }

/** Named places a story can use: where a run starts, and spots for supplies. */
export type PlaceId = 'start' | 'pack' | 'axe' | 'gun' | 'heavy' | 'long' | 'belts' | 'shells' | 'pistol' | 'bullets' | 'kit' | 'cloth' | 'kindling' | 'flares' | 'chest' | 'sled';

export interface Layout {
  /** What the player is told as they step in. */
  name: string;
  /** Middle of the floor to the middle of each wall. */
  halfX: number; halfZ: number;
  wallThick: number; wallTop: number;
  /** How far the ridge stands above the walls. */
  rise: number; eaves: number;
  /** Floor above the ground. */
  step: number;
  /** Round logs laid flat, or upright boards. */
  walls: 'logs' | 'boards';
  /** Colour of the boards or logs, if not plain timber. */
  paint?: number;
  door: Opening;
  /** Nothing hangs in the doorway. */
  doorless?: boolean;
  windows: Opening[];
  /** The windows never had glass, or lost it long ago. */
  unglazed?: boolean;
  /** Part of the roof and the tops of the walls have gone. */
  ruined?: boolean;
  /** The mouth of the stove looks towards the door. */
  stove: { x: number; z: number } | null;
  bunk: Box | null;
  table: Box | null;
  /** Everything you cannot walk through, those included. */
  furniture: Box[];
  /** Tins on shelves in the back right corner, and snowshoes by the door. */
  shelves?: boolean; snowshoes?: boolean;
  places: Partial<Record<PlaceId, Place>>;
  /** Where a long gun lies on its side. */
  rack: Place;
  /** Where things may be found, best first. */
  spots: Place[];
  /** A corner out of the way, where someone could be kept. */
  held?: { x: number; z: number };
  /** Where someone living here would stand: the first by the stove. */
  posts: { x: number; z: number }[];
}

const front = (along: number, width: number, height: number): Opening => ({ wall: 'front', along, bottom: 0, width, height });
const pane = (wall: Opening['wall'], along: number, width = 1, bottom = 0.95, height = 0.8): Opening => ({ wall, along, bottom, width, height });

export const TRAPPER_CABIN: Layout = {
  name: 'A trapper’s cabin',
  halfX: 3.3, halfZ: 2.6, wallThick: 0.26, wallTop: 2.3, rise: 1.35, eaves: 0.5, step: 0.14, walls: 'logs',
  door: front(-1.1, 1.12, 2.02),
  windows: [pane('front', 1.45), pane('back', -1.75, 0.9), pane('back', 1.75, 0.9), pane('left', 0.35), pane('right', 0)],
  stove: { x: 0, z: -1.9 },
  bunk: { x0: -3.17, x1: -2.2, z0: -2.45, z1: -0.45 },
  table: { x0: 2.4, x1: 3.17, z0: -0.65, z1: 0.65 },
  furniture: [
    { x0: -0.34, x1: 0.34, z0: -2.4, z1: -1.55 }, // stove
    { x0: -3.17, x1: -2.2, z0: -2.45, z1: -0.45 }, // bunk
    { x0: 2.4, x1: 3.17, z0: -0.65, z1: 0.65 }, // table
    { x0: -3.12, x1: -2.62, z0: 1.2, z1: 2.1 }, // chest
  ],
  shelves: true, snowshoes: true,
  places: {
    start: { x: -1.78, y: 0, z: -1.25 },
    pack: { x: -2.62, y: 0, z: -0.22, turn: [0.13, Math.PI - 0.25, 0.03] }, // on the floor, against the end of the bunk
    axe: { x: 0.8, y: 0.01, z: 2.17, turn: [0.32, 0, 0.04] }, // leaning under the window
    gun: { x: 2.53, y: 0.808, z: -0.2, turn: [0, 0.05, Math.PI / 2] }, // on its side along the table
    heavy: { x: -2.62, y: 0.65, z: -1.72, turn: [0, 0.12, Math.PI / 2] }, // on its side on the bunk
    long: { x: -2.98, y: 0.625, z: -1.6, turn: [0, 0.03, Math.PI / 2] }, // beside it, against the wall
    belts: { x: -2.04, y: 0, z: -1.95, turn: [0, 0.2, 0] }, // on the floor by the bunk
    shells: { x: 2.74, y: 0.785, z: -0.44, turn: [0, 0.3, 0] },
    pistol: { x: 2.78, y: 0.798, z: 0.3, turn: [0, 2.3, Math.PI / 2] },
    bullets: { x: 2.62, y: 0.785, z: 0.5, turn: [0, -0.35, 0] },
    flares: { x: 3.03, y: 0.785, z: -0.06, turn: [0, 1.45, 0] },
    kit: { x: -2.5, y: 0.6, z: -0.72, turn: [0, 0.4, 0] }, // at the foot of the bunk
    cloth: { x: -2.86, y: 0.6, z: -0.66, turn: [0, -0.5, 0] },
    kindling: { x: 0.72, y: 0.03, z: -2.1, turn: [0, 0.3, 0] }, // beside the stove
    chest: { x: -2.87, y: 0, z: 1.65, turn: [0, Math.PI / 2, 0] },
    sled: { x: 2.5, y: 0, z: 4.1, turn: [0, 0.45, 0] }, // outside, a few steps from the door
  },
  rack: { x: 2.53, y: 0.785, z: -0.2, turn: [0, 0.05, 0] },
  spots: [
    { x: 2.7, y: 0.785, z: -0.3, turn: [0, 0.3, 0] }, { x: 2.75, y: 0.785, z: 0.35, turn: [0, -0.4, 0] }, { x: -2.6, y: 0.6, z: -0.8, turn: [0, 0.5, 0] },
    { x: -2.75, y: 0.6, z: -1.25, turn: [0, -0.3, 0] }, { x: 0.8, y: 0.02, z: -2.1, turn: [0, 0.3, 0] }, { x: 1.5, y: 0.02, z: -2.2, turn: [0, 1, 0] },
  ],
  held: { x: 2.75, z: 1.95 },
  posts: [{ x: 0.1, z: -0.7 }, { x: 1.5, z: 1.3 }, { x: -1.6, z: 0.4 }],
};

/** Upright boards, painted once. Bigger and lighter, with two rooms' worth of windows. */
const RANGER_HUT: Layout = {
  name: 'A ranger station',
  halfX: 4, halfZ: 2.9, wallThick: 0.16, wallTop: 2.45, rise: 1.15, eaves: 0.6, step: 0.2, walls: 'boards', paint: 0x4f6152,
  door: front(0.9, 1.12, 2.05),
  windows: [pane('front', -1.7, 1.3), pane('back', 1.9, 1.1), pane('back', -2.4, 0.9), pane('left', -0.4, 1.2), pane('right', 0.6, 1.2)],
  stove: { x: 0.2, z: -2.15 },
  bunk: { x0: -3.88, x1: -2.9, z0: 0.6, z1: 2.7 },
  table: { x0: 3, x1: 3.88, z0: -1.9, z1: -0.4 },
  furniture: [{ x0: -0.14, x1: 0.54, z0: -2.65, z1: -1.8 }, { x0: -3.88, x1: -2.9, z0: 0.6, z1: 2.7 }, { x0: 3, x1: 3.88, z0: -1.9, z1: -0.4 }],
  shelves: true,
  places: {},
  rack: { x: 3.3, y: 0.785, z: -1.3, turn: [0, 0.05, 0] },
  spots: [
    { x: 3.35, y: 0.785, z: -0.8, turn: [0, 0.2, 0] }, { x: 3.4, y: 0.785, z: -1.5, turn: [0, -0.5, 0] }, { x: -3.2, y: 0.6, z: 1, turn: [0, 0.4, 0] },
    { x: -3.4, y: 0.6, z: 1.5, turn: [0, -0.2, 0] }, { x: 1, y: 0.02, z: -2.4, turn: [0, 0.4, 0] }, { x: -2, y: 0.02, z: -2.4, turn: [0, 0.8, 0] },
  ],
  held: { x: 3.4, z: 2.3 },
  posts: [{ x: 0.3, z: -0.9 }, { x: -1.8, z: 1.5 }, { x: 2, z: 0.6 }],
};

/** A box with a slot to watch from. Just room to get out of the wind. */
const HUNTING_BLIND: Layout = {
  name: 'A hunting blind',
  halfX: 1.55, halfZ: 1.35, wallThick: 0.12, wallTop: 2.05, rise: 0.5, eaves: 0.25, step: 0.16, walls: 'boards', paint: 0x5d5a48,
  door: front(-0.65, 0.95, 1.95),
  windows: [pane('back', 0, 2, 1.05, 0.5), pane('left', 0, 1.3, 1.05, 0.5), pane('right', 0, 1.3, 1.05, 0.5)], unglazed: true,
  stove: null, bunk: null, table: null, furniture: [],
  places: {},
  rack: { x: 0.5, y: 0.01, z: -1.05, turn: [0, Math.PI / 2, 0] },
  spots: [{ x: 1.15, y: 0.02, z: 0.9, turn: [0, 0.6, 0] }, { x: 1.2, y: 0.02, z: -0.9, turn: [0, -0.4, 0] }, { x: -1.2, y: 0.02, z: -0.9, turn: [0, 0.2, 0] }],
  posts: [{ x: 0, z: 0 }],
};

/** Three walls and a roof, open to the front, for a fire laid outside. */
const LEAN_TO: Layout = {
  name: 'A lean-to',
  halfX: 2, halfZ: 1.4, wallThick: 0.2, wallTop: 1.95, rise: 0.75, eaves: 0.45, step: 0.08, walls: 'logs',
  door: front(0, 3.3, 1.85), doorless: true, windows: [], unglazed: true,
  stove: null, bunk: { x0: -1.85, x1: 0.2, z0: -1.25, z1: -0.35 }, table: null, furniture: [{ x0: -1.85, x1: 0.2, z0: -1.25, z1: -0.35 }],
  places: {},
  rack: { x: -0.9, y: 0.6, z: -0.95, turn: [0, Math.PI / 2, 0] },
  spots: [{ x: -0.6, y: 0.6, z: -0.8, turn: [0, 0.6, 0] }, { x: 1.3, y: 0.02, z: -0.9, turn: [0, -0.4, 0] }, { x: 1.5, y: 0.02, z: 0.2, turn: [0, 0.2, 0] }],
  posts: [{ x: 0.9, z: 0.3 }],
};

/** What is left once a roof lets the snow in. */
const FALLEN_CABIN: Layout = {
  name: 'A fallen cabin',
  halfX: 3, halfZ: 2.4, wallThick: 0.26, wallTop: 2.2, rise: 1.2, eaves: 0.4, step: 0.1, walls: 'logs', ruined: true,
  door: front(0.8, 1.15, 1.95), doorless: true,
  windows: [pane('front', -1.3), pane('back', 1.2, 0.9), pane('left', 0.2)], unglazed: true,
  stove: null, bunk: null, table: { x0: -2.87, x1: -2.1, z0: -1.9, z1: -0.6 }, furniture: [{ x0: -2.87, x1: -2.1, z0: -1.9, z1: -0.6 }],
  places: {},
  rack: { x: -2.4, y: 0.785, z: -1.35, turn: [0, 0.05, 0] },
  spots: [{ x: -2.45, y: 0.785, z: -1, turn: [0, 0.4, 0] }, { x: -2.5, y: 0.785, z: -1.55, turn: [0, -0.4, 0] }, { x: -2.3, y: 0.02, z: 1.8, turn: [0, 1.2, 0] }],
  posts: [{ x: -0.5, z: 0 }],
};

/** One room by the sea, boards painted against the salt. */
const FISHING_HUT: Layout = {
  name: 'A fishing hut',
  halfX: 2.5, halfZ: 2, wallThick: 0.14, wallTop: 2.15, rise: 1.5, eaves: 0.35, step: 0.18, walls: 'boards', paint: 0x7a2c22,
  door: front(-0.9, 1.05, 1.98),
  windows: [pane('front', 1, 0.9), pane('back', 0.6, 0.9), pane('right', 0, 0.8)],
  stove: null, bunk: { x0: -2.38, x1: -1.45, z0: -1.85, z1: 0.05 }, table: { x0: 1.65, x1: 2.38, z0: -1.1, z1: 0.2 },
  furniture: [{ x0: -2.38, x1: -1.45, z0: -1.85, z1: 0.05 }, { x0: 1.65, x1: 2.38, z0: -1.1, z1: 0.2 }],
  places: {},
  rack: { x: 1.95, y: 0.785, z: -0.45, turn: [0, 0.05, 0] },
  spots: [{ x: 1.95, y: 0.785, z: -0.1, turn: [0, 0.3, 0] }, { x: 2, y: 0.785, z: -0.8, turn: [0, -0.4, 0] }, { x: -1.9, y: 0.6, z: -0.5, turn: [0, 0.5, 0] }, { x: 0.4, y: 0.02, z: -1.6, turn: [0, 0.8, 0] }],
  posts: [{ x: 0.2, z: -0.3 }],
};

/** What people had left in the shed to paint with, long since faded: ochre, green, red and blue. Each shelter gets one from the seed. */
export const PAINTS = [0x8c7644, 0x59684f, 0x7a4238, 0x5c6c72];


/** Where the research team was. Long, pale and full of benches; what stands outside it is in labModel.ts. */
export const LAB = {
  name: 'The research lab',
  halfX: 4.9, halfZ: 3.1, wallThick: 0.18, wallTop: 2.5, rise: 0.95, eaves: 0.45, step: 0.22, walls: 'boards', paint: 0xa9a99c,
  door: front(0.6, 1.15, 2.05),
  windows: [pane('front', -2.4, 1.5), pane('front', 3.1, 1.3), pane('back', -2.9, 1, 1.25, 0.6), pane('back', 2.2, 1.4, 1.25, 0.6), pane('left', 1, 1.1), pane('right', -1.7, 1)],
  stove: null,
  bunk: { x0: -4.78, x1: -3.82, z0: -2.96, z1: -0.96 },
  table: { x0: 4.02, x1: 4.78, z0: -0.7, z1: 1.2 },
  furniture: [{ x0: -4.78, x1: -3.82, z0: -2.96, z1: -0.96 }, { x0: 4.02, x1: 4.78, z0: -0.7, z1: 1.2 }, { x0: -1.5, x1: 3.5, z0: -2.98, z1: -2.3 }, { x0: -4.78, x1: -4, z0: 1.9, z1: 2.96 }],
  places: {},
  rack: { x: 4.4, y: 0.785, z: 0.2, turn: [0, 0.05, 0] },
  spots: [
    { x: 4.35, y: 0.785, z: -0.35, turn: [0, 0.3, 0] }, { x: 4.45, y: 0.785, z: 0.35, turn: [0, -0.4, 0] }, { x: 4.35, y: 0.785, z: 0.9, turn: [0, 0.8, 0] },
    { x: -0.6, y: 0.93, z: -2.55, turn: [0, 0.2, 0] }, { x: 0.9, y: 0.93, z: -2.5, turn: [0, -0.3, 0] }, { x: 3.1, y: 0.93, z: -2.55, turn: [0, 0.6, 0] },
  ],
  posts: [{ x: -2.9, z: -1.7 }, { x: -1.7, z: -1.5 }, { x: 2.7, z: -1.6 }, { x: -3.1, z: 0.4 }],
} satisfies Layout;

export const LAYOUTS = { lab: LAB as Layout, trapperCabin: TRAPPER_CABIN, rangerHut: RANGER_HUT, huntingBlind: HUNTING_BLIND, leanTo: LEAN_TO, fallenCabin: FALLEN_CABIN, fishingHutRed: FISHING_HUT, fishingHutBlue: { ...FISHING_HUT, paint: 0x35566e }, fishingHutOchre: { ...FISHING_HUT, paint: 0x9a7430 } };
export type ShelterKind = keyof typeof LAYOUTS;
/** The ones someone could spend a winter in. */
export const LIVABLE: ShelterKind[] = ['trapperCabin', 'rangerHut'];

/** Where one stands. Decided by the map generator. */
export interface ShelterPlan { kind: ShelterKind; x: number; z: number; rotation: number; /** Height of the levelled ground. */ level: number; /** One of the huts of the fishing village, which has rules of its own. */ village?: true; /** Metres of level ground round it, and clear of trees, if more than usual. */ flat?: number; clear?: number }

/** Underside of the roof. */
export const ceilingAt = (l: Layout, z: number) => l.wallTop + l.rise * (1 - Math.abs(z) / l.halfZ);
