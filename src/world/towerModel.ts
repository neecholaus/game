import { BoxGeometry, CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PartId } from './shelters/stock';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Places on the tower the game needs. The origin is on the ground in the middle, and the set faces +Z. */
export const TOWER = {
  foot: 1.25, // middle to each leg, along X and Z
  cabinet: { x0: -0.56, x1: 0.56, z0: 1.95, z1: 2.5 },
  stand: { x: 0, z: 3.15 },
  crate: { x0: -2.35, x1: -1.55, z0: 2, z1: 2.55 },
  onCrate: { x: -1.95, y: 0.47, z: 2.27 },
  lamp: v(1.05, 2.75, 2.35),
};

export interface TowerModel { object: Group; parts: Record<PartId, Group>; /** Small lights on the set: one for each part, then the big one. */ dials: MeshStandardMaterial[]; bulb: MeshStandardMaterial }

/** A steel lattice mast in worn red and white bands, with the radio set in a cabinet at its foot. */
export function createTower(height: number): TowerModel {
  const object = new Group(), red = new MeshStandardMaterial({ color: 0x8a3526, roughness: 0.8, metalness: 0.2 }), white = new MeshStandardMaterial({ color: 0xb9b6ac, roughness: 0.8, metalness: 0.2 });
  const box = new MeshStandardMaterial({ color: 0x59665c, roughness: 0.75, metalness: 0.25 }), dark = new MeshStandardMaterial({ color: 0x1d2022, roughness: 0.6, metalness: 0.4 }), wood = new MeshStandardMaterial({ color: 0x6d553d, roughness: 0.95 });
  const add = (g: BufferGeometry, m: Material, to: Group = object) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); return mesh; };
  const bar = (a: Vector3, b: Vector3, r: number): BufferGeometry => {
    const d = b.clone().sub(a), g = new CylinderGeometry(r, r, d.length(), 5);
    return g.applyMatrix4(new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(v(0, 1, 0), d.normalize()), v(1, 1, 1)));
  };
  // Legs lean in as they climb, tied together at every bay.
  const bays = 13, bands: BufferGeometry[][] = [[], []];
  const corner = (k: number, i: number) => { const t = k / bays, w = TOWER.foot * (1 - t) ** 1.15 * 0.86 + 0.17, s = [[1, 1], [1, -1], [-1, -1], [-1, 1]][i % 4]; return v(s[0] * w, t * height, s[1] * w); };
  for (let k = 0; k < bays; k++) {
    const band = bands[k % 4 < 2 ? 0 : 1];
    for (let i = 0; i < 4; i++) band.push(bar(corner(k, i), corner(k + 1, i), 0.055), bar(corner(k + 1, i), corner(k + 1, i + 1), 0.028), bar(corner(k, i), corner(k + 1, i + 1), 0.024), bar(corner(k, i + 1), corner(k + 1, i), 0.024));
  }
  bands.forEach((b, i) => add(mergeGeometries(b), i ? white : red));
  add(new CylinderGeometry(0.03, 0.045, 3, 6).translate(0, height + 1.5, 0), white);
  add(new CylinderGeometry(0.16, 0.16, 0.3, 10).translate(0.12, height + 0.15, 0), dark);
  // Two dishes and the cable that feeds them.
  for (const [y, turn] of [[height * 0.72, 0.5], [height * 0.8, 2.4]]) add(new CylinderGeometry(0.62, 0.3, 0.32, 18).rotateX(Math.PI / 2).translate(0, 0, 0.75).rotateY(turn).translate(0, y, 0), white);
  add(bar(v(0.2, 1.4, 1.95), v(0.1, height * 0.8, 0.2), 0.022), dark);
  for (let i = 0; i < 4; i++) { const c = corner(0, i); add(new BoxGeometry(0.6, 0.34, 0.6).translate(c.x, 0.06, c.z), new MeshStandardMaterial({ color: 0x7d7f7d, roughness: 1 })); }

  // The cabinet, standing open, with a shelf for each thing it is missing.
  const c = TOWER.cabinet, w = c.x1 - c.x0, d = c.z1 - c.z0, mx = 0, mz = (c.z0 + c.z1) / 2;
  add(mergeGeometries([
    new BoxGeometry(w, 1.62, 0.04).translate(mx, 0.93, c.z0 + 0.02), new BoxGeometry(0.04, 1.62, d).translate(c.x0 + 0.02, 0.93, mz), new BoxGeometry(0.04, 1.62, d).translate(c.x1 - 0.02, 0.93, mz),
    new BoxGeometry(w + 0.1, 0.05, d + 0.12).translate(mx, 1.76, mz + 0.02), new BoxGeometry(w, 0.12, d).translate(mx, 0.08, mz), new BoxGeometry(w - 0.06, 0.03, d - 0.08).translate(mx, 0.72, mz),
    new BoxGeometry(0.03, 1.58, 0.5).rotateY(0.5).translate(c.x1 + 0.13, 0.93, c.z1 + 0.2),
  ]), box);
  add(new BoxGeometry(w - 0.12, 0.62, 0.3).translate(mx, 1.38, c.z0 + 0.2), dark);
  const dials: MeshStandardMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const m = new MeshStandardMaterial({ color: 0x15100c, emissive: 0xffa040, emissiveIntensity: 0, roughness: 0.4 });
    dials.push(m);
    add(i < 3 ? new CylinderGeometry(0.018, 0.018, 0.02, 10).rotateX(Math.PI / 2).translate(-0.36 + i * 0.09, 1.6, c.z0 + 0.355) : new BoxGeometry(0.3, 0.13, 0.015).translate(0.22, 1.5, c.z0 + 0.355), m);
  }
  for (let i = 0; i < 3; i++) add(new CylinderGeometry(0.035, 0.035, 0.04, 14).rotateX(Math.PI / 2).translate(0.1 + i * 0.12, 1.26, c.z0 + 0.365), box);

  const parts: Record<PartId, Group> = { battery: new Group(), fuse: new Group(), handset: new Group() };
  add(new BoxGeometry(0.42, 0.3, 0.26).translate(-0.18, 0.3, mz + 0.03), dark, parts.battery);
  add(mergeGeometries([bar(v(-0.3, 0.45, mz), v(-0.3, 1.1, c.z0 + 0.1), 0.012), bar(v(-0.08, 0.45, mz), v(-0.02, 1.1, c.z0 + 0.1), 0.012)]), red, parts.battery);
  add(new CylinderGeometry(0.026, 0.026, 0.13, 10).rotateZ(Math.PI / 2).translate(-0.27, 1.42, c.z0 + 0.375), white, parts.fuse);
  add(mergeGeometries([new CylinderGeometry(0.02, 0.02, 0.2, 8).translate(-0.46, 1.32, c.z1 - 0.06), new CylinderGeometry(0.037, 0.037, 0.05, 12).rotateZ(1.57).translate(-0.44, 1.43, c.z1 - 0.06), new CylinderGeometry(0.037, 0.037, 0.05, 12).rotateZ(1.57).translate(-0.44, 1.21, c.z1 - 0.06)]), dark, parts.handset);
  for (const p of Object.values(parts)) object.add(p);

  // A work lamp on a pole, and a crate somebody left.
  const l = TOWER.lamp, bulb = new MeshStandardMaterial({ color: 0xcfd2cc, emissive: 0xffe2b0, emissiveIntensity: 0 });
  add(mergeGeometries([bar(v(l.x, 0, l.z - 0.1), v(l.x, l.y + 0.1, l.z - 0.1), 0.028), new CylinderGeometry(0.06, 0.17, 0.17, 12).translate(l.x, l.y + 0.12, l.z)]), dark);
  add(new CylinderGeometry(0.07, 0.07, 0.05, 12).translate(l.x, l.y + 0.03, l.z), bulb);
  const k = TOWER.crate, cw = k.x1 - k.x0, cd = k.z1 - k.z0, cx = (k.x0 + k.x1) / 2, cz = (k.z0 + k.z1) / 2;
  add(mergeGeometries([0.09, 0.23, 0.37].map((y) => new BoxGeometry(cw, 0.12, cd).translate(cx, y, cz)).concat(new BoxGeometry(cw + 0.04, 0.03, cd + 0.04).translate(cx, 0.45, cz))), wood);
  return { object, parts, dials, bulb };
}
