import { clamp, damp, lerp, smoothstep } from '../core/math';
import { Jolt } from '../people/Jolt';
import { poseLeg } from '../people/legs';
import type { Person } from '../people/person';
import { LEG } from '../people/skeleton';

export interface ZombieMotion {
  x: number; y: number; z: number; heading: number; speed: number;
  /** 0 to 1 each: reaching for someone, holding on to them, hammering on something, reeling from a blow. */
  reach: number; grab: number; beat: number; reel: number;
  /** Frozen stiff: 1 stops it dead in whatever pose it was in. Shaking loose shows as it thaws. */
  stiff: number;
  /** Flat on the ground, face down (1) or on its back (-1), or up (0). */
  lying: number;
  /** Dragging itself along on its front, 0 or 1. */
  crawl: number;
  heightAt(x: number, z: number): number;
}

/** An uneven, dragging walk: one leg steps, the other is pulled after it, and nothing above the hips quite follows. */
export class ZombieAnimator {
  onStep: (x: number, z: number, heading: number, dragged: boolean) => void = () => {};
  private phase = Math.random();
  private time = Math.random() * 60;
  private move = 0; private reach = 0; private grab = 0; private beat = 0; private reel = 0;
  private lie = 0;
  private crawl = 0;
  readonly jolt: Jolt;
  private rootY: number | null = null;
  private wasDown = [true, true];
  /** What is wrong with this one. */
  private bad = Math.random() < 0.5 ? 1 : -1;
  private stoop = 0.14 + Math.random() * 0.26;
  private tilt = (Math.random() - 0.5) * 0.5;
  private twist = (Math.random() - 0.5) * 0.5;
  private hang = [Math.random(), Math.random()];
  private bow = 0.25 + Math.random() * 0.4;

  constructor(private rig: Person, jolt = new Jolt()) { this.jolt = jolt; }

  /** Start already down, or already up. */
  settle(lying: number): void { this.lie = lying; this.rootY = null; }

  update(s: ZombieMotion, dt: number): void {
    const { bones, object } = this.rig, awake = dt * (1 - s.stiff);
    this.time += awake;
    this.move = damp(this.move, smoothstep(0.03, 0.5, s.speed), 8, awake);
    this.reach = damp(this.reach, s.reach, 4, awake);
    this.grab = damp(this.grab, s.grab, 9, awake);
    this.beat = damp(this.beat, s.beat, 6, awake);
    this.reel = damp(this.reel, s.reel, s.reel > this.reel ? 22 : 5, dt);
    this.lie = damp(this.lie, s.lying, s.lying === 0 ? 1.7 : 5.5, dt);
    this.crawl = damp(this.crawl, s.crawl, 4, dt);
    this.jolt.update(dt);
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

    const cycle = lerp(0.72, 2, run), before = this.phase;
    this.phase = (before + (s.speed * dt) / cycle) % 1;
    const turn = this.phase * Math.PI * 2, sway = Math.sin(turn), up = 1 - down;
    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    const feet = [0, 1].map((i) => {
      const side = i === 0 ? 1 : -1, dragged = side === bad && run < 0.5, duty = dragged ? 0.45 : 0.62;
      const p = (this.phase + i * 0.5) % 1, planted = p < duty, t = planted ? p / duty : (p - duty) / (1 - duty), far = cycle * 0.32;
      const along = (planted ? lerp(far, -far, t) : lerp(-far, far, smoothstep(0, 1, t))) * move * (dragged ? 0.8 : 1) - (dragged ? 0.1 : 0);
      const lift = planted ? 0 : Math.sin(Math.PI * t) * (dragged ? 0.02 : lerp(0.09, 0.2, run)) * move;
      const x = side * (LEG.hipWidth + 0.035) + 0.02 * this.twist, z = along + (1 - move) * side * 0.06;
      const wx = s.x + x * cos + z * sin, wz = s.z - x * sin + z * cos, floor = (s.heightAt(wx, wz) - this.rootY!) * up;
      if (planted && !this.wasDown[i] && move > 0.4 && down < 0.2) this.onStep(wx, wz, s.heading, dragged);
      this.wasDown[i] = planted;
      return { x, z: z * (1 - down * 0.6), y: floor + lift + LEG.ankle - 0.02, pitch: planted ? smoothstep(0.7, 1, t) * 0.4 * move : dragged ? 0.75 * move : 0.25 * move };
    });
    const lowest = Math.min(feet[0].y, feet[1].y) - LEG.ankle, slow = Math.sin(this.time * 0.9), breath = Math.sin(this.time * 1.4 + this.twist * 9);
    const lurch = Math.sin(turn + (bad > 0 ? 0 : Math.PI)) * move;
    bones.hips.position.set(sway * 0.035 * move + slow * 0.015 * (1 - move) + shake, 0.885 + clamp(lowest, -0.3, 0) - Math.max(0, lurch) * 0.05 - grab * 0.03 - reel * 0.08 + down * 0.03, -0.02 * lurch);
    bones.hips.rotation.set(0.05 + run * 0.12, this.twist * 0.4 + sway * 0.12 * move, 0.09 * lurch + this.tilt * 0.2, 'YXZ');
    const stoop = this.stoop * (1 - reach * 0.45) * up;
    bones.spine.rotation.set(stoop + 0.1 * move + run * 0.2 + grab * 0.12 - reel * 0.35, -this.twist * 0.3 + sway * 0.1 * move, this.tilt * 0.5 - 0.1 * lurch);
    bones.chest.rotation.set(stoop * 0.8 + breath * 0.02 + grab * 0.12 - reel * 0.3 + beat * 0.1, this.twist * 0.5 - sway * 0.16 * move + reel * 0.4 * bad, this.tilt * 0.4 + shake);
    // The head hangs until there is something to look at, then lolls up at it.
    const bow = this.bow * (1 - Math.max(reach, grab) * 0.95);
    bones.head.rotation.set(bow - stoop * reach * 1.1 - reel * 0.5 + down * 0.3 - (grab > 0.3 ? 0.18 * Math.sin(this.time * 13) * grab : 0), -this.twist * 0.6 + slow * 0.12, this.tilt * 1.1 + lurch * 0.1 + shake * 2, 'YXZ');
    // Dragging itself: chest up off the snow, head back, eyes on you.
    bones.spine.rotation.x -= crawl * 0.22;
    bones.chest.rotation.x -= crawl * 0.24;
    bones.chest.rotation.y += crawl * sway * 0.16;
    bones.hips.rotation.z += crawl * sway * 0.1;
    bones.head.rotation.x = lerp(bones.head.rotation.x, -0.75, crawl);
    this.jolt.body(bones);
    poseLeg(bones, 'L', feet[0], bad > 0 ? 0.5 : 0.1);
    poseLeg(bones, 'R', feet[1], bad < 0 ? 0.5 : 0.1);

    ([['L', 1], ['R', -1]] as const).forEach(([side, sign], i) => {
      const loose = this.hang[i], swing = Math.sin(turn + (sign > 0 ? Math.PI : 0) + 0.7) * move;
      const wave = Math.sin(this.time * 2.2 + i * 2.4) * 0.13, bash = Math.max(0, Math.sin(this.time * 7.5 + i * Math.PI)) * beat;
      // Forward and up as it reaches, one arm always lagging the other.
      const raise = Math.max(reach * (0.75 + 0.3 * loose), grab * 1.05, beat), forward = raise * 1.35 + wave * raise + bash * 0.7 + swing * 0.28 * (1 - raise) - run * 0.2 * (1 - raise);
      const drop = lerp(0.68 - loose * 0.12, 0.72 + grab * 0.12, raise);
      bones[`arm${side}`].rotation.set(-forward + down * 0.5 * (i ? 1 : -1.6), sign * (-0.22 * raise - 0.25 * grab), -sign * (drop - down * 0.45), 'XYZ');
      const bend = 0.2 + loose * 0.45 * (1 - raise) + 0.25 * raise + grab * 0.35 - bash * 0.5;
      bones[`fore${side}`].rotation.set(-bend * 0.75, sign * bend * -0.35, sign * bend * 0.25);
      bones[`hand${side}`].rotation.set(0.5 * raise - 0.2, 0, 0);
      if (crawl > 0.01) {
        // Hand over hand, reaching ahead and hauling.
        const pull = Math.sin(turn + (sign > 0 ? 0 : Math.PI)), arm = bones[`arm${side}`].rotation, fore = bones[`fore${side}`].rotation;
        arm.set(lerp(arm.x, -2.35 - 0.5 * pull * move, crawl), lerp(arm.y, 0, crawl), lerp(arm.z, -sign * 0.55, crawl));
        fore.set(lerp(fore.x, -0.5 + 0.45 * pull * move, crawl), lerp(fore.y, 0, crawl), lerp(fore.z, 0, crawl));
      }
      const leg = bones[`thigh${side}`].rotation;
      bones[`skirt${side}`].rotation.set(leg.x * (leg.x < 0 ? 0.62 : 0.5), 0, leg.z * 0.6);
    });
    this.jolt.arms(bones);
  }
}
