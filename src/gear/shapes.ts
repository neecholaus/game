import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';

/** A slice across a loft: how far along Z, its middle height, and its full width and height. */
export interface Slice { z: number; y: number; w: number; h: number }

/** A smooth body through a row of rounded slices. `square` runs from 0, an ellipse, to 1, nearly a box. */
export function loft(slices: Slice[], square = 0.4, around = 16): BufferGeometry {
  const p: number[] = [], index: number[] = [], power = 1 - square * 0.8;
  const bend = (n: number) => Math.sign(n) * Math.abs(n) ** power;
  for (const s of slices) for (let i = 0; i < around; i++) {
    const a = (i / around) * Math.PI * 2;
    p.push(bend(Math.cos(a)) * s.w * 0.5, s.y + bend(Math.sin(a)) * s.h * 0.5, s.z);
  }
  for (let k = 0; k < slices.length - 1; k++) for (let i = 0; i < around; i++) {
    const a = k * around + i, b = k * around + ((i + 1) % around), c = a + around, d = b + around;
    index.push(a, b, c, b, d, c);
  }
  // Close both ends.
  for (const [k, flip] of [[0, true], [slices.length - 1, false]] as const) {
    const centre = p.length / 3, s = slices[k];
    p.push(0, s.y, s.z);
    for (let i = 0; i < around; i++) { const a = k * around + i, b = k * around + ((i + 1) % around); index.push(centre, flip ? b : a, flip ? a : b); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A flat strap along a path. `out` says which way its face looks at each point. */
export function strap(points: Vector3[], width: number, thick: number, closed: boolean, out: (at: Vector3) => Vector3): BufferGeometry {
  const curve = new CatmullRomCurve3(points, closed), n = points.length * 6, p: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const at = curve.getPoint(i / n), along = curve.getTangent(i / n), face = out(at);
    face.addScaledVector(along, -face.dot(along)).normalize();
    const side = along.clone().cross(face).normalize();
    for (const [s, f] of [[-1, 0], [-1, 1], [1, 1], [1, 0]]) {
      const q = at.clone().addScaledVector(side, (s * width) / 2).addScaledVector(face, f * thick);
      p.push(q.x, q.y, q.z);
    }
    if (i === n) break;
    for (let c = 0; c < 4; c++) { const a = i * 4 + c, b = i * 4 + ((c + 1) % 4); index.push(a, b, a + 4, b, b + 4, a + 4); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
