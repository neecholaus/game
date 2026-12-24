import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, TubeGeometry, CatmullRomCurve3, Vector3, BoxGeometry, type BufferGeometry, type Material } from 'three';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Places on the sled the game needs. The origin is on the snow in the middle, and it runs towards +Z. */
export const SLED = { nose: 0.86, back: -0.68, halfWidth: 0.4, runner: 0.31, deck: 0.225, eyes: [v(0.3, 0.3, 0.84), v(-0.3, 0.3, 0.84)] };

/** Where each round lies: six on the deck, and more in the hollows between them. */
export const SLOTS = [
  ...[-0.42, -0.01, 0.4].flatMap((z) => [-0.19, 0.19].map((x) => v(x, SLED.deck + 0.2, z))),
  ...[-0.215, 0.195].flatMap((z) => [-0.19, 0.19].map((x) => v(x, SLED.deck + 0.52, z))),
];

/** A trapper's freight sled: ash runners bent up at the nose, slats lashed across, and a rail to hold a load. */
export function createSled(): Group {
  const sled = new Group();
  const ash = new MeshStandardMaterial({ color: 0x86684a, roughness: 0.85 }), old = new MeshStandardMaterial({ color: 0x67503a, roughness: 0.9 });
  const iron = new MeshStandardMaterial({ color: 0x34363a, roughness: 0.5, metalness: 0.5 }), hide = new MeshStandardMaterial({ color: 0x3f2d20, roughness: 0.95 });
  const add = (g: BufferGeometry, m: Material) => { const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; sled.add(mesh); };
  const rail = (points: Vector3[], r: number, m: Material, flat = 1) => add(new TubeGeometry(new CatmullRomCurve3(points), points.length * 5, r, 7).scale(1, flat, 1), m);
  const stick = (a: Vector3, b: Vector3, r: number, m: Material) => {
    const d = b.clone().sub(a), g = new CylinderGeometry(r, r, d.length(), 7).translate(0, d.length() / 2, 0), mesh = new Mesh(g, m);
    mesh.position.copy(a);
    mesh.quaternion.setFromUnitVectors(v(0, 1, 0), d.normalize());
    mesh.castShadow = mesh.receiveShadow = true;
    sled.add(mesh);
  };
  for (const s of [-1, 1]) {
    const x = s * SLED.runner;
    rail([v(x, 0.022, -0.72), v(x, 0.018, -0.3), v(x, 0.018, 0.4), v(x, 0.05, 0.64), v(x, 0.16, 0.8), v(x, 0.3, 0.84)], 0.022, ash);
    rail([v(x, 0.004, -0.7), v(x, 0.002, 0.4), v(x, 0.03, 0.65), v(x, 0.13, 0.81)], 0.012, iron);
    for (const z of [-0.58, -0.1, 0.4]) {
      stick(v(x, 0.02, z), v(x, SLED.deck - 0.02, z), 0.017, old);
      stick(v(x, 0.05, z), v(x, SLED.deck - 0.03, z + 0.14), 0.009, old);
    }
    // Side rail on short posts.
    const out = s * (SLED.halfWidth + 0.005);
    for (const z of [-0.6, -0.1, 0.42]) stick(v(out, SLED.deck - 0.03, z), v(out, SLED.deck + 0.14, z), 0.012, old);
    rail([v(out, SLED.deck + 0.14, -0.66), v(out, SLED.deck + 0.145, -0.1), v(out, SLED.deck + 0.14, 0.46), v(x, 0.3, 0.84)], 0.014, ash);
    for (const z of [-0.6, -0.1, 0.42]) add(new CylinderGeometry(0.019, 0.019, 0.045, 8).translate(out, SLED.deck + 0.135, z), hide);
  }
  for (let i = 0; i < 9; i++) add(new BoxGeometry(SLED.halfWidth * 2, 0.018, 0.098).translate(0, SLED.deck - 0.008 + (i % 3) * 0.0015, -0.61 + i * 0.133), i % 2 ? ash : old);
  stick(v(-SLED.runner, 0.3, 0.84), v(SLED.runner, 0.3, 0.84), 0.017, ash);
  stick(v(-SLED.halfWidth, SLED.deck + 0.14, -0.64), v(SLED.halfWidth, SLED.deck + 0.14, -0.64), 0.014, ash);
  for (const x of [-0.3, 0.3]) add(new CylinderGeometry(0.024, 0.024, 0.04, 8).rotateZ(Math.PI / 2).translate(x, 0.3, 0.84), hide);
  return sled;
}
