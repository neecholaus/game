import { Vector3 } from 'three';

const G = 9.81, STEP = 1 / 120;

/** Something let go of high up: gravity pulls, the air holds it back harder the faster it goes, and the wind pushes it about. */
export class Fall {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  private left = 0;
  private age = 0;
  private floor = 0;

  /** `terminal` is as fast as it can fall, and `gusts` how hard the wind pushes, in metres a second a second. */
  constructor(private terminal: number, private gusts = 0) {}

  /** From here to there: works out how it must leave to come down on that spot. */
  begin(from: Vector3, to: Vector3, up = 0): void {
    const vx = (to.x - from.x) / 3.5, vz = (to.z - from.z) / 3.5, way = new Vector3(vx, up, vz);
    for (let i = 0; i < 6; i++) {
      this.reset(from, way, to.y);
      let n = 0;
      while (this.position.y > this.floor && n++ < 3000) this.step();
      const T = n * STEP;
      way.x += (to.x - this.position.x) / T; way.z += (to.z - this.position.z) / T;
    }
    this.reset(from, way, to.y);
  }
  private reset(from: Vector3, way: Vector3, floor: number): void { this.position.copy(from); this.velocity.copy(way); this.floor = floor; this.age = this.left = 0; }

  private step(): void {
    const { velocity: v, position: p } = this, drag = 1 - (G / this.terminal ** 2) * v.length() * STEP;
    this.age += STEP;
    v.x += this.gusts * Math.sin(this.age * 2.3) * STEP; v.z += this.gusts * Math.cos(this.age * 1.7 + 1) * STEP;
    v.y -= G * STEP;
    v.multiplyScalar(drag);
    p.addScaledVector(v, STEP);
  }

  /** True once it is down. */
  update(dt: number): boolean {
    // Always in the same small steps, so that it comes down just where it was meant to.
    for (this.left += dt; this.left >= STEP; this.left -= STEP) { this.step(); if (this.position.y <= this.floor) { this.position.y = this.floor; return true; } }
    return false;
  }
}
