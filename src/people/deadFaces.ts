import { Color, Vector3 } from 'three';
import type { Shape } from './sculpt';
import { JOINT_NAMES } from './skeleton';

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

export type FaceName = 'torn' | 'gnawed' | 'swollen' | 'cleft' | 'flayed';
/** A chunk still clinging to the bone: raw meat, or grey skin with a raw edge. `at` is metres round from the nose (left is +) and up from the ground. One or two to a face, or it turns to noise. */
export interface Chunk { at: [number, number]; size: [number, number]; turn?: number; of: 'meat' | 'skin' }
export interface Face {
  /** On his left and right. */
  eyes: ['milky' | 'red' | 'gone', 'milky' | 'red' | 'gone'];
  /** How wide the mouth is, in metres either side, and how far the jaw has slipped aside. */
  mouth: number; aside: number;
  /** `gone` is the share missing, `long` how far the gums have drawn back. */
  teeth: { gone: number; long: number };
  /** Strands of hair left. */
  hair: number;
  ice?: boolean;
  bone: number;
  /** How many runs of blood come down from the crown. */
  blood: number;
  chunks: Chunk[];
  /** Split from the crown to the eye. */
  split?: boolean;
  /** Whatever is wrong with the shape of it. */
  shapes?(add: Add): void;
}
type Tone = keyof typeof TONES;
type Add = (bone: 'head' | 'jaw', a: Vector3, b: Vector3, ra: number, rb: number, tone?: Tone, blend?: number, flat?: number, carve?: boolean) => void;
/** What the painted skin is multiplied by. */
const TONES = { skin: 0xffffff, deep: 0x8a4a44, throat: 0x3a1512 };

/** Every face the dead have. Add one here, name it in a look in looks.ts, and it is sculpted, painted and used. */
export const FACES: Record<FaceName, Face> = {
  // One cheek still on, hanging in rags off the jaw, and a flap of scalp.
  torn: {
    eyes: ['milky', 'gone'], mouth: 0.027, aside: -0.004, teeth: { gone: 0.12, long: 0.7 }, hair: 16, bone: 0x8f836a, blood: 7,
    chunks: [{ at: [-0.072, 1.632], size: [0.027, 0.036], turn: 0.2, of: 'meat' }, { at: [0.032, 1.738], size: [0.03, 0.018], turn: -0.2, of: 'skin' }],
    shapes: (add) => {
      add('head', v(-0.059, 1.652, 0.042), v(-0.054, 1.612, 0.044), 0.0125, 0.0135, 'skin', 0.005);
      add('head', v(0.012, 1.742, 0.063), v(0.034, 1.73, 0.056), 0.012, 0.012, 'skin', 0.003);
      add('jaw', v(-0.049, 1.585, 0.034), v(-0.054, 1.545, 0.04), 0.0095, 0.005, 'skin', 0.007, 0.6);
    },
  },
  // Picked almost clean, and frozen.
  gnawed: {
    eyes: ['milky', 'milky'], mouth: 0.031, aside: 0, teeth: { gone: 0.06, long: 1 }, hair: 6, ice: true, bone: 0x8f8f84, blood: 5,
    chunks: [{ at: [0.075, 1.588], size: [0.026, 0.024], of: 'meat' }],
    shapes: (add) => add('jaw', v(0.052, 1.6, 0.03), v(0.043, 1.577, 0.042), 0.0145, 0.014, 'skin', 0.005),
  },
  // The brow and the other cheek are still on it, and have swollen.
  swollen: {
    eyes: ['red', 'milky'], mouth: 0.027, aside: 0.009, teeth: { gone: 0.3, long: 0.5 }, hair: 8, bone: 0x877e63, blood: 5,
    chunks: [{ at: [0.056, 1.727], size: [0.034, 0.03], of: 'skin' }, { at: [-0.067, 1.63], size: [0.03, 0.034], of: 'meat' }],
    shapes: (add) => { add('head', v(0.044, 1.73, 0.046), v(0.046, 1.724, 0.046), 0.0235, 0.0235, 'skin', 0.008); add('head', v(-0.054, 1.634, 0.048), v(-0.054, 1.626, 0.048), 0.0215, 0.0215, 'skin', 0.008); },
  },
  // Somebody tried with an axe. The skull is split from the crown to the eye, and it got up again.
  cleft: {
    eyes: ['gone', 'milky'], mouth: 0.026, aside: 0.005, teeth: { gone: 0.2, long: 0.7 }, hair: 10, bone: 0x90846e, blood: 9, split: true,
    chunks: [{ at: [-0.074, 1.62], size: [0.026, 0.034], turn: -0.2, of: 'skin' }],
    shapes: (add) => {
      add('head', v(-0.058, 1.645, 0.04), v(-0.053, 1.608, 0.042), 0.0125, 0.013, 'skin', 0.005);
      // Two edges of bone standing proud, and the gash between them.
      add('head', v(0.012, 1.782, 0.0), v(0.022, 1.705, 0.082), 0.0065, 0.0055, 'skin', 0.006);
      add('head', v(0.044, 1.774, 0.0), v(0.047, 1.708, 0.07), 0.0065, 0.0055, 'skin', 0.006);
      add('head', v(0.027, 1.795, -0.01), v(0.032, 1.735, 0.08), 0.0115, 0.0105, 'throat', 0.003, 1, true);
      add('head', v(0.032, 1.735, 0.08), v(0.035, 1.688, 0.094), 0.0105, 0.009, 'throat', 0.003, 1, true);
    },
  },
  // One side is bare bone. The other is all still muscle.
  flayed: {
    eyes: ['red', 'milky'], mouth: 0.028, aside: 0.002, teeth: { gone: 0.08, long: 0.8 }, hair: 10, bone: 0x8a7f68, blood: 6,
    chunks: [{ at: [0.075, 1.655], size: [0.046, 0.078], turn: 0.12, of: 'meat' }],
    shapes: (add) => {
      add('head', v(0.059, 1.655, 0.04), v(0.052, 1.608, 0.042), 0.0135, 0.014, 'skin', 0.008);
      add('head', v(0.05, 1.735, 0.034), v(0.064, 1.7, 0.032), 0.0165, 0.0135, 'skin', 0.008);
    },
  },
};
export const FACE_NAMES = Object.keys(FACES) as FaceName[];

/** Where the eyes are, and how big. The painted ones have to land on these. */
export const EYE = { x: 0.0325, y: 1.679, z: 0.058, r: 0.0125 };
/** The line where the jaw parts from the rest. */
export const MOUTH = { y: 1.602, hinge: 1.622 };

/** Where the nose was. */
export const NOSE = { y: 1.65, high: 0.0155 };

/** A skull, and then whatever is left on this one. */
export function faceShapes(name: FaceName): Shape[] {
  const f = FACES[name], out: Shape[] = [], tones = Object.fromEntries(Object.entries(TONES).map(([k, hex]) => [k, new Color(hex)])) as Record<Tone, Color>;
  const add: Add = (bone, a, b, ra, rb, tone = 'skin', blend = 0.014, flat = 1, carve = false) => {
    const aside = bone === 'jaw' ? f.aside : 0;
    out.push({ bone: JOINT_NAMES.indexOf(bone), a: a.clone().setX(a.x + aside), b: b.clone().setX(b.x + aside), ra, rb, color: tones[tone], blend, flat, hem: -Infinity, carve });
  };
  add('head', v(0, 1.717, -0.03), v(0, 1.708, 0.01), 0.077, 0.0715, 'skin', 0.02);
  add('head', v(0, 1.685, -0.045), v(0, 1.655, -0.03), 0.064, 0.052, 'skin', 0.03);
  add('head', v(0, 1.67, 0.02), v(0, 1.64, 0.03), 0.057, 0.045, 'skin', 0.025);
  add('head', v(-0.02, 1.625, 0.046), v(0.02, 1.625, 0.046), 0.036, 0.036, 'skin', 0.02);
  // The neck, wasted down to its cords.
  add('head', v(0, 1.6, -0.03), v(0, 1.48, -0.012), 0.044, 0.05, 'skin', 0.03);
  add('head', v(0, 1.555, 0.012), v(0, 1.49, 0.024), 0.013, 0.014, 'skin', 0.016);
  for (const s of [1, -1]) {
    add('head', v(0.044 * s, 1.6, -0.022), v(0.013 * s, 1.49, 0.032), 0.0085, 0.0075, 'skin', 0.008);
    // Brow and cheekbone.
    add('head', v(0.006 * s, 1.6985, 0.0815), v(0.048 * s, 1.705, 0.057), 0.0095, 0.0095, 'skin', 0.01);
    add('head', v(0.038 * s, 1.6525, 0.067), v(0.067 * s, 1.66, 0.024), 0.0115, 0.0085, 'skin', 0.009);
    // The hollows: temple, cheek and eye.
    add('head', v(0.083 * s, 1.708, 0.045), v(0.081 * s, 1.693, 0.034), 0.018, 0.016, 'skin', 0.012, 1, true);
    add('head', v(0.071 * s, 1.625, 0.066), v(0.076 * s, 1.61, 0.034), 0.0235, 0.0235, 'skin', 0.008, 1, true);
    add('head', v(EYE.x * s, EYE.y, 0.09), v(EYE.x * s, EYE.y, 0.058), 0.0205, 0.0175, 'throat', 0.004, 1, true);
    if (f.eyes[s > 0 ? 0 : 1] !== 'gone') add('head', v(EYE.x * s, EYE.y, EYE.z), v(EYE.x * s, EYE.y, EYE.z), EYE.r, EYE.r, 'skin', 0.001);
    else add('head', v(EYE.x * s, EYE.y, 0.07), v(EYE.x * 0.85 * s, EYE.y, 0.042), 0.0135, 0.0105, 'throat', 0.003, 1, true);
    add('jaw', v(0.055 * s, 1.612, 0.004), v(0.046 * s, 1.58, 0.022), 0.0125, 0.0125, 'skin', 0.014);
    add('jaw', v(0.046 * s, 1.58, 0.022), v(0.015 * s, 1.5675, 0.074), 0.0125, 0.0125, 'skin', 0.012);
  }
  // The stub of the nose, and the hole under it.
  add('head', v(0, 1.692, 0.083), v(0, 1.671, 0.0895), 0.0075, 0.006, 'skin', 0.006);
  for (const s of [1, -1]) add('head', v(0.0055 * s, NOSE.y - 0.006, 0.096), v(0.0025 * s, NOSE.y + 0.011, 0.09), 0.0075, 0.0055, 'throat', 0.002, 1, true);
  add('jaw', v(-0.011, 1.5685, 0.079), v(0.011, 1.5685, 0.079), 0.0125, 0.0125, 'skin', 0.012);
  add('jaw', v(0, 1.583, 0.035), v(0, 1.575, 0.05), 0.029, 0.026, 'skin', 0.02);
  const w = f.mouth, lip = 0.0135;
  add('head', v(-w, MOUTH.y, 0.086), v(w, MOUTH.y, 0.086), lip, lip, 'throat', 0.004, 1, true);
  add('head', v(-w * 0.72, MOUTH.y, 0.066), v(w * 0.72, MOUTH.y, 0.066), 0.0145, 0.0145, 'throat', 0.004, 1, true);
  add('head', v(0, MOUTH.y + 0.001, 0.055), v(0, 1.6, 0.02), 0.019, 0.013, 'throat', 0.004, 1, true);
  // A tongue, gone thick and dark.
  add('jaw', v(0.002, 1.591, 0.03), v(0.004, 1.5925, 0.071), 0.0095, 0.0075, 'deep', 0.002, 1);
  f.shapes?.(add);
  return out;
}
