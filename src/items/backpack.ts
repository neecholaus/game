import { Color, Group, Mesh, Vector3, type BufferGeometry } from 'three';
import { createClothMaterial } from '../people/clothMaterial';
import { sculpt, type Shape } from '../people/sculpt';

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);
const COLORS = { pack: 0x666b4c, dark: 0x43463a, bedroll: 0x8b8069 };

/** The point on the wearer's back that the pack hangs from, in the character's rest pose. */
const HANG = v(0, 1.4, -0.12);
/** Lowest point of the sack, for standing it on the ground. */
const BASE = 0.98;

type Part = [a: Vector3, b: Vector3, ra: number, rb: number, color: keyof typeof COLORS, blend: number, flat?: number];

const SACK: Part[] = [
  [v(0, 1.37, -0.225), v(0, 1.12, -0.235), 0.14, 0.158, 'pack', 0.015, 0.8],
  [v(-0.07, 1.14, -0.24), v(0.07, 1.14, -0.24), 0.125, 0.125, 'pack', 0.03, 0.88],
  [v(-0.06, 1.45, -0.225), v(0.06, 1.45, -0.225), 0.085, 0.085, 'dark', 0.012],
  [v(-0.055, 1.17, -0.35), v(0.055, 1.17, -0.35), 0.07, 0.07, 'dark', 0.01, 0.75],
  [v(-0.175, 1.2, -0.22), v(-0.175, 1.1, -0.22), 0.055, 0.06, 'dark', 0.01],
  [v(0.175, 1.2, -0.22), v(0.175, 1.1, -0.22), 0.055, 0.06, 'dark', 0.01],
  [v(-0.07, 1.42, -0.315), v(-0.07, 1.24, -0.365), 0.012, 0.012, 'bedroll', 0.004],
  [v(0.07, 1.42, -0.315), v(0.07, 1.24, -0.365), 0.012, 0.012, 'bedroll', 0.004],
  [v(-0.23, 1.56, -0.225), v(0.23, 1.56, -0.225), 0.076, 0.076, 'bedroll', 0.006],
  [v(-0.126, 1.56, -0.225), v(-0.114, 1.56, -0.225), 0.083, 0.083, 'dark', 0.003],
  [v(0.114, 1.56, -0.225), v(0.126, 1.56, -0.225), 0.083, 0.083, 'dark', 0.003],
];
const STRAPS: Part[] = [1, -1].flatMap((s): Part[] => [
  [v(0.11 * s, 1.47, -0.1), v(0.11 * s, 1.515, 0.03), 0.025, 0.025, 'dark', 0.008],
  [v(0.11 * s, 1.51, 0.04), v(0.115 * s, 1.4, 0.133), 0.025, 0.025, 'dark', 0.008],
  [v(0.115 * s, 1.4, 0.133), v(0.15 * s, 1.18, 0.115), 0.025, 0.025, 'dark', 0.008],
]);

let cached: { sack: BufferGeometry; straps: BufferGeometry } | null = null;
function geometry() {
  const build = (parts: Part[]) => sculpt(parts.map(([a, b, ra, rb, color, blend, flat = 1]): Shape =>
    ({ bone: 0, a, b, ra, rb, color: new Color(COLORS[color]), blend, flat, hem: -Infinity })), 1, 0.014);
  return (cached ??= { sack: build(SACK), straps: build(STRAPS) });
}

/** `worn` hangs from the pack bone with its straps on; otherwise it stands on the ground. `dry` has no snow on it. */
export function createBackpack(worn: boolean, dry = false): Group {
  const { sack, straps } = geometry();
  const material = createClothMaterial(undefined, undefined, dry ? 0 : 1);
  const group = new Group();
  for (const g of worn ? [sack, straps] : [sack]) {
    const mesh = new Mesh(g, material);
    mesh.position.copy(worn ? HANG : v(0, BASE, -0.235)).negate();
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
