import { BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry, type Material } from 'three';
import { loft, strap } from './shapes';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Places on the rifle that the animation needs, laid out as in shotgunModel.ts. */
export const RIFLE = {
  grip: v(0, -0.004, 0),
  butt: v(0, -0.02, -0.29),
  support: v(0, 0.004, 0.33),
  muzzle: v(0, 0.045, 0.83),
  ejection: v(-0.024, 0.055, 0.12),
  loading: v(0, 0.06, 0.12),
  /** The bolt handle at rest, and how far back it draws. */
  bolt: v(-0.058, 0.03, 0.045),
  stroke: 0.085,
};

/** A bolt-action hunting rifle with a long scope: oiled stock, dark barrel, brass worn through at the bolt. */
export function createRifle(): Group {
  const steel = new MeshStandardMaterial({ color: 0x24272c, roughness: 0.34, metalness: 0.65 });
  const bright = new MeshStandardMaterial({ color: 0x8d9298, roughness: 0.3, metalness: 0.7 });
  const wood = new MeshStandardMaterial({ color: 0x553019, roughness: 0.5 });
  const dark = new MeshStandardMaterial({ color: 0x121214, roughness: 0.7 });
  const leather = new MeshStandardMaterial({ color: 0x3f2d20, roughness: 0.9, side: DoubleSide });
  const glass = new MeshStandardMaterial({ color: 0x20304a, roughness: 0.08, metalness: 0.3, emissive: 0x0a1626 });
  const gun = new Group(), bolt = new Group();
  const add = (g: BufferGeometry, m: Material, to = gun) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); return mesh; };
  const tube = (r: number, y: number, z0: number, z1: number, m: Material, to = gun, r2 = r) => add(new CylinderGeometry(r2, r, z1 - z0, 14).rotateX(Math.PI / 2).translate(0, y, (z0 + z1) / 2), m, to);

  // One piece of wood from the butt to well under the barrel, with a raised comb for the cheek.
  add(loft([
    { z: -0.276, y: -0.036, w: 0.04, h: 0.126 }, { z: -0.2, y: -0.022, w: 0.043, h: 0.112 }, { z: -0.12, y: -0.008, w: 0.041, h: 0.082 }, { z: -0.06, y: 0, w: 0.036, h: 0.052 },
    { z: -0.01, y: 0.006, w: 0.034, h: 0.044 }, { z: 0.04, y: 0.014, w: 0.04, h: 0.05 }, { z: 0.2, y: 0.012, w: 0.042, h: 0.05 }, { z: 0.34, y: 0.014, w: 0.038, h: 0.042 }, { z: 0.5, y: 0.02, w: 0.03, h: 0.032 }, { z: 0.53, y: 0.024, w: 0.022, h: 0.024 },
  ], 0.28), wood);
  add(loft([{ z: -0.292, y: -0.037, w: 0.038, h: 0.122 }, { z: -0.274, y: -0.036, w: 0.041, h: 0.127 }], 0.25), dark);
  // Receiver and a long tapering barrel.
  add(loft([{ z: 0.02, y: 0.044, w: 0.026, h: 0.03 }, { z: 0.05, y: 0.046, w: 0.032, h: 0.036 }, { z: 0.21, y: 0.046, w: 0.032, h: 0.036 }, { z: 0.24, y: 0.045, w: 0.026, h: 0.028 }], 0.35), steel);
  tube(0.0125, 0.045, 0.22, 0.82, steel, gun, 0.0085);
  tube(0.0105, 0.045, 0.8, 0.83, steel);
  tube(0.0052, 0.045, 0.828, 0.8305, dark);
  add(new TorusGeometry(0.025, 0.003, 6, 14, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI).scale(1.6, 1, 1.25).translate(0, -0.006, 0.068), steel);
  add(new BoxGeometry(0.004, 0.02, 0.005).rotateX(-0.25).translate(0, -0.012, 0.066), bright);
  add(new BoxGeometry(0.026, 0.014, 0.075).translate(0, -0.016, 0.135), steel);
  // Scope on two rings.
  const y = 0.098;
  tube(0.0125, y, -0.03, 0.27, dark);
  tube(0.0125, y, 0.2, 0.29, dark, gun, 0.021);
  tube(0.021, y, 0.29, 0.335, dark);
  tube(0.0175, y, -0.075, -0.02, dark, gun, 0.0135);
  tube(0.0185, y, 0.332, 0.337, glass);
  tube(0.015, y, -0.077, -0.074, glass);
  for (const z of [0.055, 0.205]) { add(new TorusGeometry(0.0145, 0.004, 6, 16).translate(0, y, z), steel); add(new BoxGeometry(0.014, 0.03, 0.016).translate(0, 0.074, z), steel); }
  add(new CylinderGeometry(0.008, 0.008, 0.016, 10).translate(0, y + 0.018, 0.125), dark);
  add(new CylinderGeometry(0.008, 0.008, 0.016, 10).rotateZ(Math.PI / 2).translate(-0.018, y, 0.125), dark);

  // The bolt turns up a quarter and slides back. Its origin is on the line of the barrel.
  bolt.name = 'bolt';
  bolt.position.set(0, 0.05, 0.045);
  add(new CylinderGeometry(0.008, 0.008, 0.1, 10).rotateX(Math.PI / 2).translate(0, 0, 0.03), bright, bolt);
  add(new CylinderGeometry(0.0045, 0.0055, 0.056, 8).rotateZ(Math.PI / 2 - 0.35).translate(-0.031, -0.01, 0), bright, bolt);
  add(new SphereGeometry(0.0095, 10, 8).translate(-0.058, -0.02, 0), bright, bolt);
  gun.add(bolt);

  const sling = add(strap([v(0, -0.095, -0.2), v(0.004, -0.15, -0.08), v(0.006, -0.172, 0.1), v(0.006, -0.15, 0.28), v(0.004, -0.08, 0.42), v(0, 0.0, 0.48)], 0.024, 0.003, false, () => v(0, -1, 0.01)), leather);
  sling.name = 'slack';
  return gun;
}

/** One long brass round, standing along +Z. */
export function createCartridge(): Group {
  const round = new Group(), brass = new MeshStandardMaterial({ color: 0xb8924a, roughness: 0.32, metalness: 0.6 });
  round.add(new Mesh(new CylinderGeometry(0.0072, 0.0075, 0.046, 10).rotateX(Math.PI / 2).translate(0, 0, -0.012), brass),
    new Mesh(new CylinderGeometry(0.0012, 0.0046, 0.024, 10).rotateX(Math.PI / 2).translate(0, 0, 0.026), new MeshStandardMaterial({ color: 0x9b5b3a, roughness: 0.4, metalness: 0.5 })));
  return round;
}

/** A small card box of rounds, lid off. */
export function createCartridgeBox(): Group {
  const box = new Group(), card = new MeshStandardMaterial({ color: 0x3b4a3a, roughness: 0.9 }), pale = new MeshStandardMaterial({ color: 0xc9bb94, roughness: 0.9 });
  const add = (g: BufferGeometry, m: Material) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; box.add(mesh); };
  for (const s of [-1, 1]) { add(new BoxGeometry(0.003, 0.05, 0.05).translate(s * 0.045, 0.025, 0), card); add(new BoxGeometry(0.093, 0.05, 0.003).translate(0, 0.025, s * 0.025), card); add(new BoxGeometry(0.094, 0.016, 0.0035).translate(0, 0.026, s * 0.0252), pale); }
  add(new BoxGeometry(0.09, 0.004, 0.05).translate(0, 0.004, 0), card);
  for (let i = 0; i < 4; i++) { const r = createCartridge(); r.rotation.x = -Math.PI / 2; r.position.set(-0.03 + i * 0.02, 0.03, (i % 2) * 0.014 - 0.007); box.add(r); }
  return box;
}
