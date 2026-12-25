import { Bone, BufferGeometry, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Skeleton, SkinnedMesh, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sculpt } from '../people/sculpt';
import { CONFIG } from '../config';
import { lens } from '../people/person';
import { coat, FROM_AFAR, furMaterial, type Part } from './fur';
import type { Body } from './WolfAnimator';
import type { WolfJoint, WolfRig } from './wolfModel';

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

/** Joints at rest, by the same names as a wolf's so they can share how they move. Facing +Z, left is +X. */
const JOINTS: Record<WolfJoint, { at: Vector3; parent: WolfJoint | null }> = {
  hips: { at: v(0, 0.92, -0.4), parent: null },
  spine: { at: v(0, 0.93, -0.1), parent: 'hips' },
  chest: { at: v(0, 0.9, 0.22), parent: 'spine' },
  neck: { at: v(0, 0.95, 0.38), parent: 'chest' },
  head: { at: v(0, 1.37, 0.62), parent: 'neck' },
  jaw: { at: v(0, 1.335, 0.68), parent: 'head' },
  tail: { at: v(0, 0.95, -0.57), parent: 'hips' },
  tailEnd: { at: v(0, 0.85, -0.62), parent: 'tail' },
  foreUpL: { at: v(0.09, 0.8, 0.32), parent: 'chest' },
  foreLowL: { at: v(0.09, 0.43, 0.345), parent: 'foreUpL' },
  forePawL: { at: v(0.09, 0.08, 0.325), parent: 'foreLowL' },
  foreUpR: { at: v(-0.09, 0.8, 0.32), parent: 'chest' },
  foreLowR: { at: v(-0.09, 0.43, 0.345), parent: 'foreUpR' },
  forePawR: { at: v(-0.09, 0.08, 0.325), parent: 'foreLowR' },
  hindUpL: { at: v(0.1, 0.86, -0.42), parent: 'hips' },
  hindLowL: { at: v(0.105, 0.62, -0.27), parent: 'hindUpL' },
  hindHockL: { at: v(0.105, 0.46, -0.555), parent: 'hindLowL' },
  hindPawL: { at: v(0.105, 0.08, -0.505), parent: 'hindHockL' },
  hindUpR: { at: v(-0.1, 0.86, -0.42), parent: 'hips' },
  hindLowR: { at: v(-0.105, 0.62, -0.27), parent: 'hindUpR' },
  hindHockR: { at: v(-0.105, 0.46, -0.555), parent: 'hindLowR' },
  hindPawR: { at: v(-0.105, 0.08, -0.505), parent: 'hindHockR' },
};
const NAMES = Object.keys(JOINTS) as WolfJoint[];
export const HOOFED: Body = { joint: (n) => JOINTS[n].at, foreBend: 1, stride: 1.3, bound: 0.1, trots: [1.5, 2.6], gallops: [4.6, 6.2], headLow: 0.12, flags: true, lies: 0.15 };

export type DeerKind = 'deer' | 'elk';
interface Look { back: number; side: number; pale: number; leg: number; neck: number; dark: number; rump: number; ear: number; mane: number; heavy: number }
const LOOKS: Record<DeerKind, Look> = {
  // Small grey-brown deer of the coast, with big ears.
  deer: { back: 0x4b4036, side: 0x7d6a55, pale: 0xc9bda8, leg: 0x7a6248, neck: 0x75644f, dark: 0x17120f, rump: 0xd8cfbf, ear: 1.15, mane: 0.25, heavy: 1 },
  // Elk: a tan body between a dark shaggy neck and a cream rump.
  elk: { back: 0x977c58, side: 0xa88f6a, pale: 0x6a543c, leg: 0x5d4833, neck: 0x54402d, dark: 0x15100d, rump: 0xd9c79c, ear: 0.85, mane: 1, heavy: 1.07 },
};

function shapes(c: Look): Part[] {
  const out: Part[] = [], h = c.heavy;
  const add = (bone: WolfJoint, a: Vector3, b: Vector3, ra: number, rb: number, color: keyof Look, blend = 0.05, fur = 0.13) =>
    out.push({ bone: NAMES.indexOf(bone), a, b, ra, rb, color: new Color(c[color]), blend, flat: 1, hem: -Infinity, fur });
  for (const s of [-1, 1]) {
    add('chest', v(0.045 * s, 0.85, 0.29), v(0.05 * s, 0.85, 0.05), 0.12 * h, 0.125 * h, 'side', 0.07);
    add('chest', v(0.03 * s, 0.74, 0.26), v(0.03 * s, 0.76, 0.05), 0.098 * h, 0.1 * h, 'side', 0.07);
    add('spine', v(0.05 * s, 0.855, 0.03), v(0.045 * s, 0.87, -0.2), 0.125 * h, 0.112 * h, 'side', 0.07);
    add('hips', v(0.05 * s, 0.87, -0.24), v(0.055 * s, 0.86, -0.45), 0.113 * h, 0.112 * h, 'side', 0.07);
    add('chest', v(0.08 * s, 0.9, 0.24), v(0.095 * s, 0.77, 0.32), 0.076 * h, 0.072, 'side', 0.06);
    add('hips', v(0.055 * s, 0.88, -0.52), v(0.06 * s, 0.76, -0.525), 0.062, 0.05, 'rump', 0.03, 0.2);
  }
  add('chest', v(0, 0.955, 0.28), v(0, 0.95, 0), 0.062, 0.058, 'back', 0.07, 0.2);
  add('spine', v(0, 0.95, 0), v(0, 0.955, -0.26), 0.058, 0.058, 'back', 0.07, 0.2);
  add('hips', v(0, 0.955, -0.26), v(0, 0.93, -0.46), 0.058, 0.056, 'back', 0.07, 0.2);
  add('spine', v(0, 0.71, 0.06), v(0, 0.765, -0.24), 0.08, 0.062, 'pale', 0.07, 0.2);
  // A long neck held up, thickest at the chest.
  add('neck', v(0, 0.92, 0.34), v(0, 1.3, 0.585), 0.115 * h, 0.064 * h, 'neck', 0.08, c.mane);
  add('neck', v(0, 0.82, 0.4), v(0, 1.2, 0.605), 0.082 * h, 0.05 * h, c.mane > 0.9 ? 'neck' : 'pale', 0.06, c.mane);
  // A narrow head tapering to a dark nose.
  add('head', v(0, 1.42, 0.645), v(0, 1.405, 0.71), 0.06, 0.054, 'neck', 0.04, 0.25);
  add('head', v(0, 1.39, 0.73), v(0, 1.345, 0.885), 0.043, 0.03, 'side', 0.03, 0.12);
  add('head', v(0, 1.352, 0.885), v(0, 1.342, 0.905), 0.0235, 0.021, 'dark', 0.008, 0);
  add('jaw', v(0, 1.343, 0.7), v(0, 1.312, 0.875), 0.031, 0.018, 'pale', 0.012, 0.15);
  // White or dark under, and up like a flag when it runs.
  add('tail', v(0, 0.945, -0.56), v(0, 0.85, -0.605), 0.03, 0.034, 'rump', 0.03, 0.7);
  add('tailEnd', v(0, 0.85, -0.61), v(0, 0.77, -0.625), 0.032, 0.012, c.mane > 0.9 ? 'rump' : 'dark', 0.03, 0.7);
  for (const [s, up, low, paw, thigh, shank, hock, foot] of [
    [1, 'foreUpL', 'foreLowL', 'forePawL', 'hindUpL', 'hindLowL', 'hindHockL', 'hindPawL'],
    [-1, 'foreUpR', 'foreLowR', 'forePawR', 'hindUpR', 'hindLowR', 'hindHockR', 'hindPawR'],
  ] as const) {
    const p = (x: number, y: number, z: number) => v(x * s, y, z), e = c.ear;
    add('head', p(0.045, 1.455, 0.625), p(0.045 + 0.06 * e, 1.455 + 0.05 * e, 0.6), 0.021, 0.031 * e, 'neck', 0.015, 0.2);
    add('head', p(0.045 + 0.06 * e, 1.455 + 0.05 * e, 0.6), p(0.045 + 0.115 * e, 1.455 + 0.095 * e, 0.592), 0.03 * e, 0.007, 'dark', 0.012, 0.15);
    add('head', p(0.075, 1.478, 0.632), p(0.04 + 0.1 * e, 1.45 + 0.08 * e, 0.62), 0.013, 0.012 * e, 'rump', 0.006, 0.2);
    // Forelegs: straight, and thin as sticks below the knee.
    add(up, p(0.083, 0.82, 0.31), p(0.09, 0.6, 0.32), 0.078, 0.046, 'side', 0.05, 0.13);
    add(up, p(0.09, 0.6, 0.32), p(0.09, 0.44, 0.343), 0.042, 0.028, 'leg', 0.03, 0.05);
    add(low, p(0.09, 0.44, 0.345), p(0.09, 0.4, 0.343), 0.0285, 0.025, 'leg', 0.015, 0.05);
    add(low, p(0.09, 0.4, 0.343), p(0.09, 0.14, 0.327), 0.0225, 0.02, 'leg', 0.015, 0.05);
    // Hindlegs: a deep haunch, then a high sharp hock.
    add(thigh, p(0.082, 0.86, -0.41), p(0.1, 0.65, -0.31), 0.112 * h, 0.07, 'side', 0.06, 0.13);
    add(thigh, p(0.085, 0.78, -0.48), p(0.1, 0.62, -0.42), 0.075, 0.046, 'side', 0.05, 0.13);
    add(shank, p(0.103, 0.62, -0.285), p(0.105, 0.48, -0.53), 0.056, 0.029, 'leg', 0.04, 0.05);
    add(hock, p(0.105, 0.47, -0.553), p(0.105, 0.14, -0.51), 0.0275, 0.0205, 'leg', 0.015, 0.05);
    for (const [bone, x, z] of [[paw, 0.09, 0.327], [foot, 0.105, -0.507]] as const) {
      add(bone, p(x, 0.14, z), p(x, 0.075, z + 0.01), 0.021, 0.0215, 'leg', 0.012, 0.05);
      for (const t of [-1, 1]) add(bone, p(x + 0.011 * t, 0.055, z + 0.015), p(x + 0.014 * t, 0.017, z + 0.042), 0.018, 0.0155, 'dark', 0.004, 0);
    }
  }
  return out;
}

/** Tubes thinning along a line of points, both sides of the head. */
function antlers(lines: [number, number, number][][], thick: number): BufferGeometry {
  const parts: BufferGeometry[] = [], up = v(0, 1, 0), q = new Quaternion();
  for (const s of [-1, 1]) for (const [n, line] of lines.entries()) for (let i = 0; i + 1 < line.length; i++) {
    const a = v(line[i][0] * s, line[i][1], line[i][2]), b = v(line[i + 1][0] * s, line[i + 1][1], line[i + 1][2]), r = thick * (n ? 0.68 : 1), k = line.length - 1;
    const g = new CylinderGeometry(r * (1 - 0.82 * ((i + 1) / k)), r * (1 - 0.82 * (i / k)), a.distanceTo(b) * 1.04, 6);
    g.applyQuaternion(q.setFromUnitVectors(up, b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    parts.push(g);
  }
  return mergeGeometries(parts);
}
/** Measured from the head joint. The first line of each is the main beam. */
const ANTLERS: Record<DeerKind, () => BufferGeometry> = {
  deer: () => antlers([
    [[0.026, 0.09, 0.03], [0.07, 0.19, -0.02], [0.15, 0.29, -0.01], [0.19, 0.38, 0.05], [0.17, 0.44, 0.12]],
    [[0.04, 0.125, 0.01], [0.05, 0.19, 0.04]], [[0.15, 0.29, -0.01], [0.12, 0.38, -0.06], [0.11, 0.44, -0.07]], [[0.185, 0.36, 0.04], [0.21, 0.45, 0.0]],
  ], 0.0135),
  elk: () => antlers([
    [[0.028, 0.09, 0.02], [0.1, 0.2, -0.08], [0.21, 0.36, -0.2], [0.3, 0.56, -0.28], [0.31, 0.78, -0.33], [0.26, 0.95, -0.42]],
    [[0.045, 0.115, 0.0], [0.08, 0.13, 0.13], [0.1, 0.2, 0.21]], [[0.07, 0.155, -0.04], [0.13, 0.2, 0.08], [0.15, 0.29, 0.15]], [[0.17, 0.3, -0.155], [0.25, 0.36, -0.06], [0.27, 0.46, -0.01]],
    [[0.3, 0.55, -0.28], [0.38, 0.65, -0.17], [0.39, 0.76, -0.12]], [[0.31, 0.75, -0.325], [0.37, 0.88, -0.27], [0.37, 0.96, -0.25]],
  ], 0.0165),
};

interface Made { geometry: BufferGeometry; /** From a way off: a coarser body with a single layer of hair. */ plain: BufferGeometry; skin: BufferGeometry; antlers: BufferGeometry }
const made: Partial<Record<DeerKind, Made>> = {};
let shared: { fur: MeshStandardMaterial; eye: SphereGeometry; eyes: MeshStandardMaterial; horn: MeshStandardMaterial; shadow: MeshStandardMaterial } | null = null;
const things = () => (shared ??= {
  fur: furMaterial({ longest: 0.042, snowFrom: 0.97 }), eye: new SphereGeometry(0.0155, 10, 8), eyes: new MeshStandardMaterial({ color: 0x0c0806, roughness: 0.08 }),
  horn: new MeshStandardMaterial({ color: 0x9a8362, roughness: 0.7 }), shadow: new MeshStandardMaterial({ colorWrite: false, depthWrite: false }),
});
function make(kind: DeerKind): Made {
  const was = made[kind];
  if (was) return was;
  const parts = shapes(LOOKS[kind]), skin = sculpt(parts, NAMES.length, 0.0165), rough = sculpt(parts, NAMES.length, 0.03);
  return (made[kind] = { skin: rough, geometry: coat(skin, parts, 5), plain: coat(rough, parts, FROM_AFAR), antlers: ANTLERS[kind]() });
}
/** Sculpt a kind before it is wanted, as it takes a moment. */
export const prepareDeer = (kind: DeerKind): void => { make(kind); things(); };

export interface DeerRig extends WolfRig { caster: SkinnedMesh; /** How far off the camera is, in metres. */ detail: (metres: number) => void }
export function createDeer(kind: DeerKind, size: number, male: boolean): DeerRig {
  const { geometry, plain, skin, antlers: horns } = make(kind), { fur, eye, eyes, horn, shadow } = things(), bones = {} as Record<WolfJoint, Bone>;
  for (const name of NAMES) {
    const { at, parent } = JOINTS[name], bone = new Bone();
    bone.position.copy(at);
    if (parent) { bone.position.sub(JOINTS[parent].at); bones[parent].add(bone); }
    bones[name] = bone;
  }
  const mesh = new SkinnedMesh(geometry, fur), caster = new SkinnedMesh(skin, shadow);
  mesh.receiveShadow = caster.castShadow = true;
  mesh.frustumCulled = caster.frustumCulled = false;
  mesh.add(bones.hips);
  mesh.updateMatrixWorld(true);
  const skeleton = new Skeleton(NAMES.map((n) => bones[n]));
  mesh.bind(skeleton);
  caster.bind(skeleton, mesh.bindMatrix);
  for (const s of [-1, 1]) { const ball = new Mesh(eye, eyes); ball.position.set(0.0465 * s, 0.05, 0.1); bones.head.add(ball); }
  if (male) { const m = new Mesh(horns, horn); m.castShadow = true; bones.head.add(m); }
  const object = new Group();
  object.add(mesh, caster);
  object.scale.setScalar(size);
  return {
    object, bones, caster,
    detail: (metres) => {
      const at = metres / lens.zoom, from = CONFIG.grazers.furTo + (mesh.geometry === geometry ? 1 : 0), want = at < from ? geometry : plain;
      if (mesh.geometry !== want) mesh.geometry = want;
      caster.visible = at < 70;
    },
  };
}
