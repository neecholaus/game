import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { JOINT_NAMES, restOf, type JointName } from './skeleton';

/** What can come off: everything from this joint outwards. */
export type Part = 'head' | 'armL' | 'armR' | 'foreL' | 'foreR' | 'shinL' | 'shinR' | 'thighL' | 'thighR';
const PARTS: Record<Part, { with: JointName[]; way: Vector3; middle: number; stump: number }> = {
  head: { with: ['head', 'jaw'], way: new Vector3(0, 1, 0), middle: 0.12, stump: 0.062 },
  armL: { with: ['armL', 'foreL', 'handL'], way: new Vector3(1, -1, 0).normalize(), middle: 0.3, stump: 0.062 },
  armR: { with: ['armR', 'foreR', 'handR'], way: new Vector3(-1, -1, 0).normalize(), middle: 0.3, stump: 0.062 },
  foreL: { with: ['foreL', 'handL'], way: new Vector3(1, -1, 0).normalize(), middle: 0.18, stump: 0.048 },
  foreR: { with: ['foreR', 'handR'], way: new Vector3(-1, -1, 0).normalize(), middle: 0.18, stump: 0.048 },
  shinL: { with: ['shinL', 'footL'], way: new Vector3(0, -1, 0), middle: 0.22, stump: 0.062 },
  shinR: { with: ['shinR', 'footR'], way: new Vector3(0, -1, 0), middle: 0.22, stump: 0.062 },
  thighL: { with: ['thighL', 'shinL', 'footL'], way: new Vector3(0, -1, 0), middle: 0.42, stump: 0.085 },
  thighR: { with: ['thighR', 'shinR', 'footR'], way: new Vector3(0, -1, 0), middle: 0.42, stump: 0.085 },
};
export const partsBelow = (part: Part): Part[] => (part === 'armL' ? ['armL', 'foreL'] : part === 'armR' ? ['armR', 'foreR'] : part === 'thighL' ? ['thighL', 'shinL'] : part === 'thighR' ? ['thighR', 'shinR'] : [part]);
export const isLeg = (part: Part): boolean => part.startsWith('shin') || part.startsWith('thigh');

const pieces = new WeakMap<BufferGeometry, Map<string, BufferGeometry>>();
/** The faces of a body that belong to a part, sharing its points. `gone` came off it earlier. */
export function pieceOf(body: BufferGeometry, part: Part, gone: Part | null = null): BufferGeometry {
  const key = `${part} ${gone ?? ''}`;
  let made = pieces.get(body);
  if (!made) pieces.set(body, (made = new Map()));
  const had = made.get(key);
  if (had) return had;
  const bones = PARTS[part].with.filter((n) => !gone || !PARTS[gone].with.includes(n)).map((n) => JOINT_NAMES.indexOf(n)), index = body.getAttribute('skinIndex'), weight = body.getAttribute('skinWeight'), faces = body.getIndex()!;
  const inside = (v: number) => { let sum = 0; for (let k = 0; k < 4; k++) if (bones.includes(index.getComponent(v, k))) sum += weight.getComponent(v, k); return sum > 0.5; };
  const kept: number[] = [];
  for (let i = 0; i < faces.count; i += 3) { const t = [faces.getX(i), faces.getX(i + 1), faces.getX(i + 2)]; if (t.filter(inside).length > 1) kept.push(...t); }
  const g = new BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'finish', 'grain']) g.setAttribute(name, body.getAttribute(name));
  g.setIndex(kept);
  made.set(key, g);
  return g;
}

const raw = new MeshStandardMaterial({ vertexColors: true, roughness: 0.36 });
const lump = new IcosahedronGeometry(1, 2);
{
  const p = lump.getAttribute('position'), v = new Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.92 + 0.16 * Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 8 + v.y * 3)); p.setXYZ(i, v.x, v.y * 0.55, v.z); }
  lump.computeVertexNormals();
}
const painted = (g: BufferGeometry, hex: number): BufferGeometry => {
  const c = new Color(hex), flat = g.index ? g.toNonIndexed() : g, n = flat.getAttribute('position').count, all = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(all, i * 3);
  return flat.setAttribute('color', new BufferAttribute(all, 3));
};
/** Flesh with the bone showing, in one piece, since a long burst leaves many of them about. */
const END = mergeGeometries([painted(lump, 0x4a0705), painted(new CylinderGeometry(0.2, 0.26, 0.55, 7).rotateX(0.12).rotateZ(-0.16).translate(0.08, 0.5, 0.05), 0xb8a68a)]);
const UP = new Vector3(0, 1, 0);

/** The raw end where something was cut, facing `way`. */
function rawEnd(size: number, way: Vector3): Mesh {
  const g = new Mesh(END, raw);
  g.scale.setScalar(size);
  g.quaternion.setFromUnitVectors(UP, way);
  return g;
}

/** What is left behind on the body, to be put on the joint above. */
export const stumpFor = (part: Part): Mesh => rawEnd(PARTS[part].stump, PARTS[part].way);

/** A piece on its own, centred on its middle. `along` is its long way at rest. */
export interface Severed { object: Group; along: Vector3; thick: number }
export function severed(body: BufferGeometry, material: MeshStandardMaterial, part: Part, joint: Vector3, turn: Quaternion, gone: Part | null = null): Severed {
  const { way, middle, stump } = PARTS[part], object = new Group(), mesh = new Mesh(pieceOf(body, part, gone), material), centre = restOf(part).addScaledVector(way, middle);
  mesh.position.copy(centre).negate();
  mesh.castShadow = mesh.receiveShadow = true;
  const end = rawEnd(stump * 0.95, way.clone().negate());
  end.position.copy(way).multiplyScalar(-middle);
  object.add(mesh, end);
  object.quaternion.copy(turn);
  object.position.copy(way).multiplyScalar(middle).applyQuaternion(turn).add(joint);
  return { object, along: way, thick: part === 'head' ? 0.11 : part.startsWith('thigh') ? 0.075 : 0.055 };
}
