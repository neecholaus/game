import { BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, type BufferGeometry, type Material, type Sprite } from 'three';
import { fuse } from '../render/fuse';
import { glow } from './Tower';
import { LAB } from './shelters/layout';

/** What cannot be walked through outside: x and z from the middle of the floor, and how wide. */
export const LAB_SOLIDS: [x: number, z: number, radius: number][] = [[-7.4, -1.7, 0.75], [-7.4, -0.8, 0.75], [-7.4, 0.3, 0.75], [6.8, -2.4, 0.35], [-6.6, 5.4, 0.3], [1.4, -5.1, 0.95], [2.6, -5.1, 0.95]];
/** Where the lantern hangs inside. */
export const LANTERN = new Vector3(0.4, 2.15, -0.4);

export interface LabModel { object: Group; mast: Sprite; porch: Sprite; cups: Group; screens: MeshStandardMaterial }

/** Everything that makes a hut into a lab: benches and screens inside, and a mast, tanks, a generator and instruments round it. Origin on the floorboards. */
export function createLab(): LabModel {
  const object = new Group(), cups = new Group();
  const std = (color: number, roughness = 0.7, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness });
  const steel = std(0x8d959a, 0.45, 0.6), dark = std(0x22272a, 0.6, 0.2), white = std(0xc9ccc8, 0.75), red = std(0x94321f, 0.7), orange = std(0xb8641e, 0.8), snow = std(0xc4d1e2, 1), wood = std(0x7d6147, 0.95), card = std(0x9a7b52, 1), glass = std(0x9fc0b8, 0.15), paper = std(0xd8d4c6, 1);
  const screens = new MeshStandardMaterial({ color: 0x0a1210, emissive: 0x3fd08a, emissiveIntensity: 0.9, roughness: 0.3 });
  const add = (g: BufferGeometry, m: Material, x: number, y: number, z: number, to: Group = object) => { const mesh = new Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); return mesh; };
  const box = (w: number, h: number, d: number, m: Material, x: number, y: number, z: number, ry = 0) => { const b = add(new BoxGeometry(w, h, d), m, x, y, z); b.rotation.y = ry; return b; };
  const rod = (a: [number, number, number], b: [number, number, number], r: number, m: Material) => { const p = new Vector3(...a), q = new Vector3(...b), d = q.clone().sub(p), mesh = add(new CylinderGeometry(r, r, d.length(), 7), m, 0, 0, 0); mesh.position.copy(p).add(q).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()); };
  const g = -LAB.step; // the ground

  // The long bench: drawers under it, then everything they were in the middle of.
  box(5, 0.05, 0.68, steel, 1, 0.89, -2.64);
  for (const x of [-1.05, 0.95, 2.95]) box(0.75, 0.82, 0.6, white, x, 0.45, -2.66);
  for (const x of [-1.05, 0.95, 2.95]) for (const y of [0.24, 0.48, 0.72]) box(0.24, 0.025, 0.03, dark, x, y, -2.35);
  for (const [x, turn] of [[0.15, 0.2], [2.15, -0.25]] as const) { box(0.52, 0.36, 0.04, dark, x, 1.21, -2.76, turn); box(0.46, 0.3, 0.012, screens, x + Math.sin(turn) * 0.024, 1.21, -2.76 + Math.cos(turn) * 0.024, turn); box(0.08, 0.14, 0.08, dark, x, 0.98, -2.78); box(0.42, 0.02, 0.15, dark, x, 0.925, -2.47, turn); }
  // A microscope, flasks, and a rack of samples.
  box(0.16, 0.03, 0.2, dark, 1.45, 0.93, -2.6); rod([1.45, 0.94, -2.68], [1.45, 1.2, -2.66], 0.025, white); rod([1.45, 1.06, -2.56], [1.45, 1.3, -2.66], 0.028, dark);
  for (let i = 0; i < 5; i++) add(new CylinderGeometry(0.018, 0.055, 0.15, 10), glass, -0.55 + i * 0.13, 0.99, -2.8 + (i % 2) * 0.12);
  box(0.4, 0.08, 0.14, white, 2.85, 0.955, -2.75); for (let i = 0; i < 7; i++) add(new CylinderGeometry(0.014, 0.014, 0.14, 6), i % 3 ? glass : red, 2.69 + i * 0.054, 1.03, -2.75);
  for (let i = 0; i < 9; i++) box(0.2, 0.003, 0.28, paper, -1.2 + (i * 0.37) % 1.1, 0.918 + i * 0.002, -2.5 - (i % 3) * 0.06, i * 0.7);
  // Pinned up over the bench, and one torn half away.
  for (let i = 0; i < 6; i++) box(0.26, 0.34, 0.005, i === 3 ? card : paper, -1.4 + i * 0.31, 1.72 + (i % 2) * 0.05, -3.0).rotation.z = (i % 3 - 1) * 0.05;
  // Cases of cores in the corner, and a stool gone over.
  for (const [x, y, z, m] of [[-4.4, 0.25, 2.62, orange], [-4.4, 0.25, 2.16, white], [-4.4, 0.72, 2.4, white]] as const) { box(0.7, 0.44, 0.44, m, x, y, z); box(0.72, 0.03, 0.46, dark, x, y + 0.13, z); }
  add(new CylinderGeometry(0.17, 0.17, 0.04, 12), wood, -0.4, 0.2, -1.75).rotation.z = 1.4; for (const s of [-1, 0, 1]) rod([-0.42, 0.2 + s * 0.12, -1.75 + s * 0.05], [-0.9, 0.1 + s * 0.1, -1.72 + s * 0.12], 0.014, wood);
  // The lantern on its hook.
  rod([LANTERN.x, LANTERN.y + 0.1, LANTERN.z], [LANTERN.x, 2.9, LANTERN.z], 0.008, dark);
  add(new CylinderGeometry(0.07, 0.07, 0.16, 10), new MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb866, emissiveIntensity: 2.4 }), LANTERN.x, LANTERN.y, LANTERN.z).castShadow = false; add(new CylinderGeometry(0.03, 0.09, 0.06, 10), dark, LANTERN.x, LANTERN.y + 0.11, LANTERN.z);

  // Two tanks in their cradles.
  for (const z of [-1.35, 0]) { add(new CylinderGeometry(0.52, 0.52, 1.1, 18), orange, -7.4, g + 0.85, z); for (const s of [-1, 1]) { add(new SphereGeometry(0.52, 18, 10), orange, -7.4, g + 0.85 + s * 0.55, z).scale.y = 0.35; } add(new CylinderGeometry(0.56, 0.56, 0.2, 14), dark, -7.4, g + 0.1, z); add(new SphereGeometry(0.5, 14, 6, 0, 6.3, 0, 1.2), snow, -7.4, g + 1.42, z).scale.y = 0.42; }
  rod([-7.4, g + 0.5, 0], [-5, g + 0.5, 0], 0.03, steel); rod([-7.4, g + 0.5, -1.35], [-7.4, g + 0.5, 0], 0.03, steel);
  // The generator, still running, under a lean-to of its own.
  box(2.2, 1, 0.95, red, 2, g + 0.62, -5.1); box(2.3, 0.1, 1.05, dark, 2, g + 0.08, -5.1); box(2.25, 0.1, 1, snow, 2, g + 1.17, -5.1); for (let i = 0; i < 6; i++) box(0.7, 0.03, 0.02, dark, 1.5, g + 0.4 + i * 0.09, -5.585); rod([2.8, g + 1.1, -5.1], [2.8, g + 1.75, -5.1], 0.05, dark); rod([2, g + 0.2, -4.6], [2, g + 0.2, -3.2], 0.025, dark);
  // The mast: three legs and their bracing, stays, a dish and a red light.
  const top = 11.5, mx = 6.8, mz = -2.4, foot = (k: number, y: number): [number, number, number] => { const r = 0.26 - 0.012 * y, a = k * 2.094; return [mx + Math.sin(a) * r, g + y, mz + Math.cos(a) * r]; };
  for (let k = 0; k < 3; k++) { rod(foot(k, 0), foot(k, top), 0.022, steel); for (let y = 0; y < top - 0.8; y += 0.8) rod(foot(k, y), foot(k + 1, y + 0.8), 0.011, steel); const a = k * 2.094 + 0.5; rod(foot(k, 9.5), [mx + Math.sin(a) * 4.2, g, mz + Math.cos(a) * 4.2], 0.008, dark); }
  const dish = (x: number, y: number, z: number, r: number, turn: number, tilt: number) => { const d = add(new SphereGeometry(r, 20, 8, 0, 6.3, 0, 0.95), new MeshStandardMaterial({ color: 0xd2d6d6, roughness: 0.6, side: DoubleSide }), x, y, z); d.rotation.set(tilt, turn, 0, 'YXZ'); };
  dish(mx + 0.1, g + 8.4, mz - 0.1, 0.62, 2.4, -1.5);
  // A larger one on the roof, tipped at the sky.
  const ridge = LAB.wallTop + LAB.rise; rod([-2.2, ridge - 0.2, 0], [-2.2, ridge + 0.75, 0], 0.07, steel); dish(-2.2, ridge + 1.9, -0.45, 1.25, 0.5, 2.4); rod([-2.2, ridge + 0.7, 0], [-1.75, ridge + 1.6, 0.75], 0.02, dark);
  rod([3.9, ridge - 0.5, 0.5], [3.9, ridge + 2.4, 0.5], 0.014, dark); rod([4.3, ridge - 0.5, -0.4], [4.3, ridge + 1.7, -0.4], 0.014, dark);
  // The weather, taken every hour by nobody.
  rod([-6.6, g, 5.4], [-6.6, g + 3.1, 5.4], 0.035, white); box(0.4, 0.46, 0.4, white, -6.6, g + 1.5, 5.4); for (let i = 0; i < 4; i++) box(0.44, 0.03, 0.44, white, -6.6, g + 1.33 + i * 0.11, 5.4); rod([-7.1, g + 2.8, 5.4], [-6.1, g + 2.8, 5.4], 0.018, white);
  cups.position.set(-6.1, g + 2.95, 5.4); for (let k = 0; k < 3; k++) { const a = k * 2.094; const c = add(new SphereGeometry(0.06, 8, 6), dark, Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17, cups); c.scale.z = 0.7; add(new BoxGeometry(0.01, 0.01, 0.17), dark, Math.sin(a) * 0.085, 0, Math.cos(a) * 0.085, cups).rotation.y = a; }
  // Lights that can be seen a long way off.
  const mast = glow(0xff2f1c), porch = glow(0xffd28a);
  mast.position.set(mx, g + top + 0.15, mz); porch.position.set(LAB.door.along, 2.42, LAB.halfZ + 0.3); porch.scale.setScalar(1.3);
  box(0.16, 0.12, 0.2, dark, LAB.door.along, 2.42, LAB.halfZ + 0.16);
  object.add(cups, mast, porch);
  fuse(object, [cups, mast, porch]);
  return { object, mast, porch, cups, screens };
}
