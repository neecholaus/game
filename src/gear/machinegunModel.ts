import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry, Vector3, type BufferGeometry, type Material } from 'three';
import { loft } from './shapes';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Places on the machine gun that the animation needs, laid out as in shotgunModel.ts. */
export const MACHINEGUN = {
  grip: v(0, -0.034, 0.002),
  butt: v(0, 0.012, -0.31),
  support: v(0, 0.012, 0.36),
  muzzle: v(0, 0.056, 0.76),
  ejection: v(-0.03, 0.05, 0.13),
  /** The middle of the box of rounds hung under it. */
  loading: v(0, -0.075, 0.165),
  /** The cocking handle at rest, on the left, and how far back it draws. */
  handle: v(0.036, 0.05, 0.2),
  stroke: 0,
  travel: 0.08,
  magazine: true,
};

/** An old army machine gun: grey steel worn pale, walnut furniture, a box of belted rounds slung underneath. */
export function createMachinegun(): Group {
  const steel = new MeshStandardMaterial({ color: 0x2f3337, roughness: 0.45, metalness: 0.55 });
  const worn = new MeshStandardMaterial({ color: 0x575b60, roughness: 0.42, metalness: 0.6 });
  const wood = new MeshStandardMaterial({ color: 0x5b3821, roughness: 0.62 });
  const dark = new MeshStandardMaterial({ color: 0x131313, roughness: 0.85 });
  const drab = new MeshStandardMaterial({ color: 0x4a5038, roughness: 0.75, metalness: 0.15 });
  const brass = new MeshStandardMaterial({ color: 0xb8924a, roughness: 0.32, metalness: 0.6 });
  const gun = new Group(), slide = new Group(), magazine = new Group();
  const add = (g: BufferGeometry, m: Material, to = gun) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); };
  const tube = (r: number, y: number, z0: number, z1: number, m: Material, r2 = r, x = 0) => add(new CylinderGeometry(r2, r, z1 - z0, 14).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2), m);
  const box = (w: number, h: number, l: number, x: number, y: number, z: number, m: Material, to = gun) => add(new BoxGeometry(w, h, l).translate(x, y, z), m, to);

  // Stock and pad, in line with the barrel so it kicks straight back.
  add(loft([{ z: -0.295, y: 0.004, w: 0.042, h: 0.132 }, { z: -0.22, y: 0.014, w: 0.044, h: 0.112 }, { z: -0.12, y: 0.034, w: 0.042, h: 0.07 }, { z: -0.055, y: 0.042, w: 0.04, h: 0.058 }], 0.4), wood);
  add(loft([{ z: -0.312, y: 0.003, w: 0.04, h: 0.128 }, { z: -0.293, y: 0.004, w: 0.044, h: 0.136 }], 0.4), dark);
  // Receiver, top cover and feed tray.
  add(loft([{ z: -0.065, y: 0.042, w: 0.044, h: 0.062 }, { z: -0.05, y: 0.042, w: 0.05, h: 0.074 }, { z: 0.27, y: 0.042, w: 0.05, h: 0.074 }, { z: 0.285, y: 0.044, w: 0.044, h: 0.062 }], 0.85), steel);
  add(loft([{ z: 0.02, y: 0.088, w: 0.042, h: 0.02 }, { z: 0.035, y: 0.09, w: 0.047, h: 0.03 }, { z: 0.24, y: 0.09, w: 0.047, h: 0.028 }, { z: 0.255, y: 0.087, w: 0.042, h: 0.018 }], 0.8), worn);
  box(0.016, 0.01, 0.07, 0.031, 0.066, 0.165, steel);
  box(0.003, 0.022, 0.06, -0.0255, 0.05, 0.13, dark);
  // Pistol grip, guard and trigger.
  add(loft([{ z: 0, y: 0, w: 0.03, h: 0.046 }, { z: 0.05, y: 0, w: 0.034, h: 0.048 }, { z: 0.1, y: 0, w: 0.032, h: 0.046 }], 0.4).rotateX(Math.PI / 2 + 0.28).translate(0, 0.012, 0.012), wood);
  add(new TorusGeometry(0.02, 0.003, 6, 14, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI).scale(1.4, 1, 1.35).translate(0, 0.004, 0.062), steel);
  box(0.005, 0.022, 0.006, 0, -0.004, 0.058, worn);
  // Forend, vented jacket and a heavy barrel with a flash hider.
  add(loft([{ z: 0.28, y: 0.036, w: 0.044, h: 0.054 }, { z: 0.31, y: 0.034, w: 0.05, h: 0.062 }, { z: 0.44, y: 0.036, w: 0.046, h: 0.054 }, { z: 0.46, y: 0.038, w: 0.038, h: 0.044 }], 0.45), wood);
  tube(0.0165, 0.056, 0.28, 0.58, steel);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) box(0.004, 0.011, 0.016, s * 0.0155, 0.058, 0.485 + i * 0.026, dark);
  tube(0.0105, 0.056, 0.56, 0.72, worn);
  tube(0.0115, 0.056, 0.695, 0.76, steel, 0.0165);
  tube(0.009, 0.056, 0.759, 0.7605, dark);
  tube(0.0065, 0.024, 0.45, 0.58, worn);
  // Bipod folded back along the barrel.
  box(0.034, 0.016, 0.022, 0, 0.034, 0.6, steel);
  for (const s of [-1, 1]) { tube(0.0055, 0.026, 0.36, 0.6, steel, 0.0055, s * 0.031); box(0.018, 0.008, 0.026, s * 0.032, 0.026, 0.355, dark); }
  // Sights and a handle to carry it by.
  box(0.004, 0.03, 0.006, 0, 0.088, 0.565, worn); box(0.022, 0.006, 0.016, 0, 0.075, 0.565, steel);
  box(0.024, 0.02, 0.008, 0, 0.11, 0.012, steel); box(0.004, 0.008, 0.009, 0, 0.12, 0.012, dark);
  box(0.008, 0.04, 0.012, -0.012, 0.1, 0.3, steel); add(new CylinderGeometry(0.009, 0.009, 0.1, 10).rotateX(Math.PI / 2).translate(-0.02, 0.122, 0.33), wood);

  slide.name = 'slide';
  slide.position.copy(MACHINEGUN.handle);
  box(0.02, 0.008, 0.012, -0.004, 0, 0, worn, slide);
  add(new CylinderGeometry(0.0065, 0.0065, 0.024, 10).rotateZ(Math.PI / 2).translate(0.014, 0, 0), worn, slide);
  gun.add(slide);

  magazine.name = 'magazine';
  magazine.position.copy(MACHINEGUN.loading);
  add(loft([{ z: -0.062, y: 0, w: 0.074, h: 0.11 }, { z: -0.056, y: 0, w: 0.08, h: 0.118 }, { z: 0.056, y: 0, w: 0.08, h: 0.118 }, { z: 0.062, y: 0, w: 0.074, h: 0.11 }], 0.9), drab, magazine);
  box(0.084, 0.008, 0.122, 0, 0.052, 0, steel, magazine); box(0.03, 0.03, 0.004, 0, 0.02, 0.063, steel, magazine);
  // The belt climbing out of the box and into the side of the tray.
  for (let i = 0; i < 5; i++) add(new CylinderGeometry(0.0052, 0.0052, 0.05, 8).rotateX(Math.PI / 2).translate(0.046 - i * 0.0018, 0.066 + i * 0.0165, 0), brass, magazine);
  for (const part of magazine.children.slice(-5)) part.name = 'round';
  gun.add(magazine);
  return gun;
}

/** An army ammunition can with the lid open and a belt folded over the lip. */
export function createAmmoCan(): Group {
  const can = new Group(), drab = new MeshStandardMaterial({ color: 0x4a5038, roughness: 0.75, metalness: 0.15 }), pale = new MeshStandardMaterial({ color: 0xb9a85c, roughness: 0.9 }), brass = new MeshStandardMaterial({ color: 0xb8924a, roughness: 0.32, metalness: 0.6 });
  const add = (g: BufferGeometry, m: Material) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; can.add(mesh); };
  for (const s of [-1, 1]) { add(new BoxGeometry(0.004, 0.15, 0.24).translate(s * 0.052, 0.075, 0), drab); add(new BoxGeometry(0.108, 0.15, 0.004).translate(0, 0.075, s * 0.12), drab); add(new BoxGeometry(0.0045, 0.022, 0.12).translate(s * 0.0525, 0.09, 0), pale); }
  add(new BoxGeometry(0.1, 0.004, 0.236).translate(0, 0.004, 0), drab);
  add(new BoxGeometry(0.11, 0.008, 0.244).translate(0, 0.055, 0).rotateZ(1.75).translate(-0.004, 0.15, 0), drab);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) add(new CylinderGeometry(0.0055, 0.0055, 0.052, 8).rotateX(Math.PI / 2).translate(-0.042 + i * 0.012, 0.133 + (i % 2) * 0.004, -0.055 + row * 0.1), brass);
  for (let i = 0; i < 6; i++) add(new CylinderGeometry(0.0055, 0.0055, 0.052, 8).rotateX(Math.PI / 2).translate(0.05 + Math.min(i, 1) * 0.011, 0.152 - i * 0.0125, 0.045), brass);
  return can;
}
