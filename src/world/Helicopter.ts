import { Quaternion, Vector3, Euler } from 'three';
import { damp, smoothstep } from '../core/math';
import type { Mount, Rests } from '../player/mount';
import type { World } from './World';
import { createHelicopter, HELI } from './helicopterModel';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const SIDEWAYS = new Quaternion().setFromAxisAngle(v(0, 1, 0), Math.PI / 2);

/** The helicopter in the air: where it is, how it leans, and the place in its door. Whoever flies it sets `position`, `heading` and `speed`. */
export class Helicopter {
  readonly model = createHelicopter();
  readonly position = new Vector3();
  heading = 0;
  speed = 0;
  /** Metres a second round to the left, for how far it leans over. */
  turning = 0;
  /** 0 standing still to 1 at full speed. */
  spin = 1;
  private pitch = 0;
  private roll = 0;
  private time = 0;
  private euler = new Euler(0, 0, 0, 'YXZ');
  readonly turn = new Quaternion();
  /** Sitting in the open door with his feet on the step. */
  readonly seat: Mount & { heading: number };

  constructor() {
    const rests: Rests = { seat: v(0, HELI.floor + 0.02, 0.02), board: { L: v(0.16, HELI.step, 0.46), R: v(-0.15, HELI.step, 0.44) }, grip: { L: v(0.36, HELI.floor + 0.05, 0.1), R: v(-0.34, HELI.floor + 0.05, 0.1) } };
    this.seat = { position: new Vector3(), velocity: new Vector3(), heading: 0, turn: new Quaternion(), rests, upright: true, hitched: (out) => out.copy(this.position) };
    this.model.object.visible = false;
  }

  place(p: Vector3, out: Vector3): Vector3 { return out.copy(p).applyQuaternion(this.turn).add(this.position); }

  update(dt: number): void {
    this.time += dt;
    const { object, rotor, tail, lamps } = this.model, t = this.time, airy = Math.min(1, this.spin);
    this.pitch = damp(this.pitch, this.speed * 0.006, 1.5, dt);
    this.roll = damp(this.roll, -this.turning * this.speed * 0.05, 1.5, dt);
    this.euler.set(this.pitch + 0.012 * Math.sin(t * 1.1) * airy, this.heading, this.roll + 0.02 * Math.sin(t * 0.8 + 1) * airy);
    this.turn.setFromEuler(this.euler);
    object.position.copy(this.position);
    object.quaternion.copy(this.turn);
    this.model.blur(smoothstep(0.15, 0.7, this.spin));
    rotor.rotation.y += this.spin * 34 * dt;
    tail.rotation.x += this.spin * 60 * dt;
    const beat = t % 1.1 < 0.12;
    lamps[0].scale.setScalar(beat ? 1.3 : 0.5); lamps[1].scale.setScalar(0.5); lamps[2].scale.setScalar(1.1);
    object.updateMatrixWorld();
    const s = this.seat;
    this.place(HELI.sill, s.position);
    s.turn.copy(this.turn).multiply(SIDEWAYS);
    s.heading = this.heading + Math.PI / 2;
    s.velocity.set(Math.sin(this.heading) * this.speed, 0, Math.cos(this.heading) * this.speed);
  }

  /** Keep someone out of its body while it stands there. */
  resolve(p: Vector3, radius: number): void {
    const s = Math.sin(this.heading), c = Math.cos(this.heading), dx = p.x - this.position.x, dz = p.z - this.position.z, x = dx * c - dz * s, z = dx * s + dz * c, X = 1.15 + radius, back = -2.6 - radius, front = 2.8 + radius;
    if (Math.abs(x) >= X || z <= back || z >= front) return;
    const side = X - Math.abs(x), end = Math.min(z - back, front - z), a = side < end ? Math.sign(x || 1) * X : x, b = side < end ? z : z - back < front - z ? back : front;
    p.x = this.position.x + a * c + b * s; p.z = this.position.z - a * s + b * c;
  }

  /** Keeps clear of the ground below and ahead. */
  climb(world: World, above: number, dt: number): void {
    let top = -Infinity;
    for (const d of [0, 50, 110]) top = Math.max(top, world.gen.sample(this.position.x + Math.sin(this.heading) * d, this.position.z + Math.cos(this.heading) * d).height);
    this.position.y = damp(this.position.y, top + above, 0.7, dt);
  }
}
