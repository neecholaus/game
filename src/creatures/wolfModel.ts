import { Bone, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Skeleton, SkinnedMesh, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../render/glsl';
import { shared } from '../render/uniforms';
import { sculpt, type Shape } from '../player/sculpt';

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

/** Joint positions at rest: facing +Z, left is +X, standing square. */
const JOINTS = {
  hips: { at: v(0, 0.72, -0.36), parent: null },
  spine: { at: v(0, 0.74, -0.08), parent: 'hips' },
  chest: { at: v(0, 0.73, 0.2), parent: 'spine' },
  neck: { at: v(0, 0.8, 0.38), parent: 'chest' },
  head: { at: v(0, 0.97, 0.58), parent: 'neck' },
  jaw: { at: v(0, 0.92, 0.64), parent: 'head' },
  tail: { at: v(0, 0.74, -0.52), parent: 'hips' },
  tailEnd: { at: v(0, 0.55, -0.66), parent: 'tail' },
  foreUpL: { at: v(0.1, 0.63, 0.3), parent: 'chest' },
  foreLowL: { at: v(0.1, 0.42, 0.22), parent: 'foreUpL' },
  forePawL: { at: v(0.1, 0.07, 0.28), parent: 'foreLowL' },
  foreUpR: { at: v(-0.1, 0.63, 0.3), parent: 'chest' },
  foreLowR: { at: v(-0.1, 0.42, 0.22), parent: 'foreUpR' },
  forePawR: { at: v(-0.1, 0.07, 0.28), parent: 'foreLowR' },
  hindUpL: { at: v(0.1, 0.67, -0.38), parent: 'hips' },
  hindLowL: { at: v(0.105, 0.44, -0.27), parent: 'hindUpL' },
  hindHockL: { at: v(0.105, 0.26, -0.5), parent: 'hindLowL' },
  hindPawL: { at: v(0.105, 0.06, -0.45), parent: 'hindHockL' },
  hindUpR: { at: v(-0.1, 0.67, -0.38), parent: 'hips' },
  hindLowR: { at: v(-0.105, 0.44, -0.27), parent: 'hindUpR' },
  hindHockR: { at: v(-0.105, 0.26, -0.5), parent: 'hindLowR' },
  hindPawR: { at: v(-0.105, 0.06, -0.45), parent: 'hindHockR' },
} as const;
export type WolfJoint = keyof typeof JOINTS;
const NAMES = Object.keys(JOINTS) as WolfJoint[];
export const wolfJoint = (name: WolfJoint): Vector3 => JOINTS[name].at;

const COAT = { back: 0x3f3d3c, side: 0x746c62, pale: 0xb3a895, leg: 0x968a79, dark: 0x1b1817, mouth: 0x5e2a26, tooth: 0xd8d0bd };

function shapes(): Shape[] {
  const out: Shape[] = [];
  const add = (bone: WolfJoint, a: Vector3, b: Vector3, ra: number, rb: number, color: keyof typeof COAT, blend = 0.05) =>
    out.push({ bone: NAMES.indexOf(bone), a, b, ra, rb, color: new Color(COAT[color]), blend, flat: 1, hem: -Infinity });

  // Deep narrow chest, tucked belly, straight back.
  add('chest', v(0, 0.66, 0.26), v(0, 0.68, 0.08), 0.165, 0.16, 'side', 0.06);
  add('chest', v(0, 0.56, 0.24), v(0, 0.58, 0.1), 0.115, 0.11, 'pale', 0.06);
  add('spine', v(0, 0.69, 0.05), v(0, 0.71, -0.18), 0.15, 0.128, 'side', 0.06);
  add('hips', v(0, 0.7, -0.22), v(0, 0.7, -0.42), 0.13, 0.135, 'side', 0.06);
  add('chest', v(0, 0.79, 0.24), v(0, 0.79, 0.04), 0.09, 0.085, 'back', 0.05);
  add('spine', v(0, 0.785, 0.02), v(0, 0.785, -0.2), 0.08, 0.075, 'back', 0.05);
  add('hips', v(0, 0.78, -0.22), v(0, 0.76, -0.45), 0.08, 0.08, 'back', 0.05);
  // Thick winter ruff.
  add('neck', v(0, 0.76, 0.34), v(0, 0.93, 0.5), 0.145, 0.112, 'side', 0.06);
  add('neck', v(0, 0.84, 0.32), v(0, 1, 0.48), 0.09, 0.075, 'back', 0.05);
  add('neck', v(0, 0.68, 0.38), v(0, 0.84, 0.53), 0.1, 0.075, 'pale', 0.05);
  // Skull, long muzzle, cheeks and ears.
  add('head', v(0, 0.99, 0.57), v(0, 1, 0.63), 0.092, 0.078, 'side', 0.03);
  add('head', v(0, 1.045, 0.55), v(0, 1.03, 0.62), 0.05, 0.045, 'back', 0.03);
  add('head', v(0, 0.975, 0.67), v(0, 0.958, 0.81), 0.052, 0.036, 'side', 0.03);
  add('head', v(0, 0.992, 0.69), v(0, 0.977, 0.8), 0.028, 0.022, 'back', 0.02);
  add('head', v(0, 0.973, 0.835), v(0, 0.97, 0.842), 0.021, 0.018, 'dark', 0.008);
  add('head', v(0, 0.94, 0.7), v(0, 0.938, 0.78), 0.02, 0.016, 'mouth', 0.005);
  add('jaw', v(0, 0.918, 0.66), v(0, 0.915, 0.785), 0.03, 0.019, 'pale', 0.012);
  add('tail', v(0, 0.74, -0.5), v(0, 0.57, -0.64), 0.052, 0.07, 'side', 0.04);
  add('tailEnd', v(0, 0.56, -0.65), v(0, 0.34, -0.72), 0.072, 0.03, 'side', 0.04);
  add('tailEnd', v(0, 0.38, -0.71), v(0, 0.31, -0.73), 0.04, 0.02, 'dark', 0.02);

  for (const [s, up, low, paw, thigh, shank, hock, foot] of [
    [1, 'foreUpL', 'foreLowL', 'forePawL', 'hindUpL', 'hindLowL', 'hindHockL', 'hindPawL'],
    [-1, 'foreUpR', 'foreLowR', 'forePawR', 'hindUpR', 'hindLowR', 'hindHockR', 'hindPawR'],
  ] as const) {
    const p = (x: number, y: number, z: number) => v(x * s, y, z);
    add('head', p(0.055, 1.05, 0.55), p(0.068, 1.135, 0.535), 0.034, 0.008, 'back', 0.015);
    add('head', p(0.058, 1.055, 0.567), p(0.068, 1.11, 0.553), 0.02, 0.005, 'pale', 0.006);
    add('head', p(0.055, 0.95, 0.6), p(0.05, 0.94, 0.64), 0.05, 0.04, 'pale', 0.03);
    add('head', p(0.013, 0.944, 0.8), p(0.013, 0.926, 0.803), 0.006, 0.002, 'tooth', 0.002);
    add(up, p(0.09, 0.66, 0.26), p(0.1, 0.43, 0.225), 0.088, 0.055, 'side', 0.05);
    add(low, p(0.1, 0.42, 0.222), p(0.1, 0.1, 0.275), 0.047, 0.03, 'leg', 0.025);
    add(paw, p(0.1, 0.055, 0.275), p(0.102, 0.036, 0.335), 0.038, 0.034, 'leg', 0.02);
    add(thigh, p(0.085, 0.68, -0.38), p(0.105, 0.46, -0.29), 0.112, 0.068, 'side', 0.05);
    add(shank, p(0.105, 0.45, -0.285), p(0.105, 0.27, -0.485), 0.06, 0.035, 'leg', 0.03);
    add(hock, p(0.105, 0.265, -0.495), p(0.105, 0.08, -0.455), 0.034, 0.027, 'leg', 0.02);
    add(foot, p(0.105, 0.048, -0.455), p(0.107, 0.034, -0.395), 0.036, 0.033, 'leg', 0.02);
  }
  return out;
}

function furMaterial(): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vWPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRest = position; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying vec3 vRest; varying vec3 vWPos; ${NOISE_GLSL}
        // Guard hairs lie back along the body, in clumps.
        float tFur(vec3 p) {
          vec2 q = vec2(p.x * 1.2 + p.y, p.z + p.y * 0.35);
          return tNoise(vec2(q.x * 130.0, q.y * 44.0)) * 0.0032 + tNoise(vec2(q.x * 320.0, q.y * 90.0)) * 0.0014;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float hair = tNoise(vec2((vRest.x * 1.2 + vRest.y) * 150.0, (vRest.z + vRest.y * 0.35) * 48.0)) * 0.6 + tNoise(vec2((vRest.x + vRest.y) * 340.0, vRest.z * 95.0)) * 0.4;
        diffuseColor.rgb *= 0.72 + 0.38 * hair + 0.24 * tFbm(vec2(vRest.z * 6.0 + vRest.x * 4.0, vRest.y * 9.0));`)
      .replace('#include <normal_fragment_maps>', `
        {
          const float e = 0.004;
          float h = tFur(vRest);
          vec3 g = vec3(tFur(vRest + vec3(e, 0, 0)) - h, tFur(vRest + vec3(0, e, 0)) - h, tFur(vRest + vec3(0, 0, e)) - h) / e;
          normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * 0.5);
        }`)
      .replace('#include <lights_fragment_end>', `${CLOUD_LIGHT_GLSL}
        {
          float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);
          reflectedLight.indirectDiffuse *= 1.15 + 1.5 * edge;
        }`);
  };
  return mat;
}

export interface WolfRig { object: Group; bones: Record<WolfJoint, Bone> }

let shared3d: { geometry: BufferGeometry; fur: MeshStandardMaterial; eyes: MeshBasicMaterial; eye: SphereGeometry } | null = null;

export function createWolf(size: number): WolfRig {
  shared3d ??= { geometry: sculpt(shapes(), NAMES.length, 0.0155), fur: furMaterial(), eyes: new MeshBasicMaterial({ color: new Color(1.5, 1.05, 0.35) }), eye: new SphereGeometry(0.0095, 8, 6) };
  const bones = {} as Record<WolfJoint, Bone>;
  for (const name of NAMES) {
    const { at, parent } = JOINTS[name];
    const bone = new Bone();
    bone.position.copy(at);
    if (parent) { bone.position.sub(JOINTS[parent].at); bones[parent].add(bone); }
    bones[name] = bone;
  }
  const mesh = new SkinnedMesh(shared3d.geometry, shared3d.fur);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.add(bones.hips);
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(NAMES.map((n) => bones[n])));
  for (const x of [-0.04, 0.04]) {
    const eye = new Mesh(shared3d.eye, shared3d.eyes);
    eye.position.set(x, 0.035, 0.095);
    bones.head.add(eye);
  }
  const object = new Group();
  object.add(mesh);
  object.scale.setScalar(size);
  return { object, bones };
}
