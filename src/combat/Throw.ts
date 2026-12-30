import { Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, lerp, smoothstep, wrapAngle } from '../core/math';

const UP = new Vector3(0, 1, 0);
/** Metres up its middle is, standing, and from there to the chest he has hold of. */
const MIDDLE = 0.95, TO_CHEST = 0.33;

/**
 * One of the dead being thrown. He and it both go by this, so his hands stay on it the whole way.
 * From in front it is swung round his hip on to the ground beside him; from behind it goes over his shoulder.
 */
export class Throw {
  /** 0 to 1. It leaves his hands at `letsGo`, and he is free to do something else at `free`. */
  t = 0;
  /** It has left his hands. */
  gone = false;
  readonly behind: boolean;
  /** Which way it lands from him, and he ends up facing. */
  readonly way: number;
  readonly turn = new Quaternion();
  readonly middle = new Vector3();
  readonly grip = new Vector3();
  private axis: Vector3;
  /** Where its middle was a moment before, so that it leaves his hands going exactly as it was. */
  private last = new Vector3();
  private speed = new Vector3();
  private spin = 0;
  private spun = new Quaternion();

  /** `from` is which way it is from him, and `side` the way round it goes: 1 to his left. A `kick` only sends it back. `far` is how far off it starts. */
  constructor(readonly him: Vector3, readonly from: number, heading: number, readonly side: 1 | -1, readonly kick = false, private far = 0.7) {
    this.behind = !kick && Math.abs(wrapAngle(from - heading)) > 1.75;
    this.way = kick ? from : wrapAngle(from + side * (this.behind ? Math.PI : CONFIG.grapple.round));
    this.axis = new Vector3(Math.cos(this.way), 0, -Math.sin(this.way));
    this.pose();
  }

  update(dt: number): void {
    const c = CONFIG.grapple, was = this.t, whole = this.kick ? c.kickSeconds : c.throwSeconds;
    this.t = Math.min(1, this.t + dt / whole);
    if (was >= c.letsGo) { // His hands go on down after it, slowing.
      this.grip.addScaledVector(this.speed, dt * Math.exp((-9 * (was - c.letsGo)) * whole));
      return;
    }
    const turned = this.tipped;
    this.last.copy(this.middle);
    this.pose();
    if (dt > 0) { this.speed.copy(this.middle).sub(this.last).divideScalar(dt); this.spin = (this.tipped - turned) / dt; }
  }
  get over(): boolean { return this.t >= 1; }
  get held(): boolean { return this.t < CONFIG.grapple.free; }
  /** The way he faces, stepping round under it. */
  get faces(): number { return this.behind ? this.way : wrapAngle(this.from + wrapAngle(this.way - this.from) * smoothstep(0.02, CONFIG.grapple.letsGo * 1.15, this.t)); }

  private tipped = 0;
  /** Pulled in close and off its balance, then up on to his hip, and over: slow to start and fastest as it comes down. */
  private pose(): void {
    const c = CONFIG.grapple, s = clamp(this.t / c.letsGo), whip = (from: number, to: number) => smoothstep(from, to, s) / smoothstep(from, to, 1);
    const pull = smoothstep(0, 0.42, s), go = whip(0.12, 1.3), over = whip(0.2, 1.38), up = Math.sin(Math.PI * clamp(go * 1.02) ** 0.85), down = smoothstep(0.55, 1.25, s);
    const a = this.from + wrapAngle(this.way - this.from + (this.behind ? this.side * 1e-3 : 0)) * go;
    const r = lerp(lerp(this.far, 0.5, pull), 0.95, smoothstep(0.45, 1.05, s)) - up * (this.behind ? 0.32 : 0.06);
    this.middle.set(this.him.x + Math.sin(a) * r, this.him.y + MIDDLE + up * (this.behind ? 0.5 : 0.24) - down * 0.5, this.him.z + Math.cos(a) * r);
    // It comes round to face the way it is going, tipped forward on to its toes, and then heels go over head.
    const faces = this.from + Math.PI, yaw = faces + wrapAngle(this.way - faces) * smoothstep(0, 0.7, s);
    this.tipped = 0.3 * pull * (1 - over) + over * c.flips;
    this.turn.setFromAxisAngle(UP, yaw).premultiply(this.spun.setFromAxisAngle(this.axis, this.tipped));
    this.grip.set(0, TO_CHEST, 0.1).applyQuaternion(this.turn).add(this.middle);
  }

  /** Where to stand its feet, if its middle is where it should be. */
  root(out: Vector3): Vector3 { return out.set(0, -MIDDLE, 0).applyQuaternion(this.turn).add(this.middle); }
  /** How it is going as he lets go, metres and radians a second: as it was already, and driven down a little harder. */
  flight(): { velocity: Vector3; spin: Vector3 } {
    const c = CONFIG.grapple;
    return { velocity: this.speed.clone().multiplyScalar(0.9).clampLength(0, 5).add(new Vector3(0, -c.slams, 0)), spin: this.axis.clone().multiplyScalar(Math.min(this.spin, c.spins)) };
  }
}
