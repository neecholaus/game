import { Bone, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, Skeleton, SkinnedMesh, SphereGeometry, Vector3 } from 'three';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../render/glsl';
import { PAINT_FINISH, PAINT_GLSL } from '../render/paint';
import { shared } from '../render/uniforms';
import { sculpt, type Shape } from '../people/sculpt';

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

const COAT = { back: 0x37322e, side: 0x7b6d5c, pale: 0xc4b59c, leg: 0xa08a6c, rust: 0x8a6745, dark: 0x14110f, mouth: 0x5e2a26, tooth: 0xd8d0bd };

/** A part of the body. `fur` is how long the coat grows there, against the longest. */
type Part = Shape & { fur: number };

function shapes(): Part[] {
  const out: Part[] = [];
  const add = (bone: WolfJoint, a: Vector3, b: Vector3, ra: number, rb: number, color: keyof typeof COAT, blend = 0.05, fur = 0.6) =>
    out.push({ bone: NAMES.indexOf(bone), a, b, ra, rb, color: new Color(COAT[color]), blend, flat: 1, hem: -Infinity, fur });

  // A deep, narrow chest carried between long legs, a belly tucked well up, and a level back.
  for (const s of [-1, 1]) {
    add('chest', v(0.045 * s, 0.7, 0.27), v(0.05 * s, 0.69, 0.06), 0.108, 0.108, 'side', 0.07, 0.7);
    add('chest', v(0.035 * s, 0.59, 0.24), v(0.035 * s, 0.61, 0.08), 0.092, 0.088, 'side', 0.07, 0.65);
    add('spine', v(0.045 * s, 0.7, 0.05), v(0.04 * s, 0.72, -0.18), 0.108, 0.088, 'side', 0.07, 0.62);
    add('hips', v(0.045 * s, 0.72, -0.22), v(0.045 * s, 0.7, -0.42), 0.094, 0.098, 'side', 0.07, 0.6);
    // Shoulder blades and haunches show through the coat.
    add('chest', v(0.085 * s, 0.76, 0.2), v(0.1 * s, 0.63, 0.29), 0.072, 0.076, 'side', 0.06, 0.6);
  }
  add('chest', v(0, 0.52, 0.27), v(0, 0.55, 0.1), 0.07, 0.066, 'pale', 0.07, 0.75);
  add('spine', v(0, 0.61, 0.04), v(0, 0.655, -0.2), 0.075, 0.058, 'pale', 0.07, 0.6);
  add('chest', v(0, 0.815, 0.27), v(0, 0.795, 0.04), 0.062, 0.062, 'back', 0.07, 0.95);
  add('spine', v(0, 0.795, 0.02), v(0, 0.79, -0.2), 0.06, 0.056, 'back', 0.07, 0.75);
  add('hips', v(0, 0.787, -0.22), v(0, 0.75, -0.46), 0.056, 0.058, 'back', 0.07, 0.7);
  // The neck slopes forward, thick with winter ruff.
  add('neck', v(0, 0.76, 0.33), v(0, 0.92, 0.5), 0.125, 0.092, 'side', 0.08, 1);
  add('neck', v(0, 0.86, 0.32), v(0, 0.995, 0.49), 0.075, 0.06, 'back', 0.07, 1);
  add('neck', v(0, 0.68, 0.37), v(0, 0.845, 0.52), 0.09, 0.07, 'pale', 0.07, 1);

  // A broad, flat skull, a clear step down to a long square muzzle, and wide cheeks.
  add('head', v(0, 0.995, 0.565), v(0, 1.0, 0.61), 0.078, 0.07, 'side', 0.04, 0.26);
  add('head', v(0, 1.035, 0.55), v(0, 1.022, 0.625), 0.046, 0.036, 'back', 0.03, 0.18);
  add('head', v(0, 0.975, 0.66), v(0, 0.962, 0.815), 0.041, 0.029, 'rust', 0.028, 0.12);
  add('head', v(0, 0.988, 0.67), v(0, 0.978, 0.8), 0.022, 0.018, 'back', 0.015, 0.08);
  add('head', v(0, 0.974, 0.832), v(0, 0.97, 0.841), 0.0185, 0.0155, 'dark', 0.006, 0);
  add('head', v(0, 0.945, 0.69), v(0, 0.942, 0.79), 0.018, 0.013, 'mouth', 0.004, 0);
  add('jaw', v(0, 0.921, 0.655), v(0, 0.92, 0.785), 0.024, 0.0145, 'pale', 0.012, 0.14);
  add('jaw', v(0, 0.934, 0.7), v(0, 0.933, 0.775), 0.014, 0.01, 'mouth', 0.003, 0);
  // A full brush, dark at the tip.
  add('tail', v(0, 0.735, -0.5), v(0, 0.57, -0.64), 0.034, 0.05, 'side', 0.04, 1);
  add('tail', v(0, 0.75, -0.53), v(0, 0.6, -0.665), 0.024, 0.034, 'back', 0.03, 1);
  add('tailEnd', v(0, 0.56, -0.65), v(0, 0.36, -0.715), 0.052, 0.034, 'side', 0.04, 1);
  add('tailEnd', v(0, 0.38, -0.71), v(0, 0.29, -0.735), 0.034, 0.012, 'dark', 0.03, 0.8);

  for (const [s, up, low, paw, thigh, shank, hock, foot] of [
    [1, 'foreUpL', 'foreLowL', 'forePawL', 'hindUpL', 'hindLowL', 'hindHockL', 'hindPawL'],
    [-1, 'foreUpR', 'foreLowR', 'forePawR', 'hindUpR', 'hindLowR', 'hindHockR', 'hindPawR'],
  ] as const) {
    const p = (x: number, y: number, z: number) => v(x * s, y, z);
    // Ears: thick triangles set wide, dark behind and pale within.
    add('head', p(0.052, 1.045, 0.545), p(0.066, 1.092, 0.535), 0.03, 0.021, 'back', 0.018, 0.25);
    add('head', p(0.066, 1.092, 0.535), p(0.074, 1.138, 0.53), 0.021, 0.005, 'dark', 0.01, 0.15);
    add('head', p(0.057, 1.06, 0.566), p(0.071, 1.112, 0.547), 0.014, 0.004, 'pale', 0.005, 0.2);
    // Cheek ruff, pale round the jaw, with a dark line from the eye.
    add('head', p(0.052, 0.965, 0.575), p(0.047, 0.95, 0.63), 0.05, 0.036, 'pale', 0.035, 0.75);
    add('head', p(0.062, 1.0, 0.56), p(0.052, 0.982, 0.6), 0.034, 0.025, 'side', 0.03, 0.4);
    add('head', p(0.024, 0.955, 0.69), p(0.016, 0.95, 0.8), 0.019, 0.015, 'pale', 0.012, 0.1);
    add('head', p(0.034, 1.014, 0.652), p(0.045, 1.016, 0.638), 0.0165, 0.0145, 'dark', 0.01, 0);
    add('head', p(0.026, 1.036, 0.648), p(0.044, 1.038, 0.628), 0.012, 0.012, 'pale', 0.012, 0.06);
    add('head', p(0.0125, 0.944, 0.803), p(0.0125, 0.924, 0.805), 0.0055, 0.0016, 'tooth', 0.002, 0);
    add('jaw', p(0.0095, 0.934, 0.787), p(0.0095, 0.95, 0.788), 0.0045, 0.0015, 'tooth', 0.002, 0);
    // Forelegs: close together, straight, all bone and tendon below the elbow.
    add(up, p(0.085, 0.64, 0.27), p(0.095, 0.45, 0.225), 0.07, 0.046, 'side', 0.05, 0.5);
    add(low, p(0.096, 0.45, 0.218), p(0.1, 0.3, 0.24), 0.04, 0.028, 'leg', 0.03, 0.3);
    add(low, p(0.1, 0.3, 0.24), p(0.1, 0.18, 0.258), 0.028, 0.026, 'leg', 0.02, 0.14);
    add(low, p(0.1, 0.195, 0.258), p(0.1, 0.09, 0.275), 0.027, 0.023, 'leg', 0.02, 0.1);
    // Hindlegs: heavy thigh, thin shank, a sharp hock.
    add(thigh, p(0.082, 0.69, -0.37), p(0.1, 0.5, -0.3), 0.096, 0.064, 'side', 0.06, 0.6);
    add(thigh, p(0.085, 0.63, -0.43), p(0.1, 0.48, -0.36), 0.07, 0.045, 'side', 0.05, 0.75);
    add(shank, p(0.103, 0.47, -0.285), p(0.105, 0.34, -0.42), 0.052, 0.032, 'leg', 0.04, 0.35);
    add(shank, p(0.105, 0.34, -0.42), p(0.105, 0.27, -0.49), 0.031, 0.025, 'leg', 0.02, 0.18);
    add(hock, p(0.105, 0.275, -0.503), p(0.105, 0.09, -0.458), 0.027, 0.0225, 'leg', 0.015, 0.12);
    // Paws with four toes and claws.
    for (const [bone, z] of [[paw, 0.285], [foot, -0.448]] as const) {
      add(bone, p(0.1, 0.05, z - 0.008), p(0.101, 0.032, z + 0.03), 0.028, 0.026, 'leg', 0.02, 0.1);
      for (const [dx, dz] of [[-0.023, 0.044], [-0.008, 0.06], [0.009, 0.06], [0.024, 0.044]]) {
        add(bone, p(0.101 + dx * 0.8, 0.028, z + dz * 0.5), p(0.101 + dx, 0.018, z + dz), 0.0145, 0.0125, 'pale', 0.008, 0.08);
        add(bone, p(0.101 + dx, 0.017, z + dz + 0.008), p(0.101 + dx * 1.05, 0.006, z + dz + 0.023), 0.0045, 0.0015, 'dark', 0.002, 0);
      }
    }
  }
  return out;
}

/** Fur is drawn as thin shells stacked outwards, each keeping only the hairs that reach it. */
const SHELLS = 11, LONGEST = 0.056;

/** Stack copies of the skin into one mesh, so a whole coat is a single draw. */
function coat(skin: BufferGeometry, parts: Part[]): BufferGeometry {
  const position = skin.getAttribute('position'), n = position.count, lengths = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // Blend the lengths of whichever parts are closest, so the coat never ends in a line.
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    let sum = 0, weight = 0;
    for (const s of parts) {
      const bx = s.b.x - s.a.x, by = s.b.y - s.a.y, bz = s.b.z - s.a.z, len = bx * bx + by * by + bz * bz;
      const t = len > 0 ? Math.min(1, Math.max(0, ((x - s.a.x) * bx + (y - s.a.y) * by + (z - s.a.z) * bz) / len)) : 0;
      const d = Math.hypot(x - s.a.x - bx * t, y - s.a.y - by * t, z - s.a.z - bz * t) - (s.ra + (s.rb - s.ra) * t);
      const w = Math.exp(-Math.max(0, d) / 0.006);
      sum += s.fur * w; weight += w;
    }
    lengths[i] = weight > 1e-6 ? sum / weight : 0.3;
  }
  const g = new BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) {
    const from = skin.getAttribute(name) as BufferAttribute, array = from.array as Float32Array, all = new (array.constructor as typeof Float32Array)(array.length * SHELLS);
    for (let k = 0; k < SHELLS; k++) all.set(array, k * array.length);
    g.setAttribute(name, new BufferAttribute(all, from.itemSize));
  }
  const fur = new Float32Array(n * SHELLS * 2), base = skin.getIndex()!, index: number[] = [];
  // Outermost first, so the hidden skin beneath costs little.
  for (let k = 0; k < SHELLS; k++) {
    const layer = (SHELLS - 1 - k) / (SHELLS - 1);
    for (let i = 0; i < n; i++) { fur[(k * n + i) * 2] = lengths[i]; fur[(k * n + i) * 2 + 1] = layer; }
    for (let i = 0; i < base.count; i += 3) {
      const [a, b, c] = [base.getX(i), base.getX(i + 1), base.getX(i + 2)];
      // Noses, claws and eyelids are bare.
      if (layer === 0 || Math.max(lengths[a], lengths[b], lengths[c]) > 0.04) index.push(a + k * n, b + k * n, c + k * n);
    }
  }
  g.setAttribute('fur', new BufferAttribute(fur, 2));
  g.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  return g;
}

function furMaterial(): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 fur; uniform float uTime, uWind; varying vec3 vRest; varying vec3 vWPos; varying vec2 vFur;')
      // Hairs lie back along the body, droop, and stir in the wind.
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float reach = fur.x * fur.y * ${LONGEST.toFixed(3)};
          vec3 lie = vec3(0.0, -0.45 - 0.35 * fur.y, -1.0);
          lie.x += 0.16 * uWind * sin(uTime * 3.1 + position.z * 9.0 + position.y * 6.0) * fur.y;
          lie -= normal * dot(lie, normal);
          transformed += (normal * (0.75 - 0.2 * fur.y) + lie * 0.75 * fur.y) * reach;
        }`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRest = position; vFur = fur; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying vec3 vRest; varying vec3 vWPos; varying vec2 vFur; ${NOISE_GLSL} ${PAINT_GLSL}
        // One hair per cell on whichever two axes face outwards most: its height, and where in the clump it stands.
        float tHairs(vec3 p, vec3 n, float cells) {
          vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
          return tNoise(p.yz * cells) * w.x + tNoise(p.xz * cells) * w.y + tNoise(p.xy * cells) * w.z;
        }
        varying vec3 vSkinNormal;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float h = vFur.y, clump = tHairs(vRest, vSkinNormal, 42.0), hair = tHairs(vRest + 3.0, vSkinNormal, 215.0) * 0.72 + clump * 0.5;
        // Fewer hairs reach each shell; the rest of the shell is empty air.
        if (h > 0.0 && (vFur.x < 0.03 || hair < 0.34 + 0.5 * pow(h, 0.8))) discard;
        // Grey-black guard hairs over paler underfur, dark down at the roots.
        float band = tFbm(vec2(vRest.z * 7.0 + vRest.x * 3.0, vRest.y * 10.0));
        diffuseColor.rgb *= 0.72 + 0.55 * band;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(0.4, 1.32, h), clamp(vFur.x * 4.0, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.028, 0.026), smoothstep(0.62, 0.95, h) * step(0.55, clump) * 0.55 * clamp(vFur.x * 1.5, 0.0, 1.0));
        // Snow caught along the back.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.92), smoothstep(0.76, 0.86, vRest.y) * smoothstep(0.6, 0.8, tNoise(vRest.xz * 24.0)) * smoothstep(0.5, 1.0, h) * 0.55 * step(vRest.z, 0.4));
        paintStrokes(vRest, vec3(0.0, 0.3, 0.95), 0.045);
        diffuseColor.rgb = paintColour(diffuseColor.rgb);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vFur.x < 0.03) roughnessFactor = 0.42;')
      .replace('#include <normal_fragment_maps>', `
        // Clumps part and catch the light.
        normal = normalize(normal + (vec3(clump, hair, clump * hair) - 0.45) * 0.75 * clamp(vFur.x * 2.5, 0.0, 1.0));`)
      .replace('#include <lights_fragment_end>', `${CLOUD_LIGHT_GLSL}
        {
          float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);
          reflectedLight.indirectDiffuse *= 1.15 + 1.1 * edge;
        }`)
      .replace('#include <opaque_fragment>', PAINT_FINISH);
    shader.vertexShader = shader.vertexShader.replace('attribute vec2 fur;', 'attribute vec2 fur; varying vec3 vSkinNormal;').replace('vRest = position;', 'vRest = position; vSkinNormal = normal;');
  };
  return mat;
}

/** Eyes that catch what light there is. */
function eyeMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: 0xb57a1e, roughness: 0.12, emissive: new Color(0.5, 0.3, 0.06), emissiveIntensity: 0.55 });
}

export interface WolfRig { object: Group; bones: Record<WolfJoint, Bone> }

interface Parts3d { geometry: BufferGeometry; skin: BufferGeometry; fur: MeshStandardMaterial; eyes: MeshStandardMaterial; pupils: MeshStandardMaterial; eye: SphereGeometry; pupil: SphereGeometry; shadow: MeshStandardMaterial }
let made: Parts3d | null = null;
function parts3d(): Parts3d {
  if (made) return made;
  const parts = shapes(), skin = sculpt(parts, NAMES.length, 0.0142);
  return (made = {
    skin, geometry: coat(skin, parts), fur: furMaterial(), eyes: eyeMaterial(), pupils: new MeshStandardMaterial({ color: 0x050403, roughness: 0.1 }),
    eye: new SphereGeometry(0.0105, 12, 10), pupil: new SphereGeometry(0.0054, 8, 6), shadow: new MeshStandardMaterial({ colorWrite: false, depthWrite: false }),
  });
}
/** Sculpting the first one takes a moment, so do it before a pack is on its way. */
export const prepareWolves = (): void => { parts3d(); };

export function createWolf(size: number): WolfRig {
  const { geometry, skin, fur, eyes, pupils, eye, pupil, shadow } = parts3d();
  const bones = {} as Record<WolfJoint, Bone>;
  for (const name of NAMES) {
    const { at, parent } = JOINTS[name];
    const bone = new Bone();
    bone.position.copy(at);
    if (parent) { bone.position.sub(JOINTS[parent].at); bones[parent].add(bone); }
    bones[name] = bone;
  }
  const mesh = new SkinnedMesh(geometry, fur);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.add(bones.hips);
  mesh.updateMatrixWorld(true);
  const skeleton = new Skeleton(NAMES.map((n) => bones[n]));
  mesh.bind(skeleton);
  // The bare skin casts the shadow; eleven shells would cost far more and look the same.
  const caster = new SkinnedMesh(skin, shadow);
  caster.castShadow = true;
  caster.frustumCulled = false;
  caster.bind(skeleton, mesh.bindMatrix);
  for (const s of [-1, 1]) {
    const ball = new Mesh(eye, eyes), dot = new Mesh(pupil, pupils);
    ball.position.set(0.0405 * s, 0.046, 0.0815);
    dot.position.set(0.0032 * s, 0.0005, 0.0063);
    ball.add(dot);
    bones.head.add(ball);
  }
  const object = new Group();
  object.add(mesh, caster);
  object.scale.setScalar(size);
  return { object, bones };
}
