import type { Vector3 } from 'three';
import type { World } from './World';

/** Half the inside of it, and how high the roof is. Its nose is at +X, the doors at -X. */
const L = 4.95, W = 1.2, H = 2.68;

/** The long trailer on the road: dark inside, with one way in. The model and its walls are props; this is what being in there means. */
export class Trailer {
  private x = 0; private z = 0; private turn = 0; private floor = 0; private there = false;
  private scratch = 0;
  private met = false;
  /** Something shifts at the far end while he is outside. */
  onStir: (at: { x: number; z: number }) => void = () => {};
  /** He is well inside. */
  onEnter: () => void = () => {};

  enter(world: World): void { const t = world.gen.trailer; this.there = t !== null; this.met = false; if (t) { this.x = t.x; this.z = t.z; this.turn = t.rotation; this.floor = world.gen.sample(t.x, t.z).height; } }
  private along(x: number, z: number): [number, number] { const dx = x - this.x, dz = z - this.z, c = Math.cos(this.turn), s = Math.sin(this.turn); return [dx * c - dz * s, dx * s + dz * c]; }
  /** Is this point under its roof? */
  covers(x: number, z: number, margin = 0): boolean { if (!this.there) return false; const [a, b] = this.along(x, z); return Math.abs(a) < L - margin && Math.abs(b) < W - margin; }
  /** May the camera be here? */
  within = (p: Vector3, margin: number): boolean => { const [a, b] = this.along(p.x, p.z); return a < L - margin && a > -L - 3 && Math.abs(b) < W - margin * 0.5 && p.y < this.floor + H - margin * 0.5 && p.y > this.floor + 0.2; };
  update(at: Vector3, dt: number): void {
    if (!this.there || this.met) return;
    const [a, b] = this.along(at.x, at.z);
    if (Math.abs(b) < W && a > -1.2 && a < L) { this.met = true; this.onEnter(); return; }
    if (Math.hypot(a + L, b) < 13 && (this.scratch -= dt) <= 0) { this.scratch = 5 + Math.random() * 6; this.onStir({ x: this.x + Math.cos(this.turn) * 4, z: this.z - Math.sin(this.turn) * 4 }); }
  }
}
