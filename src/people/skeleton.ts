import { Bone, Vector3, type Group, type Object3D } from 'three';

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

/** Joint positions in the rest pose: facing +Z, left is +X, arms held 45 degrees out. Everyone on two legs shares them. */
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
export type Bones = Record<JointName, Bone>;
export const JOINT_NAMES = Object.keys(JOINTS) as JointName[];
/** Where a joint is on a body at rest. */
export const restOf = (name: JointName): Vector3 => JOINTS[name].at.clone();
export const LEG = { thigh: 0.41, shin: 0.4, ankle: 0.09, hipWidth: 0.1 };

export interface Rig {
  object: Group;
  /** Set while something is held in both arms. */
  load: Object3D | null;
  /** Hidden until found. */
  backpack: Group;
  bones: Bones;
}

export function createBones(): Bones {
  const bones = {} as Bones;
  for (const name of JOINT_NAMES) {
    const { at, parent } = JOINTS[name], bone = new Bone();
    bone.name = name;
    bone.position.copy(at);
    if (parent) { bone.position.sub(JOINTS[parent].at); bones[parent].add(bone); }
    bones[name] = bone;
  }
  return bones;
}
