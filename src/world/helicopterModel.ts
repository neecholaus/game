import { BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Euler, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3, type Material, type Sprite } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp } from '../core/math';
import { paintHelicopter, panelUV, sideUV, smear, swatchUV, type PANELS, type Swatch } from './helicopterPaint';
import { glow } from './Tower';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Places on it the game needs. The origin is on the ground between the skids, the nose towards +Z, and he sits in the door on the +X side. */
export const HELI = { floor: 0.82, sill: v(0.74, 0, 0.35), door: v(1.9, 0, 0.35), step: 0.34 };

export interface HelicopterModel { object: Group; /** Turn these with the engine. */ rotor: Group; tail: Group; /** Red, green, and the white one under the nose. */ lamps: Sprite[]; /** Blades that can be told apart at 0, only a blur at 1. */ blur(much: number): void }

/** The body, sliced across from tail to nose: how wide to each side, its underside and top, and how square, 2 being round. */
const SLICES: [z: number, wide: number, low: number, high: number, square: number][] = [
  [-7.35, 0.05, 2.12, 2.26, 2], [-7.2, 0.12, 2.04, 2.34, 2], [-6.6, 0.17, 1.96, 2.35, 2.1], [-5, 0.23, 1.79, 2.29, 2.2], [-3.6, 0.31, 1.58, 2.27, 2.3], [-2.9, 0.45, 1.33, 2.33, 2.6], [-2.35, 0.69, 0.98, 2.41, 3], [-1.8, 0.9, 0.71, 2.47, 3.6], [-1.2, 0.99, 0.62, 2.5, 4.2],
  [0, 1, 0.6, 2.5, 4.4], [1.3, 1, 0.6, 2.49, 4.2], [1.8, 0.97, 0.61, 2.4, 3.8], [2.2, 0.92, 0.64, 2.17, 3.4], [2.6, 0.82, 0.7, 1.86, 3], [2.9, 0.66, 0.8, 1.58, 2.6], [3.1, 0.45, 0.93, 1.38, 2.3], [3.2, 0.2, 1.06, 1.24, 2], [3.22, 0.02, 1.14, 1.16, 2],
];
/** The slice at any place, smooth from one to the next. */
function slice(z: number): { wide: number; low: number; high: number; square: number } {
  let i = 0; while (i < SLICES.length - 2 && SLICES[i + 1][0] < z) i++;
  const a = SLICES[i], b = SLICES[i + 1], p = SLICES[i - 1] ?? a, n = SLICES[i + 2] ?? b, long = b[0] - a[0], u = Math.min(1, Math.max(0, (z - a[0]) / long)), u2 = u * u, u3 = u2 * u;
  const at = (k: 1 | 2 | 3 | 4) => {
    const s = (b[k] - a[k]) / long, before = a === p ? s : (a[k] - p[k]) / (a[0] - p[0]), after = b === n ? s : (n[k] - b[k]) / (n[0] - b[0]), slope = (x: number, y: number) => (x * y <= 0 ? 0 : (2 * x * y) / (x + y));
    return (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * slope(before, s) * long + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * slope(s, after) * long;
  };
  return { wide: at(1), low: at(2), high: at(3), square: at(4) };
}
/** Round one slice, `in_` metres inside the skin. */
function ring(z: number, count: number, in_ = 0): Vector3[] {
  const { wide, low, high, square } = slice(z), w = Math.max(0.005, wide - in_), h = Math.max(0.005, (high - low) / 2 - in_), mid = (high + low) / 2, e = 2 / square;
  return Array.from({ length: count }, (_, i) => { const a = (i / count) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return v(w * Math.sign(c) * Math.abs(c) ** e, mid + h * Math.sign(s) * Math.abs(s) ** e, z); });
}
/** A skin over rings with the same number of places round each, whichever way they go round. */
function skin(rings: Vector3[][], closed = true): BufferGeometry {
  const n = rings[0].length, at: number[] = [], index: number[] = [];
  for (const r of rings) for (const p of r) at.push(p.x, p.y, p.z);
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < (closed ? n : n - 1); i++) { const a = j * n + i, b = j * n + ((i + 1) % n); index.push(a, b, a + n, b, b + n, a + n); }
  if (closed) for (const [j, flip] of [[0, true], [rings.length - 1, false]] as const) for (let i = 1; i < n - 1; i++) { const a = j * n; index.push(a, a + (flip ? i + 1 : i), a + (flip ? i : i + 1)); }
  // Out is the way that gives it a size above nothing.
  let size = 0; const p = (i: number) => index[i] * 3;
  for (let i = 0; i < index.length; i += 3) { const a = p(i), b = p(i + 1), c = p(i + 2); size += at[a] * (at[b + 1] * at[c + 2] - at[b + 2] * at[c + 1]) - at[a + 1] * (at[b] * at[c + 2] - at[b + 2] * at[c]) + at[a + 2] * (at[b] * at[c + 1] - at[b + 1] * at[c]); }
  if (closed && size < 0) index.reverse();
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array((at.length / 3) * 2), 2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}
/** The outline of something that cuts the air, `long` from its thick front edge to its thin back one. */
const FOIL = [[0.5, 0], [0.36, 0.5], [0.05, 0.42], [-0.5, 0.04], [-0.5, -0.04], [0.05, -0.42], [0.36, -0.5]];

/** Collects pieces wearing the one picture, so that all of them are drawn at once. */
class Parts {
  private list: BufferGeometry[] = [];
  put(g: BufferGeometry, uv: (x: number, y: number, z: number, i: number) => [number, number]): this {
    const p = g.getAttribute('position'), t = g.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < p.count; i++) t.setXY(i, ...uv(p.getX(i), p.getY(i), p.getZ(i), i));
    this.list.push(g); return this;
  }
  /** Painted as the side of it is there. */
  side(g: BufferGeometry): this { return this.put(g, (_x, y, z) => sideUV(z, y)); }
  plain(g: BufferGeometry, s: Swatch): this { const at = swatchUV(s); return this.put(g, () => at); }
  box(w: number, h: number, d: number, at: Vector3, s: Swatch, turn?: Euler): this { const g = new BoxGeometry(w, h, d); if (turn) g.applyQuaternion(new Quaternion().setFromEuler(turn)); return this.plain(g.translate(at.x, at.y, at.z), s); }
  tube(a: Vector3, b: Vector3, r: number, s: Swatch, r2 = r, sides = 8): this { const d = b.clone().sub(a), g = new CylinderGeometry(r2, r, d.length(), sides, 1); return this.plain(g.applyMatrix4(new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(v(0, 1, 0), d.normalize()), v(1, 1, 1))), s); }
  run(points: Vector3[], r: number, s: Swatch, sides = 8): this { for (let i = 1; i < points.length; i++) this.tube(points[i - 1], points[i], r, s, r, sides); return this; }
  ball(r: number, at: Vector3, s: Swatch, scale = v(1, 1, 1)): this { return this.plain(new SphereGeometry(r, 12, 9).scale(scale.x, scale.y, scale.z).translate(at.x, at.y, at.z), s); }
  /** A flat panel of the picture across two edges of a box: its face is towards +Z before it is turned. */
  panel(n: keyof typeof PANELS, w: number, h: number, at: Vector3, turn = new Euler(), thick = 0.03): this {
    const g = new BoxGeometry(w, h, thick), t = (g.getAttribute('uv') as BufferAttribute).clone(); g.applyQuaternion(new Quaternion().setFromEuler(turn)).translate(at.x, at.y, at.z);
    return this.put(g, (_x, _y, _z, i) => panelUV(n, t.getX(i), t.getY(i)));
  }
  mesh(m: Material, shadow = true): Mesh { const mesh = new Mesh(mergeGeometries(this.list), m); mesh.castShadow = mesh.receiveShadow = shadow; for (const g of this.list) g.dispose(); return mesh; }
}

/** An old utility helicopter with its side doors open and two at the controls. No markings anywhere on it. */
export function createHelicopter(): HelicopterModel {
  const object = new Group(), rotor = new Group(), tail = new Group(), { map, rough } = paintHelicopter(), P = new Parts();
  const coat = new MeshStandardMaterial({ map, roughnessMap: rough, metalnessMap: rough, roughness: 1, metalness: 1, alphaTest: 0.5, side: DoubleSide });
  // Seen from within, its skin is bare and dark.
  coat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.035, 0.04, 0.037);'); };
  coat.customProgramCacheKey = () => 'helicopter';

  // The body: close slices where it turns fast, wide ones along the tail.
  const cuts: number[] = []; for (let z = -7.35; z < 3.22; z += z < -3.6 ? 0.55 : z < -1.2 || z > 1.7 ? 0.11 : 0.45) cuts.push(z); cuts.push(3.17, 3.2, 3.22);
  P.side(skin(cuts.sort((a, b) => a - b).map((z) => ring(z, 40))));
  // The engine housing, rounding off behind, and the cover over the drive shaft along the tail.
  const housing = [[-2.1, 0.1, 2.62], [-2, 0.26, 2.74], [-1.6, 0.42, 2.88], [-0.9, 0.5, 2.95], [0.1, 0.5, 2.95], [0.55, 0.44, 2.88], [0.85, 0.3, 2.7], [0.98, 0.1, 2.52]] as const;
  P.side(skin(housing.map(([z, w, high]) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.62, h = (high - 2.36) / 2; return v(w * Math.sign(c) * Math.abs(c) ** e, 2.36 + h + h * Math.sign(s) * Math.abs(s) ** e, z); }))));
  P.side(skin([-6.9, -5, -3.5, -2.2].map((z) => { const y = slice(z).high - 0.03; return [v(0.06, y, z), v(0.045, y + 0.09, z), v(-0.045, y + 0.09, z), v(-0.06, y, z)]; })));
  // Air intakes to each side, and the exhaust, scorched.
  for (const s of [-1, 1]) { P.plain(new CylinderGeometry(0.13, 0.16, 0.3, 14, 1, true).rotateX(Math.PI / 2).translate(s * 0.42, 2.66, 0.62), 'olive'); P.plain(new CircleGeometry(0.13, 14).translate(s * 0.42, 2.66, 0.7), 'rubber'); }
  P.plain(new CylinderGeometry(0.2, 0.17, 0.62, 16, 1, true).rotateX(-Math.PI / 2 + 0.16).translate(0, 2.74, -2.2), 'burnt'); P.plain(new CircleGeometry(0.17, 16).rotateY(Math.PI).translate(0, 2.71, -2.16), 'rubber');

  // Fin and wings. The fin leans back, and is painted with the rest of the side.
  const foil = (long: number, thick: number, put: (along: number, across: number) => Vector3) => FOIL.map(([a, t]) => put(a * long, t * thick));
  P.side(skin([[2.1, -6.85, 0.8, 0.13], [2.7, -7.05, 0.66, 0.1], [3.42, -7.32, 0.5, 0.07], [3.5, -7.37, 0.4, 0.03]].map(([y, z, long, thick]) => foil(long, thick, (a, t) => v(-t, y, z + a)))));
  P.side(skin([[2.0, -6.9, 0.55, 0.09], [1.62, -7.12, 0.3, 0.05]].map(([y, z, long, thick]) => foil(long, thick, (a, t) => v(t, y, z + a)))));
  for (const s of [-1, 1]) {
    P.plain(skin([[0.12, 0.52, 0.07], [1.15, 0.4, 0.05]].map(([x, long, thick]) => foil(long, thick, (a, t) => v(s * x, 2.08 + t * s, -5.75 + a)))), 'olive');
    P.plain(skin([[1.8, 0.3, 0.03], [2.12, 0.42, 0.045], [2.5, 0.26, 0.03]].map(([y, long, thick]) => foil(long, thick, (a, t) => v(s * 1.16 - t, y, -5.8 + a)))), 'orange');
  }
  // A hoop to keep the small rotor off the ground.
  P.run([v(0, 1.98, -6.7), v(0, 1.62, -7.15), v(0, 1.6, -7.45)], 0.025, 'dull', 6);

  // Skids, turned up in front, on two bowed tubes, with a step along each side.
  for (const s of [-1, 1]) {
    P.run([v(s * 1.18, 0.09, -1.85), v(s * 1.18, 0.06, -1.6), v(s * 1.18, 0.06, 2.0), v(s * 1.18, 0.12, 2.3), v(s * 1.18, 0.27, 2.52), v(s * 1.18, 0.44, 2.6)], 0.052, 'dull', 10);
    for (const z of [-1, 1.35]) { P.run([v(s * 0.3, 0.6, z), v(s * 0.72, 0.56, z), v(s * 1.02, 0.36, z), v(s * 1.18, 0.09, z)], 0.045, 'olive'); P.box(0.13, 0.05, 0.2, v(s * 1.18, 0.09, z), 'steel'); }
    P.box(0.17, 0.03, 1.7, v(s * 1.17, HELI.step - 0.03, 0.35), 'rubber'); P.tube(v(s * 1.09, HELI.step - 0.04, -0.52), v(s * 1.09, HELI.step - 0.04, 1.22), 0.018, 'steel');
    for (const z of [-0.4, 1.1]) P.tube(v(s * 0.85, 0.64, z), v(s * 1.12, HELI.step - 0.05, z), 0.024, 'dull');
    // The door slid back along its rail, and the rail below.
    P.panel('door', 1.28, 1.46, v(s * 1.05, 1.54, -1.55), new Euler(0, (s * Math.PI) / 2 + 0.045 * s, 0), 0.035);
    P.box(0.03, 0.045, 3.45, v(s * 0.985, 2.3, -0.38), 'steel'); P.box(0.03, 0.035, 3.3, v(s * 1.0, 0.8, -0.3), 'steel');
    // A mirror and a grab handle for the pilots.
    P.tube(v(s * 0.55, 1.0, 2.88), v(s * 0.92, 1.1, 3.02), 0.012, 'black', 0.012, 5); P.ball(0.085, v(s * 0.95, 1.13, 3.02), 'black', v(1, 1, 0.35)); P.run([v(s * 0.99, 1.62, 1.5), v(s * 1.05, 1.62, 1.5), v(s * 1.05, 1.9, 1.5), v(s * 0.985, 1.9, 1.5)], 0.014, 'black', 5);
  }
  // The windscreen's middle post and wipers, cutters for wires, aerials, a cable along the back, and the light under the nose.
  const nose: Vector3[] = []; for (let z = 2.12; z <= 2.96; z += 0.105) nose.push(v(0, slice(z).high, z)); P.run(nose, 0.024, 'black', 6);
  for (const s of [-1, 1]) P.tube(v(s * 0.12, slice(2.95).high + 0.01, 2.95), v(s * 0.42, slice(2.6).high - 0.02, 2.6), 0.01, 'black', 0.01, 5);
  P.tube(v(0, 2.42, 1.75), v(0, 2.68, 1.93), 0.03, 'dull', 0.012, 6); P.tube(v(0, 0.72, 2.55), v(0, 0.5, 2.75), 0.03, 'dull', 0.01, 6);
  P.tube(v(0.1, 1.2, 3.18), v(0.1, 1.2, 3.5), 0.014, 'steel', 0.008, 6);
  P.tube(v(0.3, 2.45, -1.95), v(0.42, 3.15, -2.3), 0.014, 'black', 0.005, 5); P.tube(v(-0.12, 0.62, -0.6), v(-0.12, 0.34, -0.75), 0.02, 'black', 0.008, 5); P.run([v(0.08, 2.52, -2.4), v(0.05, 2.6, -4.4), v(0, 3.3, -7.2)], 0.005, 'black', 4);
  P.ball(0.05, v(0, 3.55, -7.38), 'red'); P.ball(0.05, v(0, 0.58, -0.2), 'red');
  P.plain(new CylinderGeometry(0.13, 0.1, 0.13, 14).rotateX(Math.PI / 2 + 0.35).translate(0, 0.6, 2.42), 'black'); P.plain(new CircleGeometry(0.115, 14).rotateX(0.35).translate(0, 0.578, 2.488), 'lens');

  // Within: plated floor, quilted walls, a bench of webbing, and straps to hold on by.
  P.panel('floor', 1.76, 2.42, v(0, HELI.floor - 0.012, 0.32), new Euler(-Math.PI / 2, 0, 0), 0.03);
  P.panel('floor', 1.5, 1.1, v(0, 0.8, 2.05), new Euler(-Math.PI / 2, 0, 0), 0.03);
  P.panel('quilt', 1.78, 1.5, v(0, 1.56, -0.9)); P.panel('ribs', 1.72, 2.5, v(0, 2.3, 0.3), new Euler(Math.PI / 2, 0, 0));
  P.box(1.6, 0.045, 0.42, v(0, 1.225, -0.62), 'web'); P.box(1.6, 0.52, 0.035, v(0, 1.62, -0.84), 'web');
  P.tube(v(-0.8, 1.21, -0.41), v(0.8, 1.21, -0.41), 0.02, 'steel'); P.tube(v(-0.8, 1.9, -0.83), v(0.8, 1.9, -0.83), 0.018, 'steel');
  for (const x of [-0.78, -0.27, 0.27, 0.78]) P.tube(v(x, HELI.floor, -0.41), v(x, 1.21, -0.41), 0.016, 'steel', 0.016, 6);
  for (const s of [-1, 1]) { P.tube(v(s * 0.6, 2.2, -0.8), v(s * 0.6, 2.2, 1.4), 0.014, 'steel', 0.014, 6); for (const z of [0.1, 0.7]) { P.box(0.035, 0.18, 0.008, v(s * 0.6, 2.11, z), 'yellow'); P.plain(new TorusGeometry(0.05, 0.01, 5, 10).rotateY(Math.PI / 2).translate(s * 0.6, 1.98, z), 'black'); } }
  P.box(0.3, 0.34, 0.2, v(-0.68, HELI.floor + 0.18, -0.72), 'olive'); P.tube(v(0.72, 0.85, -0.76), v(0.72, 1.16, -0.76), 0.055, 'red', 0.05, 10);

  // The dials under their hood, the box between the seats, and the two who fly it.
  P.panel('dials', 1.3, 0.36, v(0, 1.36, 2.5), new Euler(0.18, Math.PI, 0), 0.03); P.box(1.34, 0.4, 0.05, v(0, 1.355, 2.545), 'rubber', new Euler(-0.18, 0, 0)); P.box(1.42, 0.03, 0.34, v(0, 1.555, 2.56), 'rubber'); P.box(0.26, 0.42, 0.7, v(0, 1.0, 2.12), 'black');
  for (const s of [-1, 1]) {
    const x = s * 0.46;
    P.box(0.46, 0.1, 0.46, v(x, 1.12, 1.82), 'vest'); P.box(0.46, 0.7, 0.08, v(x, 1.45, 1.55), 'vest', new Euler(-0.1, 0, 0)); P.box(0.38, 0.28, 0.36, v(x, 0.94, 1.8), 'dull');
    P.plain(new CapsuleGeometry(0.165, 0.3, 4, 10).scale(1.12, 1, 0.8).translate(x, 1.45, 1.74), 'suit'); P.plain(new CapsuleGeometry(0.17, 0.16, 3, 10).scale(1.12, 1, 0.86).translate(x, 1.46, 1.75), 'vest');
    P.tube(v(x, 1.66, 1.74), v(x, 1.8, 1.77), 0.06, 'glove'); P.ball(0.135, v(x, 1.9, 1.77), 'helmet', v(0.95, 1.05, 1.1)); P.ball(0.118, v(x, 1.885, 1.81), 'visor', v(0.96, 0.8, 1.05)); P.ball(0.07, v(x, 1.805, 1.83), 'glove');
    for (const k of [-1, 1]) {
      const hand = k === s ? v(x + k * 0.22, 1.22, 1.98) : v(x + k * 0.05, 1.33, 2.12), elbow = v(x + k * 0.25, 1.33, 1.82);
      P.tube(v(x + k * 0.19, 1.6, 1.73), elbow, 0.06, 'suit', 0.05); P.ball(0.052, elbow, 'suit'); P.tube(elbow, hand, 0.05, 'suit', 0.037); P.ball(0.047, hand, 'glove');
      const knee = v(x + k * 0.13, 1.26, 2.2); P.tube(v(x + k * 0.09, 1.22, 1.78), knee, 0.085, 'suit', 0.065); P.ball(0.067, knee, 'suit'); P.tube(knee, v(x + k * 0.12, 0.88, 2.42), 0.06, 'suit', 0.05); P.box(0.09, 0.08, 0.24, v(x + k * 0.12, 0.86, 2.47), 'rubber');
    }
    P.tube(v(x, 0.82, 2.22), v(x, 1.36, 2.12), 0.014, 'black', 0.014, 6);
  }
  // The mast up out of the housing.
  P.plain(new CylinderGeometry(0.13, 0.26, 0.16, 16).translate(0, 2.99, 0), 'dull'); P.tube(v(0, 2.95, 0), v(0, 3.3, 0), 0.055, 'steel', 0.055, 12);
  object.add(P.mesh(coat));

  // Glass a finger's breadth inside the skin, over the pilots only.
  const panes = new Parts(), at: number[] = []; for (let z = 1.55; z < 3.1; z += 0.11) at.push(z);
  const glass = panes.plain(skin(at.map((z) => ring(z, 32, 0.012))), 'visor').mesh(new MeshStandardMaterial({ color: 0x1a2a32, roughness: 0.06, metalness: 0.25, transparent: true, opacity: 0.5, depthWrite: false }), false);
  object.add(glass);

  // Two broad blades on a teetering head, with weights on a bar across them and the rods that tilt them.
  const metal = new MeshStandardMaterial({ map, roughnessMap: rough, metalnessMap: rough, roughness: 1, metalness: 1 }), airs = (smearing: MeshBasicMaterial, blades: MeshStandardMaterial) => ({ smearing, blades });
  const ghost = () => { const m = metal.clone(); m.transparent = true; return m; };
  const hub = new Parts().plain(new CylinderGeometry(0.11, 0.13, 0.2, 14), 'dull').ball(0.09, v(0, 0.13, 0), 'steel').box(0.95, 0.09, 0.2, v(0, 0.02, 0), 'dull').plain(new CylinderGeometry(0.21, 0.21, 0.035, 18).translate(0, -0.2, 0), 'steel');
  hub.tube(v(0, 0.1, -0.95), v(0, 0.1, 0.95), 0.016, 'steel', 0.016, 6); for (const s of [-1, 1]) { hub.ball(0.065, v(0, 0.1, s * 0.95), 'dull', v(0.8, 0.8, 1.5)); hub.tube(v(s * 0.17, -0.2, s * 0.06), v(s * 0.3, 0, s * 0.13), 0.013, 'steel', 0.013, 6); hub.tube(v(s * 0.4, 0.02, 0), v(s * 0.72, 0.02, 0), 0.065, 'dull', 0.05, 10); }
  rotor.add(hub.mesh(metal));
  const wide = new Parts(), blade = (s: number, from: number, to: number, long: number, twist: [number, number], paint: Swatch) => wide.plain(skin([from, to].map((x, i) => foil(long, 0.045, (a, t) => { const k = twist[i]; return v(s * x, 0.02 + t + a * k, s * -a); }))), paint);
  for (const s of [-1, 1]) { blade(s, 0.62, 1.1, 0.24, [0.16, 0.16], 'dull'); for (let i = 0; i < 4; i++) blade(s, lerp(1.1, 5.3, i / 4), lerp(1.1, 5.3, (i + 1) / 4), 0.42, [lerp(0.16, 0.03, i / 4), lerp(0.16, 0.03, (i + 1) / 4)], 'black'); blade(s, 5.3, 5.5, 0.42, [0.03, 0.02], 'yellow'); blade(s, 5.5, 5.72, 0.42, [0.02, 0.02], 'black'); }
  const main = airs(new MeshBasicMaterial({ map: smear(2, 'rgb(185 147 38 / 0.2)'), transparent: true, depthWrite: false, side: DoubleSide }), ghost());
  rotor.add(wide.mesh(main.blades), new Mesh(new CircleGeometry(5.75, 48).rotateX(-Math.PI / 2).translate(0, 0.03, 0), main.smearing));
  rotor.position.set(0, 3.32, 0);

  const small = new Parts().plain(new CylinderGeometry(0.06, 0.07, 0.2, 10).rotateZ(Math.PI / 2), 'dull');
  for (const s of [-1, 1]) { small.plain(skin([0.05, 0.62].map((y) => foil(0.15, 0.03, (a, t) => v(t, s * y, s * a)))), 'black'); small.plain(skin([0.62, 0.72].map((y) => foil(0.15, 0.03, (a, t) => v(t, s * y, s * a)))), 'red'); small.plain(skin([0.72, 0.86].map((y) => foil(0.15, 0.03, (a, t) => v(t, s * y, s * a)))), 'yellow'); }
  const aft = airs(new MeshBasicMaterial({ map: smear(2, 'rgb(141 60 25 / 0.35)'), transparent: true, depthWrite: false, side: DoubleSide }), ghost());
  tail.add(small.mesh(aft.blades), new Mesh(new CircleGeometry(0.88, 28).rotateY(Math.PI / 2), aft.smearing));
  tail.position.set(0.2, 2.86, -7.12);
  object.add(new Mesh(new CylinderGeometry(0.045, 0.06, 0.2, 8).rotateZ(Math.PI / 2).translate(0.1, 2.86, -7.12), new MeshStandardMaterial({ color: 0x33383a, roughness: 0.5, metalness: 0.5 })));

  const lamps = [glow(0xff2a18), glow(0x2aff5c), glow(0xfff0d0)];
  lamps[0].position.set(1.2, 2.12, -5.55); lamps[1].position.set(-1.2, 2.12, -5.55); lamps[2].position.set(0, 0.55, 2.56);
  object.add(rotor, tail, ...lamps);
  return { object, rotor, tail, lamps, blur: (much) => { for (const { smearing, blades } of [main, aft]) { smearing.opacity = much; smearing.visible = much > 0.01; blades.opacity = lerp(1, 0.42, much); } } };
}
