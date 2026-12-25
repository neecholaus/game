import { type BufferGeometry, Color, Vector3 } from 'three';
import { MeshBuilder } from './MeshBuilder';

/** The point is at the origin and the feathers behind it, along −Z. */
export const ARROW = { long: 0.74 };

/** A cedar shaft with a steel head and three feathers, one of them bright so it can be found again. */
export function buildArrow(): BufferGeometry {
  const m = new MeshBuilder(), L = ARROW.long, steel = new Color(0x8d9298), cedar = new Color(0xb08a5a);
  m.tube(new Vector3(0, 0, -0.035), new Vector3(0, 0, 0), 0.0072, 0.0006, 6, steel);
  m.tube(new Vector3(0, 0, -0.06), new Vector3(0, 0, -0.035), 0.0046, 0.0052, 6, steel);
  m.tube(new Vector3(0, 0, -L + 0.012), new Vector3(0, 0, -0.06), 0.004, 0.004, 6, cedar);
  m.tube(new Vector3(0, 0, -L), new Vector3(0, 0, -L + 0.02), 0.0048, 0.0048, 6, new Color(0xc2451f));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2, out = (r: number, z: number) => new Vector3(Math.cos(a) * r, Math.sin(a) * r, z), c = i ? new Color(0xcfc8b8) : new Color(0xd2591f), three = [c, c, c] as [Color, Color, Color];
    const p = out(0.003, -L + 0.14), q = out(0.017, -L + 0.06), r = out(0.018, -L + 0.028), s = out(0.003, -L + 0.022);
    // Seen from either side.
    for (const f of [[p, q, r], [p, r, s]] as [Vector3, Vector3, Vector3][]) { m.tri(f, three); m.tri([f[2], f[1], f[0]], three); }
  }
  return m.build();
}
