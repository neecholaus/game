import type { Bones } from './skeleton';

/** A body thrown by a blow: it whips the way it was struck, folds, and swings back. Add it on top of any pose. */
export class Jolt {
  private at = [0, 0, 0];
  private speed = [0, 0, 0];

  /** `x` and `z` are the way the blow travels in the body's own space, +X its left and +Z its front. 1 is a full axe swing. */
  hit(x: number, z: number, power: number): void {
    const p = Math.min(1.5, power) * 13;
    this.speed[0] += x * p;
    this.speed[1] += z * p;
    this.speed[2] += (0.6 * x + Math.sign(x || 1) * 0.7 * Math.abs(z) * (z < 0 ? 1 : -1)) * p;
  }

  get amount(): number { return Math.min(1, Math.hypot(this.at[0], this.at[1])); }

  update(dt: number): void {
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      for (let i = 0; i < 3; i++) { this.speed[i] += (-this.at[i] * 90 - this.speed[i] * 8.5) * h; this.at[i] += this.speed[i] * h; }
    }
  }

  /** Before the legs are placed, so the knees give under it. */
  body(bones: Bones): void {
    const [x, z, twist] = this.at, much = this.amount;
    if (much < 0.004) return;
    bones.hips.position.x += x * 0.09; bones.hips.position.z += z * 0.09; bones.hips.position.y -= much * 0.12;
    bones.hips.rotation.y += twist * 0.25;
    bones.spine.rotation.z -= x * 0.5; bones.spine.rotation.x += z * 0.5; bones.spine.rotation.y += twist * 0.4;
    bones.chest.rotation.z -= x * 0.45; bones.chest.rotation.x += z * 0.45; bones.chest.rotation.y += twist * 0.5;
    // The head is left behind, then follows.
    bones.head.rotation.z += x * 0.7 + this.speed[0] * 0.035; bones.head.rotation.x -= z * 0.7 + this.speed[1] * 0.035; bones.head.rotation.y -= twist * 0.5;
  }

  /** After the arms are placed: they fly out. */
  arms(bones: Bones): void {
    const [x, z] = this.at, much = this.amount;
    if (much < 0.004) return;
    bones.armL.rotation.z += much * 0.75 - x * 0.4; bones.armR.rotation.z -= much * 0.75 + x * 0.4;
    bones.armL.rotation.x += z * 0.9; bones.armR.rotation.x += z * 0.9;
  }
}
