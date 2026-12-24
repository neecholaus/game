import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, smoothstep } from '../core/math';
import type { JointName, Rig } from './survivor';

/** Turns about each joint's own axes, in radians. Anything left out stays straight. */
type Joints = Partial<Record<JointName, [number, number, number]>>;
/** A moment of getting up: where the hips are and how the whole body lies, in the bed's space. */
interface Key { t: number; hips: [number, number, number]; turn: Quaternion; joints: Joints }

const turned = (yaw: number, pitch: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch));
const SIDE = Math.PI / 2;

/**
 * Beds have their middle at the origin with the pillow towards -Z; you get out on the +X side. `t` is in seconds.
 * The last key hands over to the ordinary standing pose.
 */
const KEYS: Key[] = [
  { t: 0, hips: [0, 0.13, 0.1], turn: turned(0, -SIDE), joints: { head: [0.12, 0.35, 0], armL: [-0.1, 0, -0.45], armR: [-0.12, 0, 0.42], foreR: [-0.2, 0, 0], thighL: [-0.12, 0, 0.05], shinL: [0.2, 0, 0], footL: [0.5, 0.2, 0], footR: [0.5, -0.2, 0] } },
  { t: 2.4, hips: [0, 0.13, 0.1], turn: turned(0, -SIDE), joints: { head: [0.3, -0.35, 0], armL: [-0.1, 0, -0.45], armR: [-0.12, 0, 0.42], foreR: [-0.3, 0, 0], thighL: [-0.3, 0, 0.05], shinL: [0.55, 0, 0], footL: [0.3, 0.2, 0], footR: [0.5, -0.2, 0] } },
  { t: 3.5, hips: [0.05, 0.15, 0.12], turn: turned(0.35, -0.75), joints: { spine: [0.4, 0, 0], chest: [0.3, 0, 0], head: [-0.1, 0.2, 0], armL: [0.75, 0, -0.25], armR: [0.75, 0, 0.25], foreL: [-0.2, 0.1, 0], foreR: [-0.2, -0.1, 0], thighL: [-0.75, 0, 0.1], thighR: [-0.6, 0, -0.05], shinL: [0.7, 0, 0], shinR: [0.4, 0, 0] } },
  { t: 4.5, hips: [0.4, 0.12, 0.12], turn: turned(SIDE, 0), joints: { spine: [0.35, 0, 0], chest: [0.25, 0, 0], head: [0.15, 0, 0], armL: [-0.55, 0, -0.42], armR: [-0.55, 0, 0.42], foreL: [-0.55, 0.5, 0], foreR: [-0.55, -0.5, 0], thighL: [-1.22, 0, 0.13], thighR: [-1.22, 0, -0.13], shinL: [1.2, 0, 0], shinR: [1.27, 0, 0] } },
  { t: 5.7, hips: [0.4, 0.12, 0.12], turn: turned(SIDE, 0), joints: { spine: [0.25, 0, 0], chest: [0.1, 0, 0], head: [-0.2, 0.5, 0], armL: [-0.55, 0, -0.42], armR: [-0.55, 0, 0.42], foreL: [-0.55, 0.5, 0], foreR: [-0.55, -0.5, 0], thighL: [-1.22, 0, 0.13], thighR: [-1.22, 0, -0.13], shinL: [1.2, 0, 0], shinR: [1.27, 0, 0] } },
  { t: 6.4, hips: [0.5, 0.26, 0.12], turn: turned(SIDE - 0.1, 0), joints: { spine: [0.55, 0, 0], chest: [0.3, 0, 0], head: [-0.45, 0, 0], armL: [-0.7, 0, -0.45], armR: [-0.7, 0, 0.45], foreL: [-0.4, 0.4, 0], foreR: [-0.4, -0.4, 0], thighL: [-1.35, 0, 0.1], thighR: [-1.35, 0, -0.1], shinL: [1.5, 0, 0], shinR: [1.5, 0, 0], footL: [-0.6, 0, 0], footR: [-0.6, 0, 0] } },
];
const END = 7.4;
const POSED: JointName[] = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];

/** Coming round in bed, sitting up, and getting to your feet. Played over whatever pose the Animator has made. */
export class Waking {
  active = false;
  /** Seconds in. */
  time = 0;
  /** Get on with it. */
  hurry = false;
  private bed = { x: 0, y: 0, z: 0, rotation: 0 };
  private turnA = new Quaternion();
  private turnB = new Quaternion();
  private whole = new Quaternion();
  private hipsAt = new Vector3();
  private spin = new Quaternion();

  start(bed: { x: number; y: number; z: number; rotation: number }): void { this.bed = bed; this.time = 0; this.hurry = false; this.active = true; }
  stop(): void { this.active = false; }
  /** 0 asleep to 1 on his feet. */
  get progress(): number { return this.active ? clamp(this.time / END) : 1; }

  apply(rig: Rig, dt: number): void {
    if (!this.active) return;
    this.time += dt * (this.hurry ? 2.6 : 1);
    if (this.time >= END) { this.active = false; return; }
    const { bones, object } = rig, last = KEYS[KEYS.length - 1], { bed } = this;
    let i = 0;
    while (i < KEYS.length - 2 && this.time > KEYS[i + 1].t) i++;
    const a = KEYS[i], b = KEYS[i + 1], k = smoothstep(a.t, b.t, this.time);
    const stand = smoothstep(last.t - 0.25, END, this.time);

    for (const name of POSED) {
      this.euler(this.turnA, a.joints[name]).slerp(this.euler(this.turnB, b.joints[name]), k);
      if (name === 'chest') this.turnA.multiply(this.spin.setFromAxisAngle(X, Math.sin(this.time * 1.9) * 0.025));
      bones[name].quaternion.copy(this.turnA.slerp(bones[name].quaternion, stand));
    }
    // Place the hips, then work back to where that puts the feet.
    this.whole.copy(a.turn).slerp(b.turn, k).premultiply(this.spin.setFromAxisAngle(Y, bed.rotation));
    this.hipsAt.set(...a.hips).lerp(this.turnV.set(...b.hips), k).applyAxisAngle(Y, bed.rotation);
    this.hipsAt.x += bed.x;
    this.hipsAt.y += bed.y;
    this.hipsAt.z += bed.z;
    this.hipsAt.sub(this.turnV.copy(bones.hips.position).applyQuaternion(this.whole));
    object.position.lerp(this.hipsAt, 1 - stand);
    object.quaternion.copy(this.whole.slerp(this.spin.setFromAxisAngle(Y, object.rotation.y), stand));
  }
  private turnV = new Vector3();
  private euler(out: Quaternion, r?: [number, number, number]): Quaternion { return r ? out.setFromEuler(EULER.set(r[0], r[1], r[2], 'YXZ')) : out.identity(); }
}
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), EULER = new Euler();
