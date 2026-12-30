import { Color, Vector3 } from 'three';
import type { Shape } from './sculpt';
import { JOINT_NAMES } from './skeleton';

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

export type FaceName = 'torn' | 'gnawed' | 'swollen' | 'cleft' | 'flayed';
/** Painted on: raw flesh, bare bone, a black hole or dead black skin, with a ragged edge. `at` is metres round from the nose (left is +) and up from the ground. */
export interface Tear { at: [number, number]; size: [number, number]; turn?: number; shows: 'flesh' | 'bone' | 'hole' | 'rot' }
export interface Face {
  /** On his left and right. */
  eyes: ['milky' | 'red' | 'gone', 'milky' | 'red' | 'gone'];
  nose: boolean;
  /** How wide the mouth is, in metres either side, and how far the jaw has slipped aside. */
  mouth: number; aside: number;
  /** `gone` is the share missing, `long` how far the gums have drawn back. */
  teeth: { gone: number; long: number };
  /** Strands of hair left. */
  hair: number;
  ice?: boolean;
  /** 0 to 1 each, but for the colours. */
  skin: { pale: number; livid: number; veins: number; peel: number; sores: number; blood: number; stubble: number };
  tears: Tear[];
  /** Whatever is wrong with the shape of it. */
  shapes?(add: Add): void;
}
type Tone = keyof typeof TONES;
type Add = (bone: 'head' | 'jaw', a: Vector3, b: Vector3, ra: number, rb: number, tone?: Tone, blend?: number, flat?: number, carve?: boolean) => void;
/** What the painted skin is multiplied by. */
const TONES = { skin: 0xffffff, deep: 0x8a4a44, throat: 0x3a1512, meat: 0xd88a80 };

/** Every face the dead have. Add one here, name it in a look in looks.ts, and it is sculpted, painted and used. */
export const FACES: Record<FaceName, Face> = {
  // One cheek ripped open to the back teeth, with what came away hanging off the jaw.
  torn: {
    eyes: ['milky', 'gone'], nose: true, mouth: 0.024, aside: -0.004, teeth: { gone: 0.15, long: 0.3 }, hair: 34,
    skin: { pale: 0x8f9384, livid: 0x5c4a56, veins: 0.7, peel: 0.45, sores: 9, blood: 0.9, stubble: 0.5 },
    tears: [{ at: [-0.062, 1.612], size: [0.034, 0.021], turn: 0.35, shows: 'flesh' }, { at: [-0.04, 1.71], size: [0.012, 0.026], turn: -0.5, shows: 'flesh' }, { at: [0.05, 1.735], size: [0.022, 0.012], turn: 0.3, shows: 'bone' }],
    shapes: (add) => {
      add('head', v(-0.05, 1.612, 0.062), v(-0.064, 1.62, 0.036), 0.0125, 0.0105, 'throat', 0.004, 1, true);
      add('jaw', v(-0.046, 1.585, 0.03), v(-0.053, 1.545, 0.04), 0.0095, 0.005, 'meat', 0.007, 0.6);
      add('jaw', v(-0.034, 1.58, 0.052), v(-0.04, 1.548, 0.061), 0.0075, 0.0035, 'meat', 0.006);
    },
  },
  // Nose and lips eaten off by the frost, so that it always grins.
  gnawed: {
    eyes: ['milky', 'milky'], nose: false, mouth: 0.031, aside: 0, teeth: { gone: 0.08, long: 1 }, hair: 10, ice: true,
    skin: { pale: 0x8b939a, livid: 0x4a4658, veins: 0.9, peel: 0.6, sores: 4, blood: 0.35, stubble: 0.8 },
    tears: [{ at: [0, 1.648], size: [0.02, 0.022], shows: 'hole' }, { at: [0, 1.604], size: [0.045, 0.024], shows: 'flesh' }, { at: [0.066, 1.655], size: [0.024, 0.018], turn: 0.4, shows: 'rot' }, { at: [-0.055, 1.642], size: [0.018, 0.026], turn: 0.2, shows: 'rot' }, { at: [0.02, 1.572], size: [0.02, 0.011], shows: 'rot' }],
    shapes: (add) => {
      add('head', v(-0.0055, 1.645, 0.096), v(-0.003, 1.661, 0.09), 0.0075, 0.0055, 'throat', 0.003, 1, true);
      add('head', v(0.0055, 1.645, 0.096), v(0.003, 1.661, 0.09), 0.0075, 0.0055, 'throat', 0.003, 1, true);
    },
  },
  // Bloated and boiling, one eye squeezed out of its socket and the jaw hanging off to a side.
  swollen: {
    eyes: ['red', 'milky'], nose: true, mouth: 0.025, aside: 0.013, teeth: { gone: 0.4, long: 0.1 }, hair: 8,
    skin: { pale: 0x969471, livid: 0x5b5f45, veins: 1, peel: 0.2, sores: 34, blood: 0.5, stubble: 0.2 },
    tears: [{ at: [-0.052, 1.628], size: [0.013, 0.01], shows: 'flesh' }, { at: [0.03, 1.732], size: [0.012, 0.009], shows: 'hole' }],
    shapes: (add) => {
      for (const [x, y, z, r] of [[0.05, 1.735, 0.052, 0.023], [0.062, 1.708, 0.05, 0.015], [-0.056, 1.632, 0.058, 0.023], [-0.066, 1.655, 0.04, 0.015], [-0.03, 1.738, 0.074, 0.009], [0.012, 1.742, 0.078, 0.0065], [-0.042, 1.612, 0.077, 0.007], [0.064, 1.64, 0.046, 0.012], [0.052, 1.628, 0.07, 0.007], [-0.012, 1.722, 0.086, 0.005]])
        add('head', v(x, y, z), v(x, y - 0.002, z), r, r, 'skin', 0.007);
      for (const [x, y, z, r] of [[0.055, 1.575, 0.045, 0.02], [0.035, 1.556, 0.068, 0.011], [-0.03, 1.563, 0.06, 0.014], [0.0, 1.543, 0.045, 0.024]]) add('jaw', v(x, y, z), v(x, y - 0.002, z), r, r, 'skin', 0.01);
      // The eye that has come forward.
      add('head', v(0.034, 1.676, 0.081), v(0.0345, 1.674, 0.085), 0.0155, 0.0155, 'skin', 0.002);
      add('head', v(-0.02, 1.617, 0.095), v(0.02, 1.617, 0.095), 0.0075, 0.0075, 'skin', 0.005);
    },
  },
  // Somebody tried with an axe. The skull is split from the crown to the eye, and it got up again.
  cleft: {
    eyes: ['gone', 'milky'], nose: true, mouth: 0.023, aside: 0.005, teeth: { gone: 0.25, long: 0.5 }, hair: 26,
    skin: { pale: 0x9a8f86, livid: 0x64505a, veins: 0.6, peel: 0.35, sores: 8, blood: 1, stubble: 0.3 },
    tears: [{ at: [0.031, 1.728], size: [0.0165, 0.062], turn: -0.1, shows: 'bone' }, { at: [0.029, 1.73], size: [0.0085, 0.058], turn: -0.1, shows: 'hole' }, { at: [0.044, 1.645], size: [0.008, 0.026], turn: 0.25, shows: 'flesh' }, { at: [-0.06, 1.7], size: [0.02, 0.013], turn: 0.8, shows: 'flesh' }],
    shapes: (add) => {
      // Two edges of bone standing proud, and the gash between them.
      add('head', v(0.012, 1.782, 0.0), v(0.022, 1.705, 0.082), 0.0065, 0.0055, 'skin', 0.006);
      add('head', v(0.044, 1.774, 0.0), v(0.047, 1.708, 0.07), 0.0065, 0.0055, 'skin', 0.006);
      add('head', v(0.027, 1.795, -0.01), v(0.032, 1.735, 0.08), 0.0115, 0.0105, 'throat', 0.003, 1, true);
      add('head', v(0.032, 1.735, 0.08), v(0.035, 1.688, 0.094), 0.0105, 0.009, 'throat', 0.003, 1, true);
    },
  },
  // The skin is gone from half of it: muscle, cheekbone, and an eye that cannot close.
  flayed: {
    eyes: ['red', 'milky'], nose: true, mouth: 0.026, aside: 0.002, teeth: { gone: 0.1, long: 0.7 }, hair: 22,
    skin: { pale: 0x8d8a80, livid: 0x54434c, veins: 0.8, peel: 0.5, sores: 6, blood: 0.8, stubble: 0.6 },
    tears: [{ at: [0.063, 1.655], size: [0.06, 0.082], turn: 0.12, shows: 'flesh' }, { at: [0.056, 1.661], size: [0.021, 0.0085], turn: 0.25, shows: 'bone' }, { at: [0.052, 1.576], size: [0.028, 0.0075], turn: 0.3, shows: 'bone' }, { at: [0.046, 1.728], size: [0.018, 0.02], shows: 'bone' }, { at: [-0.045, 1.6], size: [0.01, 0.018], turn: 0.4, shows: 'flesh' }],
    shapes: (add) => {
      add('head', v(0.047, 1.632, 0.07), v(0.061, 1.642, 0.036), 0.012, 0.012, 'deep', 0.006, 1, true);
      // Cords of the cheek, from bone to jaw.
      for (const [x, z] of [[0.052, 0.058], [0.0585, 0.046], [0.064, 0.033]]) add('head', v(x, 1.655, z), v(x - 0.005, 1.6, z - 0.002), 0.0038, 0.0034, 'meat', 0.002);
      // The edge of what skin is left, curling away.
      add('head', v(0.008, 1.735, 0.081), v(0.014, 1.705, 0.09), 0.0035, 0.003, 'skin', 0.003);
      add('head', v(0.0, 1.575, 0.09), v(0.022, 1.553, 0.074), 0.0045, 0.0035, 'skin', 0.004);
    },
  },
};
export const FACE_NAMES = Object.keys(FACES) as FaceName[];

/** Where the eyes are, and how big. The painted ones have to land on these. */
export const EYE = { x: 0.0325, y: 1.679, z: 0.0665, r: 0.0148 };
/** The line where the jaw parts from the rest. */
export const MOUTH = { y: 1.602, hinge: 1.622 };

/** A gaunt head, a little past dying, and then whatever is wrong with this one. */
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
    // Brow, cheekbone and ear.
    add('head', v(0.006 * s, 1.694, 0.0835), v(0.046 * s, 1.703, 0.059), 0.0095, 0.0095, 'skin', 0.012);
    add('head', v(0.041 * s, 1.655, 0.066), v(0.064 * s, 1.662, 0.026), 0.0115, 0.0095, 'skin', 0.012);
    add('head', v(0.075 * s, 1.687, -0.014), v(0.076 * s, 1.652, -0.004), 0.0115, 0.0075, 'skin', 0.004);
    add('head', v(0.081 * s, 1.679, -0.004), v(0.08 * s, 1.664, 0), 0.005, 0.004, 'deep', 0.004, 1, true);
    // The hollows: temple, cheek and eye.
    add('head', v(0.083 * s, 1.708, 0.045), v(0.081 * s, 1.693, 0.034), 0.016, 0.014, 'skin', 0.016, 1, true);
    add('head', v(0.071 * s, 1.628, 0.064), v(0.076 * s, 1.61, 0.036), 0.0185, 0.0185, 'skin', 0.014, 1, true);
    add('head', v(EYE.x * s, 1.679, 0.088), v(EYE.x * s, EYE.y, 0.066), 0.0165, 0.0165, 'deep', 0.006, 1, true);
    if (f.eyes[s > 0 ? 0 : 1] !== 'gone') {
      add('head', v(EYE.x * s, EYE.y, EYE.z), v(EYE.x * s, EYE.y, EYE.z), EYE.r, EYE.r, 'skin', 0.001);
      // A drooping lid, and a bag under it.
      add('head', v((EYE.x - 0.012) * s, 1.6885, 0.079), v((EYE.x + 0.014) * s, 1.6865, 0.0705), 0.0056, 0.0054, 'skin', 0.004);
      add('head', v((EYE.x - 0.011) * s, 1.6655, 0.078), v((EYE.x + 0.012) * s, 1.667, 0.07), 0.004, 0.0042, 'skin', 0.005);
    } else add('head', v(EYE.x * s, 1.679, 0.075), v(EYE.x * 0.85 * s, 1.679, 0.045), 0.0135, 0.0105, 'throat', 0.003, 1, true);
    add('jaw', v(0.055 * s, 1.612, 0.004), v(0.046 * s, 1.58, 0.022), 0.0125, 0.0125, 'skin', 0.014);
    add('jaw', v(0.046 * s, 1.58, 0.022), v(0.015 * s, 1.5675, 0.074), 0.0125, 0.0125, 'skin', 0.012);
  }
  if (f.nose) {
    add('head', v(0, 1.688, 0.0835), v(0.0015, 1.65, 0.1025), 0.0082, 0.0105, 'skin', 0.009);
    for (const s of [1, -1]) { add('head', v(0.0125 * s, 1.645, 0.0945), v(0.0125 * s, 1.648, 0.0915), 0.0072, 0.0072, 'skin', 0.005); add('head', v(0.0068 * s, 1.6365, 0.0995), v(0.006 * s, 1.647, 0.095), 0.0043, 0.003, 'throat', 0.001, 1, true); }
  }
  add('jaw', v(-0.011, 1.5685, 0.079), v(0.011, 1.5685, 0.079), 0.0125, 0.0125, 'skin', 0.012);
  add('jaw', v(0, 1.583, 0.035), v(0, 1.575, 0.05), 0.029, 0.026, 'skin', 0.02);
  const w = f.mouth, lip = f.teeth.long > 0.9 ? 0.0145 : 0.0105;
  add('head', v(-w, MOUTH.y, 0.086), v(w, MOUTH.y, 0.086), lip, lip, 'throat', 0.004, 1, true);
  add('head', v(-w * 0.72, MOUTH.y, 0.066), v(w * 0.72, MOUTH.y, 0.066), 0.0145, 0.0145, 'throat', 0.004, 1, true);
  add('head', v(0, MOUTH.y + 0.001, 0.055), v(0, 1.6, 0.02), 0.019, 0.013, 'throat', 0.004, 1, true);
  // A tongue, gone thick and dark.
  add('jaw', v(0.002, 1.591, 0.03), v(0.004, 1.5925, 0.071), 0.0095, 0.0075, 'deep', 0.002, 1);
  f.shapes?.(add);
  return out;
}
