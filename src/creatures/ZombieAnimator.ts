import { clamp, damp, lerp, smoothstep } from '../core/math';
import { Flinch } from '../people/Flinch';
import { Jolt } from '../people/Jolt';
import { poseLeg } from '../people/legs';
import type { Person } from '../people/person';
import { LEG } from '../people/skeleton';
import { poseCough, poseCoughArms } from './cough';
import { Crawl } from './crawl';
import { poseHaul, poseHaulArms, type Haul } from './haul';
import { pickStride, STRIDES, type Stride } from './strides';

export interface ZombieMotion {
  x: number; y: number; z: number; heading: number; speed: number; /** Being thrown by a blow, metres a second, ahead or back. */ stagger?: number;
  /** 0 to 1 each: reaching for someone, holding on to them, hammering on something, reeling from a blow. */
  reach: number; grab: number; beat: number; reel: number;
  /** How far through raking at him with one hand, 0 to 1, or 0 for not. */
  claw?: number;
  /** Frozen stiff: 1 stops it dead in whatever pose it was in. Shaking loose shows as it thaws. */
  stiff: number;
  /** Flat on the ground, face down (1) or on its back (-1), or up (0). */
  lying: number;
  /** Dragging itself along on its front, 0 or 1. */
  crawl: number;
  /** Seconds into a coughing fit, or null. */
  cough?: number | null;
  /** Dragging itself over a fence. */
  haul?: Haul | null;
  /** It is trying to get somewhere. */
  goes?: boolean;
  heightAt(x: number, z: number): number;
}

/** Something loose on the end of something else: it lags, overshoots and flops back. */
class Loose {
  value = 0;
  private speed = 0;
  constructor(private stiffness: number, private damping: number) {}
  step(target: number, dt: number): number {
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.speed += ((target - this.value) * this.stiffness - this.speed * this.damping) * h;
      this.value += this.speed * h;
    }
    return this.value;
  }
}

/** An uneven, dragging walk: one leg steps, the other is pulled after it, and nothing above the hips quite follows. */
export class ZombieAnimator {
  onStep: (x: number, z: number, heading: number, dragged: boolean) => void = () => {};
  private phase = Math.random();
  private time = Math.random() * 60;
  private move = 0; private reach = 0; private grab = 0; private beat = 0; private reel = 0;
  private lie = 0;
  /** Drawing an arm back, and bringing it across, and which arm this time. */
  private drawn = 0; private raked = 0; private rakes = 1;
  private crawl = 0;
  /** How it drags itself, with what limbs it has. `drags.pace` is how fast that carries it at this moment. */
  readonly drags = new Crawl();
  /** How it runs. */
  stride: Stride = pickStride();
  setStyle(n: number): void { this.stride = STRIDES[n]; }
  private pivot = 0;
  readonly jolt: Jolt;
  /** Which way it reels: 1 back on its heels, -1 pitched forward. */
  given = 1;
  private rootY: number | null = null;
  private wasDown = [true, true];
  /** What is wrong with this one. */
  private bad = Math.random() < 0.5 ? 1 : -1;
  private stoop = 0.14 + Math.random() * 0.26;
  private tilt = (Math.random() - 0.5) * 0.5;
  private twist = (Math.random() - 0.5) * 0.5;
  private hang = [Math.random(), Math.random()];
  private bow = 0.25 + Math.random() * 0.4;
  /** Hurrying, everything above the hips is thrown about: arms, elbows, and a head that is always late. */
  private haste = 0;
  private swing = [new Loose(70, 5), new Loose(58, 4.5)];
  private flop = [new Loose(120, 7), new Loose(100, 6)];
  private headNod = new Loose(110, 7);
  private headRoll = new Loose(85, 6);
  private bank = 0;
  private lastHeading: number | null = null;
  /** Seconds to its next stumble, and how far into one it is. */
  private untilTrip = 1 + Math.random() * 3;
  private trip = 1;
  /** It has just caught a foot. Whoever reads this clears it. */
  tripped = false;
  private cry = 9;
  /** How its jaw hangs, and it working at nothing. */
  private slack = 0.03 + Math.random() * 0.13;
  private jaw = new Loose(190, 11);

  /** Throw its head back and let go. */
  scream(): void { this.cry = 0; }

  constructor(private rig: Person, jolt = new Jolt(), readonly flinch = new Flinch()) { this.jolt = jolt; }

  /** How soon it is up off the ground: slowly when it has lain there for days, and not after a fall. */
  rises = 1.7;
  /** Start already down, or already up. */
  settle(lying: number): void { this.drags.reset(); this.lie = lying; this.rootY = null; }

  update(s: ZombieMotion, dt: number): void {
    const { bones, object } = this.rig, awake = dt * (1 - s.stiff);
    this.time += awake;
    // Knocked back, its feet have to catch up.
    const pace = s.speed + (s.stagger ?? 0);
    this.move = damp(this.move, smoothstep(0.03, 0.5, Math.abs(pace)), Math.abs(s.stagger ?? 0) > 0.3 ? 25 : 8, awake);
    this.reach = damp(this.reach, s.reach, 4, awake);
    this.grab = damp(this.grab, s.grab, 9, awake);
    this.beat = damp(this.beat, s.beat, 6, awake);
    this.reel = damp(this.reel, s.reel, s.reel > this.reel ? 22 : 5, dt);
    this.lie = damp(this.lie, s.lying, s.lying === 0 ? this.rises : 5.5, dt);
    this.crawl = damp(this.crawl, s.crawl, 4, dt);
    this.jolt.update(dt);
    this.flinch.update(dt);
    const claw = s.claw ?? 0;
    if (claw > 0 && this.drawn < 0.02 && claw < 0.1) this.rakes = this.rig.lost.has('foreL') ? -1 : this.rig.lost.has('foreR') ? 1 : -this.rakes;
    this.drawn = claw > 0 ? smoothstep(0, 0.32, claw) * (1 - smoothstep(0.74, 1, claw)) : damp(this.drawn, 0, 10, dt);
    this.raked = claw > 0 ? smoothstep(0.34, 0.6, claw) : damp(this.raked, 0, 10, dt);
    const { move, reach, grab, beat, reel, bad, crawl } = this, down = Math.abs(this.lie), run = smoothstep(2, 3.4, s.speed);
    const ground = s.heightAt(s.x, s.z);
    this.rootY = this.rootY === null || Math.abs(this.rootY - ground) > 1.5 ? ground : damp(this.rootY, ground, 14, dt);
    // Shivering loose from the ice.
    const shake = s.stiff > 0.02 && s.stiff < 0.98 ? Math.sin(this.time * 90 + s.x) * 0.02 : 0;
    // Lying follows the slope of the ground from feet to head.
    const fx = s.x - Math.sin(s.heading) * this.lie * 0.85, fz = s.z - Math.cos(s.heading) * this.lie * 0.85, foot = down > 0.02 ? s.heightAt(fx, fz) : this.rootY;
    const slope = down > 0.02 ? Math.atan((s.heightAt(s.x + Math.sin(s.heading) * this.lie * 0.85, s.z + Math.cos(s.heading) * this.lie * 0.85) - foot) / 1.7) : 0;
    // Tipped over about the feet, then settled flat on the snow.
    object.position.set(fx, lerp(this.rootY, foot, down) + down * 0.13, fz);
    object.rotation.set(this.lie * (Math.PI / 2 - slope), s.heading, 0, 'YXZ');

    const haste = (this.haste = damp(this.haste, smoothstep(0.8, 1.7, s.speed) * (1 - s.crawl), 5, awake)) * (1 - down);
    // Leans into its turns, a little too far.
    const turned = this.lastHeading === null ? 0 : Math.atan2(Math.sin(s.heading - this.lastHeading), Math.cos(s.heading - this.lastHeading));
    this.lastHeading = s.heading;
    this.bank = damp(this.bank, clamp(turned / Math.max(dt, 1e-3) * 0.13, -0.32, 0.32) * haste, 6, dt);
    if (haste > 0.6 && (this.untilTrip -= awake) <= 0) { this.trip = 0; this.tripped = true; this.untilTrip = 1.6 + Math.random() * 3.4; }
    this.trip = Math.min(1, this.trip + awake / 0.55);
    const trip = Math.sin(Math.PI * this.trip ** 0.7) * haste;
    this.cry += dt;
    const cry = smoothstep(0, 0.16, this.cry) * (1 - smoothstep(0.95, 1.6, this.cry));

    // Turning where it stands, it shuffles its feet round under it.
    this.pivot = damp(this.pivot, clamp(Math.abs(turned) / Math.max(dt, 1e-3) * 0.7 - 0.15) * (1 - this.move) * (1 - down) * (1 - s.stiff), 9, dt);
    const st = this.stride, much = haste * (1 - reel), cycle = lerp(lerp(0.72, 1.3, haste), 2.15, run) * lerp(1, st.stride, haste), before = this.phase;
    this.phase = (((before + (pace * dt) / cycle + this.pivot * 1.1 * dt) % 1) + 1) % 1;
    const turn = this.phase * Math.PI * 2, sway = Math.sin(turn), up = 1 - down;
    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    const feet = [0, 1].map((i) => {
      const side = i === 0 ? 1 : -1, dragged = side === bad && haste < 0.5, stiff = side === bad ? st.stiff * haste : 0, duty = lerp(lerp(dragged ? 0.45 : 0.62, side === bad ? 0.48 : 0.56, haste), 0.4, run);
      const p = (this.phase + i * 0.5) % 1, planted = p < duty, t = planted ? p / duty : (p - duty) / (1 - duty), far = cycle * duty * 0.5;
      const along = (planted ? lerp(far, -far, t) : lerp(-far, far, smoothstep(0, 1, t))) * move * (dragged ? 0.8 : 1) - (dragged ? 0.1 : 0);
      const lift = planted ? 0 : Math.sin(Math.PI * t) * (dragged ? 0.02 : lerp(lerp(0.09, 0.15, haste), 0.32, run) * lerp(1, st.lift * (1 - 0.72 * stiff), haste)) * Math.max(move, this.pivot * 0.6);
      const x = side * (LEG.hipWidth + 0.035 + (planted ? 0 : Math.sin(Math.PI * t) * 0.13 * stiff)) + 0.02 * this.twist, z = along + (1 - move) * side * 0.06;
      const wx = s.x + x * cos + z * sin, wz = s.z - x * sin + z * cos, floor = (s.heightAt(wx, wz) - this.rootY!) * up;
      if (planted && !this.wasDown[i] && move > 0.4 && down < 0.2) this.onStep(wx, wz, s.heading, dragged);
      this.wasDown[i] = planted;
      return { x, z: z * (1 - down * 0.6), y: floor + lift + LEG.ankle - 0.02, pitch: planted ? smoothstep(0.65, 1, t) * lerp(0.4, 0.75, haste) * move : dragged ? 0.75 * move : lerp(0.25, 0.9 * (1 - t), haste) * move * (1 - 0.8 * stiff) };
    });
    const crawler = { x: s.x, z: s.z, heading: s.heading, goes: s.goes ?? s.speed > 0.05, heightAt: s.heightAt }, { lost } = this.rig;
    const lowest = Math.min(feet[0].y, feet[1].y) - LEG.ankle, slow = Math.sin(this.time * 0.9), breath = Math.sin(this.time * 1.4 + this.twist * 9);
    const lurch = Math.sin(turn + (bad > 0 ? 0 : Math.PI)) * move;
    // Up off each foot and down hard on to the next.
    const bounce = Math.cos(turn * 2 - 0.5), stride = Math.sin(turn);
    bones.hips.position.set(sway * 0.035 * move + slow * 0.015 * (1 - move) + shake, 0.885 + clamp(lowest, -0.3, 0) - Math.max(0, lurch) * 0.05 - grab * 0.03 - reel * 0.08 + down * 0.03 - haste * 0.055 + bounce * haste * lerp(0.022, 0.045, run) * st.bounce - trip * 0.11 - Math.max(0, lurch) * 0.055 * st.stiff * haste, -0.02 * lurch);
    bones.hips.rotation.set(0.05 + haste * 0.08 + run * 0.1 + trip * 0.12 + st.lean * much, this.twist * 0.4 + sway * (0.12 * move + 0.16 * haste), 0.09 * lurch + this.tilt * 0.2 - this.bank * 0.5 + stride * haste * 0.05 + (lurch * st.stiff - stride * (1 - st.stiff)) * st.roll * haste, 'YXZ');
    const stoop = this.stoop * (1 - reach * 0.45) * up;
    bones.spine.rotation.set(stoop * (1 - haste * 0.35) + st.stoop * much + 0.1 * move + haste * 0.12 + run * 0.12 + bounce * haste * 0.06 + trip * 0.35 + grab * 0.12 - reel * this.given * 0.13 - cry * 0.2, -this.twist * 0.3 + sway * (0.1 * move - 0.24 * haste * st.twist), this.tilt * 0.5 - 0.1 * lurch - this.bank * 0.5 - stride * haste * 0.12);
    bones.chest.rotation.set(stoop * 0.8 * (1 - haste * 0.35) + st.stoop * 0.6 * much + breath * 0.02 + grab * 0.12 - reel * this.given * 0.1 + beat * 0.1 + trip * 0.2 - cry * 0.3, this.twist * 0.5 - sway * (0.16 * move + 0.26 * haste * st.twist) + reel * 0.4 * bad, this.tilt * 0.4 + shake - stride * haste * 0.1);
    if (this.drawn > 0.01) {
      // Shoulders wound back, then thrown round and forward after the hand.
      const { drawn, raked, rakes } = this;
      bones.spine.rotation.y += drawn * rakes * lerp(0.3, -0.35, raked); bones.chest.rotation.y += drawn * rakes * lerp(0.35, -0.45, raked);
      bones.spine.rotation.x += drawn * lerp(-0.12, 0.28, raked);
    }
    // The head hangs until there is something to look at, then lolls up at it.
    const bow = this.bow * (1 - Math.max(reach, grab) * 0.95);
    bones.head.rotation.set(bow - stoop * reach * 1.1 - reel * this.given * 0.2 + down * 0.3 - (grab > 0.3 ? 0.18 * Math.sin(this.time * 13) * grab : 0), -this.twist * 0.6 + slow * 0.12, this.tilt * 1.1 + lurch * 0.1 + shake * 2, 'YXZ');
    // Running, its eyes stay on you while the neck lets the head bounce and roll late.
    const nod = this.headNod.step(-bounce * haste * 0.2 + trip * 0.45, awake), roll = this.headRoll.step(stride * haste * 0.26 + this.bank, awake);
    // Hurrying, it looks where it is going, however bent the rest of it is.
    bones.head.rotation.x += nod - (bow * 0.55 + st.head) * haste * (1 - reach) - haste * (0.18 + run * 0.2) * (1 - reach * 0.4) - cry * 0.55;
    bones.head.rotation.z += roll + cry * 0.1 * Math.sin(this.time * 31);
    bones.head.rotation.y += sway * haste * 0.12 + cry * 0.12 * Math.sin(this.time * 24);
    // Wide open to scream, gaping as it comes for him, and snapping shut on whatever it has hold of. Otherwise it hangs, and is shaken by every step.
    const chew = Math.max(0, Math.sin(this.time * 2.7 + this.twist * 20)) * Math.max(0, Math.sin(this.time * 0.53 + this.tilt * 20)) * 0.12, snap = Math.max(0, Math.sin(this.time * 11)) * 0.42;
    bones.jaw.rotation.x = clamp(this.jaw.step(lerp(this.slack + chew + reach * 0.16 + haste * 0.08 + reel * 0.2 - bounce * haste * 0.07, snap, grab) + cry * (0.5 + 0.05 * Math.sin(this.time * 47)), awake), -0.06, 0.66);
    if (crawl > 0.01) this.drags.body(bones, lost, crawler, crawl, dt, feet);
    // Getting up, it doubles over its knees: hauled up by the chest off its back, or pushed up off its hands.
    const heave = s.lying === 0 ? Math.sin(Math.PI * down) ** 0.8 : 0;
    if (heave > 0.01) {
      const back = this.lie < 0;
      bones.hips.position.y -= heave * 0.34; bones.hips.position.z += heave * (back ? 0.12 : -0.16);
      bones.hips.rotation.x += heave * (back ? 0.75 : 0.35);
      bones.spine.rotation.x += heave * (back ? 0.4 : -0.1); bones.chest.rotation.x += heave * (back ? 0.35 : -0.15); bones.chest.rotation.y += heave * 0.35 * bad;
      bones.head.rotation.x += heave * (back ? 0.35 : -0.5);
    }
    if (s.cough != null) poseCough(bones, s.cough);
    this.jolt.body(bones);
    this.flinch.body(bones);
    if (s.haul) poseHaul(bones, feet, s.haul, this.time);
    poseLeg(bones, 'L', feet[0], bad > 0 ? 0.5 : 0.1);
    poseLeg(bones, 'R', feet[1], bad < 0 ? 0.5 : 0.1);
    if (crawl > 0.01) this.drags.legs(bones, lost, crawl);

    ([['L', 1], ['R', -1]] as const).forEach(([side, sign], i) => {
      const loose = this.hang[i], swing = Math.sin(turn + (sign > 0 ? Math.PI : 0) + 0.7) * move;
      const wave = Math.sin(this.time * 2.2 + i * 2.4) * 0.13, bash = Math.max(0, Math.sin(this.time * 7.5 + i * Math.PI)) * beat;
      // Forward and up as it reaches, one arm always lagging the other.
      const raise = Math.max(reach * (0.75 + 0.3 * loose), grab * 1.05, beat), forward = raise * 1.35 + wave * raise + bash * 0.7 + swing * 0.28 * (1 - raise) - run * 0.2 * (1 - raise);
      const drop = lerp(0.68 - loose * 0.12, 0.72 + grab * 0.12, raise);
      bones[`arm${side}`].rotation.set(-forward + down * 0.5 * (i ? 1 : -1.6), sign * (-0.22 * raise - 0.25 * grab), -sign * (drop - down * 0.45), 'XYZ');
      // Hurrying, each arm is slung from the shoulder: thrown up and ahead to claw, then dragged back past the hip.
      const throwTo = Math.sin(turn + (sign > 0 ? Math.PI : 0) + 0.2 + loose * 0.7), own = sign === bad ? 0 : 1, hold = haste * (1 - raise), slung = this.swing[i].step(throwTo * haste * st.swing[own], awake), elbow = this.flop[i].step(Math.max(0, -throwTo) * haste * st.swing[own], awake);
      const arm_ = bones[`arm${side}`].rotation, claw = lerp(0.75, 0.42, raise);
      arm_.x -= slung * (claw + run * 0.3) + haste * 0.22 * (1 - raise) + trip * 0.5 * (i ? 1 : 0.5) - cry * 0.55 * (1 - raise * 0.4);
      arm_.x -= st.forward[own] * hold;
      arm_.y += sign * slung * haste * 0.18;
      arm_.z += sign * (Math.abs(slung) * 0.14 + trip * 0.4 + cry * 0.42 + sign * this.bank * 0.5 + st.out[own] * hold);
      const bend = st.bend * hold + elbow * 0.75 + haste * 0.25 + cry * 0.5 + 0.2 + loose * 0.45 * (1 - raise) + 0.25 * raise + grab * 0.35 - bash * 0.5;
      bones[`fore${side}`].rotation.set(-bend * 0.75, sign * bend * -0.35, sign * bend * 0.25);
      bones[`hand${side}`].rotation.set(0.5 * raise - 0.2 + (elbow - slung) * 0.45 - cry * 0.5, 0, sign * slung * 0.25);
      if (crawl > 0.01 && grab > 0.01) { const arm = bones[`arm${side}`].rotation; arm.set(lerp(arm.x, -2.5 - bash * 0.3, crawl * grab), lerp(arm.y, 0, crawl), lerp(arm.z, -sign * 0.4, crawl * grab)); }
      if (this.drawn > 0.01 && sign === this.rakes) {
        const { drawn, raked } = this;
        arm_.x = lerp(arm_.x, lerp(-2.35, -0.75, raked), drawn); arm_.y = lerp(arm_.y, sign * lerp(0.35, -0.75, raked), drawn); arm_.z = lerp(arm_.z, -sign * lerp(0.15, 0.75, raked), drawn);
        bones[`fore${side}`].rotation.x = lerp(bones[`fore${side}`].rotation.x, lerp(-1.25, -0.25, raked), drawn);
        bones[`hand${side}`].rotation.x = lerp(bones[`hand${side}`].rotation.x, lerp(-0.6, 0.5, raked), drawn);
      }
      const leg = bones[`thigh${side}`].rotation;
      bones[`skirt${side}`].rotation.set(leg.x * (leg.x < 0 ? 0.62 : 0.5), 0, leg.z * 0.6);
    });
    if (heave > 0.01) for (const [side, sign] of [['L', 1], ['R', -1]] as const) { const arm = bones[`arm${side}`].rotation; arm.x -= heave * (this.lie < 0 ? (sign === bad ? -0.7 : 0.9) : 1.1); bones[`fore${side}`].rotation.x -= heave * 0.5; }
    if (crawl > 0.01) this.drags.arms(bones, object, lost, crawler, crawl, grab * 0.85);
    if (s.haul) poseHaulArms(bones, s.haul, this.time);
    if (s.cough != null) poseCoughArms(bones, s.cough, bad);
    this.jolt.arms(bones);
    this.flinch.limbs(bones);
  }
}
