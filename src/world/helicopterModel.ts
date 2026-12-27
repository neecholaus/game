import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Shape, SphereGeometry, Vector3, type BufferGeometry, type Material, type Sprite } from 'three';
import { fuse } from '../render/fuse';
import { glow } from './Tower';

/** Places on it the game needs. The origin is on the ground between the skids, the nose towards +Z, and he sits in the door on the +X side. */
export const HELI = { floor: 0.82, sill: new Vector3(0.74, 0, 0.35), door: new Vector3(1.9, 0, 0.35), step: 0.34 };

export interface HelicopterModel { object: Group; /** Turn these with the engine. */ rotor: Group; tail: Group; /** Red, green, and the white one under the nose. */ lamps: Sprite[] }

/** A plain utility helicopter with its side doors open. No markings anywhere on it. */
export function createHelicopter(): HelicopterModel {
  const object = new Group(), rotor = new Group(), tail = new Group();
  const std = (color: number, roughness = 0.7, metalness = 0.15) => new MeshStandardMaterial({ color, roughness, metalness });
  const paint = std(0x6d7a68), dark = std(0x1f2325, 0.6), glass = new MeshStandardMaterial({ color: 0x16232b, roughness: 0.12, metalness: 0.4 }), inside = std(0x34393a, 0.95), web = std(0x6b2f22, 0.9), blade = new MeshStandardMaterial({ color: 0x1a1d1f, roughness: 0.6, transparent: true, opacity: 0.85, side: DoubleSide });
  const add = (g: BufferGeometry, m: Material, x = 0, y = 0, z = 0, to: Group = object) => { const mesh = new Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); return mesh; };
  const tube = (a: Vector3, b: Vector3, r: number, m: Material, r2 = r) => { const d = b.clone().sub(a), mesh = add(new CylinderGeometry(r2, r, d.length(), 10), m); mesh.position.copy(a).add(b).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()); return mesh; };
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

  // The body in slices from the side, with the doorway left open right through it.
  const slab = (points: [z: number, y: number][], wide: number, m: Material) => {
    const s = new Shape(); points.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
    const g = new ExtrudeGeometry(s, { depth: wide - 0.16, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 });
    return add(g.translate(0, 0, -(wide - 0.16) / 2).rotateY(-Math.PI / 2), m);
  };
  slab([[-1.5, 0.62], [1.7, 0.62], [1.7, HELI.floor - 0.06], [-1.5, HELI.floor - 0.06]], 2, paint); // belly
  slab([[-1.6, 2.24], [1.65, 2.24], [1.3, 2.46], [-1.6, 2.5]], 1.94, paint); // roof
  slab([[-1.9, 0.7], [-0.95, 0.7], [-0.95, 2.3], [-1.9, 2.3], [-2.5, 1.9], [-2.5, 1.35]], 1.96, paint); // behind the cabin
  slab([[1.55, 0.7], [2.55, 0.72], [2.95, 1.02], [2.8, 1.3], [1.55, 1.36]], 1.86, paint); // nose
  slab([[1.6, 1.34], [2.72, 1.32], [2.02, 2.2], [1.6, 2.28]], 1.72, glass); // windscreen
  for (const s of [-1, 1]) { tube(v(s * 0.93, 0.76, 1.52), v(s * 0.93, 2.3, 1.5), 0.05, paint); add(new BoxGeometry(0.05, 1.5, 0.9), paint, s * 1.06, 1.52, -1.35); }
  add(new BoxGeometry(1.8, 0.03, 2.5), inside, 0, HELI.floor, 0.3);
  add(new BoxGeometry(1.8, 1.4, 0.05), inside, 0, 1.52, -0.9);
  add(new BoxGeometry(1.8, 1.4, 0.05), inside, 0, 1.52, 1.5);
  add(new BoxGeometry(1.6, 0.06, 0.42), web, 0, 1.22, -0.62);
  add(new BoxGeometry(1.6, 0.6, 0.05), web, 0, 1.6, -0.82);
  // Engine on the roof, its exhaust, and the mast.
  slab([[-1.9, 2.46], [0.6, 2.46], [0.3, 2.86], [-1.6, 2.9]], 1, paint);
  tube(v(0, 2.75, -1.75), v(0, 2.82, -2.35), 0.17, dark, 0.2);
  tube(v(0, 2.8, 0), v(0, 3.3, 0), 0.08, dark);
  // Tail, narrowing aft, with a fin and a little wing.
  tube(v(0, 1.72, -2.3), v(0, 2.1, -7), 0.42, paint, 0.15);
  slab([[-7.4, 2], [-6.7, 2], [-7.25, 3.45], [-7.65, 3.45]], 0.2, paint);
  add(new BoxGeometry(2.2, 0.06, 0.5), paint, 0, 2, -5.9);
  // Skids, with a step across each side.
  for (const s of [-1, 1]) {
    tube(v(s * 1.18, 0.06, -1.7), v(s * 1.18, 0.06, 2.1), 0.055, dark); tube(v(s * 1.18, 0.06, 2.1), v(s * 1.18, 0.3, 2.5), 0.05, dark);
    for (const z of [-1, 1.35]) tube(v(s * 0.6, 0.66, z), v(s * 1.18, 0.08, z), 0.05, dark);
    tube(v(s * 1.14, HELI.step - 0.05, -0.4), v(s * 1.14, HELI.step - 0.05, 1.1), 0.04, dark);
    for (const z of [-0.4, 1.1]) tube(v(s * 0.8, 0.66, z), v(s * 1.14, HELI.step - 0.05, z), 0.03, dark);
  }
  // Two blades and a hub; the small one beside the fin.
  add(new CylinderGeometry(0.16, 0.16, 0.14, 12), dark, 0, 0, 0, rotor);
  for (const s of [-1, 1]) { const b = add(new BoxGeometry(5.6, 0.035, 0.34), blade, s * 2.95, 0.02, 0, rotor); b.rotation.x = s * 0.07; }
  // What the eye makes of them at speed.
  const blur = new Mesh(new CircleGeometry(5.75, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x20262a, transparent: true, opacity: 0.16, depthWrite: false, side: DoubleSide }));
  rotor.add(blur);
  rotor.position.set(0, 3.32, 0);
  for (const s of [-1, 1]) add(new BoxGeometry(0.03, 0.86, 0.12), blade, 0, s * 0.45, 0, tail);
  tail.position.set(0.24, 2.75, -7.15);
  const lamps = [glow(0xff2a18), glow(0x2aff5c), glow(0xfff0d0)];
  lamps[0].position.set(1.1, 1.0, 1.9); lamps[1].position.set(-1.1, 1.0, 1.9); lamps[2].position.set(0, 0.62, 2.5);
  add(new SphereGeometry(0.11, 10, 8), dark, 0, 0.64, 2.4);
  object.add(rotor, tail, ...lamps);
  fuse(object, [rotor, tail, ...lamps]);
  return { object, rotor, tail, lamps };
}
