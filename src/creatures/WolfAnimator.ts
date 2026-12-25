import { Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../core/math';
import { wolfJoint, type WolfJoint, type WolfRig } from './wolfModel';

export interface WolfMotion {
  position: Vector3;
  heading: number;
  speed: number;
  turnRate: number;
  /** Direction to look, relative to the body, or null. */
  gaze: number | null;
  /** Head low and shoulders forward, 0 to 1. */
  crouch: number;
  /** Teeth showing, 0 to 1. */
  snarl: number;
  /** Progress of a leap, or null when not leaping. */
  leap: number | null;
  afraid: boolean;
  dead: boolean;
  /** Head down to the ground, 0 to 1. */
  graze?: number;
  heightAt(x: number, z: number): number;
}

/** Angle of a bone from straight down, positive towards the head. */
const swingOf = (y: number, z: number) => Math.atan2(z, -y);

interface Leg { up: WolfJoint; low: WolfJoint; end: WolfJoint; paw: WolfJoint; hind: boolean; side: number; a: number; b: number; restUp: number; restLow: number; phase: [number, number, number] }

/** How one kind of animal is put together, beyond where its joints are. */
export interface Body {
  joint: (name: WolfJoint) => Vector3;
  /** Which way the joint halfway down the foreleg bends: -1 an elbow, 1 a knee. */
  foreBend: 1 | -1;
  /** Ground covered in one round of the legs, against a wolf's. */
  stride: number;
  /** How far the body rises and falls at a gallop. */
  bound: number;
  /** Metres a second at which it breaks into a trot, and into a gallop. */
  trots: [number, number]; gallops: [number, number];
  /** How low the head is carried at a run. */
  headLow: number;
  /** The tail goes up in alarm, not under. */
  flags: boolean;
  /** Height of the hips lying dead. */
  lies: number;
}
export const WOLF: Body = { joint: wolfJoint, foreBend: -1, stride: 1, bound: 0.055, trots: [1.4, 2.4], gallops: [4.2, 5.8], headLow: 1, flags: false, lies: 0.16 };

function leg(wolfJoint: Body['joint'], up: WolfJoint, low: WolfJoint, end: WolfJoint, paw: WolfJoint, side: number, phase: [number, number, number]): Leg {
  const p = wolfJoint(up), q = wolfJoint(low), r = wolfJoint(end);
  return {
    up, low, end, paw, side, phase, hind: end !== paw,
    a: Math.hypot(q.y - p.y, q.z - p.z), b: Math.hypot(r.y - q.y, r.z - q.z),
    restUp: swingOf(q.y - p.y, q.z - p.z), restLow: swingOf(r.y - q.y, r.z - q.z),
  };
}

/** Phases are for a walk, a trot and a gallop. */
const legsOf = (j: Body['joint']) => [
  leg(j, 'hindUpL', 'hindLowL', 'hindHockL', 'hindPawL', 1, [0, 0, 0]),
  leg(j, 'foreUpL', 'foreLowL', 'forePawL', 'forePawL', 1, [0.25, 0.5, 0.5]),
  leg(j, 'hindUpR', 'hindLowR', 'hindHockR', 'hindPawR', -1, [0.5, 0.5, 0.12]),
  leg(j, 'foreUpR', 'foreLowR', 'forePawR', 'forePawR', -1, [0.75, 1, 0.63]),
];

/** Walk, trot and gallop for a four-legged body, with every paw placed on the real ground. */
export class WolfAnimator {
  onStep: (x: number, z: number, heading: number) => void = () => {};
  private phase = Math.random();
  private time = Math.random() * 50;
  private move = 0;
  private trot = 0;
  private gallop = 0;
  private crouch = 0;
  private snarl = 0;
  private grazing = 0;
  private gaze = 0;
  private fall = 0;
  private bend = 0;
  private bodyY: number | null = null;
  private down = [true, true, true, true];
  private target = new Vector3();

  private joltAt = [0, 0]; private joltSpeed = [0, 0];

  /** Quicker, and only where it was struck: head, shoulders and haunches, each thrown sideways and lengthways. */
  private struck = [0, 0, 0, 0, 0, 0]; private struckSpeed = [0, 0, 0, 0, 0, 0];

  private legs: Leg[];
  private hock: Vector3;
  private hips: Vector3;

  constructor(private rig: WolfRig, private body: Body = WOLF) {
    this.legs = legsOf(body.joint);
    this.hock = new Vector3().subVectors(body.joint('hindHockL'), body.joint('hindPawL'));
    this.hips = body.joint('hips');
  }

  /** Struck: `x` is towards its left and `z` towards its nose, the way the blow was going. */
  jolt(x: number, z: number, power: number): void { this.joltSpeed[0] += x * power * 11; this.joltSpeed[1] += z * power * 11; }

  /** As `jolt`, for the part struck `along` metres ahead of its middle. */
  flinch(x: number, z: number, along: number, power: number): void {
    const head = smoothstep(0.3, 0.55, along), rear = 1 - smoothstep(-0.3, 0, along), force = CONFIG.gore.flinch * Math.min(1.35, 0.5 + 0.55 * power) * 28;
    [head, 1 - head - rear, rear].forEach((share, i) => { this.struckSpeed[i * 2] += x * share * force; this.struckSpeed[i * 2 + 1] += z * share * force; });
  }

  update(s: WolfMotion, dt: number): void {
    const { bones, object } = this.rig;
    const size = object.scale.x;
    this.time += dt;
    this.move = damp(this.move, smoothstep(0.05, 0.7, s.speed), 9, dt);
    this.trot = damp(this.trot, smoothstep(...this.body.trots, s.speed), 5, dt);
    this.gallop = damp(this.gallop, smoothstep(...this.body.gallops, s.speed), 6, dt);
    this.crouch = damp(this.crouch, s.crouch, 4, dt);
    this.snarl = damp(this.snarl, s.snarl, 8, dt);
    this.gaze = damp(this.gaze, clamp(s.gaze === null ? 0 : wrapAngle(s.gaze), -1.25, 1.25), 6, dt);
    this.bend = damp(this.bend, clamp(s.turnRate * 0.16, -0.4, 0.4), 6, dt);
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) for (const i of [0, 1]) { const h = Math.min(left, 1 / 120); this.joltSpeed[i] += (-this.joltAt[i] * 90 - this.joltSpeed[i] * 9) * h; this.joltAt[i] += this.joltSpeed[i] * h; }
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) for (let i = 0; i < 6; i++) { const h = Math.min(left, 1 / 120); this.struckSpeed[i] += (-this.struck[i] * 240 - this.struckSpeed[i] * 15) * h; this.struck[i] = clamp(this.struck[i] + this.struckSpeed[i] * h, -1.2, 1.2); }
    const [jx, jz] = this.joltAt, jolted = Math.min(1, Math.hypot(jx, jz));
    const { move, trot, gallop, crouch } = this;
    const cycle = lerp(lerp(lerp(0.75, 1.05, clamp(s.speed / 1.6)), 1.7, trot), 3.1, gallop) * size * this.body.stride;
    const duty = lerp(lerp(0.66, 0.46, trot), 0.27, gallop);
    this.phase = (this.phase + (s.speed * dt) / cycle) % 1;

    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    const ground = (x: number, z: number) => s.heightAt(s.position.x + (x * cos + z * sin) * size, s.position.z + (-x * sin + z * cos) * size);
    const level = (ground(0, 0.3) + ground(0, -0.4)) / 2;
    this.bodyY = this.bodyY === null || Math.abs(this.bodyY - level) > 2 ? level : damp(this.bodyY, level, 14, dt);
    const slope = Math.atan2(ground(0, 0.3) - ground(0, -0.4), 0.7 * size);

    const leap = s.leap === null ? 0 : Math.sin(Math.PI * clamp(s.leap));
    object.position.set(s.position.x, this.bodyY + leap * 0.38, s.position.z);
    object.rotation.y = s.heading;

    if (s.dead) return this.collapse(dt);

    const turn = this.phase * Math.PI * 2;
    // In a gallop the back coils and opens; at a walk it only rolls a little.
    const coil = Math.sin(turn + 0.9) * gallop;
    const bob = Math.cos(turn * 2) * lerp(0.008, 0.018, trot) * move * (1 - gallop) + Math.sin(turn + 2.2) * this.body.bound * gallop;
    const breath = Math.sin(this.time * lerp(2, 5, this.move)) * 0.008;
    const roll = Math.sin(turn) * 0.045 * move * (1 - gallop);
    bones.hips.position.set(0, this.hips.y + bob - crouch * 0.075 - gallop * 0.035, this.hips.z);
    bones.hips.rotation.set(-slope * 0.9 + coil * 0.17 - leap * 0.5 + crouch * 0.05, -this.bend * 0.5, roll, 'YXZ');
    bones.spine.rotation.set(-coil * 0.19 + breath, this.bend * 0.5, -roll * 0.6);
    bones.chest.rotation.set(-coil * 0.15 + leap * 0.15, this.bend * 0.5, -roll);
    const low = Math.max(crouch, Math.max(gallop * 0.55, s.afraid ? 0.6 : 0) * this.body.headLow), graze = (this.grazing = damp(this.grazing, s.graze ?? 0, 2.6, dt));
    const nod = Math.sin(turn * 2 + 0.6) * 0.05 * move * (1 - gallop);
    bones.neck.rotation.set(low * 0.62 + nod - coil * 0.1 - leap * 0.25 - (1 - move) * (1 - low) * 0.12, this.gaze * 0.5, 0, 'YXZ');
    bones.head.rotation.set(-low * 0.42 + slope * 0.3 - nod + breath, this.gaze * 0.5, Math.sin(this.time * 0.5) * 0.05 * (1 - move), 'YXZ');
    bones.jaw.rotation.x = this.snarl * (0.24 + 0.06 * Math.sin(this.time * 19)) + gallop * 0.12 + leap * 0.35;
    if (graze > 0.001) {
      // The whole front of it tips down after its nose, and it tears at what it finds.
      const tug = Math.max(0, Math.sin(this.time * 5.2)) * Math.max(0, Math.sin(this.time * 0.9)) * 0.07;
      bones.chest.rotation.x += graze * 0.2; bones.neck.rotation.x += graze * (1.5 + tug); bones.head.rotation.x -= graze * (0.22 - tug); bones.jaw.rotation.x += graze * (0.05 + 0.05 * Math.sin(this.time * 9));
      bones.neck.rotation.y *= 1 - graze * 0.6;
    }
    const wag = Math.sin(turn) * 0.12 * move + Math.sin(this.time * 1.1) * 0.08;
    bones.tail.rotation.set(s.afraid ? -0.35 : this.gallop * 0.75 + this.snarl * 0.45 + trot * 0.25, wag - this.bend * 0.6, 0);
    bones.tailEnd.rotation.set(s.afraid ? -0.4 : gallop * 0.35 + this.snarl * 0.25 + Math.sin(turn + 1) * 0.08 * move, wag * 1.4 - this.bend * 0.6, 0);
    if (this.body.flags) bones.tail.rotation.x = s.afraid ? 2 : 0.12 * Math.max(0, Math.sin(this.time * 14)) * Math.max(0, Math.sin(this.time * 0.7));
    bones.hips.position.y -= jolted * 0.14; bones.hips.position.x += jx * 0.1;
    bones.hips.rotation.z -= jx * 0.4; bones.hips.rotation.y += jx * 0.35;
    bones.spine.rotation.y += jx * 0.4; bones.chest.rotation.y += jx * 0.45; bones.chest.rotation.x += jz * 0.3;
    bones.neck.rotation.y -= jx * 0.8; bones.neck.rotation.x -= jz * 0.5 - jolted * 0.2;
    bones.jaw.rotation.x += jolted * 0.4;
    const [hx, hz, fx, fz, rx, rz] = this.struck, fore = Math.hypot(fx, fz), rear = Math.hypot(rx, rz);
    // Its head whips away; its shoulders buckle and are driven aside; its haunches are knocked out from behind it.
    bones.neck.rotation.y += hx * 0.75; bones.head.rotation.y += hx * 0.4; bones.head.rotation.z -= hx * 0.5; bones.neck.rotation.x += hz * 0.7; bones.head.rotation.x += hz * 0.35;
    bones.chest.rotation.y += fx * 0.6; bones.chest.rotation.z -= fx * 0.4; bones.chest.rotation.x += fore * 0.3; bones.neck.rotation.y -= fx * 0.7; bones.hips.position.z += fz * 0.1;
    bones.hips.position.x += rx * 0.17; bones.hips.rotation.y -= rx * 0.55; bones.hips.rotation.z -= rx * 0.35; bones.hips.position.y -= rear * 0.13; bones.hips.position.z += rz * 0.1; bones.tail.rotation.y += rx * 0.8;
    object.updateMatrixWorld(true);

    this.legs.forEach((g, i) => {
      const offset = lerp(lerp(g.phase[0], g.phase[1], trot), g.phase[2], gallop);
      const p = (this.phase + offset) % 1, planted = p < duty;
      const reach = (cycle / size) * duty * 0.5;
      const t = planted ? p / duty : (p - duty) / (1 - duty);
      const along = (planted ? lerp(reach, -reach, t) : lerp(-reach, reach, smoothstep(0, 1, t))) * move;
      const lift = planted ? 0 : Math.sin(Math.PI * t ** 0.9) * lerp(0.075, 0.17, Math.max(trot * 0.5, gallop)) * move;
      const rest = this.body.joint(g.paw);
      let x = rest.x * lerp(1, 0.6, trot), z = rest.z + along + crouch * (g.hind ? -0.03 : 0.05);
      if (leap > 0) z = lerp(z, rest.z + (g.hind ? -0.3 : 0.34), leap);
      const wx = s.position.x + (x * cos + z * sin) * size, wz = s.position.z + (-x * sin + z * cos) * size;
      const floor = s.heightAt(wx, wz);
      if (planted && !this.down[i] && move > 0.4) this.onStep(wx, wz, s.heading);
      this.down[i] = planted;
      const toe = (planted ? smoothstep(0.7, 1, t) * 0.5 : lerp(0.9, -0.2, t)) * move;
      this.target.set(wx, floor + rest.y * size + lift * size + leap * (g.hind ? 0.1 : 0.42), wz);
      if (g.hind) {
        // The hock stands above and behind the paw, tipping forward as it pushes off.
        const tip = toe * 0.6, hy = this.hock.y * Math.cos(tip) - this.hock.z * Math.sin(tip), hz = this.hock.y * Math.sin(tip) + this.hock.z * Math.cos(tip);
        this.target.add(new Vector3(hz * sin, hy, hz * cos).multiplyScalar(size));
      }
      this.reach(g, this.target);
      if (g.hind) this.aimHock(g, wx, floor + rest.y * size + lift * size + leap * 0.1, wz);
      bones[g.paw].rotation.x = toe * 0.9 - (g.hind ? 0 : 0);
    });
  }

  /** Two-bone reach in the leg's own fore-and-aft plane. Elbows point back, stifles forward. */
  private reach(g: Leg, world: Vector3): void {
    const { bones } = this.rig;
    const up = bones[g.up], low = bones[g.low];
    const to = up.parent!.worldToLocal(world.clone()).sub(up.position);
    const dist = clamp(Math.hypot(to.y, to.z), 0.12, g.a + g.b - 0.004);
    const line = swingOf(to.y, to.z);
    const open = Math.acos(clamp((g.a * g.a + dist * dist - g.b * g.b) / (2 * g.a * dist), -1, 1));
    const knee = Math.acos(clamp((g.a * g.a + g.b * g.b - dist * dist) / (2 * g.a * g.b), -1, 1));
    const bendWay = g.hind ? 1 : this.body.foreBend;
    const upper = line + open * bendWay, lower = upper - (Math.PI - knee) * bendWay;
    up.rotation.set(g.restUp - upper, 0, clamp(Math.atan2(to.x, -to.y) * 0.8, -0.5, 0.5));
    low.rotation.set(g.restLow - lower - up.rotation.x, 0, 0);
  }

  private aimHock(g: Leg, x: number, y: number, z: number): void {
    const { bones } = this.rig;
    const hock = bones[g.end];
    bones[g.up].updateMatrixWorld(true);
    const to = hock.parent!.worldToLocal(new Vector3(x, y, z)).sub(hock.position);
    hock.rotation.x = swingOf(-this.hock.y, -this.hock.z) - swingOf(to.y, to.z);
  }

  /** Legs give way and it rolls onto its side. */
  private collapse(dt: number): void {
    const { bones } = this.rig;
    this.fall = Math.min(1, this.fall + dt / 0.75);
    const k = this.fall * this.fall * (3 - 2 * this.fall);
    bones.hips.position.y = lerp(bones.hips.position.y, this.body.lies, k);
    bones.hips.rotation.set(lerp(bones.hips.rotation.x, 0, k), 0, lerp(bones.hips.rotation.z, 1.45, k));
    const settle = (name: WolfJoint, x: number, y = 0) => { const r = bones[name].rotation; r.set(lerp(r.x, x, k * 0.3), lerp(r.y, y, k * 0.3), lerp(r.z, 0, k * 0.3)); };
    settle('spine', 0.05, 0.08); settle('chest', 0.05, 0.05); settle('neck', 0.25, -0.12); settle('head', 0.1, -0.1); settle('jaw', 0.18);
    settle('tail', 0.3); settle('tailEnd', 0.2);
    this.legs.forEach((g, i) => { settle(g.up, i % 2 ? -0.25 : 0.3); settle(g.low, g.hind ? 0.1 : 0.35); if (g.hind) settle(g.end, -0.1); settle(g.paw, 0.4); });
  }
}
