import { Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { Carrier } from '../gear/Carrier';
import { Loadout } from '../gear/Loadout';
import { createGuns } from '../gear/firearms';
import { GEAR } from '../gear/gear';
import type { Arms } from '../gear/types';
import { AxeSwing } from './AxeSwing';
import { CRAWL_CYCLE, Prone, type ProneState } from './Prone';
import { Flinch } from '../people/Flinch';
import { Jolt } from '../people/Jolt';
import { poseReach, REST } from '../people/arms';
import { poseLeg } from '../people/legs';
import { LEG, type Rig } from '../people/skeleton';
import type { Rests } from './mount';
import type { Throw } from '../combat/Throw';
import type { VaultStyle } from './vault';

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
  /** How far through a throw with the left hand, 0 to 1. */
  toss?: number | null;
  /** Sitting on a snowmobile: where it is, how far he leans with it, how far through a pull at the cord, and how far round a raised gun points. */
  ride?: { position: Vector3; turn: Quaternion; rests: Rests; upright?: boolean; lean: number; pull: number; off: number } | null;
  /** Sitting on the ground with the knees drawn up, 0 to 1. */
  huddle?: number;
  /** Throwing himself aside: how far through, whether it is a roll, and which way from where he faces. */
  dodge?: { t: number; roll: boolean; off: number } | null;
  /** One of the dead he is throwing down or kicking off, and where the one that has hold of him stands. */
  judo?: Throw | null; held?: Vector3 | null;
  /** In the air: progress from 0 to 1, height right now, and if it is over something, how: weight on the hands, and where they go. */
  leap: { t: number; lift: number; vault: { style: VaultStyle; grip: number; hold: Vector3 } | null; /** Falling free: how high his feet are in the world, and how much he throws his arms about. */ y?: number; falling?: number } | null;
  /** How far his knees have given after a landing, 0 to 1. */
  sunk?: number;
  /** Pitched off his balance: how far through it, 0 to 1, which way from where he faces, and metres a second. */
  lurch?: { t: number; off: number; pace: number } | null;
  heightAt(x: number, z: number): number;
}

export type FootstepListener = (x: number, z: number, heading: number, side: number, strength: number) => void;

const ARM_REST = 0.6; // brings the 45-degree rest pose down beside the body
const X = new Vector3(1, 0, 0), FORWARD = new Vector3(0, 0, 1);
/** Arm lengths and rest directions, matching the joints in survivor.ts. */
const PALM = { L: new Vector3(0.045, -0.045, 0.012), R: new Vector3(-0.045, -0.045, 0.012) };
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

const STILL_HAND = new Quaternion();

/**
 * Procedural walk, run and idle. The stride is driven by distance covered, and each
 * foot is placed on the real ground with leg IK, so feet neither skate nor float.
 */
export class Animator {
  onFootstep: FootstepListener = () => {};
  /** Each pull forward along the ground. */
  onCrawl: (x: number, z: number, heading: number, side: number) => void = () => {};
  private pull = 0;
  private lying: Prone;
  /** How flat he is now. */
  private flat = 0;
  readonly swing = new AxeSwing();
  readonly guns = createGuns();
  readonly loadout = new Loadout();
  readonly gear: Carrier;
  /** Thrown about by blows. */
  readonly jolt = new Jolt();
  readonly flinch = new Flinch();
  private tow = 0;
  private aimAt = new Vector3();
  private eyeAt = new Vector3();
  private placeAt = new Vector3();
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
  private seated = 0;
  private vaulting = false;
  /** Legs swung past to one side, both hands down, and weight on the hands: each eased, so nothing snaps. */
  private swept = 0;
  private wrestle = 0;
  private readonly foeAt = new Vector3();
  private squat = 0;
  private hung = 0;
  private readonly hold = new Vector3();
  /** Knees giving on the way down from a leap. */
  private absorb = new Spring(150, 14);
  /** How far each foot has stepped into a braced stance. */
  private stance = [0, 0];
  private braced = 0;
  private lastSpeed = 0;
  private planted = [true, true];
  private scarfPitch = new Spring(70, 7);
  private scarfRoll = new Spring(60, 6);
  /** Direction of travel relative to the body: `side` is left, `ahead` is forward. */
  private side = 0;
  private ahead = 1;
  private pivot = 0;
  private headTurn = 0;
  private headPitch = 0;
  rootY: number | null = null;
  private over = new Quaternion();
  private pivot3 = new Vector3();
  private axis = new Vector3();

  constructor(private rig: Rig) { this.lying = new Prone(rig); this.gear = new Carrier(rig.bones, this.swing, this.guns, this.loadout); }

  /** What holds may do with the arms. */
  private arms: Arms = {
    reach: (side, target, amount, elbow = 0) => this.reach(side, target, amount, elbow),
    palm: (side) => {
      const { bones } = this.rig, fore = bones[`fore${side}`], arm = bones[`arm${side}`];
      return PALM[side].clone().applyQuaternion(bones[`hand${side}`].quaternion).add(bones[`hand${side}`].position).applyQuaternion(fore.quaternion).add(fore.position).applyQuaternion(arm.quaternion).add(arm.position);
    },
    forearm: () => REST.R.clone().applyQuaternion(this.rig.bones.foreR.quaternion).applyQuaternion(this.rig.bones.armR.quaternion),
    wrist: () => this.rig.bones.armR.quaternion.clone().multiply(this.rig.bones.foreR.quaternion).multiply(this.rig.bones.handR.quaternion),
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
    const vault = leap?.vault ?? null;
    // The landing leg reaches for the ground well before he gets there.
    const climbing = vault?.style === 'across';
    this.air = damp(this.air, leap && !climbing ? smoothstep(0, 0.2, leap.t) * (1 - smoothstep(vault ? 0.58 : 0.6, 0.97, leap.t)) : 0, leap ? 26 : 18, dt);
    if (leap) this.vaulting = vault !== null;
    this.hung = damp(this.hung, vault?.grip ?? 0, 22, dt);
    this.swept = damp(this.swept, vault?.style === 'hand' ? vault.grip : 0, 15, dt);
    this.squat = damp(this.squat, vault?.style === 'both' ? vault.grip : 0, 15, dt);
    if (vault) this.hold.copy(vault.hold);
    const { swept, squat, hung } = this;
    const { air } = this, over = this.vaulting ? air : 0;
    // Sink before take-off is skipped so it answers at once; the landing takes the weight instead.
    const give = this.absorb.step(Math.max(leap && leap.t > 0.86 ? (climbing ? 0.5 : 1) : 0, (s.sunk ?? 0) * 3.4), dt);
    const leanNow = this.leanSpring.step(lean * (ahead > 0 ? ahead : ahead * 0.45) - this.load * 0.09 + this.tow * this.move * 0.2, dt);
    const bank = this.bankSpring.step(clamp(s.turnRate * 0.04 * this.move, -0.2, 0.2) + aside * this.move * (0.05 + this.run * 0.09), dt);
    this.pivot = damp(this.pivot, clamp(Math.abs(s.turnRate) * 0.4) * (1 - this.move), 12, dt);

    // Steps shorten going backwards, and more so sideways, where the feet would cross.
    const stride = lerp(0.6, ahead > 0 ? 1 : 0.7, Math.abs(ahead));
    const flat = (this.flat = smoothstep(0, 1, s.prone ?? 0));
    const cycle = flat > 0.5 ? CRAWL_CYCLE : lerp(lerp(0.9, 1.45, clamp(speed / 1.9)), 2.75, this.run) * stride * (1 - load * 0.22); // metres per two steps
    const duty = lerp(0.62, 0.4, this.run); // share of the cycle each foot is down
    // Crawling backwards runs it all the other way, and swinging round on his belly takes a few pulls too.
    this.phase = flat > 0.5 ? (this.phase + 1 + ((ahead < -0.3 ? -speed : speed) * dt) / cycle) % 1 : (this.phase + (speed * dt) / cycle + Math.abs(s.turnRate) * this.pivot * 0.3 * dt) % 1;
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

    const ground = vault ? s.position.y : s.heightAt(s.position.x, s.position.z);
    this.rootY = this.rootY === null || Math.abs(this.rootY - ground) > 2 ? ground : damp(this.rootY, ground, 16, dt);
    if (leap?.y !== undefined) this.rootY = leap.y;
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

    const { ride = null } = s;
    this.seated = ride ? damp(this.seated, 1, 9, dt) : damp(this.seated, 0, 14, dt);
    if (ride) { object.position.copy(ride.position); object.quaternion.copy(ride.turn); this.rootY = ride.position.y; }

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
      const floor = leap?.y !== undefined ? Math.max(-0.3, s.heightAt(wx, wz) - this.rootY!) : s.heightAt(wx, wz) - this.rootY!;
      const slope = s.heightAt(wx + sin * 0.12, wz + cos * 0.12) - s.heightAt(wx - sin * 0.12, wz - cos * 0.12);

      if (down && !this.planted[i] && (!leap || climbing) && flat < 0.3 && Math.max(this.move, this.pivot) > 0.3) this.onFootstep(wx, wz, s.heading + hipTurn, side, 0.6 + this.run * 0.4);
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
    bones.hips.position.set((sway * (lerp(0.03, 0.014, run) + load * 0.022) * move) + rest * 0.042, hipY, pose.shift * act * Math.max(planted, this.swing.light ? 1 : 0) + this.load * 0.02);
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
    bones.hips.rotation.y += hipTwist * lerp(this.swing.light ? 0.26 : 0.12, 0.38, planted);
    bones.hips.rotation.x += bow * lerp(this.swing.light ? 0.18 : 0.05, 0.26, planted);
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
    // One-handed, with a light in the other, he stands squarer to it.
    const turned = bladed * (1 - 0.5 * this.torch);
    bones.hips.rotation.y -= raise * turned * 0.22 * (1 - move * 0.6);
    bones.spine.rotation.y -= raise * turned * (0.3 + 0.13 * move);
    bones.chest.rotation.y -= raise * turned * 0.48 + reachBack * 0.2;
    bones.spine.rotation.x += raise * 0.07 - kick * 0.05;
    bones.chest.rotation.x += raise * 0.05 + reachBack * 0.05 - kick * 0.09;
    bones.head.rotation.y += raise * (turned - this.headTurn * 0.6) + reachBack * 0.12;
    bones.head.rotation.x += raise * 0.13 * tuck + kick * 0.05;
    bones.head.rotation.z += raise * 0.17 * tuck;

    // Loading turns him to bring the gun out from behind his own back, with his head bent to it. Every knock goes through him.
    const loads = this.gear.loading * (1 - flat), jolt = this.gear.jolt * (1 - flat);
    if (loads > 0.01) {
      const { turns, looks, bends } = CONFIG.loading;
      bones.spine.rotation.y -= loads * turns * 0.4;
      bones.chest.rotation.y -= loads * turns * 0.6;
      bones.chest.rotation.z += loads * 0.05;
      bones.spine.rotation.x += loads * 0.05 + jolt * 0.03;
      bones.chest.rotation.x += jolt * 0.06;
      bones.head.rotation.y += loads * (turns * 0.45);
      bones.head.rotation.x += loads * looks - jolt * 0.05;
      bones.hips.position.y -= loads * bends + jolt * 0.012;
    }

    // Winding up opens the left shoulder; the throw brings it through.
    const toss = s.toss ?? null, throwing = toss === null ? 0 : smoothstep(0, 0.16, toss) * (1 - smoothstep(0.72, 1, toss)), came = toss === null ? 0 : smoothstep(0.28, 0.52, toss);
    bones.spine.rotation.y += throwing * lerp(0.22, -0.2, came);
    bones.chest.rotation.y += throwing * lerp(0.34, -0.3, came);
    bones.chest.rotation.x += throwing * lerp(-0.1, 0.16, came);
    bones.head.rotation.y -= throwing * lerp(0.5, -0.45, came);

    // Seated he bends to the bars, leans into the turns, and hauls right back on the cord.
    const haul = ride ? Math.sin(Math.PI * clamp((ride.pull - 0.25) / 0.75)) : 0;
    if (ride) {
      const sat = this.seated, { seat } = ride.rests, bent = ride.upright ? 0 : 1, round = clamp(ride.off, -1.9, 1.9) * raise;
      bones.hips.position.lerp(this.axis.set(ride.lean * 0.1, seat.y + 0.1 + haul * 0.13, seat.z - 0.04 - haul * 0.05), sat);
      bones.hips.rotation.set(0.1 * sat, 0, -ride.lean * 0.22);
      bones.spine.rotation.x += 0.2 * bent - (1 - bent) * 0.12 + haul * 0.25;
      bones.spine.rotation.z -= ride.lean * 0.2;
      bones.spine.rotation.y += round * 0.42 - haul * 0.3;
      bones.chest.rotation.x += 0.14 * bent;
      bones.chest.rotation.y += round * 0.5 - haul * 0.4;
      bones.head.rotation.x -= 0.32 * bent - 0.06 * (1 - bent) + haul * 0.2;
      bones.head.rotation.y += haul * 0.5 - round * 0.5;
      for (const [i, side] of (['L', 'R'] as const).entries()) { const b = ride.rests.board[side], f = feet[i]; f.x = lerp(f.x, b.x, sat); f.y = lerp(f.y, b.y + LEG.ankle, sat); f.z = lerp(f.z, b.z, sat); f.pitch = lerp(f.pitch, 0.05, sat); }
    }

    const dodge = s.dodge ?? null, ball = dodge?.roll ? smoothstep(0.08, 0.32, dodge.t) * (1 - smoothstep(0.7, 0.95, dodge.t)) : 0;
    const dip = dodge ? Math.sin(Math.PI * clamp(dodge.t)) ** 0.7 * (dodge.roll ? 1 - ball : 1) : 0;
    if (dip > 0.01) {
      // Down over the legs, the head kept up and the shoulders thrown the way he goes.
      const fore = Math.cos(dodge!.off), side = Math.sin(dodge!.off);
      bones.hips.position.y -= dip * 0.27;
      bones.hips.position.x += dip * side * 0.1; bones.hips.position.z += dip * fore * 0.1;
      bones.hips.rotation.x += dip * 0.12; bones.hips.rotation.z -= dip * side * 0.3;
      bones.spine.rotation.x += dip * (0.4 + fore * 0.12); bones.spine.rotation.z -= dip * side * 0.2;
      bones.chest.rotation.x += dip * 0.2;
      bones.head.rotation.x -= dip * 0.45; bones.head.rotation.z += dip * side * 0.3;
    }
    // Held, he leans back out of reach of its teeth, straining first one way and then the other.
    this.wrestle = damp(this.wrestle, s.held ? 1 - raise * 0.8 : 0, s.held ? 16 : 9, dt);
    if (s.held) this.foeAt.copy(s.held);
    const { wrestle } = this, strain = wrestle * Math.sin(this.time * 9.3), judo = s.judo ?? null;
    if (wrestle > 0.01) {
      bones.hips.position.y -= wrestle * 0.1; bones.hips.position.z -= wrestle * 0.06;
      bones.hips.rotation.y += strain * 0.12;
      bones.spine.rotation.x += wrestle * (0.1 + 0.05 * Math.sin(this.time * 6.1)); bones.spine.rotation.z += strain * 0.09;
      bones.chest.rotation.x -= wrestle * 0.16; bones.chest.rotation.y += strain * 0.16;
      bones.head.rotation.x -= wrestle * 0.28; bones.head.rotation.y += wrestle * 0.35;
      feet[0].z += wrestle * 0.17; feet[1].z -= wrestle * 0.25; feet[1].pitch += wrestle * 0.35;
      for (const [i, f] of feet.entries()) f.x += wrestle * (i ? -0.06 : 0.06);
    }
    // In under it with the knees bent, hips first, then up and round: each part of him follows the one below it a moment later, and he runs on past the end.
    const thrown = judo && !judo.kick ? smoothstep(0, 0.12, judo.t) * (1 - smoothstep(0.62, 1, judo.t)) : 0;
    const kicks = judo?.kick ? smoothstep(0, 0.3, judo.t) * (1 - smoothstep(0.45, 1, judo.t)) : 0;
    if (thrown > 0.001) {
      const { t, side, behind } = judo!, lets = CONFIG.grapple.letsGo;
      const under = (late: number) => smoothstep(late, lets * 0.42 + late, t) * (1 - smoothstep(lets * 0.5 + late, lets * 0.95 + late, t)), round = (late: number) => smoothstep(lets * 0.4 + late, lets * 1.12 + late, t);
      const spent = smoothstep(lets, lets + 0.14, t) * (1 - smoothstep(lets + 0.14, lets + 0.42, t));
      const low = under(0), drive = smoothstep(lets * 0.35, lets * 0.7, t) * (1 - smoothstep(lets * 0.7, lets * 1.1, t));
      bones.hips.position.y -= thrown * (0.08 + 0.2 * low - 0.06 * drive + 0.13 * round(0.02) + 0.05 * spent); bones.hips.position.z -= thrown * (0.1 * round(0) - 0.06 * low); bones.hips.position.x += thrown * side * 0.09 * (low - round(0));
      bones.hips.rotation.x += thrown * (0.12 * low + 0.42 * round(0)); bones.hips.rotation.y += thrown * side * (-0.42 * low + 0.28 * round(0)); bones.hips.rotation.z -= thrown * side * 0.1 * drive;
      bones.spine.rotation.x += thrown * (0.1 * low + 0.46 * round(0.03) + 0.1 * spent); bones.spine.rotation.y += thrown * side * (-0.34 * under(0.03) + 0.34 * round(0.03)); bones.spine.rotation.z -= thrown * side * (0.24 * round(0.03) - 0.12 * under(0.03));
      bones.chest.rotation.x += thrown * (0.05 * low + 0.36 * round(0.06) + 0.12 * spent); bones.chest.rotation.y += thrown * side * (-0.36 * under(0.06) + 0.42 * round(0.06)); bones.chest.rotation.z -= thrown * side * 0.12 * round(0.06);
      // His eyes go where it is going to land, before the rest of him.
      bones.head.rotation.x += thrown * (0.12 * low - 0.3 * round(0.08)); bones.head.rotation.y += thrown * side * (0.3 * under(-0.02) - 0.12 * round(0.08));
      // One leg goes out for it to come over; the other steps round behind, then takes his weight.
      const out = side > 0 ? 0 : 1, step = Math.sin(Math.PI * clamp(t / (lets * 0.55))), after = Math.sin(Math.PI * clamp((t - lets * 0.55) / (lets * 0.7)));
      feet[out].x += thrown * side * (0.1 + 0.1 * low); feet[out].z += thrown * (behind ? 0.14 : 0.3) * smoothstep(0, lets * 0.5, t); feet[out].y += thrown * 0.09 * step; feet[out].pitch += thrown * 0.25 * step;
      feet[1 - out].x -= thrown * side * 0.1; feet[1 - out].z -= thrown * (0.24 - 0.14 * low); feet[1 - out].y += thrown * 0.1 * after; feet[1 - out].pitch += thrown * (0.35 * round(0) + 0.3 * after);
    }
    if (kicks > 0.01) {
      const f = feet[1];
      f.y = lerp(f.y, 0.34, kicks); f.z = lerp(f.z, 0.72, kicks); f.x *= 1 - kicks * 0.8; f.pitch = lerp(f.pitch, -0.7, kicks);
      bones.hips.position.y -= kicks * 0.05; bones.spine.rotation.x -= kicks * 0.2; bones.chest.rotation.x -= kicks * 0.08; bones.head.rotation.x += kicks * 0.35;
    }
    const lurch = s.lurch ?? null, pitched = lurch ? smoothstep(0.02, 0.2, lurch.t) * (1 - smoothstep(0.42, 0.78, lurch.t)) : 0;
    // Upright again a little too far, before he has it.
    const rocks = lurch ? smoothstep(0.55, 0.78, lurch.t) * (1 - smoothstep(0.8, 1, lurch.t)) : 0, flails = lurch ? smoothstep(0.03, 0.18, lurch.t) * (1 - smoothstep(0.7, 0.98, lurch.t)) : 0;
    if (lurch) {
      const fore = Math.cos(lurch.off), side = Math.sin(lurch.off), over_ = pitched - 0.3 * rocks, seconds = lurch.t * CONFIG.falls.lurchSeconds;
      bones.hips.position.y -= 0.12 * pitched + 0.03 * rocks; bones.hips.position.z += 0.1 * over_ * fore; bones.hips.position.x += 0.1 * over_ * side;
      bones.hips.rotation.x += 0.26 * over_ * fore; bones.hips.rotation.z -= 0.24 * over_ * side;
      bones.spine.rotation.x += 0.42 * over_ * fore; bones.spine.rotation.z -= 0.3 * over_ * side + 0.07 * flails * Math.sin(seconds * 13);
      bones.chest.rotation.x += 0.18 * over_ * fore; bones.chest.rotation.y += 0.2 * flails * Math.sin(seconds * 12);
      bones.head.rotation.x -= 0.5 * over_ * fore;
      // One foot is left behind for a moment, where it was caught; then short quick steps, each only just in time.
      const mine = smoothstep(0, 0.06, lurch.t) * (1 - smoothstep(0.72, 0.95, lurch.t)), caught = 1 - smoothstep(0.12, 0.24, lurch.t), beat = 0.42, half = lurch.pace * beat * 0.27;
      feet.forEach((f, i) => {
        const p = (seconds / beat + (i ? 0.62 : 0.12)) % 1, planted = p < 0.54, along = planted ? lerp(half, -half, p / 0.54) : lerp(-half, half, smoothstep(0, 1, (p - 0.54) / 0.46)), up = planted ? 0 : Math.sin(Math.PI * (p - 0.54) / 0.46);
        const z = lerp(along + 0.08 * pitched, i ? -0.5 : 0.24, caught);
        f.z = lerp(f.z, z * fore, mine); f.x = lerp(f.x, (i ? -0.13 : 0.13) + z * side, mine);
        f.y += mine * (lerp(up * 0.1, i ? 0.05 : 0, caught) - Math.max(0, f.y - LEG.ankle) * 0.7); f.pitch = lerp(f.pitch, lerp(planted ? 0.35 * p : 0.4, i ? 0.8 : 0, caught), mine);
      });
    }
    const curled = Math.max(s.huddle ?? 0, ball);
    if (curled > 0.01) {
      bones.hips.position.lerp(this.axis.set(0, 0.17, -0.1), curled);
      bones.hips.rotation.x = lerp(bones.hips.rotation.x, -0.12, curled);
      bones.spine.rotation.x += 0.42 * curled;
      bones.chest.rotation.x += 0.34 * curled;
      bones.head.rotation.x += 0.12 * curled;
      for (const [i, f] of feet.entries()) { f.x = lerp(f.x, i ? -0.1 : 0.1, curled); f.y = lerp(f.y, LEG.ankle, curled); f.z = lerp(f.z, 0.36, curled); f.pitch = lerp(f.pitch, 0, curled); }
    }

    const lying: ProneState | null = flat > 0 ? { flat, speed, phase: this.phase, breath, look: s.look?.turn ?? 0, pitch: s.look?.pitch ?? 0, armed: s.armed ?? false, bladed: tuck, torch: this.torch, heightAt: s.heightAt } : null;
    if (lying) this.lying.body(lying, dt);
    const borne = Math.max(swept, squat);
    if (borne > 0.01) {
      // Hips just over it and his weight on his hands: legs swung by on the right, or drawn up between his arms.
      const above = clamp(this.hold.y - object.position.y, 0.2, 0.75);
      feet.forEach((f, i) => {
        f.x = lerp(lerp(f.x, i ? -0.44 : -0.3, swept), i ? -0.1 : 0.1, squat);
        f.y = Math.max(f.y * (1 - borne), lerp(f.y, above + (squat > swept ? 0.13 : i ? 0.12 : 0.2), borne));
        f.z = lerp(lerp(f.z, i ? 0.04 : 0.32, swept), i ? 0.02 : 0.12, squat);
        f.pitch = lerp(f.pitch, i ? 0.5 : 0.1, borne);
      });
      bones.hips.position.y += 0.06 * swept + 0.05 * squat; bones.hips.position.x -= 0.1 * swept; bones.hips.position.z -= 0.1 * squat;
      bones.hips.rotation.z -= 0.3 * swept; bones.hips.rotation.x += 0.3 * squat; bones.hips.rotation.y -= 0.22 * swept;
      bones.spine.rotation.z -= 0.22 * swept; bones.spine.rotation.x += 0.2 * swept + 0.45 * squat;
      bones.chest.rotation.x += 0.12 * swept + 0.25 * squat; bones.chest.rotation.y += 0.2 * swept;
      bones.head.rotation.z += 0.42 * swept; bones.head.rotation.x -= 0.22 * swept + 0.75 * squat;
    }
    this.jolt.update(dt);
    this.jolt.body(bones);
    this.flinch.update(dt);
    this.flinch.body(bones);
    poseLeg(bones, 'L', feet[0]);
    poseLeg(bones, 'R', feet[1]);
    if (lying) this.lying.legs(lying);
    this.poseArm('L', 1, -late, -later, breath, rest);
    // The axe weighs its arm down, so that side swings less.
    const laden = this.loadout.inHand === 'axe' ? 0.5 * this.loadout.drawn : 0;
    this.poseArm('R', -1, late * (1 - laden), later * (1 - laden), breath, rest);
    if (air > 0.01) {
      // Both arms swing up for balance.
      // A long way down, his arms go round and round.
      const wild = leap?.falling ?? 0, a = this.time * 11;
      this.reach('L', new Vector3(0.42 + 0.06 * wild, -0.02 + (0.14 + 0.24 * Math.sin(a)) * wild, 0.2 + (0.26 * Math.cos(a) - 0.14) * wild), air * 0.75);
      this.reach('R', new Vector3(-0.42 - 0.06 * wild, -0.06 + (0.14 + 0.24 * Math.sin(a + 2.4)) * wild, 0.22 + (0.26 * Math.cos(a + 2.4) - 0.14) * wild), air * 0.6);
    }
    if (flails > 0.01) {
      // Hands out ahead for the ground, then wide to steady himself.
      const wide = smoothstep(0.3, 0.6, lurch!.t), a = lurch!.t * CONFIG.falls.lurchSeconds * 12;
      this.reach('L', new Vector3(lerp(0.26, 0.56, wide), lerp(-0.12, 0.02, wide) + 0.13 * Math.sin(a), lerp(0.42, 0.12, wide) + 0.1 * Math.cos(a)), flails * 0.85);
      this.reach('R', new Vector3(-lerp(0.24, 0.56, wide), lerp(-0.18, 0.0, wide) + 0.13 * Math.sin(a + 2.6), lerp(0.38, 0.1, wide) + 0.1 * Math.cos(a + 2.6)), flails * 0.85);
    }
    if (hung > 0.01) {
      // The palm stays where it was put while the rest of him goes by.
      object.updateWorldMatrix(true, true);
      const onto = (side: number) => bones.chest.worldToLocal(this.placeAt.set(this.hold.x + cos * 0.2 * side, this.hold.y + 0.02, this.hold.z - sin * 0.2 * side)).clone();
      this.reach('L', onto(1), hung * (1 - this.torch), new Vector3(0.9, -0.1, -0.5));
      if (squat > 0.01) this.reach('R', onto(-1), squat * (1 - (this.loadout.inHand ? this.loadout.drawn : 0) * 0.6), new Vector3(-0.9, -0.1, -0.5));
    }
    if (this.torch > 0.01) {
      // Taking aim turns his chest away, so the light is held out to the side to stay where it was and out of his eyes.
      const at = new Vector3(lerp(0.4, 0.5, raise), lerp(-0.02, 0.1, raise) + bob * 0.012 * move, lerp(0.36, 0.26, raise));
      this.reach('L', at.applyAxisAngle(new Vector3(0, 1, 0), raise * turned * 0.9), this.torch);
    }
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
    if (curled > 0.01) {
      // Arms round the shins, one hand over the other wrist.
      object.updateWorldMatrix(true, true);
      const wrap = (x: number, y: number) => bones.chest.worldToLocal(object.localToWorld(new Vector3(x, y, 0.33)));
      this.reach('L', wrap(-0.03, 0.3), curled, new Vector3(0.9, -0.3, 0.1));
      this.reach('R', wrap(0.03, 0.26), curled, new Vector3(-0.9, -0.3, 0.1));
    }
    if (ride) {
      object.updateWorldMatrix(true, true);
      const grip = (side: 'L' | 'R') => { const g = ride.rests.grip[side], t = ride.lean * 0.5, x = g.x * Math.cos(t), z = g.z - g.x * Math.sin(t); return bones.chest.worldToLocal(object.localToWorld(new Vector3(x, g.y, z))); };
      this.reach('L', grip('L'), this.seated, new Vector3(0.9, -0.5, -0.2));
      const free = (1 - (this.loadout.inHand ? this.loadout.drawn : 0) * Math.max(raise, 0)) * this.seated;
      if (ride.pull > 0 && ride.rests.cord) { const c = ride.rests.cord, k = haul; this.reach('R', bones.chest.worldToLocal(object.localToWorld(new Vector3(c.x - 0.1 - k * 0.12, c.y + k * 0.5, c.z - k * 0.75))), this.seated, new Vector3(-0.9, 0.2, -0.5)); }
      else if (free > 0.02) this.reach('R', grip('R'), free, new Vector3(-0.9, -0.5, -0.2));
    }
    if (lying) this.lying.arms(lying, (side, target, amount, elbow) => this.reach(side, target, amount, elbow));
    const armed = this.loadout.inHand ? this.loadout.drawn : 0, clings = judo && !judo.kick ? smoothstep(0, 0.1, judo.t) * (1 - smoothstep(CONFIG.grapple.letsGo + 0.02, CONFIG.grapple.letsGo + 0.34, judo.t)) : 0;
    if (Math.max(wrestle, clings) > 0.01) {
      // On its shoulders to hold it off, or in its clothes to bring it over. A hand with a weapon in it helps less.
      object.updateWorldMatrix(true, true);
      const much = Math.max(wrestle, clings), way = clings > 0 ? s.heading : Math.atan2(this.foeAt.x - s.position.x, this.foeAt.z - s.position.z), sx = Math.cos(way), sz = -Math.sin(way);
      const hold = (side: number) => clings > 0 ? this.placeAt.copy(judo!.grip).add(this.axis.set(sx * 0.14 * side, 0, sz * 0.14 * side)) : this.placeAt.set(this.foeAt.x + sx * 0.19 * side - Math.sin(way) * 0.12, this.foeAt.y + 1.33, this.foeAt.z + sz * 0.19 * side - Math.cos(way) * 0.12);
      this.reach('L', bones.chest.worldToLocal(hold(1)).clone(), much * (1 - this.torch * 0.7), new Vector3(0.9, -0.5, 0));
      this.reach('R', bones.chest.worldToLocal(hold(-1)).clone(), much * (1 - armed * 0.65), new Vector3(-0.9, -0.5, 0));
    }
    if (throwing > 0) {
      // Back beside his ear, up over the shoulder and out in front.
      const k = came, s_ = 1 - k, at = new Vector3(0.36, 0.36, -0.2).multiplyScalar(s_ * s_).addScaledVector(new Vector3(0.3, 0.78, 0.14), 2 * s_ * k).addScaledVector(new Vector3(0.12, 0.2, 0.52), k * k);
      this.reach('L', at, throwing, new Vector3(0.9, lerp(-0.1, -0.5, came), lerp(-0.2, 0.1, came)));
    }
    this.chestTurn.copy(object.quaternion).multiply(bones.hips.quaternion).multiply(bones.spine.quaternion).multiply(bones.chest.quaternion).invert();
    if (lying) object.updateWorldMatrix(true, true);
    const eye = this.eyeAt.set(0, 0.11, 0.09).applyQuaternion(bones.head.quaternion).add(bones.head.position);
    this.gear.update({
      arms: this.arms, move, run, bob, time: this.time, dt, leftBusy: Math.max(this.torch, towHand, throwing, wrestle, clings),
      aim: this.aimAt.copy(s.aim).applyQuaternion(this.chestTurn), up: this.aimUp.set(0, 1, 0).applyQuaternion(this.chestTurn),
      flat, tucked: ball, eye, above: (place) => { const p = bones.chest.localToWorld(this.placeAt.copy(place)); return p.y - s.heightAt(p.x, p.z); },
    });
    this.flinch.limbs(bones);
    if (dodge?.roll) this.goOver(dodge, ball);
    this.swingGear(bob, step, speed, s.turnRate, dt);
  }

  /** Head over heels about the middle of him, a little across one shoulder. */
  private goOver(d: { t: number; off: number }, ball: number): void {
    const { object } = this.rig, round = smoothstep(0.06, 0.88, d.t) * Math.PI * 2, high = lerp(0.62, 0.36, ball);
    this.axis.set(Math.cos(d.off), 0, -Math.sin(d.off)).addScaledVector(FORWARD, 0.22 * Math.sin(round / 2)).normalize();
    this.over.setFromAxisAngle(this.axis, round);
    this.pivot3.set(0, high, 0);
    const off = this.placeAt.copy(this.pivot3).applyQuaternion(this.over).multiplyScalar(-1).add(this.pivot3).applyQuaternion(object.quaternion);
    object.position.add(off);
    object.quaternion.multiply(this.over);
  }

  /** Scarf and coat tails react to the body rather than being posed. */
  private swingGear(bob: number, swing: number, speed: number, turnRate: number, dt: number): void {
    const { bones } = this.rig;
    const effort = this.move * (0.35 + this.run);
    const flutter = Math.sin(this.time * 7.3) * Math.sin(this.time * 4.1) * (0.05 + speed * 0.025);
    // Gravity keeps the scarf hanging as the chest leans; speed blows it back over the shoulder.
    const hang = lerp(-(bones.chest.rotation.x + bones.spine.rotation.x + bones.hips.rotation.x) * 0.8, -0.8 * Math.max(0, this.lying.faceDown), this.flat);
    const pitch = this.scarfPitch.step(hang + bob * 0.12 * effort + flutter, dt);
    const roll = this.scarfRoll.step(clamp(turnRate * 0.12, -0.5, 0.5) - swing * 0.12 * effort + 0.03 * speed, dt);
    bones.scarf.rotation.set(Math.min(0.12, pitch), 0, roll);
    bones.scarfEnd.rotation.set(Math.min(0.1, pitch * 0.6 + flutter), 0, roll * 0.8);
    for (const side of ['L', 'R'] as const) {
      const leg = bones[`thigh${side}`].rotation;
      bones[`skirt${side}`].rotation.set(leg.x * (leg.x < 0 ? 0.62 : 0.5) * (1 - this.flat), 0, leg.z * 0.6 * (1 - this.flat));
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
    // Elbows hang down and out, or flare up behind, unless told where to point.
    const flare = typeof elbow === 'number' ? elbow : 0;
    poseReach(this.rig.bones, side, target, amount, typeof elbow !== 'number' ? elbow : new Vector3(side === 'L' ? 0.7 : -0.7, lerp(-1, 0.25, flare), lerp(-0.25, -0.8, flare)));
    // A hand with something to hold does not swing at the wrist.
    this.rig.bones[`hand${side}`].quaternion.slerp(STILL_HAND, amount);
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
