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
  private spun = new Quaternion();

  /** `from` is which way it is from him, and `side` the way round it goes: 1 to his left. A `kick` only sends it back. */
  constructor(readonly him: Vector3, readonly from: number, heading: number, readonly side: 1 | -1, readonly kick = false) {
    this.behind = !kick && Math.abs(wrapAngle(from - heading)) > 1.75;
    this.way = kick ? from : wrapAngle(from + side * (this.behind ? Math.PI : CONFIG.grapple.round));
    this.axis = new Vector3(Math.cos(this.way), 0, -Math.sin(this.way));
    this.pose();
  }

  update(dt: number): void {
    this.t = Math.min(1, this.t + dt / (this.kick ? CONFIG.grapple.kickSeconds : CONFIG.grapple.throwSeconds));
    this.pose();
  }
  get over(): boolean { return this.t >= 1; }
  get held(): boolean { return this.t < CONFIG.grapple.free; }
  /** The way he faces, stepping round under it. */
  get faces(): number { return this.behind ? this.way : wrapAngle(this.from + wrapAngle(this.way - this.from) * smoothstep(0.05, CONFIG.grapple.letsGo, this.t)); }

  private pose(): void {
    const s = clamp(this.t / CONFIG.grapple.letsGo), go = smoothstep(0.08, 1, s), arch = Math.sin(Math.PI * go);
    const a = this.from + wrapAngle(this.way - this.from + (this.behind ? this.side * 1e-3 : 0)) * go, r = lerp(0.7, 0.92, go) - arch * (this.behind ? 0.5 : 0.24);
    this.middle.set(this.him.x + Math.sin(a) * r, this.him.y + MIDDLE + arch * (this.behind ? 0.5 : 0.3) + go * 0.06, this.him.z + Math.cos(a) * r);
    // It comes round to face the way it is going, and heels go over head.
    const faces = this.from + Math.PI, yaw = faces + wrapAngle(this.way - faces) * smoothstep(0, 0.6, s);
    this.turn.setFromAxisAngle(UP, yaw).premultiply(this.spun.setFromAxisAngle(this.axis, smoothstep(0.12, 1.15, s) * CONFIG.grapple.flips));
    this.grip.set(0, TO_CHEST, 0.1).applyQuaternion(this.turn).add(this.middle);
  }

  /** Where to stand its feet, if its middle is where it should be. */
  root(out: Vector3): Vector3 { return out.set(0, -MIDDLE, 0).applyQuaternion(this.turn).add(this.middle); }
  /** How it is going as he lets go: metres and radians a second. */
  flight(): { velocity: Vector3; spin: Vector3 } {
    const c = CONFIG.grapple;
    return { velocity: new Vector3(Math.sin(this.way) * c.flings, -c.slams, Math.cos(this.way) * c.flings), spin: this.axis.clone().multiplyScalar(c.spins) };
  }
}
