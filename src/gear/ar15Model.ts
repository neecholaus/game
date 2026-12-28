import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry, Vector3, type BufferGeometry, type Material } from 'three';
import { loft } from './shapes';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Places on the AR-15 that the animation needs, laid out as in shotgunModel.ts. */
export const AR15 = {
  grip: v(0, -0.034, 0.002),
  butt: v(0, 0.018, -0.285),
  support: v(0, 0.012, 0.33),
  /** The end of the silencer, and of the barrel without it. */
  muzzle: v(0, 0.045, 0.75),
  bareMuzzle: v(0, 0.045, 0.59),
  ejection: v(-0.026, 0.05, 0.12),
  /** The middle of the magazine. */
  loading: v(0, -0.075, 0.137),
  /** The catch on the left that lets the bolt go home on a fresh magazine. */
  handle: v(0.03, 0.03, 0.17),
  stroke: 0,
  /** How far back the bolt is seen to go. */
  travel: 0.045,
  magazine: true,
};

/** A plain black rifle with sand-coloured furniture, a small sight on top and a long silencer. */
export function createAr15(): Group {
  const black = new MeshStandardMaterial({ color: 0x25272a, roughness: 0.55, metalness: 0.4 });
  const worn = new MeshStandardMaterial({ color: 0x4d5054, roughness: 0.42, metalness: 0.6 });
  const sand = new MeshStandardMaterial({ color: 0x7b6a4e, roughness: 0.8 });
  const dark = new MeshStandardMaterial({ color: 0x101112, roughness: 0.85 });
  const glass = new MeshStandardMaterial({ color: 0x3a2030, roughness: 0.1, metalness: 0.3, emissive: 0x2a0806 });
  const gun = new Group(), slide = new Group(), magazine = new Group(), hush = new Group(), y = 0.045;
  const add = (g: BufferGeometry, m: Material, to = gun) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); };
  const tube = (r: number, z0: number, z1: number, m: Material, to = gun, r2 = r, h = y) => add(new CylinderGeometry(r2, r, z1 - z0, 16).rotateX(Math.PI / 2).translate(0, h, (z0 + z1) / 2), m, to);
  const box = (w: number, h: number, l: number, x: number, up: number, z: number, m: Material, to = gun) => add(new BoxGeometry(w, h, l).translate(x, up, z), m, to);

  // The stock slides on a tube behind the receiver.
  tube(0.0145, -0.2, -0.035, black);
  add(loft([{ z: -0.272, y: 0.006, w: 0.034, h: 0.124 }, { z: -0.235, y: 0.012, w: 0.036, h: 0.106 }, { z: -0.185, y: 0.032, w: 0.036, h: 0.06 }, { z: -0.115, y: 0.04, w: 0.034, h: 0.046 }], 0.6), sand);
  add(loft([{ z: -0.287, y: 0.004, w: 0.032, h: 0.12 }, { z: -0.27, y: 0.006, w: 0.036, h: 0.128 }], 0.6), dark);
  // Upper and lower receivers, the well for the magazine, and the cocking handle at the back.
  add(loft([{ z: -0.045, y: 0.05, w: 0.03, h: 0.036 }, { z: -0.03, y: 0.051, w: 0.034, h: 0.042 }, { z: 0.185, y: 0.051, w: 0.034, h: 0.042 }, { z: 0.195, y: 0.05, w: 0.03, h: 0.036 }], 0.6), black);
  add(loft([{ z: -0.04, y: 0.022, w: 0.024, h: 0.026 }, { z: 0.02, y: 0.018, w: 0.027, h: 0.034 }, { z: 0.09, y: 0.018, w: 0.028, h: 0.034 }, { z: 0.18, y: 0.02, w: 0.028, h: 0.03 }], 0.85), black);
  box(0.031, 0.05, 0.072, 0, -0.004, 0.137, black);
  box(0.044, 0.007, 0.012, 0, 0.066, -0.046, worn);
  box(0.003, 0.018, 0.058, -0.0165, 0.052, 0.12, dark);
  box(0.004, 0.024, 0.01, 0.0165, 0.026, 0.17, worn);
  // Grip, guard and trigger.
  add(loft([{ z: 0, y: 0, w: 0.026, h: 0.044 }, { z: 0.05, y: 0, w: 0.031, h: 0.044 }, { z: 0.098, y: 0, w: 0.029, h: 0.046 }], 0.4).rotateX(Math.PI / 2 + 0.36).translate(0, 0.01, 0.006), sand);
  add(new TorusGeometry(0.019, 0.0026, 6, 14, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI).scale(1.4, 1, 1.3).translate(0, 0.004, 0.062), black);
  box(0.005, 0.021, 0.005, 0, -0.003, 0.056, worn);
  // Slim forend with slots down its sides, and a rail along the whole top.
  add(loft([{ z: 0.196, y, w: 0.038, h: 0.046 }, { z: 0.21, y, w: 0.042, h: 0.05 }, { z: 0.47, y, w: 0.04, h: 0.047 }, { z: 0.478, y, w: 0.034, h: 0.04 }], 0.7), sand);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) box(0.002, 0.011, 0.03, s * 0.0202, y + 0.002, 0.24 + i * 0.048, dark);
  box(0.017, 0.007, 0.5, 0, 0.0735, 0.222, black);
  for (let i = 0; i < 24; i++) box(0.02, 0.004, 0.009, 0, 0.0785, -0.018 + i * 0.0205, black);
  tube(0.0088, 0.47, 0.575, black);
  tube(0.0105, 0.555, 0.59, worn);
  tube(0.0045, 0.5895, 0.5905, dark);
  // A small sight with a red dot in it, and a post folded down at the front.
  box(0.026, 0.012, 0.05, 0, 0.087, 0.1, black);
  tube(0.0165, 0.07, 0.132, black, gun, 0.0165, 0.109);
  tube(0.0138, 0.1318, 0.1325, glass, gun, 0.0138, 0.109);
  tube(0.0138, 0.0695, 0.0702, glass, gun, 0.0138, 0.109);
  box(0.014, 0.009, 0.034, 0, 0.0845, 0.45, black);

  // A plain tube longer than the pistol's.
  hush.name = 'silencer';
  tube(0.0188, 0.565, 0.748, dark, hush);
  tube(0.0188, 0.553, 0.565, black, hush, 0.0145);
  for (const z of [0.58, 0.587, 0.594]) tube(0.0193, z, z + 0.003, worn, hush);
  tube(0.0175, 0.7475, 0.7505, worn, hush);
  tube(0.0048, 0.7503, 0.7512, new MeshStandardMaterial({ color: 0x030303, roughness: 1 }), hush);
  gun.add(hush);

  // What shows of the bolt through the port on the right.
  slide.name = 'slide';
  slide.position.set(0, 0, 0.12);
  box(0.0036, 0.015, 0.05, -0.0166, 0.052, 0, worn, slide);
  gun.add(slide);

  magazine.name = 'magazine';
  magazine.position.copy(AR15.loading);
  // Curving forward as it goes down.
  add(loft([{ z: -0.095, y: 0.022, w: 0.022, h: 0.058 }, { z: -0.045, y: 0.009, w: 0.022, h: 0.058 }, { z: 0.01, y: 0.001, w: 0.022, h: 0.058 }, { z: 0.075, y: 0, w: 0.022, h: 0.058 }], 0.8).rotateX(-Math.PI / 2).scale(1, 1, -1), black, magazine);
  gun.add(magazine);
  for (const part of magazine.children) { const m = part as Mesh; const i = m.geometry.getIndex()!; for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); } m.geometry.computeVertexNormals(); }
  return gun;
}

/** A small card box of rounds, lid off. */
export function createCartridgeBox(): Group {
  const box = new Group(), card = new MeshStandardMaterial({ color: 0x3b4a3a, roughness: 0.9 }), pale = new MeshStandardMaterial({ color: 0xc9bb94, roughness: 0.9 });
  const brass = new MeshStandardMaterial({ color: 0xb8924a, roughness: 0.32, metalness: 0.6 }), copper = new MeshStandardMaterial({ color: 0x9b5b3a, roughness: 0.4, metalness: 0.5 });
  const add = (g: BufferGeometry, m: Material) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; box.add(mesh); };
  for (const s of [-1, 1]) { add(new BoxGeometry(0.003, 0.05, 0.05).translate(s * 0.045, 0.025, 0), card); add(new BoxGeometry(0.093, 0.05, 0.003).translate(0, 0.025, s * 0.025), card); add(new BoxGeometry(0.094, 0.016, 0.0035).translate(0, 0.026, s * 0.0252), pale); }
  add(new BoxGeometry(0.09, 0.004, 0.05).translate(0, 0.004, 0), card);
  for (let i = 0; i < 18; i++) { const x = -0.036 + (i % 6) * 0.0144, z = -0.014 + Math.floor(i / 6) * 0.014; add(new CylinderGeometry(0.0048, 0.0048, 0.04, 8).translate(x, 0.028, z), brass); add(new CylinderGeometry(0.0008, 0.003, 0.014, 8).translate(x, 0.055, z), copper); }
  return box;
}
