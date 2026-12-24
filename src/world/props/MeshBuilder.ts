import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';

/** Collects coloured triangles and tubes, then bakes them into one geometry. */
export class MeshBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private fronds: number[] = [];

  /**
   * Normals are optional; without them the face normal is used. `frond` gives each corner's
   * (across, along, snow load) on a conifer bough, which the shader cuts into needles.
   */
  tri(p: [Vector3, Vector3, Vector3], c: [Color, Color, Color], n?: [Vector3, Vector3, Vector3], frond?: number[]): void {
    const face = n ? null : new Vector3().subVectors(p[1], p[0]).cross(new Vector3().subVectors(p[2], p[0])).normalize();
    for (let i = 0; i < 3; i++) {
      const normal = n ? n[i] : face!;
      this.positions.push(p[i].x, p[i].y, p[i].z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.colors.push(c[i].r, c[i].g, c[i].b);
      this.fronds.push(frond ? frond[i * 3] : 0, frond ? frond[i * 3 + 1] : -1, frond ? frond[i * 3 + 2] : 0);
    }
  }

  /** A tapered tube. `snow` tints whatever faces up. */
  tube(a: Vector3, b: Vector3, ra: number, rb: number, sides: number, color: Color, snow?: Color): void {
    const axis = new Vector3().subVectors(b, a).normalize();
    const u = Math.abs(axis.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    u.cross(axis).normalize();
    const v = new Vector3().crossVectors(axis, u);
    const ring = Array.from({ length: sides }, (_, i) => {
      const t = (i / sides) * Math.PI * 2;
      const n = new Vector3().addScaledVector(u, Math.cos(t)).addScaledVector(v, Math.sin(t));
      const c = snow ? color.clone().lerp(snow, Math.min(1, Math.max(0, n.y * 2.2 - 0.8))) : color;
      return { n, c, a: a.clone().addScaledVector(n, ra), b: b.clone().addScaledVector(n, rb) };
    });
    for (let i = 0; i < sides; i++) {
      const p = ring[i], q = ring[(i + 1) % sides];
      this.tri([p.a, q.a, p.b], [p.c, q.c, p.c], [p.n, q.n, p.n]);
      this.tri([q.a, q.b, p.b], [q.c, q.c, p.c], [q.n, q.n, p.n]);
    }
  }

  /** Corners that are alike in every way are kept once, which saves the graphics card most of its work on a wood. */
  build(): BufferGeometry {
    const parts = [this.positions, this.normals, this.colors, this.fronds], out: number[][] = [[], [], [], []], index: number[] = [], known = new Map<string, number>();
    for (let i = 0; i < this.positions.length; i += 3) {
      let key = '';
      for (const p of parts) key += `${Math.round(p[i] * 1e4)},${Math.round(p[i + 1] * 1e4)},${Math.round(p[i + 2] * 1e4)},`;
      let at = known.get(key);
      if (at === undefined) {
        known.set(key, (at = known.size));
        parts.forEach((p, k) => out[k].push(p[i], p[i + 1], p[i + 2]));
      }
      index.push(at);
    }
    const g = new BufferGeometry();
    ['position', 'normal', 'color', 'frond'].forEach((name, k) => g.setAttribute(name, new BufferAttribute(new Float32Array(out[k]), 3)));
    g.setIndex(index);
    return g;
  }
}
