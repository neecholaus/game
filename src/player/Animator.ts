import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { AxeSwing } from './AxeSwing';
import { LEG, type Rig } from './survivor';

export interface MotionState {
  position: Vector3;
  velocity: Vector3;
  heading: number;
  /** Radians per second. */
  turnRate: number;
  snowDepth: number;
  /** Where the head should point relative to the body (pitch is up), or null to glance about freely. */
  look: { turn: number; pitch: number } | null;
  heightAt(x: number, z: number): number;
}

export type FootstepListener = (x: number, z: number, heading: number, side: number, strength: number) => void;

const ARM_REST = 0.6; // brings the 45-degree rest pose down beside the body
const X = new Vector3(1, 0, 0);
/** Arm lengths and rest directions, matching the joints in survivor.ts. */
const UPPER = 0.276, FORE_TO_PALM = 0.318;
const PALM = { L: new Vector3(0.045, -0.045, 0.012), R: new Vector3(-0.045, -0.045, 0.012) };
const REST = { L: new Vector3(1, -1, 0).normalize(), R: new Vector3(-1, -1, 0).normalize() };
/** Where the right hand holds the axe while walking, from the butt. */
const CARRY_GRIP = 0.47;

/** A damped spring for loose cloth and gear: it lags, overshoots a little, and settles. */
class Spring {
  value = 0;
  private speed = 0;
  constructor(private stiffness: number, private damping: number) {}
  step(target: number, dt: number): number {
    // Small fixed steps keep a stiff spring stable at any frame rate.
    for (let left = dt; left > 1e-5; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.speed += ((target - this.value) * this.stiffness - this.speed * this.damping) * h;
      this.value += this.speed * h;
    }
    return this.value;
  }
}

/**
 * Procedural walk, run and idle. The stride is driven by distance covered, and each
 * foot is placed on the real ground with leg IK, so feet neither skate nor float.
 */
export class Animator {
  onFootstep: FootstepListener = () => {};
  readonly swing = new AxeSwing();
  private phase = 0;
  private move = 0;
  private run = 0;
  private time = 0;
  private lean = 0;
  private bank = 0;
  private lastSpeed = 0;
  private planted = [true, true];
  private packPitch = new Spring(170, 11);
  private packRoll = new Spring(130, 10);
  private scarfPitch = new Spring(70, 7);
  private scarfRoll = new Spring(60, 6);
  /** Direction of travel relative to the body: `side` is left, `ahead` is forward. */
  private side = 0;
  private ahead = 1;
  private pivot = 0;
  private headTurn = 0;
  private headPitch = 0;
  private rootY: number | null = null;
  private q = new Quaternion();
  private axis = new Vector3();

  constructor(private rig: Rig) {}

  update(s: MotionState, dt: number): void {
    const { bones, object } = this.rig;
    const speed = Math.hypot(s.velocity.x, s.velocity.z);
    this.time += dt;
    this.move = damp(this.move, smoothstep(0.05, 1, speed), 12, dt);
    this.run = damp(this.run, smoothstep(2.1, 4, speed), 7, dt);
    const accel = clamp((speed - this.lastSpeed) / Math.max(dt, 1e-3), -8, 8);
    this.lastSpeed = speed;
    if (speed > 0.05) {
      const travel = Math.atan2(s.velocity.x, s.velocity.z) - s.heading;
      this.side = damp(this.side, Math.sin(travel), 11, dt);
      this.ahead = damp(this.ahead, Math.cos(travel), 11, dt);
    }
    const { side: aside, ahead } = this;
    const lean = accel * 0.02 + this.run * 0.17 + this.move * 0.05;
    this.lean = damp(this.lean, lean * (ahead > 0 ? ahead : ahead * 0.45), 7, dt);
    this.bank = damp(this.bank, clamp(s.turnRate * 0.035 * this.move, -0.16, 0.16) + aside * this.move * (0.04 + this.run * 0.08), 7, dt);
    this.pivot = damp(this.pivot, clamp(Math.abs(s.turnRate) * 0.4) * (1 - this.move), 12, dt);

    // Steps shorten going backwards, and more so sideways, where the feet would cross.
    const stride = lerp(0.4, ahead > 0 ? 1 : 0.7, Math.abs(ahead));
    const cycle = lerp(lerp(0.9, 1.45, clamp(speed / 1.9)), 2.75, this.run) * stride; // metres per two steps
    const duty = lerp(0.62, 0.4, this.run); // share of the cycle each foot is down
    this.phase = (this.phase + (speed * dt) / cycle + Math.abs(s.turnRate) * this.pivot * 0.3 * dt) % 1;
    const sway = Math.sin(this.phase * Math.PI * 2);
    const swing = sway * ahead; // arms and shoulders counter the legs, so they reverse with them
    // On a diagonal the hips turn towards the way the feet are going.
    const hipTurn = Math.max(-0.45, Math.min(0.45, aside * ahead * 0.9)) * this.move;

    const ground = s.heightAt(s.position.x, s.position.z);
    this.rootY = this.rootY === null || Math.abs(this.rootY - ground) > 2 ? ground : damp(this.rootY, ground, 16, dt);
    const sink = Math.min(0.09, s.snowDepth * 0.22);
    object.position.set(s.position.x, this.rootY, s.position.z);
    object.rotation.y = s.heading;

    // Feet step in the direction of travel, whichever way the body faces.
    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    // A swing plants the feet: left leads, right braces.
    const act = this.swing.weight, pose = this.swing.pose;
    const feet = [0, 1].map((i) => {
      const side = i === 0 ? 1 : -1;
      const p = (this.phase + i * 0.5) % 1;
      const down = p < duty;
      const reach = cycle * duty * 0.5;
      const t = down ? p / duty : (p - duty) / (1 - duty);
      const along = (down ? lerp(reach, -reach, t) : lerp(-reach, reach, smoothstep(0, 1, t))) * this.move;
      const arc = down ? 0 : Math.sin(Math.PI * t ** 0.85);
      const lift = arc * (lerp(0.1, 0.24, this.run) + sink * 0.8) * Math.max(this.move, this.pivot * 0.7);
      // Heel strike, flat, toe-off, then toes tucked through the swing.
      const pitch = (down
        ? lerp(-0.32, 0, smoothstep(0, 0.2, t)) + 0.65 * smoothstep(0.62, 1, t)
        : lerp(0.65 + this.run * 0.5, -0.32, smoothstep(0.1, 0.95, t))) * this.move * (ahead > 0 ? ahead : ahead * 0.5);

      const width = lerp(lerp(LEG.hipWidth + 0.02, 0.065, this.run * this.move), 0.24, Math.abs(aside) * this.move);
      const x = side * width + aside * along;
      const z = ahead * along + (1 - this.move) * side * lerp(0.03, 0.17, act);
      const wx = s.position.x + x * cos + z * sin;
      const wz = s.position.z - x * sin + z * cos;
      const floor = s.heightAt(wx, wz) - this.rootY!;
      const slope = s.heightAt(wx + sin * 0.12, wz + cos * 0.12) - s.heightAt(wx - sin * 0.12, wz - cos * 0.12);

      if (down && !this.planted[i] && Math.max(this.move, this.pivot) > 0.3) this.onFootstep(wx, wz, s.heading + hipTurn, side, 0.6 + this.run * 0.4);
      this.planted[i] = down;
      const heelRaise = Math.max(0, pitch) * 0.11;
      return { x, z, y: floor - sink + lift + LEG.ankle + heelRaise, pitch: pitch - Math.atan(slope / 0.24) * (down ? 1 : 0.4) };
    });

    // Hips ride over the planted leg when walking, and dip into each landing when running.
    const bob = Math.cos((this.phase - duty / 2) * Math.PI * 4);
    const breath = Math.sin(this.time * 1.7);
    const lowest = Math.min(feet[0].y, feet[1].y) - LEG.ankle;
    const hipY = 0.925 + Math.min(0, Math.max(-0.35, lowest)) + bob * lerp(0.018, -0.04, this.run) * this.move
      - this.run * 0.05 * this.move + breath * 0.004 * (1 - this.move) - (pose.drop + 0.025) * act;
    const shift = Math.sin(this.time * 0.45) * 0.02 * (1 - this.move);
    bones.hips.position.set(sway * 0.02 * this.move + shift, hipY, 0);
    bones.hips.rotation.set(this.lean * 0.35, swing * 0.13 * this.move + hipTurn, -this.bank * 0.5 + sway * 0.03 * this.move, 'YXZ');

    // Upper body counters the hips, carries the lean, and breathes.
    const slump = 0.09;
    bones.spine.rotation.set(this.lean * 0.5 + slump, -swing * 0.13 * this.move - hipTurn * 0.5, -this.bank * 0.4);
    bones.chest.rotation.set(this.lean * 0.4 + slump * 0.5 + breath * 0.014, -swing * lerp(0.09, 0.2, this.run) * this.move - hipTurn * 0.5 + this.headTurn * 0.2, -swing * 0.02 * this.move);
    this.headTurn = damp(this.headTurn, clamp(s.look?.turn ?? 0, -1.25, 1.25), 14, dt);
    this.headPitch = damp(this.headPitch, clamp(s.look?.pitch ?? 0, -0.6, 0.95), 14, dt);
    bones.chest.rotation.x -= this.headPitch * 0.2;
    const glance = s.look !== null ? this.headTurn * 0.8 : Math.sin(this.time * 0.37) * Math.sin(this.time * 0.23 + 1) * 0.55 * (1 - this.move);
    bones.head.rotation.set(-this.lean * 0.85 - slump - this.headPitch * 0.8, swing * 0.1 * this.move + glance + clamp(s.turnRate * 0.05, -0.35, 0.35) * (s.look ? 0 : 1), this.bank * 0.5, 'YXZ');

    const twist = pose.twist * act, bow = pose.lean * act;
    bones.hips.rotation.y += twist * 0.35;
    bones.hips.rotation.x += bow * 0.25;
    bones.spine.rotation.y += twist * 0.3;
    bones.spine.rotation.x += bow * 0.4;
    bones.chest.rotation.y += twist * 0.35;
    bones.chest.rotation.x += bow * 0.35;
    bones.head.rotation.y = lerp(bones.head.rotation.y, 0, act) - twist * 0.8;
    bones.head.rotation.x -= bow * 0.45;

    this.poseLeg('L', feet[0]);
    this.poseLeg('R', feet[1]);
    this.poseArm('L', 1, -swing, breath);
    // The arm carrying the axe swings less.
    this.poseArm('R', -1, swing * 0.55, breath);
    this.holdAxe(act);
    this.swingGear(bob, swing, speed, s.turnRate, dt);
  }

  /** Pack, scarf and coat tails react to the body rather than being posed. */
  private swingGear(bob: number, swing: number, speed: number, turnRate: number, dt: number): void {
    const { bones } = this.rig;
    const effort = this.move * (0.35 + this.run);
    bones.pack.rotation.set(this.packPitch.step(bob * 0.05 * effort, dt), 0, this.packRoll.step(swing * 0.05 * effort, dt));
    const flutter = Math.sin(this.time * 7.3) * Math.sin(this.time * 4.1) * (0.05 + speed * 0.025);
    // Gravity keeps the scarf hanging as the chest leans; speed blows it back over the shoulder.
    const hang = -(bones.chest.rotation.x + bones.spine.rotation.x + bones.hips.rotation.x) * 0.8;
    const pitch = this.scarfPitch.step(hang + bob * 0.12 * effort + flutter, dt);
    const roll = this.scarfRoll.step(clamp(turnRate * 0.12, -0.5, 0.5) - swing * 0.12 * effort + 0.03 * speed, dt);
    bones.scarf.rotation.set(Math.min(0.12, pitch), 0, roll);
    bones.scarfEnd.rotation.set(Math.min(0.1, pitch * 0.6 + flutter), 0, roll * 0.8);
    for (const side of ['L', 'R'] as const) {
      const leg = bones[`thigh${side}`].rotation;
      bones[`skirt${side}`].rotation.set(leg.x * (leg.x < 0 ? 0.62 : 0.5), 0, leg.z * 0.6);
    }
  }

  /** Blend both arms onto the handle for a swing, then set the axe in the right hand. */
  private holdAxe(act: number): void {
    const { bones, axe } = this.rig;
    const { hand, dir, edge, grip } = this.swing.pose;
    if (act > 0) {
      this.reach('R', hand, act);
      const butt = hand.clone().addScaledVector(dir, 0.06 - grip);
      this.reach('L', butt, act);
    }
    // Follow the arm down to the palm, in the chest's space.
    const palm = PALM.R.clone().add(bones.handR.position).applyQuaternion(bones.foreR.quaternion)
      .add(bones.foreR.position).applyQuaternion(bones.armR.quaternion).add(bones.armR.position);

    // Carried head-forward, tipping with the arm, blade down.
    const sway = bones.armR.rotation.x * 0.5;
    const carryDir = new Vector3(-0.32, -0.3 - this.run * 0.1, 0.9).normalize().applyAxisAngle(X, sway);
    const carry = aim(carryDir, new Vector3(0, -1, 0));
    axe.quaternion.copy(carry).slerp(aim(dir, edge), act);
    const along = new Vector3(0, lerp(CARRY_GRIP, grip, act), 0).applyQuaternion(axe.quaternion);
    axe.position.copy(palm).sub(along);
  }

  /** Two-bone arm IK towards a point in the chest's space, mixed over the current pose. */
  private reach(side: 'L' | 'R', target: Vector3, amount: number): void {
    const { bones } = this.rig;
    const arm = bones[`arm${side}`], fore = bones[`fore${side}`];
    const to = target.clone().sub(arm.position);
    const dist = clamp(to.length(), 0.12, UPPER + FORE_TO_PALM - 0.004);
    to.normalize();
    // Elbows hang down and out.
    const pole = new Vector3(side === 'L' ? 0.7 : -0.7, -1, -0.25);
    pole.addScaledVector(to, -pole.dot(to)).normalize();
    const bend = Math.acos(clamp((UPPER * UPPER + dist * dist - FORE_TO_PALM * FORE_TO_PALM) / (2 * UPPER * dist), -1, 1));
    const upper = to.clone().multiplyScalar(Math.cos(bend)).addScaledVector(pole, Math.sin(bend));
    const lower = to.multiplyScalar(dist).addScaledVector(upper, -UPPER).normalize();
    const upperTurn = new Quaternion().setFromUnitVectors(REST[side], upper);
    const lowerTurn = upperTurn.clone().invert().multiply(new Quaternion().setFromUnitVectors(REST[side], lower));
    arm.quaternion.slerp(upperTurn, amount);
    fore.quaternion.slerp(lowerTurn, amount);
  }

  /** Two-bone IK, solved in the hips' own space. */
  private poseLeg(side: 'L' | 'R', foot: { x: number; y: number; z: number; pitch: number }): void {
    const { bones } = this.rig;
    const hips = bones.hips, thigh = bones[`thigh${side}`], shin = bones[`shin${side}`], ankle = bones[`foot${side}`];
    const target = this.axis.set(foot.x, foot.y, foot.z).sub(hips.position)
      .applyQuaternion(this.q.copy(hips.quaternion).invert()).sub(thigh.position);
    const { thigh: a, shin: b } = LEG;
    const dist = clamp(target.length(), 0.25, a + b - 0.002);
    const out = Math.atan2(target.x, -target.y);
    const forward = Math.atan2(target.z, Math.hypot(target.x, target.y));
    const hipBend = Math.acos(clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1));
    const knee = Math.PI - Math.acos(clamp((a * a + b * b - dist * dist) / (2 * a * b), -1, 1));
    thigh.rotation.set(-(forward + hipBend), 0, out, 'ZYX');
    shin.rotation.set(knee, 0, 0);
    ankle.rotation.set(foot.pitch + forward + hipBend - knee - hips.rotation.x, 0, -out * 0.7);
  }

  private poseArm(side: 'L' | 'R', sign: number, swing: number, breath: number): void {
    const { bones } = this.rig;
    const reach = lerp(0.42, 0.85, this.run) * this.move;
    const down = ARM_REST - this.run * 0.08 + breath * 0.008;
    bones[`arm${side}`].rotation.set(-swing * reach + this.run * 0.2 * this.move, 0, -sign * down, 'XYZ');
    const bend = lerp(0.28, lerp(0.4, 1.5, this.run), this.move) + swing * lerp(0.16, 0.25, this.run) * this.move;
    // The elbow hinges across the body, expressed in the rest pose's angled frame.
    this.axis.copy(X).applyAxisAngle(new Vector3(0, 0, 1), sign * down);
    bones[`fore${side}`].quaternion.setFromAxisAngle(this.axis, -bend);
  }
}

/** The rotation that points an axe's handle along `dir` with its blade towards `edge`. */
function aim(dir: Vector3, edge: Vector3): Quaternion {
  const blade = edge.clone().addScaledVector(dir, -edge.dot(dir)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(blade, dir, blade.clone().cross(dir)));
}
