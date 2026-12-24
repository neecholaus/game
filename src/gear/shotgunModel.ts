import { BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry, type Material } from 'three';
import { loft, strap } from './shapes';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/**
 * Places on the gun that the animation needs. The origin is the wrist of the stock where the right hand goes,
 * the muzzle points along +Z and the sights are up +Y. A new model only has to keep these right.
 */
export const SHOTGUN = {
  grip: v(0, -0.004, 0),
  butt: v(0, -0.02, -0.285),
  support: v(0, 0.012, 0.325),
  muzzle: v(0, 0.052, 0.68),
  ejection: v(-0.024, 0.05, 0.13),
  loading: v(0, -0.012, 0.13),
  /** How far the forend slides back. */
  stroke: 0.078,
};

/** A plain pump-action: walnut worn pale at the edges, blued steel gone grey. */
export function createShotgun(): Group {
  const steel = new MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.38, metalness: 0.6 });
  const worn = new MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.45, metalness: 0.6 });
  const wood = new MeshStandardMaterial({ color: 0x6b4125, roughness: 0.62 });
  const dark = new MeshStandardMaterial({ color: 0x15130f, roughness: 0.85 });
  const leather = new MeshStandardMaterial({ color: 0x4b3524, roughness: 0.9, side: DoubleSide });
  const gun = new Group(), forend = new Group();
  const add = (g: BufferGeometry, m: Material, to = gun) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); return mesh; };
  const tube = (r: number, y: number, z0: number, z1: number, m: Material, to = gun, r2 = r) =>
    add(new CylinderGeometry(r2, r, z1 - z0, 14).rotateX(Math.PI / 2).translate(0, y, (z0 + z1) / 2), m, to);

  // Stock: thin at the wrist, deepening to the butt, with a rubber pad.
  add(loft([
    { z: -0.27, y: -0.034, w: 0.042, h: 0.13 }, { z: -0.2, y: -0.026, w: 0.044, h: 0.108 }, { z: -0.12, y: -0.012, w: 0.042, h: 0.078 },
    { z: -0.06, y: 0.002, w: 0.036, h: 0.054 }, { z: -0.015, y: 0.008, w: 0.034, h: 0.044 }, { z: 0.03, y: 0.022, w: 0.036, h: 0.05 }, { z: 0.05, y: 0.03, w: 0.036, h: 0.058 },
  ], 0.25), wood);
  add(loft([{ z: -0.288, y: -0.035, w: 0.038, h: 0.126 }, { z: -0.283, y: -0.035, w: 0.043, h: 0.133 }, { z: -0.268, y: -0.034, w: 0.043, h: 0.132 }], 0.25), dark);
  // Receiver.
  add(loft([
    { z: 0.04, y: 0.038, w: 0.034, h: 0.05 }, { z: 0.055, y: 0.036, w: 0.037, h: 0.068 }, { z: 0.225, y: 0.036, w: 0.037, h: 0.07 }, { z: 0.232, y: 0.036, w: 0.033, h: 0.064 },
  ], 0.72), steel);
  add(new BoxGeometry(0.003, 0.024, 0.066).translate(-0.0185, 0.052, 0.135), dark);
  add(new BoxGeometry(0.02, 0.004, 0.07).translate(0, 0.0, 0.135), dark);
  // Trigger and guard.
  add(new TorusGeometry(0.026, 0.0032, 6, 14, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI).scale(1.6, 1, 1.25).translate(0, 0.004, 0.072), worn);
  add(new BoxGeometry(0.004, 0.02, 0.005).rotateX(-0.25).translate(0, -0.004, 0.07), worn);
  // Barrel over the magazine tube.
  tube(0.0115, 0.052, 0.22, 0.68, steel);
  tube(0.0088, 0.052, 0.676, 0.6805, dark);
  tube(0.0112, 0.024, 0.22, 0.6, worn);
  tube(0.0135, 0.024, 0.598, 0.622, steel);
  add(new BoxGeometry(0.01, 0.032, 0.014).translate(0, 0.038, 0.575), steel);
  add(new SphereGeometry(0.0034, 8, 6).translate(0, 0.066, 0.668), new MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.4, metalness: 0.5 }));

  forend.name = 'forend';
  add(loft([{ z: 0.285, y: 0.022, w: 0.036, h: 0.034 }, { z: 0.295, y: 0.02, w: 0.045, h: 0.044 }, { z: 0.445, y: 0.02, w: 0.043, h: 0.042 }, { z: 0.455, y: 0.022, w: 0.035, h: 0.034 }], 0.3), wood, forend);
  for (let i = 0; i < 8; i++) add(new TorusGeometry(0.0222, 0.0016, 5, 16).scale(1, 0.98, 1).translate(0, 0.02, 0.312 + i * 0.0165), dark, forend);
  for (const x of [-0.013, 0.013]) add(new BoxGeometry(0.003, 0.007, 0.075).translate(x, 0.022, 0.255), worn, forend);
  gun.add(forend);

  // The sling hangs slack while the gun is in hand.
  const sling = add(strap([v(0, -0.095, -0.2), v(0.004, -0.15, -0.08), v(0.006, -0.172, 0.1), v(0.006, -0.15, 0.3), v(0.004, -0.08, 0.48), v(0, 0.008, 0.575)], 0.026, 0.003, false, () => v(0, -1, 0.01)), leather);
  sling.name = 'slack';
  return gun;
}

/** The same sling, tight round the wearer from the right shoulder to the left hip. In the chest's space. */
export function createWornSling(): Mesh {
  const path = [v(-0.125, 0.268, -0.02), v(-0.1, 0.215, 0.115), v(-0.02, 0.07, 0.172), v(0.085, -0.075, 0.165), v(0.17, -0.18, 0.075), v(0.178, -0.2, -0.05), v(0.09, -0.12, -0.165), v(-0.03, 0.05, -0.178), v(-0.115, 0.2, -0.13)];
  const mesh = new Mesh(strap(path, 0.034, 0.007, true, (p) => v(p.x, p.y > 0.2 ? 0.3 : 0, p.z)), new MeshStandardMaterial({ color: 0x4b3524, roughness: 0.9, side: DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A red paper shell with a brass head, standing along +Z. */
export function createShell(): Group {
  const shell = new Group();
  const brass = new Mesh(new CylinderGeometry(0.0108, 0.0112, 0.016, 10).rotateX(Math.PI / 2).translate(0, 0, -0.024), new MeshStandardMaterial({ color: 0xb48a3c, roughness: 0.35, metalness: 0.6 }));
  const case_ = new Mesh(new CylinderGeometry(0.0102, 0.0102, 0.05, 10).rotateX(Math.PI / 2).translate(0, 0, 0.008), new MeshStandardMaterial({ color: 0x8e2119, roughness: 0.6 }));
  shell.add(brass, case_);
  return shell;
}

/** A small carton, open at the top with the brass showing. */
export function createShellBox(): Group {
  const box = new Group();
  const card = new MeshStandardMaterial({ color: 0x7d2c20, roughness: 0.9 }), band = new MeshStandardMaterial({ color: 0xcdbb91, roughness: 0.9 });
  const add = (g: BufferGeometry, m: Material) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; box.add(mesh); };
  for (const s of [-1, 1]) {
    add(new BoxGeometry(0.003, 0.06, 0.1).translate(s * 0.062, 0.03, 0), card);
    add(new BoxGeometry(0.124, 0.06, 0.003).translate(0, 0.03, s * 0.05), card);
    add(new BoxGeometry(0.0035, 0.022, 0.101).translate(s * 0.0622, 0.03, 0), band);
    add(new BoxGeometry(0.125, 0.022, 0.0035).translate(0, 0.03, s * 0.0502), band);
  }
  add(new BoxGeometry(0.12, 0.02, 0.096).translate(0, 0.012, 0), card);
  add(new BoxGeometry(0.124, 0.05, 0.003).rotateX(-0.9).translate(0, 0.08, -0.068), card);
  for (let i = 0; i < 12; i++) {
    const shell = createShell();
    shell.rotation.x = Math.PI / 2;
    shell.position.set(-0.044 + (i % 4) * 0.029, 0.034, -0.03 + Math.floor(i / 4) * 0.03);
    box.add(shell);
  }
  return box;
}
