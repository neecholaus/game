import { Euler, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { Carrier } from '../gear/Carrier';
import { Loadout } from '../gear/Loadout';
import { createGuns } from '../gear/firearms';
import { GEAR } from '../gear/gear';
import type { Arms } from '../gear/types';
import { AxeSwing } from './AxeSwing';
import { Jolt } from '../people/Jolt';
import { poseLeg } from '../people/legs';
import { LEG, type Rig } from '../people/skeleton';

export interface MotionState {
  position: Vector3;
  velocity: Vector3;
  heading: number;
  /** Radians per second. */
  turnRate: number;
  snowDepth: number;
  /** Where the head should point relative to the body (pitch is up), or null to glance about freely. */
  look: { turn: number; pitch: number } | null;
  /** Something big is held in both arms. */
  carrying: boolean;
  /** Down on one knee, working at something on the ground. */
  kneeling: boolean;
  /** Holding a light up in the left hand. */
  torch: boolean;
  /** Hauling something along behind on a rope, held in the left hand. */
  towing: boolean;
  /** Which way a raised gun points in the world, and how far it is raised, 0 to 1. */
  aim: Vector3; raise: number;
  /** Stooped over something, rolling it along. */
  pushing: boolean;
  /** How cold and how hurt, 0 to 1, and whether he is creeping along bent low. */
  shiver: number; frail: number; sneaking: boolean;
  /** Lying flat, 0 to 1, and whether his hands are taken up with a gun there. Leave out for anyone who never does. */
  prone?: number; armed?: boolean;
  /** In the air: progress from 0 to 1, height right now, and whether it is over an obstacle. */
  leap: { t: number; lift: number; over: boolean } | null;
  heightAt(x: number, z: number): number;
}

export type FootstepListener = (x: number, z: number, heading: number, side: number, strength: number) => void;

const ARM_REST = 0.6; // brings the 45-degree rest pose down beside the body
const X = new Vector3(1, 0, 0), FORWARD = new Vector3(0, 0, 1);
/** Arm lengths and rest directions, matching the joints in survivor.ts. */
const UPPER = 0.276, FORE_TO_PALM = 0.318;
const PALM = { L: new Vector3(0.045, -0.045, 0.012), R: new Vector3(-0.045, -0.045, 0.012) };
const REST = { L: new Vector3(1, -1, 0).normalize(), R: new Vector3(-1, -1, 0).normalize() };
/** Hands under a heavy load, in the chest's space. */
const LOAD_HAND = { L: new Vector3(0.19, -0.27, 0.3), R: new Vector3(-0.19, -0.27, 0.3) };
const LOAD_AT = new Vector3(0, -0.15, 0.34);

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
  /** Each pull forward along the ground. */
  onCrawl: (x: number, z: number, heading: number, side: number) => void = () => {};
  private pull = 0;
  readonly swing = new AxeSwing();
  readonly guns = createGuns();
  readonly loadout = new Loadout();
  readonly gear: Carrier;
  /** Thrown about by blows. */
  readonly jolt = new Jolt();
  private tow = 0;
  private aimAt = new Vector3();
  private aimUp = new Vector3();
  private chestTurn = new Quaternion();
  private phase = 0;
  private move = 0;
  private run = 0;
  private time = 0;
  /** Springs rather than eases, so setting off, stopping and turning overshoot a touch and settle. */
  private leanSpring = new Spring(75, 9.5);
  private bankSpring = new Spring(60, 9);
  private headBob = new Spring(120, 13);
  private load = 0;
  private kneel = 0;
  private air = 0;
  private torch = 0;
  private push = 0;
  private crouch = 0;
  private vaulting = false;
  /** Knees giving on the way down from a leap. */
  private absorb = new Spring(150, 14);
  /** How far each foot has stepped into a braced stance. */
  private stance = [0, 0];
  private braced = 0;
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
  rootY: number | null = null;
  private axis = new Vector3();

  constructor(private rig: Rig) { this.gear = new Carrier(rig.bones, this.swing, this.guns, this.loadout); }

  /** What holds may do with the arms. */
  private arms: Arms = {
    reach: (side, target, amount, elbow = 0) => this.reach(side, target, amount, elbow),
    palm: (side) => {
      const { bones } = this.rig, fore = bones[`fore${side}`], arm = bones[`arm${side}`];
      return PALM[side].clone().add(bones[`hand${side}`].position).applyQuaternion(fore.quaternion).add(fore.position).applyQuaternion(arm.quaternion).add(arm.position);
    },
    forearm: () => REST.R.clone().applyQuaternion(this.rig.bones.foreR.quaternion).applyQuaternion(this.rig.bones.armR.quaternion),
  };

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
    this.load = damp(this.load, s.carrying ? 1 : 0, 9, dt);
    this.kneel = damp(this.kneel, s.kneeling ? 1 : 0, 6, dt);
    this.torch = damp(this.torch, s.torch ? 1 : 0, 8, dt);
    this.tow = damp(this.tow, s.towing ? 1 : 0, 7, dt);
    this.gear.raise = s.raise;
    const raise = smoothstep(0, 1, s.raise), kick = this.gear.kick;
    this.push = damp(this.push, s.pushing && !s.carrying ? 1 : 0, s.pushing ? 7 : 4, dt);
    this.crouch = damp(this.crouch, s.sneaking ? 1 : 0, 7, dt);
    const { load, kneel, push } = this, crouch = this.crouch * (1 - kneel) * (1 - push);
    const { leap } = s;
    this.air = leap ? Math.sin(Math.PI * clamp(leap.t)) ** 0.6 : damp(this.air, 0, 18, dt);
    if (leap) this.vaulting = leap.over;
    const { air } = this, over = this.vaulting ? air : 0;
    // Sink before take-off is skipped so it answers at once; the landing takes the weight instead.
    const give = this.absorb.step(leap && leap.t > 0.82 ? 1 : 0, dt);
    const leanNow = this.leanSpring.step(lean * (ahead > 0 ? ahead : ahead * 0.45) - this.load * 0.09 + this.tow * this.move * 0.2, dt);
    const bank = this.bankSpring.step(clamp(s.turnRate * 0.04 * this.move, -0.2, 0.2) + aside * this.move * (0.05 + this.run * 0.09), dt);
    this.pivot = damp(this.pivot, clamp(Math.abs(s.turnRate) * 0.4) * (1 - this.move), 12, dt);

    // Steps shorten going backwards, and more so sideways, where the feet would cross.
    const stride = lerp(0.6, ahead > 0 ? 1 : 0.7, Math.abs(ahead));
    const flat = smoothstep(0, 1, s.prone ?? 0);
    const cycle = flat > 0.5 ? 0.95 : lerp(lerp(0.9, 1.45, clamp(speed / 1.9)), 2.75, this.run) * stride * (1 - load * 0.22); // metres per two steps
    const duty = lerp(0.62, 0.4, this.run); // share of the cycle each foot is down
    this.phase = (this.phase + (speed * dt) / cycle + Math.abs(s.turnRate) * this.pivot * 0.3 * dt) % 1;
    // `sway` leans onto whichever foot is down; `step` is 1 when the left foot is furthest forward.
    // The shoulders and then the arms answer the hips a moment late, which is what keeps it loose.
    const turn = this.phase * Math.PI * 2;
    const sway = Math.sin(turn - 0.25);
    // Sideways the feet still go one after the other, so the hips, shoulders and arms still answer them.
    const across = Math.abs(aside) * (1 - Math.abs(ahead));
    const gait = (Math.abs(ahead) + across * 0.85) * lerp(-1, 1, smoothstep(-0.5, -0.1, ahead));
    const step = Math.cos(turn - 0.25) * gait;
    const late = Math.cos(turn - 0.6) * gait;
    const later = Math.cos(turn - 1.05) * gait;
    // On a diagonal the hips turn towards the way the feet are going.
    const hipTurn = clamp(aside * (ahead * 0.9 + (1 - Math.abs(ahead)) * 0.68), -0.68, 0.68) * this.move;

    const ground = leap?.over ? s.position.y : s.heightAt(s.position.x, s.position.z);
    this.rootY = this.rootY === null || Math.abs(this.rootY - ground) > 2 ? ground : damp(this.rootY, ground, 16, dt);
    const sink = Math.min(0.09, s.snowDepth * 0.22);
    const lift = leap?.lift ?? 0;
    object.position.set(s.position.x, this.rootY + lift, s.position.z);
    if (flat > 0.01) {
      // Lying down he follows the ground from head to foot and side to side.
      const at = (fore: number, left: number) => s.heightAt(s.position.x + Math.sin(s.heading) * fore + Math.cos(s.heading) * left, s.position.z + Math.cos(s.heading) * fore - Math.sin(s.heading) * left);
      const head = at(0.7, 0), foot = at(-0.8, 0);
      object.position.y = lerp(object.position.y, Math.max((head * 0.8 + foot * 0.7) / 1.5, ground - 0.05), flat);
      object.rotation.set(-Math.atan((head - foot) / 1.5) * flat, s.heading, clamp(Math.atan((at(0, 0.3) - at(0, -0.3)) / 0.6), -0.5, 0.5) * flat, 'YXZ');
      const beat = Math.floor(this.phase * 2);
      if (flat > 0.8 && beat !== this.pull && speed > 0.1) this.onCrawl(s.position.x, s.position.z, s.heading, beat ? 1 : -1);
      this.pull = beat;
    } else object.rotation.set(0, s.heading, 0, 'YXZ');

    // Feet step in the direction of travel, whichever way the body faces.
    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    // A full swing steps into a wide stance, left foot forward. On the move the legs just keep walking.
    const act = this.swing.weight, pose = this.swing.pose;
    this.braced = (this.swing.active && !this.swing.light) || raise > 0.5 ? 0.35 : Math.max(0, this.braced - dt);
    [11, 7].forEach((rate, i) => { this.stance[1 - i] = damp(this.stance[1 - i], this.braced > 0 ? 1 - this.move : 0, rate, dt); });
    const planted = Math.min(this.stance[0], this.stance[1]);
    const feet = [0, 1].map((i) => {
      const side = i === 0 ? 1 : -1;
      const p = (this.phase + i * 0.5) % 1;
      const down = p < duty;
      const reach = cycle * duty * 0.5;
      const t = down ? p / duty : (p - duty) / (1 - duty);
      const along = (down ? lerp(reach, -reach, t) : lerp(-reach, reach, smoothstep(0, 1, t))) * this.move;
      const arc = down ? 0 : Math.sin(Math.PI * t ** 0.85);
      const raise = arc * (lerp(0.1, 0.24, this.run) + sink * 0.8) * Math.max(this.move, this.pivot * 0.7)
        + 4 * this.stance[i] * (1 - this.stance[i]) * 0.055 * (1 - this.move);
      // Heel strike, flat, toe-off, then toes tucked through the swing.
      const pitch = (down
        ? lerp(-0.32, 0, smoothstep(0, 0.2, t)) + 0.65 * smoothstep(0.62, 1, t)
        : lerp(0.65 + this.run * 0.5, -0.32, smoothstep(0.1, 0.95, t))) * this.move * (ahead > 0 ? ahead : ahead * 0.5)
        + (i === 1 ? Math.max(0, pose.shift) * 4.5 * act * planted + 0.95 * kneel : 0);

      const width = lerp(lerp(LEG.hipWidth + 0.02, 0.065, this.run * this.move), 0.15, Math.abs(aside) * this.move);
      const x = side * (width + 0.1 * this.stance[i] + 0.035 * load) + aside * along;
      const zGround = ahead * along + (1 - this.move) * side * lerp(lerp(0.03, 0.23, this.stance[i]), 0.27, kneel)
      // Stepping across, one foot passes in front of the other.
        - side * aside * (1 - Math.abs(ahead)) * 0.075 * this.move;
      // In the air the left leg leads and the right tucks up behind.
      const z = lerp(zGround, i === 0 ? 0.3 + over * 0.12 : -0.24 - over * 0.02, air);
      const wx = s.position.x + x * cos + z * sin;
      const wz = s.position.z - x * sin + z * cos;
      const floor = s.heightAt(wx, wz) - this.rootY!;
      const slope = s.heightAt(wx + sin * 0.12, wz + cos * 0.12) - s.heightAt(wx - sin * 0.12, wz - cos * 0.12);

      if (down && !this.planted[i] && !leap && flat < 0.3 && Math.max(this.move, this.pivot) > 0.3) this.onFootstep(wx, wz, s.heading + hipTurn, side, 0.6 + this.run * 0.4);
      this.planted[i] = down;
      const heelRaise = Math.max(0, pitch) * 0.11;
      const y = lerp(floor - lift, i === 0 ? 0.2 + over * 0.2 : 0.17 + over * 0.27, air) - sink * (1 - air) + raise * (1 - air) + LEG.ankle + heelRaise;
      return { x, z, y, pitch: (i === 1 ? air * 0.7 : -air * 0.15) + (pitch - Math.atan(slope / 0.24) * (down ? 1 : 0.4)) * (1 - air) };
    });

    // Hips ride over the planted leg when walking, and dip into each landing when running.
    const { move, run } = this;
    const still = 1 - move;
    const bob = Math.cos((this.phase - duty / 2) * Math.PI * 4);
    const breath = Math.sin(this.time * 1.7);
    // Standing, the weight settles on one leg, then drifts to the other.
    const rest = Math.tanh(2.2 * (Math.sin(this.time * 0.31) + 0.45 * Math.sin(this.time * 0.73 + 2))) * still * (1 - planted);
    const lowest = Math.min(feet[0].y, feet[1].y) - LEG.ankle;
    const hipY = 0.925 + Math.min(0, Math.max(-0.35, lowest)) + bob * lerp(0.024, -0.04, run) * move
      - (run * 0.035 + 0.012) * move + breath * 0.004 * still - Math.abs(rest) * 0.012 - load * (0.035 + 0.02 * move) - kneel * 0.37 - push * 0.27 - crouch * 0.24 - give * 0.13 - over * 0.06
      - (pose.drop * act + 0.035 * planted);
    bones.hips.position.set((sway * (lerp(0.03, 0.014, run) + load * 0.022) * move) + rest * 0.042, hipY, pose.shift * act * planted + this.load * 0.02);
    const hipYaw = -step * lerp(0.13, 0.2, run) * move;
    const hipRoll = sway * (lerp(0.055, 0.03, run) + load * 0.03) * move + rest * 0.05;
    bones.hips.rotation.set(leanNow * 0.35 + bob * 0.014 * move, hipYaw + hipTurn, -bank * 0.5 + hipRoll, 'YXZ');

    // The ribs turn against the pelvis and stay more level than it does.
    const slump = 0.09;
    const twistBack = late * lerp(0.12, 0.27, run) * move;
    bones.spine.rotation.set(leanNow * 0.5 + slump, -hipYaw * 0.6 + twistBack * 0.4 - hipTurn * 0.5, -bank * 0.4 - hipRoll * 0.75);
    bones.chest.rotation.set(
      leanNow * 0.4 + slump * 0.5 + breath * lerp(0.02, 0.012, move) - bob * 0.018 * move,
      -hipYaw * 0.4 + twistBack * 0.6 * (1 - load * 0.7) - hipTurn * 0.5 + this.headTurn * lerp(0.2, 0.05, load),
      -hipRoll * 0.55 - rest * 0.012,
    );
    const { headTurn, headLead, headLimit } = CONFIG.player;
    const wanted = (s.look?.turn ?? 0) * lerp(headTurn, headLead, move);
    this.headTurn = damp(this.headTurn, clamp(wanted, -headLimit, headLimit), 14, dt);
    this.headPitch = damp(this.headPitch, clamp(s.look?.pitch ?? 0, -0.6, 0.95), 14, dt);
    bones.chest.rotation.x -= this.headPitch * 0.2;
    const glance = s.look !== null ? this.headTurn * lerp(0.8, 0.95, load) : Math.sin(this.time * 0.37) * Math.sin(this.time * 0.23 + 1) * 0.55 * still;
    // The head holds the horizon while everything below it moves, with a small nod as each foot lands.
    bones.head.rotation.set(
      -leanNow * 0.85 - slump - this.headPitch * 0.8 + this.headBob.step(-bob * lerp(0.02, 0.05, run) * move, dt),
      -twistBack * 0.8 + glance + clamp(s.turnRate * 0.12, -0.75, 0.75) * (s.look ? 0 : 1),
      // The head tips a little into a long look, as a real neck does.
      bank * 0.6 + hipRoll * 0.25 - (s.look ? this.headTurn * 0.09 : 0), 'YXZ',
    );

    const twist = pose.twist * act, hipTwist = pose.hipTwist * act, bow = pose.lean * act, tilt = pose.tilt * act;
    bones.hips.rotation.y += hipTwist * lerp(0.12, 0.38, planted);
    bones.hips.rotation.x += bow * lerp(0.05, 0.26, planted);
    bones.spine.rotation.y += twist * 0.3;
    bones.spine.rotation.x += bow * 0.38;
    bones.spine.rotation.z -= tilt * 0.6;
    bones.chest.rotation.y += twist * lerp(0.58, 0.4, planted);
    bones.chest.rotation.x += bow * lerp(0.57, 0.36, planted);
    bones.chest.rotation.z -= tilt * 0.6;
    bones.head.rotation.y = lerp(bones.head.rotation.y, 0, act) - twist * 0.82;
    bones.head.rotation.x -= bow * 0.45;
    bones.head.rotation.z += tilt * 0.6;

    bones.hips.rotation.z -= over * 0.16;
    bones.spine.rotation.x += over * 0.24 + air * 0.05 + give * 0.12;
    bones.chest.rotation.x += over * 0.16 + give * 0.08;
    bones.head.rotation.x -= over * 0.25;
    bones.spine.rotation.x += push * 0.62;
    bones.chest.rotation.x += push * 0.42;
    bones.head.rotation.x -= push * 0.55;
    bones.spine.rotation.x += crouch * 0.44 + s.shiver * 0.1;
    bones.chest.rotation.x += crouch * 0.24 + s.shiver * 0.12 + s.frail * 0.12;
    bones.head.rotation.x -= crouch * 0.55 + s.shiver * 0.06 + s.frail * 0.02;
    // He drops onto the good leg and drags the other after it.
    const limp = s.frail * move * (1 - air);
    bones.hips.position.y -= limp * 0.05 * Math.max(0, sway);
    bones.hips.rotation.z += limp * (0.05 + 0.07 * sway);
    bones.spine.rotation.z -= limp * 0.09;
    // Shaking comes in fits.
    const fit = s.shiver * (0.55 + 0.45 * Math.sin(this.time * 1.9)), shake = Math.sin(this.time * 47) * fit;
    bones.chest.rotation.y += shake * 0.016;
    bones.head.rotation.y += Math.sin(this.time * 53 + 1) * fit * 0.02;
    bones.head.rotation.z += Math.sin(this.time * 41 + 2) * fit * 0.012;
    bones.spine.rotation.x += kneel * 0.3;
    bones.chest.rotation.x += kneel * 0.32;
    bones.head.rotation.x += kneel * 0.05;

    // Shouldering a gun turns him side-on, with his cheek down to the stock and his eyes still ahead.
    const reachBack = this.gear.reachBack, bladed = this.loadout.inHand ? GEAR[this.loadout.inHand].bladed : 0, tuck = Math.min(1, bladed / 0.72);
    bones.hips.rotation.y -= raise * bladed * 0.22 * (1 - move * 0.6);
    bones.spine.rotation.y -= raise * bladed * (0.3 + 0.13 * move);
    bones.chest.rotation.y -= raise * bladed * 0.48 + reachBack * 0.2;
    bones.spine.rotation.x += raise * 0.07 - kick * 0.05;
    bones.chest.rotation.x += raise * 0.05 + reachBack * 0.05 - kick * 0.09;
    bones.head.rotation.y += raise * (bladed - this.headTurn * 0.6) + reachBack * 0.12;
    bones.head.rotation.x += raise * 0.13 * tuck + kick * 0.05;
    bones.head.rotation.z += raise * 0.17 * tuck;

    if (flat > 0) this.lieDown(flat, s.armed ?? false, step, sway, breath);
    this.jolt.update(dt);
    this.jolt.body(bones);
    poseLeg(bones, 'L', feet[0]);
    poseLeg(bones, 'R', feet[1]);
    if (flat > 0) this.trailLegs(flat);
    this.poseArm('L', 1, -late, -later, breath, rest);
    // The axe weighs its arm down, so that side swings less.
    const laden = this.loadout.inHand === 'axe' ? 0.5 * this.loadout.drawn : 0;
    this.poseArm('R', -1, late * (1 - laden), later * (1 - laden), breath, rest);
    if (air > 0.01) {
      // One hand pushes off the obstacle; without one, both arms swing up for balance.
      const shove = this.vaulting ? smoothstep(0, 0.2, leap?.t ?? 1) * (1 - smoothstep(0.5, 0.85, leap?.t ?? 1)) : 0;
      this.reach('L', new Vector3(0.42, -0.02, 0.2), air * 0.75);
      this.reach('L', new Vector3(0.3, -0.44, 0.16), shove * (1 - this.torch));
      this.reach('R', new Vector3(-0.42, -0.06, 0.22), air * 0.6);
    }
    if (this.torch > 0.01) this.reach('L', new Vector3(0.4, -0.02 + bob * 0.012 * move, 0.36), this.torch);
    // The rope hand hangs behind the hip, taking the strain.
    const twoHands = this.loadout.inHand && GEAR[this.loadout.inHand].twoHanded ? this.loadout.drawn : 0;
    const towHand = this.tow * (1 - this.torch) * (1 - twoHands);
    if (towHand > 0.01) this.reach('L', new Vector3(0.31, -0.3 + bob * 0.01 * move, -0.17), towHand, new Vector3(0.9, 0.1, -0.5));
    // With nothing better to do, his hands hold his side or hug some warmth in.
    const free = (1 - this.torch) * (1 - this.tow) * (1 - twoHands) * (1 - load) * (1 - kneel) * (1 - push) * (1 - air) * (1 - act);
    if (s.shiver * free > 0.02) {
      const hug = s.shiver * (1 - move * 0.55) * free;
      this.reach('L', new Vector3(-0.1, -0.2 + shake * 0.006, 0.225), hug, new Vector3(0.8, -0.5, 0.4));
      this.reach('R', new Vector3(0.1, -0.25 - shake * 0.006, 0.2), hug * (1 - (this.loadout.inHand ? this.loadout.drawn : 0)), new Vector3(-0.8, -0.5, 0.4));
    }
    const hold = s.frail * free * (1 - s.shiver);
    if (hold > 0.02) this.reach('L', new Vector3(0.12, -0.36, 0.17), hold * 0.95, new Vector3(0.9, -0.35, -0.2));
    this.holdLoad();
    if (flat > 0) this.crawlArms(flat);
    this.chestTurn.copy(object.quaternion).multiply(bones.hips.quaternion).multiply(bones.spine.quaternion).multiply(bones.chest.quaternion).invert();
    this.gear.update({
      arms: this.arms, move, run, bob, time: this.time, dt, leftBusy: Math.max(this.torch, towHand),
      aim: this.aimAt.copy(s.aim).applyQuaternion(this.chestTurn), up: this.aimUp.set(0, 1, 0).applyQuaternion(this.chestTurn),
    }, this.rig.backpack.visible);
    this.swingGear(bob, step, speed, s.turnRate, dt);
  }

  /** Face down and propped on his elbows: hips on the snow, chest up, eyes ahead. */
  private lieDown(flat: number, armed: boolean, step: number, sway: number, breath: number): void {
    const { bones } = this.rig, { move } = this, to = (r: Euler, x: number, y: number, z: number) => r.set(lerp(r.x, x, flat), lerp(r.y, y, flat), lerp(r.z, z, flat));
    // Lower and flatter on the move, higher to see or shoot.
    const up = armed ? 1 : 1 - move * 0.55, spine = -0.12 - 0.16 * up, chest = -0.14 - 0.3 * up + breath * 0.012;
    // Going down, the knees fold first and the chest follows.
    bones.hips.position.set(lerp(bones.hips.position.x, sway * 0.025 * move, flat), lerp(bones.hips.position.y, 0.15, flat) - Math.sin(Math.PI * flat) * 0.1, lerp(bones.hips.position.z, -0.12, flat));
    to(bones.hips.rotation, 1.5, -step * 0.13 * move, sway * 0.07 * move);
    to(bones.spine.rotation, spine, -sway * 0.08 * move, step * 0.1 * move);
    to(bones.chest.rotation, chest, sway * 0.13 * move, -step * 0.12 * move);
    to(bones.head.rotation, clamp(-(1.5 + spine + chest) + 0.12 - this.headPitch * 0.8, -1.35, 0.2), this.headTurn * 0.55, -this.headTurn * 0.25);
  }

  private legTurn = new Quaternion();
  private legEuler = new Euler();
  /** Legs out behind, each knee drawn up to the side in turn to push. */
  private trailLegs(flat: number): void {
    const { bones } = this.rig;
    for (const [side, sign, offset] of [['L', 1, Math.PI], ['R', -1, 0]] as const) {
      const draw = (0.5 + 0.5 * Math.sin(this.phase * Math.PI * 2 + offset)) * this.move, set = (bone: 'thigh' | 'shin' | 'foot', x: number, y: number, z: number) =>
        bones[`${bone}${side}`].quaternion.slerp(this.legTurn.setFromEuler(this.legEuler.set(x, y, z, 'ZYX')), flat);
      set('thigh', 0.03, sign * (0.35 + 0.95 * draw), sign * (0.13 + 0.62 * draw));
      set('shin', 0.06 + 1.25 * draw, 0, 0);
      set('foot', 1.15 - 0.5 * draw, sign * 0.2, 0);
    }
  }

  private hand = new Vector3();
  /** Forearms on the ground, hauling one after the other. */
  private crawlArms(flat: number): void {
    const { bones, object } = this.rig;
    object.updateWorldMatrix(true, true);
    for (const [side, sign, offset] of [['L', 1, 0], ['R', -1, Math.PI]] as const) {
      const a = this.phase * Math.PI * 2 + offset, ahead = Math.cos(a), lift = Math.max(0, -Math.sin(a)) * this.move, lit = side === 'L' ? this.torch : 0;
      // A torch is held up and out of the snow.
      this.hand.set(sign * lerp(0.13, 0.2, this.move) + lit * 0.16, 0.055 + lift * 0.08 + lit * 0.3, 0.66 + ahead * 0.17 * this.move);
      this.reach(side, bones.chest.worldToLocal(object.localToWorld(this.hand)), flat, new Vector3(sign * 0.85, -0.45, 0.35));
    }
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
      const up = 1 - bones.hips.rotation.x / 1.6 * (bones.hips.rotation.x > 0.8 ? 1 : 0);
      bones[`skirt${side}`].rotation.set(leg.x * (leg.x < 0 ? 0.62 : 0.5) * up, 0, leg.z * 0.6);
    }
  }

  /** Both arms wrap whatever is being carried. */
  private holdLoad(): void {
    const { bones } = this.rig;
    if (this.kneel > 0.01) {
      // Hands busy near the ground, one after the other.
      const work = (offset: number) => Math.sin(this.time * 7 + offset);
      this.reach('L', new Vector3(0.09 + work(0) * 0.03, -0.3 + work(1.3) * 0.03, 0.4), this.kneel * (1 - this.torch));
      this.reach('R', new Vector3(-0.09 + work(2.2) * 0.03, -0.3 + work(3.6) * 0.03, 0.4), this.kneel);
    }
    if (this.push > 0.01) {
      // Hand over hand as the log turns beneath them.
      const turn = this.phase * Math.PI * 4;
      const hand = (offset: number) => bones.chest.worldToLocal(this.rig.object.localToWorld(new Vector3(offset ? -0.11 : 0.11, 0.39 + 0.03 * Math.cos(turn + offset), 0.58 + 0.06 * Math.sin(turn + offset))));
      this.rig.object.updateMatrixWorld();
      this.reach('L', hand(0), this.push * (1 - this.torch));
      this.reach('R', hand(Math.PI), this.push);
    }
    if (this.load < 0.01) return;
    this.reach('L', LOAD_HAND.L, this.load);
    this.reach('R', LOAD_HAND.R, this.load);
    this.rig.load?.position.copy(LOAD_AT).setX(-0.18 * this.rig.load.scale.x);
  }

  /** Two-bone arm IK towards a point in the chest's space, mixed over the current pose. */
  private reach(side: 'L' | 'R', target: Vector3, amount: number, elbow: number | Vector3 = 0): void {
    const { bones } = this.rig;
    const arm = bones[`arm${side}`], fore = bones[`fore${side}`];
    const to = target.clone().sub(arm.position);
    const dist = clamp(to.length(), 0.12, UPPER + FORE_TO_PALM - 0.004);
    to.normalize();
    // Elbows hang down and out, or flare up behind, unless told where to point.
    const flare = typeof elbow === 'number' ? elbow : 0;
    const pole = typeof elbow !== 'number' ? elbow.clone() : new Vector3(side === 'L' ? 0.7 : -0.7, lerp(-1, 0.25, flare), lerp(-0.25, -0.8, flare));
    pole.addScaledVector(to, -pole.dot(to)).normalize();
    const bend = Math.acos(clamp((UPPER * UPPER + dist * dist - FORE_TO_PALM * FORE_TO_PALM) / (2 * UPPER * dist), -1, 1));
    const upper = to.clone().multiplyScalar(Math.cos(bend)).addScaledVector(pole, Math.sin(bend));
    const lower = to.multiplyScalar(dist).addScaledVector(upper, -UPPER).normalize();
    const upperTurn = new Quaternion().setFromUnitVectors(REST[side], upper);
    const lowerTurn = upperTurn.clone().invert().multiply(new Quaternion().setFromUnitVectors(REST[side], lower));
    arm.quaternion.slerp(upperTurn, amount);
    fore.quaternion.slerp(lowerTurn, amount);
  }

  /** `swing` moves the upper arm; `trail` is the same motion later, so the forearm and hand drag behind. */
  private poseArm(side: 'L' | 'R', sign: number, swing: number, trail: number, breath: number, rest: number): void {
    const { bones } = this.rig;
    const { move, run } = this;
    const reach = lerp(0.4, 0.8, run) * move;
    const drift = Math.sin(this.time * 0.9 + sign) * 0.025 * (1 - move);
    const down = ARM_REST - run * 0.1 + breath * 0.014 - Math.max(0, swing) * 0.07 * move + rest * sign * 0.02;
    // Arms reach further forward than back.
    const arc = swing > 0 ? swing * 1.1 : swing * 0.8;
    bones[`arm${side}`].rotation.set(-arc * reach + run * 0.18 * move + drift, 0, -sign * down, 'XYZ');
    const bend = lerp(0.3, lerp(0.42, 1.45, run), move) + trail * lerp(0.2, 0.32, run) * move - drift;
    // The elbow hinges across the body, expressed in the rest pose's angled frame.
    this.axis.copy(X).applyAxisAngle(FORWARD, sign * down);
    bones[`fore${side}`].quaternion.setFromAxisAngle(this.axis, -bend);
    bones[`hand${side}`].quaternion.setFromAxisAngle(this.axis, -0.12 - trail * 0.22 * move);
  }
}
