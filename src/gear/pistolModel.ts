import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry, type Material } from 'three';
import { loft } from './shapes';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** The origin is where the web of the hand sits high on the grip; the muzzle points along +Z, sights up +Y. */
export const PISTOL = {
  grip: v(0, -0.028, 0.004),
  support: v(0.012, -0.045, 0.02),
  /** The end of the silencer, and of the barrel without it. */
  muzzle: v(0, 0.037, 0.306),
  bareMuzzle: v(0, 0.037, 0.178),
  ejection: v(-0.014, 0.042, 0.07),
  /** The bottom of the grip, where a magazine goes in. */
  well: v(0, -0.1, -0.026),
  stroke: 0.042,
};

/** An old service pistol: parkerised steel gone pale on the edges, chequered walnut grips. */
export function createPistol(): Group {
  const steel = new MeshStandardMaterial({ color: 0x34373b, roughness: 0.42, metalness: 0.6 });
  const worn = new MeshStandardMaterial({ color: 0x54575b, roughness: 0.4, metalness: 0.65 });
  const wood = new MeshStandardMaterial({ color: 0x5f3a22, roughness: 0.7 });
  const dark = new MeshStandardMaterial({ color: 0x121110, roughness: 0.85 });
  const gun = new Group(), slide = new Group(), magazine = new Group();
  const add = (g: BufferGeometry, m: Material, to = gun) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); };
  // Frame, dust cover and the raked grip with its panels.
  add(loft([{ z: -0.03, y: 0.012, w: 0.02, h: 0.02 }, { z: -0.01, y: 0.01, w: 0.024, h: 0.028 }, { z: 0.1, y: 0.013, w: 0.024, h: 0.022 }, { z: 0.15, y: 0.015, w: 0.022, h: 0.016 }], 0.75), steel);
  const grip = (w: number, long: number, m: Material, y = 0) => add(loft([{ z: 0, y: 0, w, h: 0.046 }, { z: long * 0.5, y: 0, w: w * 1.05, h: 0.05 }, { z: long, y: 0, w, h: 0.05 }], 0.55).rotateX(Math.PI / 2 + 0.24).translate(0, y, 0.008), m);
  grip(0.022, 0.108, steel, 0.008);
  grip(0.031, 0.082, wood, -0.006);
  add(new TorusGeometry(0.018, 0.0028, 6, 14, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI).scale(1.5, 1, 1.35).translate(0, 0.003, 0.054), steel);
  add(new BoxGeometry(0.006, 0.02, 0.005).rotateX(-0.2).translate(0, -0.006, 0.05), worn);
  add(new BoxGeometry(0.008, 0.02, 0.01).rotateX(-0.6).translate(0, 0.034, -0.036), worn);
  // Barrel showing at the front, and the slide over it.
  add(new CylinderGeometry(0.0072, 0.0072, 0.05, 12).rotateX(Math.PI / 2).translate(0, 0.037, 0.152), worn);
  add(new CylinderGeometry(0.0048, 0.0048, 0.002, 10).rotateX(Math.PI / 2).translate(0, 0.037, 0.1775), dark);
  slide.name = 'slide';
  add(loft([{ z: -0.034, y: 0.037, w: 0.021, h: 0.028 }, { z: -0.028, y: 0.037, w: 0.025, h: 0.032 }, { z: 0.166, y: 0.037, w: 0.025, h: 0.032 }, { z: 0.172, y: 0.037, w: 0.022, h: 0.028 }], 0.72), steel, slide);
  add(new BoxGeometry(0.003, 0.014, 0.03).translate(-0.0117, 0.044, 0.072), dark, slide);
  for (let i = 0; i < 6; i++) for (const x of [-0.0125, 0.0125]) add(new BoxGeometry(0.0015, 0.02, 0.0018).translate(x, 0.037, -0.024 + i * 0.0045), dark, slide);
  add(new BoxGeometry(0.003, 0.005, 0.008).translate(0, 0.055, 0.158), worn, slide);
  add(new BoxGeometry(0.014, 0.006, 0.008).translate(0, 0.055, -0.024), dark, slide);
  gun.add(slide);
  // A plain tube screwed to the barrel, a little below the line of the sights, with its finish rubbed at the front.
  const hush = new Group();
  hush.name = 'silencer';
  add(new CylinderGeometry(0.0142, 0.0142, 0.118, 18).rotateX(Math.PI / 2).translate(0, 0.037, 0.244), dark, hush);
  add(new CylinderGeometry(0.0118, 0.0142, 0.012, 18).rotateX(-Math.PI / 2).translate(0, 0.037, 0.18), steel, hush);
  for (const z of [0.196, 0.2, 0.204]) add(new CylinderGeometry(0.0146, 0.0146, 0.0016, 18).rotateX(Math.PI / 2).translate(0, 0.037, z), worn, hush);
  add(new CylinderGeometry(0.0142, 0.0132, 0.003, 18).rotateX(-Math.PI / 2).translate(0, 0.037, 0.3045), worn, hush);
  add(new CylinderGeometry(0.0048, 0.0048, 0.001, 10).rotateX(Math.PI / 2).translate(0, 0.037, 0.3062), new MeshStandardMaterial({ color: 0x030303, roughness: 1 }), hush);
  gun.add(hush);
  magazine.name = 'magazine';
  add(new BoxGeometry(0.015, 0.088, 0.034), worn, magazine);
  add(new BoxGeometry(0.019, 0.006, 0.042).translate(0, -0.046, 0.002), steel, magazine);
  add(new SphereGeometry(0.0062, 8, 6).scale(1, 1, 1.7).translate(0, 0.046, 0.002), new MeshStandardMaterial({ color: 0xb48a3c, roughness: 0.35, metalness: 0.6 }), magazine);
  magazine.children[2].name = 'round';
  gun.add(magazine);
  seatMagazine(gun);
  return gun;
}
/** Put the magazine home in the grip. */
export function seatMagazine(gun: Group | { getObjectByName(name: string): any }): void {
  const m = gun.getObjectByName('magazine')!;
  m.position.set(0, -0.052, -0.013);
  m.rotation.set(0.24, 0, 0);
}

/** Dark leather on the belt, open at the top. Same origin as the pistol it holds. */
export function createHolster(): Group {
  const leather = new MeshStandardMaterial({ color: 0x46301f, roughness: 0.88 }), g = new Group();
  const add = (geo: BufferGeometry) => { const mesh = new Mesh(geo, leather); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); };
  add(loft([{ z: 0.004, y: 0.03, w: 0.036, h: 0.056 }, { z: 0.03, y: 0.022, w: 0.039, h: 0.064 }, { z: 0.09, y: 0.028, w: 0.037, h: 0.052 }, { z: 0.185, y: 0.036, w: 0.031, h: 0.036 }], 0.45));
  add(new BoxGeometry(0.008, 0.05, 0.05).translate(0.02, 0.05, -0.002));
  return g;
}

/** A small box of cartridges, open, with rows of brass. */
export function createRoundsBox(): Group {
  const box = new Group(), card = new MeshStandardMaterial({ color: 0x4e5a49, roughness: 0.9 }), brass = new MeshStandardMaterial({ color: 0xb48a3c, roughness: 0.35, metalness: 0.6 });
  const add = (g: BufferGeometry, m: Material) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; box.add(mesh); };
  for (const s of [-1, 1]) { add(new BoxGeometry(0.0025, 0.034, 0.062).translate(s * 0.052, 0.017, 0), card); add(new BoxGeometry(0.104, 0.034, 0.0025).translate(0, 0.017, s * 0.031), card); }
  add(new BoxGeometry(0.1, 0.016, 0.058).translate(0, 0.008, 0), card);
  add(new BoxGeometry(0.1, 0.0025, 0.06).rotateX(-0.5).translate(0, 0.048, -0.055), card);
  for (let i = 0; i < 28; i++) add(new CylinderGeometry(0.0057, 0.0057, 0.022, 8).translate(-0.043 + (i % 7) * 0.0143, 0.022, -0.021 + Math.floor(i / 7) * 0.014), brass);
  return box;
}
