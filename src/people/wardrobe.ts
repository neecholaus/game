import { Color, Vector3 } from 'three';
import type { FaceName } from './deadFaces';
import type { Shape } from './sculpt';
import { JOINT_NAMES, type JointName } from './skeleton';

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

/** Colours, all muted and worn. A look names only what it changes. */
export const PALETTE = {
  coat: 0x84583a, coatDark: 0x573a28, fur: 0xa08c72, lining: 0xb39d7c, trousers: 0x57524a, patch: 0x6e6657,
  boots: 0x54402f, sole: 0x2a2320, gloves: 0x463b32, hat: 0x6d5f50, scarf: 0x6f7358, belt: 0x43463a, steel: 0x79828a,
  under: 0x4b4640, // what shows where a coat is torn
  dark: 0x15120f, // the shadow where a face would be
  wrap: 0x8d8371, ice: 0xb9c8d4,
};
export type Tint = keyof typeof PALETTE;

/** One person, put together from the sets below. Mix freely. */
export interface Look {
  build: 'broad' | 'lean' | 'heavy';
  coat: 'canvas' | 'work' | 'parka' | 'wool' | 'quilted' | 'torn';
  legs: 'trousers' | 'overalls' | 'torn';
  boots: 'laced' | 'felt';
  /** The last few leave the face showing, for the dead. */
  head: 'beanie' | 'hood' | 'trapper' | 'balaclava' | 'bare' | 'cap' | 'cowl' | 'flaps' | 'bands';
  /** Only the dead show their faces. */
  face?: FaceName;
  scarf: boolean;
  colors?: Partial<Record<Tint, number>>;
}

type Add = (bone: JointName, a: Vector3, b: Vector3, ra: number, rb: number, color: Tint, blend?: number, flat?: number, hem?: number) => void;
/** Runs once for each side of the body: `s` mirrors a point, `j` names that side's joint. */
type Sided = (add: Add, s: (x: number, y: number, z?: number) => Vector3, j: (name: 'thigh' | 'shin' | 'foot' | 'arm' | 'fore' | 'hand' | 'skirt') => JointName, side: 1 | -1) => void;

const GIRTH = { broad: { body: 1, limb: 1 }, lean: { body: 0.89, limb: 0.9 }, heavy: { body: 1.15, limb: 1.07 } };

const HAND: Sided = (add, s, j) => {
  // A mitten closed round whatever it holds: palm, fingers curling over, and a thumb across the front.
  add(j('hand'), s(0.558, 1.062, 0), s(0.603, 1.008, 0.002), 0.043, 0.045, 'gloves', 0.012);
  add(j('hand'), s(0.613, 0.996, 0.004), s(0.64, 0.961, 0.022), 0.039, 0.031, 'gloves', 0.014);
  add(j('hand'), s(0.638, 0.957, 0.034), s(0.616, 0.968, 0.058), 0.027, 0.021, 'gloves', 0.008);
  add(j('hand'), s(0.578, 1.05, 0.034), s(0.592, 1.008, 0.062), 0.021, 0.018, 'gloves', 0.01);
};

const BOOTS: Record<Look['boots'], Sided> = {
  laced: (add, s, j) => {
    add(j('shin'), s(0.1, 0.35, -0.008), s(0.1, 0.12, 0.002), 0.073, 0.056, 'boots', 0.01);
    add(j('shin'), s(0.1, 0.345, -0.007), s(0.1, 0.33, -0.007), 0.083, 0.083, 'lining', 0.008);
    for (const y of [0.16, 0.205, 0.25, 0.295]) add(j('shin'), s(0.079, y, 0.056), s(0.121, y - 0.012, 0.056), 0.01, 0.01, 'lining', 0.003);
    add(j('foot'), s(0.1, 0.082, -0.03), s(0.108, 0.064, 0.145), 0.06, 0.054, 'boots', 0.03);
    add(j('foot'), s(0.107, 0.07, 0.12), s(0.11, 0.066, 0.158), 0.056, 0.05, 'boots', 0.01);
    add(j('foot'), s(0.1, 0.03, -0.045), s(0.108, 0.028, 0.158), 0.053, 0.052, 'sole', 0.006);
  },
  felt: (add, s, j) => {
    add(j('shin'), s(0.1, 0.4, -0.008), s(0.1, 0.1, 0.002), 0.086, 0.07, 'boots', 0.02);
    add(j('shin'), s(0.1, 0.4, -0.008), s(0.1, 0.392, -0.008), 0.092, 0.092, 'fur', 0.008);
    add(j('shin'), s(0.1, 0.15), s(0.1, 0.145), 0.079, 0.079, 'coatDark', 0.004);
    add(j('foot'), s(0.1, 0.085, -0.02), s(0.108, 0.068, 0.14), 0.069, 0.064, 'boots', 0.04);
    add(j('foot'), s(0.1, 0.03, -0.035), s(0.108, 0.03, 0.15), 0.058, 0.056, 'sole', 0.006);
  },
};

const LEGS: Record<Look['legs'], Sided> = {
  trousers: (add, s, j) => {
    add(j('thigh'), s(0.092, 0.88), s(0.1, 0.55, 0.012), 0.106, 0.079, 'trousers');
    add(j('shin'), s(0.1, 0.51, 0.01), s(0.1, 0.37, -0.008), 0.077, 0.084, 'trousers');
    add(j('thigh'), s(0.1, 0.56, 0.057), s(0.1, 0.51, 0.057), 0.039, 0.037, 'patch', 0.01);
  },
  overalls: (add, s, j) => {
    add(j('thigh'), s(0.092, 0.88), s(0.1, 0.55, 0.01), 0.116, 0.092, 'trousers');
    add(j('shin'), s(0.1, 0.51, 0.008), s(0.1, 0.33, -0.006), 0.09, 0.098, 'trousers');
    add(j('shin'), s(0.1, 0.33, -0.006), s(0.1, 0.325, -0.006), 0.102, 0.102, 'patch', 0.006);
  },
  torn: (add, s, j, side) => {
    add(j('thigh'), s(0.092, 0.88), s(0.1, 0.54, 0.01), 0.1, 0.074, 'trousers');
    // One leg has lost its lower half.
    add(j('shin'), s(0.1, 0.51, 0.008), s(0.1, side > 0 ? 0.43 : 0.36, -0.004), 0.072, 0.082, 'trousers', 0.02, 1, side > 0 ? 0.42 : 0.35);
    add(j('shin'), s(0.1, 0.47, 0), s(0.1, 0.3, -0.004), 0.054, 0.05, 'under', 0.006);
    add(j('thigh'), s(0.11, 0.6, 0.05), s(0.105, 0.54, 0.05), 0.036, 0.034, 'under', 0.004);
  },
};

/** Sleeves shared by most coats: set in at the shoulder, drawn in at the wrist, with a turned cuff. */
const sleeve = (add: Add, s: Parameters<Sided>[1], j: Parameters<Sided>[2], puff = 1, cuff: Tint = 'lining') => {
  add(j('arm'), s(0.165, 1.438), s(0.29, 1.325), 0.092 * puff, 0.08 * puff, 'coat', 0.05);
  add(j('arm'), s(0.29, 1.325), s(0.385, 1.235), 0.078 * puff, 0.068 * puff, 'coat', 0.03);
  add(j('fore'), s(0.385, 1.235), s(0.45, 1.17), 0.072 * puff, 0.072 * puff, 'coat', 0.03);
  add(j('fore'), s(0.45, 1.17), s(0.532, 1.088), 0.072 * puff, 0.05, 'coat', 0.03);
  add(j('fore'), s(0.528, 1.092), s(0.544, 1.076), 0.061, 0.061, cuff, 0.008);
};
const tails = (add: Add, s: Parameters<Sided>[1], j: Parameters<Sided>[2], hem: number, flare = 1) => {
  add(j('skirt'), s(0.062, 0.99), s(0.09, hem + 0.05, 0.004), 0.13, 0.146 * flare, 'coat', 0.05, 0.98, hem);
  add(j('skirt'), s(0.09, hem + 0.02, 0.004), s(0.09, hem + 0.012, 0.004), 0.151 * flare, 0.151 * flare, 'coatDark', 0.006, 0.98, hem);
};
const pocket = (add: Add, s: Parameters<Sided>[1], j: Parameters<Sided>[2]) => {
  add(j('skirt'), s(0.115, 0.92, 0.102), s(0.12, 0.85, 0.107), 0.052, 0.055, 'coat', 0.006, 0.7);
  add(j('skirt'), s(0.115, 0.945, 0.111), s(0.12, 0.935, 0.111), 0.056, 0.056, 'coatDark', 0.005, 0.7);
};

/** How low the work coat hangs: the waist is at about 1 metre. */
const WORK_HEM = 0.835;
const COATS: Record<Look['coat'], { sides: Sided; body(add: Add): void }> = {
  // A waxed canvas work jacket cut like a denim one: to the waist, corduroy collar, flapped chest pockets.
  // Its seams, stitching and buttons are painted on in clothMaterial.ts, in the places given there.
  canvas: {
    sides: (add, s, j) => {
      add(j('arm'), s(0.16, 1.442), s(0.28, 1.335), 0.087, 0.075, 'coat', 0.045);
      add(j('arm'), s(0.28, 1.335), s(0.385, 1.235), 0.075, 0.064, 'coat', 0.03);
      add(j('fore'), s(0.385, 1.235), s(0.525, 1.095), 0.066, 0.051, 'coat', 0.025);
      add(j('fore'), s(0.505, 1.115), s(0.54, 1.08), 0.0555, 0.053, 'coat', 0.004);
      // Collar points folded down over the chest.
      add('chest', s(0.1, 1.522, -0.045), s(0.082, 1.505, 0.055), 0.036, 0.03, 'coatDark', 0.012);
      add('chest', s(0.082, 1.505, 0.06), s(0.062, 1.452, 0.128), 0.03, 0.016, 'coatDark', 0.012);
      // Pocket flaps stand a little proud.
      add('chest', s(0.066, 1.352, 0.146), s(0.118, 1.352, 0.13), 0.023, 0.023, 'coat', 0.01, 0.7);
      add('chest', s(0.07, 1.29, 0.147), s(0.112, 1.29, 0.133), 0.04, 0.04, 'coat', 0.02, 0.55);
      // Trousers up to the waist, with nothing hanging over them.
      add('hips', s(0.06, 0.95, -0.012), s(0.085, 0.86, -0.006), 0.122, 0.112, 'trousers', 0.04, 0.96);
    },
    body: (add) => {
      add('chest', v(-0.118, 1.402), v(0.118, 1.402), 0.128, 0.128, 'coat', 0.055, 0.9);
      add('chest', v(-0.03, 1.32, 0.012), v(-0.02, 1.22, 0.01), 0.156, 0.146, 'coat', 0.05, 0.9);
      add('chest', v(0.03, 1.32, 0.012), v(0.02, 1.22, 0.01), 0.156, 0.146, 'coat', 0.05, 0.9);
      add('spine', v(-0.02, 1.19, 0.006), v(-0.022, 1.05, 0.003), 0.148, 0.143, 'coat', 0.045, 0.9);
      add('spine', v(0.02, 1.19, 0.006), v(0.022, 1.05, 0.003), 0.148, 0.143, 'coat', 0.045, 0.9);
      // The waistband, drawn in below a slight blouse.
      add('hips', v(-0.024, 1.012, 0.001), v(0.024, 1.012, 0.001), 0.147, 0.147, 'coat', 0.006, 0.9, 0.972);
      add('hips', v(-0.02, 0.965), v(0.02, 0.965), 0.136, 0.136, 'belt', 0.006, 0.92);
      add('chest', v(-0.08, 1.525, -0.07), v(0.08, 1.525, -0.07), 0.042, 0.042, 'coatDark', 0.012);
      add('chest', v(0, 1.5, 0.005), v(0, 1.555, 0.018), 0.082, 0.078, 'scarf', 0.01);
    },
  },
  // The same cloth cut as a coat: straight through the body, hanging clear of the trousers a little below the waist.
  work: {
    sides: (add, s, j) => {
      add(j('arm'), s(0.16, 1.442), s(0.28, 1.335), 0.091, 0.08, 'coat', 0.045);
      add(j('arm'), s(0.28, 1.335), s(0.385, 1.235), 0.08, 0.07, 'coat', 0.03);
      add(j('fore'), s(0.385, 1.235), s(0.525, 1.095), 0.071, 0.057, 'coat', 0.025);
      add(j('fore'), s(0.5, 1.12), s(0.54, 1.08), 0.0615, 0.059, 'coat', 0.004);
      add('chest', s(0.104, 1.522, -0.045), s(0.086, 1.505, 0.06), 0.039, 0.033, 'coatDark', 0.012);
      add('chest', s(0.086, 1.505, 0.065), s(0.062, 1.446, 0.136), 0.033, 0.017, 'coatDark', 0.012);
      add('chest', s(0.066, 1.352, 0.15), s(0.118, 1.352, 0.134), 0.023, 0.023, 'coat', 0.01, 0.7);
      add('chest', s(0.07, 1.29, 0.151), s(0.112, 1.29, 0.137), 0.04, 0.04, 'coat', 0.02, 0.55);
      // The skirts, wider at the hem than the legs beneath, and dark inside.
      add(j('skirt'), s(0.05, 1.0), s(0.088, 0.875, 0.002), 0.134, 0.156, 'coat', 0.014, 0.95, WORK_HEM);
      add(j('skirt'), s(0.088, 0.875, 0.002), s(0.088, 0.87, 0.002), 0.14, 0.14, 'dark', 0.002, 0.95, WORK_HEM - 0.004);
      // Big patch pockets low on the front.
      add(j('skirt'), s(0.098, 0.985, 0.104), s(0.112, 0.92, 0.112), 0.045, 0.05, 'coat', 0.006, 0.7);
      add(j('skirt'), s(0.08, 1.004, 0.118), s(0.124, 1.004, 0.108), 0.03, 0.03, 'coat', 0.004, 0.8);
    },
    body: (add) => {
      add('chest', v(-0.12, 1.402), v(0.12, 1.402), 0.131, 0.131, 'coat', 0.055, 0.9);
      add('chest', v(-0.03, 1.32, 0.012), v(-0.026, 1.22, 0.01), 0.16, 0.156, 'coat', 0.05, 0.9);
      add('chest', v(0.03, 1.32, 0.012), v(0.026, 1.22, 0.01), 0.16, 0.156, 'coat', 0.05, 0.9);
      add('spine', v(-0.028, 1.19, 0.006), v(-0.034, 1.05, 0.003), 0.156, 0.155, 'coat', 0.045, 0.9);
      add('spine', v(0.028, 1.19, 0.006), v(0.034, 1.05, 0.003), 0.156, 0.155, 'coat', 0.045, 0.9);
      add('hips', v(-0.036, 1.02, 0.001), v(-0.044, 0.93, 0.001), 0.157, 0.162, 'coat', 0.04, 0.9, WORK_HEM + 0.01);
      add('hips', v(0.036, 1.02, 0.001), v(0.044, 0.93, 0.001), 0.157, 0.162, 'coat', 0.04, 0.9, WORK_HEM + 0.01);
      add('chest', v(-0.082, 1.525, -0.07), v(0.082, 1.525, -0.07), 0.046, 0.046, 'coatDark', 0.012);
      add('chest', v(0, 1.5, 0.005), v(0, 1.555, 0.018), 0.082, 0.078, 'scarf', 0.01);
    },
  },
  parka: {
    sides: (add, s, j) => {
      sleeve(add, s, j);
      add(j('fore'), s(0.4, 1.2, -0.037), s(0.425, 1.18, -0.037), 0.043, 0.043, 'patch', 0.008);
      tails(add, s, j, 0.68);
      pocket(add, s, j);
      add('chest', s(0.13, 1.505, -0.035), s(0.07, 1.485, 0.1), 0.052, 0.038, 'fur', 0.02);
    },
    body: (add) => {
      add('chest', v(-0.115, 1.4), v(0.115, 1.4), 0.138, 0.138, 'coat', 0.06, 0.88);
      add('chest', v(0, 1.33, 0.014), v(0, 1.22, 0.012), 0.184, 0.168, 'coat', 0.06, 0.88);
      add('spine', v(0, 1.18, 0.005), v(0, 1.06, 0.005), 0.164, 0.15, 'coat', 0.05, 0.88);
      add('hips', v(0, 1.0), v(0, 0.92), 0.162, 0.172, 'coat', 0.04, 0.88);
      add('spine', v(0, 1.05, 0.005), v(0, 1.035, 0.005), 0.164, 0.164, 'belt', 0.006, 0.88);
      add('spine', v(-0.02, 1.043, 0.144), v(0.02, 1.043, 0.144), 0.021, 0.021, 'steel', 0.004, 0.7);
      add('chest', v(0.015, 1.42, 0.14), v(0.015, 1.1, 0.147), 0.014, 0.014, 'coatDark', 0.005);
      // Yoke across the shoulders, and the hood lying down behind.
      add('chest', v(-0.13, 1.435, -0.045), v(0.13, 1.435, -0.045), 0.105, 0.105, 'coatDark', 0.02, 0.9);
      add('chest', v(0, 1.485, -0.105), v(0, 1.44, -0.145), 0.108, 0.1, 'coat', 0.02);
      add('chest', v(-0.12, 1.54, -0.075), v(0.12, 1.54, -0.075), 0.052, 0.052, 'fur', 0.02);
    },
  },
  wool: {
    sides: (add, s, j) => {
      sleeve(add, s, j, 0.97, 'coatDark');
      tails(add, s, j, 0.78, 0.96);
      add('chest', s(0.085, 1.4, 0.115), s(0.09, 1.34, 0.12), 0.045, 0.047, 'coat', 0.006, 0.6);
      add('chest', s(0.12, 1.515, -0.03), s(0.05, 1.46, 0.125), 0.042, 0.034, 'coatDark', 0.012);
      add('chest', s(0.13, 1.42, 0.0), s(0.1, 1.2, 0.02), 0.128, 0.11, 'coat', 0.05, 0.9);
    },
    body: (add) => {
      add('chest', v(-0.11, 1.4), v(0.11, 1.4), 0.136, 0.136, 'coat', 0.06, 0.88);
      add('chest', v(0, 1.32, 0.012), v(0, 1.2, 0.01), 0.178, 0.172, 'coat', 0.06, 0.88);
      add('spine', v(0, 1.18, 0.005), v(0, 1.02, 0.005), 0.168, 0.164, 'coat', 0.05, 0.88);
      add('hips', v(0, 1.0), v(0, 0.92), 0.164, 0.168, 'coat', 0.04, 0.88);
      add('chest', v(-0.09, 1.52, -0.07), v(0.09, 1.52, -0.07), 0.058, 0.058, 'coatDark', 0.012);
      for (const y of [1.36, 1.26, 1.16, 1.06, 0.97]) add(y > 1.2 ? 'chest' : y > 1.02 ? 'spine' : 'hips', v(0.012, y, 0.158), v(0.014, y, 0.158), 0.013, 0.013, 'lining', 0.002);
    },
  },
  quilted: {
    sides: (add, s, j) => {
      sleeve(add, s, j, 0.86, 'coatDark');
      // Rolls of down stitched round the arms and body.
      for (const [t, r] of [[0.1, 0.094], [0.42, 0.09], [0.74, 0.083]]) add(j('arm'), s(0.17 + 0.2 * t, 1.435 - 0.19 * t), s(0.2 + 0.2 * t, 1.407 - 0.19 * t), r, r, 'coat', 0.004);
      for (const [t, r] of [[0.02, 0.08], [0.34, 0.077], [0.66, 0.068]]) add(j('fore'), s(0.39 + 0.15 * t, 1.23 - 0.15 * t), s(0.415 + 0.15 * t, 1.205 - 0.15 * t), r, r, 'coat', 0.004);
      add(j('skirt'), s(0.06, 0.94), s(0.066, 0.9), 0.15, 0.148, 'coat', 0.02, 0.95, 0.86);
    },
    body: (add) => {
      add('chest', v(-0.11, 1.41), v(0.11, 1.41), 0.138, 0.138, 'coat', 0.05, 0.9);
      [[1.33, 0.188], [1.255, 0.189]].forEach(([y, r]) => add('chest', v(-0.03, y, 0.01), v(0.03, y, 0.01), r, r, 'coat', 0.005, 0.86));
      [[1.18, 0.185], [1.105, 0.18]].forEach(([y, r]) => add('spine', v(-0.02, y, 0.008), v(0.02, y, 0.008), r, r, 'coat', 0.005, 0.86));
      [[1.03, 0.179], [0.955, 0.178]].forEach(([y, r]) => add('hips', v(-0.02, y, 0.004), v(0.02, y, 0.004), r, r, 'coat', 0.005, 0.86));
      add('chest', v(-0.05, 1.5, -0.02), v(0.05, 1.5, -0.02), 0.092, 0.092, 'coat', 0.012);
      add('chest', v(0, 1.44, 0.135), v(0, 1.1, 0.162), 0.012, 0.012, 'coatDark', 0.004);
    },
  },
  torn: {
    sides: (add, s, j, side) => {
      if (side > 0) sleeve(add, s, j, 0.9, 'coatDark');
      else {
        // This sleeve came away at the elbow.
        add(j('arm'), s(0.165, 1.438), s(0.33, 1.29), 0.086, 0.078, 'coat', 0.05);
        add(j('arm'), s(0.3, 1.32), s(0.385, 1.235), 0.056, 0.05, 'under', 0.006);
        add(j('fore'), s(0.385, 1.235), s(0.54, 1.08), 0.05, 0.04, 'under', 0.02);
        add(j('arm'), s(0.35, 1.24, 0.03), s(0.37, 1.16, 0.03), 0.026, 0.008, 'coat', 0.01);
      }
      add(j('skirt'), s(0.062, 0.99), s(0.088, side > 0 ? 0.72 : 0.84, 0.004), 0.126, 0.138, 'coat', 0.05, 0.98, side > 0 ? 0.7 : 0.82);
      for (const [x, z, hem] of side > 0 ? [[0.17, 0.06, 0.6], [0.06, -0.12, 0.62]] : [[0.05, 0.12, 0.7], [0.17, -0.06, 0.74]]) add(j('skirt'), s(x, 0.84, z), s(x, hem, z), 0.04, 0.012, 'coat', 0.02);
    },
    body: (add) => {
      add('chest', v(-0.11, 1.4), v(0.11, 1.4), 0.13, 0.13, 'coat', 0.06, 0.86);
      add('chest', v(0, 1.32, 0.008), v(0, 1.2, 0.006), 0.168, 0.158, 'coat', 0.06, 0.86);
      add('spine', v(0, 1.18, 0.003), v(0, 1.04, 0), 0.154, 0.146, 'coat', 0.05, 0.86);
      add('hips', v(0, 1.0), v(0, 0.92), 0.15, 0.156, 'coat', 0.04, 0.86);
      add('chest', v(-0.05, 1.33, 0.095), v(-0.075, 1.17, 0.09), 0.062, 0.05, 'under', 0.004, 0.9);
      add('chest', v(0, 1.5, -0.06), v(0, 1.46, -0.1), 0.098, 0.09, 'coat', 0.03);
    },
  },
};

/** Nobody living has a face: something always covers it, or the hollow between hat and scarf is in shadow. The dead have theirs from deadFaces.ts. */
const HEADS: Record<Look['head'], (add: Add) => void> = {
  // Snug knitting with the edge turned up, over a head narrower than it is deep, and a neckerchief up past the nose.
  beanie: (add) => {
    add('head', v(0, 1.66, -0.014), v(0, 1.652, 0.02), 0.081, 0.079, 'dark', 0.02);
    add('head', v(0, 1.6, -0.004), v(0, 1.612, 0.026), 0.078, 0.074, 'scarf', 0.008);
    add('head', v(0, 1.632, 0.066), v(0, 1.59, 0.07), 0.036, 0.04, 'scarf', 0.02);
    add('head', v(-0.05, 1.628, 0.036), v(0.05, 1.628, 0.036), 0.038, 0.038, 'scarf', 0.014);
    add('head', v(0, 1.732, -0.022), v(0, 1.734, 0.006), 0.083, 0.081, 'hat', 0.008, 0.95);
    add('head', v(0, 1.768, -0.024), v(0, 1.79, -0.034), 0.064, 0.046, 'hat', 0.045);
    // The turned-up edge, level all round and standing a little proud.
    add('head', v(0, 1.694, -0.02), v(0, 1.694, 0.008), 0.0885, 0.0865, 'hat', 0.004, 0.95);
    add('head', v(0, 1.716, -0.02), v(0, 1.716, 0.008), 0.0895, 0.0875, 'hat', 0.005, 0.95);
  },
  hood: (add) => {
    add('head', v(0, 1.7, -0.03), v(0, 1.62, -0.03), 0.132, 0.122, 'coat', 0.03);
    add('head', v(0, 1.79, -0.06), v(0, 1.72, -0.1), 0.06, 0.085, 'coat', 0.05);
    add('head', v(0, 1.675, 0.03), v(0, 1.62, 0.03), 0.09, 0.084, 'dark', 0.004);
    add('head', v(-0.03, 1.59, 0.07), v(0.03, 1.588, 0.07), 0.05, 0.05, 'scarf', 0.006);
    for (let i = 0; i < 12; i++) {
      const at = (k: number) => { const a = (k / 12) * Math.PI * 2; return v(Math.sin(a) * 0.098, 1.665 + Math.cos(a) * 0.112, 0.085 - Math.max(0, Math.cos(a)) * 0.01); };
      add('head', at(i), at(i + 1), 0.03 + 0.004 * (i % 2), 0.031, 'fur', 0.006);
    }
  },
  trapper: (add) => {
    add('head', v(0, 1.67, 0.005), v(0, 1.63, 0.018), 0.09, 0.082, 'dark', 0.02);
    add('head', v(0, 1.6, 0.03), v(0, 1.622, 0.034), 0.087, 0.083, 'scarf', 0.006);
    add('head', v(-0.045, 1.637, 0.076), v(0.045, 1.63, 0.078), 0.03, 0.03, 'scarf', 0.012);
    add('head', v(0, 1.72, -0.015), v(0, 1.765, -0.02), 0.11, 0.095, 'hat', 0.01, 0.95);
    add('head', v(-0.055, 1.735, 0.088), v(0.055, 1.735, 0.088), 0.043, 0.043, 'fur', 0.006);
    add('head', v(-0.07, 1.68, -0.085), v(0.07, 1.68, -0.085), 0.056, 0.056, 'fur', 0.012);
    for (const s of [1, -1]) { add('head', v(0.103 * s, 1.72, 0.0), v(0.113 * s, 1.6, 0.012), 0.044, 0.038, 'fur', 0.01); add('head', v(0.113 * s, 1.58, 0.02), v(0.1 * s, 1.5, 0.06), 0.009, 0.007, 'hat', 0.004); }
  },
  balaclava: (add) => {
    add('head', v(0, 1.71, -0.005), v(0, 1.63, 0.012), 0.099, 0.09, 'hat', 0.02);
    add('head', v(0, 1.6, 0.045), v(0, 1.58, 0.03), 0.07, 0.085, 'hat', 0.02);
    add('head', v(-0.04, 1.672, 0.069), v(0.04, 1.672, 0.069), 0.03, 0.03, 'dark', 0.003);
    add('head', v(0, 1.735, 0), v(0, 1.75, -0.01), 0.101, 0.095, 'coatDark', 0.006);
  },
  bare: () => {},
  // A knitted hat, pulled askew.
  cap: (add) => {
    add('head', v(0.004, 1.752, -0.03), v(0.002, 1.75, 0.006), 0.079, 0.077, 'hat', 0.008);
    add('head', v(0.008, 1.785, -0.036), v(0.012, 1.8, -0.05), 0.058, 0.04, 'hat', 0.04);
    add('head', v(0.001, 1.728, -0.026), v(0.002, 1.732, 0.0), 0.0845, 0.0835, 'hat', 0.004, 0.96);
  },
  // A hood fallen half back off the forehead.
  cowl: (add) => {
    add('head', v(0, 1.715, -0.084), v(0, 1.64, -0.118), 0.106, 0.088, 'coat', 0.012, 1);
    add('head', v(0, 1.78, -0.07), v(0, 1.72, -0.12), 0.055, 0.08, 'coat', 0.05);
    for (let i = 0; i < 12; i++) {
      const at = (k: number) => { const a = (k / 12) * Math.PI * 2; return v(Math.sin(a) * 0.103, 1.677 + Math.cos(a) * (Math.cos(a) < 0 ? 0.155 : 0.116), 0.004 - Math.cos(a) * 0.014); };
      add('head', at(i), at(i + 1), 0.024 + 0.004 * (i % 2), 0.025, 'fur', 0.006);
    }
  },
  // The trapper's hat, one flap gone.
  flaps: (add) => {
    add('head', v(0, 1.752, -0.024), v(0, 1.78, -0.026), 0.092, 0.078, 'hat', 0.01, 0.95);
    add('head', v(-0.05, 1.758, 0.062), v(0.05, 1.752, 0.064), 0.031, 0.031, 'fur', 0.006);
    add('head', v(-0.062, 1.7, -0.088), v(0.062, 1.7, -0.088), 0.042, 0.042, 'fur', 0.012);
    add('head', v(0.09, 1.735, -0.012), v(0.1, 1.61, -0.004), 0.034, 0.03, 'fur', 0.01);
  },
  // Bandages wound round the crown, one end come loose.
  bands: (add) => {
    for (const [y0, y1, r] of [[1.752, 1.742, 0.0145], [1.735, 1.752, 0.013]]) for (let i = 0; i < 10; i++) {
      const at = (k: number) => { const a = (k / 10) * Math.PI * 2; return v(Math.sin(a) * 0.069, (y0 + y1) / 2 + Math.sin(a) * (y0 - y1) * 0.8, -0.012 + Math.cos(a) * 0.079); };
      add('head', at(i), at(i + 1), r, r, 'wrap', 0.002);
    }
    add('head', v(-0.066, 1.735, -0.05), v(-0.086, 1.62, -0.06), 0.013, 0.008, 'wrap', 0.006);
    add('head', v(-0.086, 1.62, -0.06), v(-0.094, 1.53, -0.045), 0.008, 0.005, 'wrap', 0.006);
  },
};

const SCARF = (add: Add) => {
  add('chest', v(0, 1.51, 0.02), v(0, 1.53, 0.025), 0.104, 0.1, 'scarf', 0.01);
  add('head', v(0, 1.558, 0.03), v(0, 1.572, 0.035), 0.091, 0.088, 'scarf', 0.008);
  add('scarf', v(0.03, 1.48, 0.12), v(0.045, 1.35, 0.172), 0.038, 0.036, 'scarf', 0.01, 0.8);
  add('scarfEnd', v(0.045, 1.33, 0.177), v(0.05, 1.19, 0.182), 0.036, 0.042, 'scarf', 0.01, 0.8);
};

/** Every shape that makes up a person dressed like this. */
export function dress(look: Look): Shape[] {
  const shapes: Shape[] = [], girth = GIRTH[look.build], colors = { ...PALETTE, ...look.colors };
  const adder = (scale: number): Add => (bone, a, b, ra, rb, color, blend = 0.03, flat = 1, hem = -Infinity) =>
    shapes.push({ leg: /^(thigh|shin|foot)/.test(bone) ? (bone.endsWith('L') ? 1 : -1) : undefined, bone: JOINT_NAMES.indexOf(bone), a, b, ra: ra * scale, rb: rb * scale, color: new Color(colors[color]), blend, flat, hem, finish: color === 'hat' ? 'knit' : color === 'coat' && look.coat === 'canvas' ? 'waxed' : color === 'coat' && look.coat === 'work' ? 'coat' : (color === 'coat' || color === 'coatDark') && look.coat !== 'canvas' && look.coat !== 'work' ? 'dyed' : undefined });
  const body = adder(girth.body), limb = adder(girth.limb), plain = adder(1);
  for (const side of [1, -1] as const) {
    const s = (x: number, y: number, z = 0) => v(x * side, y, z), j = (name: string) => `${name}${side > 0 ? 'L' : 'R'}` as JointName;
    LEGS[look.legs](limb, s, j, side);
    BOOTS[look.boots](plain, s, j, side);
    COATS[look.coat].sides((bone, ...rest) => (bone.startsWith('skirt') || bone === 'chest' ? body : limb)(bone, ...rest), s, j, side);
    HAND(plain, s, j, side);
  }
  COATS[look.coat].body(body);
  if (look.scarf) SCARF(plain);
  // What is left of the dead's necks shows.
  else if (look.face) plain('chest', v(0, 1.46, -0.005), v(0, 1.505, 0.0), 0.078, 0.064, 'under', 0.01);
  else plain('chest', v(0, 1.5, 0.005), v(0, 1.57, 0.012), 0.078, 0.07, 'under', 0.01);
  HEADS[look.head](plain);
  return shapes;
}
