import { Bone, Color, Group, Mesh, MeshStandardMaterial, Skeleton, SkinnedMesh, SphereGeometry, Vector3, type Object3D } from 'three';
import { createAxe } from '../items/axe';
import { createBackpack } from '../items/backpack';
import { createClothMaterial } from './clothMaterial';
import { sculpt, type Shape } from './sculpt';

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

/** Joint positions in the rest pose: facing +Z, left is +X, arms held 45 degrees out. */
const JOINTS = {
  hips: { at: v(0, 0.94), parent: null },
  spine: { at: v(0, 1.08), parent: 'hips' },
  chest: { at: v(0, 1.26), parent: 'spine' },
  head: { at: v(0, 1.53, 0.01), parent: 'chest' },
  thighL: { at: v(0.1, 0.9), parent: 'hips' },
  shinL: { at: v(0.1, 0.49), parent: 'thighL' },
  footL: { at: v(0.1, 0.09), parent: 'shinL' },
  thighR: { at: v(-0.1, 0.9), parent: 'hips' },
  shinR: { at: v(-0.1, 0.49), parent: 'thighR' },
  footR: { at: v(-0.1, 0.09), parent: 'shinR' },
  armL: { at: v(0.19, 1.43), parent: 'chest' },
  foreL: { at: v(0.385, 1.235), parent: 'armL' },
  handL: { at: v(0.565, 1.055), parent: 'foreL' },
  armR: { at: v(-0.19, 1.43), parent: 'chest' },
  foreR: { at: v(-0.385, 1.235), parent: 'armR' },
  handR: { at: v(-0.565, 1.055), parent: 'foreR' },
  // Loose things that lag behind the body.
  pack: { at: v(0, 1.4, -0.12), parent: 'chest' },
  scarf: { at: v(0.03, 1.47, 0.12), parent: 'chest' },
  scarfEnd: { at: v(0.045, 1.33, 0.165), parent: 'scarf' },
  skirtL: { at: v(0.08, 0.98), parent: 'hips' },
  skirtR: { at: v(-0.08, 0.98), parent: 'hips' },
} as const;

export type JointName = keyof typeof JOINTS;
const NAMES = Object.keys(JOINTS) as JointName[];

/** Outfit colours. Muted and worn, with the parka warm enough to find against snow. */
export const OUTFIT = {
  parka: 0x84583a, parkaDark: 0x573a28, fur: 0xa08c72, trousers: 0x57524a, boots: 0x54402f, sole: 0x2a2320,
  gloves: 0x463b32, skin: 0xb98468, beanie: 0x6d5f50, scarf: 0x6f7358, belt: 0x43463a,
  hair: 0x33241b, steel: 0x79828a, patch: 0x6e6657, lining: 0xb39d7c,
};

export const LEG = { thigh: 0.41, shin: 0.4, ankle: 0.09, hipWidth: 0.1 };

export interface Rig {
  object: Group;
  /** Held in the right hand; the Animator places it. */
  axe: Group;
  /** Set while something is held in both arms. */
  load: Object3D | null;
  /** Hidden until found. */
  backpack: Group;
  bones: Record<JointName, Bone>;
}

function outfitShapes(): Shape[] {
  const shapes: Shape[] = [];
  const add = (bone: JointName, a: Vector3, b: Vector3, ra: number, rb: number, color: keyof typeof OUTFIT, blend = 0.03, flat = 1, hem = -Infinity) =>
    shapes.push({ bone: NAMES.indexOf(bone), a, b, ra, rb, color: new Color(OUTFIT[color]), blend, flat, hem });

  for (const [side, thigh, shin, foot, arm, fore, hand, skirt] of [
    [1, 'thighL', 'shinL', 'footL', 'armL', 'foreL', 'handL', 'skirtL'],
    [-1, 'thighR', 'shinR', 'footR', 'armR', 'foreR', 'handR', 'skirtR'],
  ] as const) {
    const s = (x: number, y: number, z = 0) => v(x * side, y, z);
    // Loose trousers bunched over tall laced boots.
    add(thigh, s(0.092, 0.88), s(0.1, 0.53, 0.012), 0.103, 0.077, 'trousers');
    add(shin, s(0.1, 0.51, 0.01), s(0.1, 0.34, -0.005), 0.076, 0.074, 'trousers');
    add(thigh, s(0.1, 0.56, 0.055), s(0.1, 0.51, 0.055), 0.038, 0.036, 'patch', 0.012);
    add(shin, s(0.1, 0.33, -0.005), s(0.1, 0.12), 0.07, 0.06, 'boots', 0.01);
    add(shin, s(0.1, 0.335, -0.005), s(0.1, 0.325, -0.005), 0.08, 0.08, 'lining', 0.008);
    for (const y of [0.17, 0.215, 0.26]) add(shin, s(0.078, y, 0.057), s(0.122, y, 0.057), 0.011, 0.011, 'lining', 0.004);
    add(foot, s(0.1, 0.08, -0.025), s(0.107, 0.062, 0.145), 0.06, 0.052, 'boots', 0.03);
    add(foot, s(0.1, 0.03, -0.035), s(0.107, 0.028, 0.155), 0.052, 0.048, 'sole', 0.008);

    add(arm, s(0.17, 1.43), s(0.385, 1.235), 0.086, 0.069, 'parka', 0.05);
    add(arm, s(0.31, 1.31), s(0.33, 1.29), 0.077, 0.074, 'parka', 0.03);
    add(fore, s(0.385, 1.235), s(0.53, 1.09), 0.071, 0.058, 'parka', 0.03);
    add(fore, s(0.4, 1.2, -0.035), s(0.425, 1.18, -0.035), 0.042, 0.042, 'patch', 0.01);
    add(fore, s(0.525, 1.095), s(0.542, 1.078), 0.066, 0.066, 'lining', 0.01);
    add(hand, s(0.56, 1.06), s(0.615, 1.0, 0.005), 0.046, 0.044, 'gloves', 0.015);
    add(hand, s(0.615, 1.0, 0.01), s(0.648, 0.955, 0.03), 0.04, 0.028, 'gloves', 0.02);
    add(hand, s(0.585, 1.045, 0.03), s(0.61, 0.995, 0.062), 0.02, 0.017, 'gloves', 0.015);

    // Coat tails: each side swings with its own leg.
    add(skirt, s(0.065, 0.99, 0.0), s(0.092, 0.75, 0.004), 0.132, 0.14, 'parka', 0.05, 0.98, 0.69);
    add(skirt, s(0.092, 0.75, 0.004), s(0.092, 0.74, 0.004), 0.143, 0.143, 'parka', 0.01, 0.98, 0.69);
    add(skirt, s(0.115, 0.92, 0.1), s(0.12, 0.85, 0.105), 0.052, 0.055, 'parka', 0.008, 0.7);
    add(skirt, s(0.115, 0.945, 0.108), s(0.12, 0.935, 0.108), 0.056, 0.056, 'parkaDark', 0.006, 0.7);

    // Collar fur, jaw and hair.
    add('chest', s(0.13, 1.5, -0.03), s(0.07, 1.475, 0.1), 0.05, 0.036, 'fur', 0.02);
    add('head', s(0.03, 1.605, 0.045), s(0.055, 1.64, 0.02), 0.05, 0.045, 'skin', 0.03);
    add('head', s(0.09, 1.66, -0.005), s(0.085, 1.62, -0.01), 0.022, 0.018, 'hair', 0.015);
    add('head', s(0.022, 1.677, 0.1), s(0.05, 1.676, 0.088), 0.0085, 0.006, 'hair', 0.006);
  }

  // Parka body, broad at the shoulders and drawn in by the belt.
  add('chest', v(-0.1, 1.39), v(0.1, 1.39), 0.142, 0.142, 'parka', 0.06, 0.88);
  add('chest', v(0, 1.32, 0.012), v(0, 1.22, 0.012), 0.178, 0.17, 'parka', 0.06, 0.88);
  add('spine', v(0, 1.18, 0.005), v(0, 1.06, 0.005), 0.168, 0.158, 'parka', 0.05, 0.88);
  add('hips', v(0, 1.0), v(0, 0.92), 0.166, 0.17, 'parka', 0.04, 0.88);
  add('spine', v(0, 1.05, 0.005), v(0, 1.04, 0.005), 0.171, 0.171, 'belt', 0.006, 0.88);
  add('spine', v(-0.02, 1.045, 0.15), v(0.02, 1.045, 0.15), 0.021, 0.021, 'steel', 0.004, 0.7);
  add('chest', v(0.015, 1.42, 0.14), v(0.015, 1.1, 0.152), 0.013, 0.013, 'parkaDark', 0.006);

  // Lowered hood trimmed with fur, and a scarf wound twice.
  add('chest', v(0, 1.5, -0.08), v(0, 1.45, -0.135), 0.112, 0.1, 'parka', 0.03);
  add('chest', v(-0.12, 1.535, -0.07), v(0.12, 1.535, -0.07), 0.05, 0.05, 'fur', 0.02);
  add('chest', v(0, 1.505, 0.02), v(0, 1.52, 0.025), 0.1, 0.098, 'scarf', 0.012);
  add('head', v(0, 1.555, 0.03), v(0, 1.565, 0.035), 0.083, 0.08, 'scarf', 0.01);
  add('scarf', v(0.03, 1.48, 0.115), v(0.045, 1.35, 0.17), 0.036, 0.034, 'scarf', 0.012, 0.8);
  add('scarfEnd', v(0.045, 1.33, 0.175), v(0.05, 1.2, 0.18), 0.034, 0.038, 'scarf', 0.012, 0.8);

  // Head: a real jaw and nose, short beard, ribbed beanie with a turned-up brim.
  add('head', v(0, 1.67, 0.005), v(0, 1.64, 0.02), 0.092, 0.083, 'skin', 0.02);
  add('head', v(0, 1.606, 0.06), v(0, 1.6, 0.065), 0.052, 0.048, 'hair', 0.02);
  add('head', v(0, 1.66, 0.103), v(0, 1.636, 0.118), 0.011, 0.016, 'skin', 0.016);
  add('head', v(0, 1.66, -0.05), v(0, 1.6, -0.05), 0.07, 0.055, 'hair', 0.02);
  add('head', v(0, 1.72, -0.008), v(0, 1.745, -0.018), 0.102, 0.088, 'beanie', 0.01);
  add('head', v(0, 1.702, 0.002), v(0, 1.716, 0), 0.111, 0.11, 'beanie', 0.006);
  add('head', v(0, 1.835, -0.02), v(0, 1.84, -0.02), 0.026, 0.026, 'fur', 0.008);
  return shapes;
}

/** Build the default playable character. */
export function createSurvivor(): Rig {
  const bones = {} as Record<JointName, Bone>;
  for (const name of NAMES) {
    const { at, parent } = JOINTS[name];
    const bone = new Bone();
    bone.name = name;
    bone.position.copy(at);
    if (parent) {
      bone.position.sub(JOINTS[parent].at);
      bones[parent].add(bone);
    }
    bones[name] = bone;
  }

  const material = createClothMaterial();
  const mesh = new SkinnedMesh(sculpt(outfitShapes(), NAMES.length, 0.014), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.add(bones.hips);
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(NAMES.map((n) => bones[n])));

  const eyeMaterial = new MeshStandardMaterial({ color: 0x14100e, roughness: 0.3 });
  for (const x of [-0.034, 0.034]) {
    const eye = new Mesh(new SphereGeometry(0.0095, 8, 6), eyeMaterial);
    eye.position.set(x, 0.127, 0.0925);
    bones.head.add(eye);
  }

  const axe = createAxe();
  bones.chest.add(axe);
  const backpack = createBackpack(true);
  backpack.visible = false;
  bones.pack.add(backpack);

  const object = new Group();
  object.add(mesh);
  return { object, bones, axe, backpack, load: null };
}
