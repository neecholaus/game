import { Quaternion, Vector3 } from 'three';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import type { AxeSwing } from '../player/AxeSwing';
import { pointing, standing } from './frames';
import type { Firearm } from './Firearm';
import { PISTOL } from './pistolModel';
import type { SelfLoader } from './SelfLoader';
import type { Body, Hold, Pose } from './types';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** A damped spring for the give in a wrist. */
class Give {
  value = 0;
  private speed = 0;
  constructor(private stiffness: number, private damping: number) {}
  step(target: number, dt: number): number {
    for (let left = dt; left > 1e-5; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.speed += ((target - this.value) * this.stiffness - this.speed * this.damping) * h;
      this.value += this.speed * h;
    }
    return this.value;
  }
}

/** Where the right hand holds an axe between swings, from the butt: well up, so the weight sits near the fist. */
export const AXE_CARRY = 0.5;

/**
 * One hand, gripped square across the fist as anything with a handle is. Standing, the forearm hangs and the
 * axe lies level beside the thigh; running, the forearm comes up and the axe stands up with it.
 */
export class AxeHold implements Hold {
  private sag = new Give(85, 7);
  constructor(private swing: AxeSwing) {}

  pose(body: Body): Pose {
    const { arms } = body, act = this.swing.weight, p = this.swing.pose;
    const sag = this.sag.step(body.bob * 0.14 * body.move * (0.6 + body.run), body.dt);
    if (act > 0) {
      arms.reach('R', p.hand, act, p.elbow);
      arms.reach('L', p.hand.clone().addScaledVector(p.dir, 0.06 - p.grip), act * (1 - body.leftBusy));
    }
    const fore = arms.forearm();
    // A quarter turn up from the forearm, opened a little at the wrist and tipped away from the leg.
    const angle = -Math.PI / 2 + 0.2 + sag;
    const along = v(0, fore.y * Math.cos(angle) - fore.z * Math.sin(angle), fore.y * Math.sin(angle) + fore.z * Math.cos(angle));
    along.x = lerp(0.1, -0.22, body.run * body.move);
    const turn = standing(along, fore).slerp(standing(p.dir, p.edge), act);
    const grip = v(0, lerp(AXE_CARRY, p.grip, act), 0).applyQuaternion(turn);
    return { at: arms.palm('R').sub(grip), turn };
  }
}

/** What a long gun must say about itself to be held. `bolt` is there if the right hand works the action. */
export interface LongGun { grip: Vector3; butt: Vector3; support: Vector3; loading: Vector3; stroke: number; bolt?: Vector3 }

/** Both hands: across the body when carried, into the shoulder to aim, tipped over to load. */
export class LongGunHold implements Hold {
  /** 0 carried, 1 in the shoulder. Set by the Player. */
  raise = 0;
  /** Recoil now, for the body to rock with. */
  kick = 0;
  /** Where the shell in his fingers is, or null. */
  readonly shell = v(0, 0, 0);
  shellShown = false;
  slide = 0;
  private loading = 0;
  constructor(private gun: Firearm, private on: LongGun, private heft = 1) {}

  pose(body: Body, share: number): Pose {
    const { arms, run, move } = body, { gun, on: parts } = this;
    const jog = run * move;
    this.loading = damp(this.loading, gun.loading ? 1 : 0, 10, body.dt);
    this.slide = gun.slide;
    const t = gun.sinceShot;
    this.kick = t < 0.6 ? Math.min(1, t * 45) * Math.exp(-t * 11) : 0;

    const sway = Math.sin(body.time * 1.7) * 0.006, bounce = body.bob * lerp(0.008, 0.022, run) * move;
    const carryAt = v(lerp(-0.2, -0.17, jog), lerp(-0.25, -0.19, jog) + sway + bounce, lerp(0.17, 0.2, jog));
    const carry = pointing(v(0.74, lerp(0.2, 0.5, jog) + bounce, lerp(0.64, 0.45, jog)), v(-0.12, 1, 0.1));

    const up = smoothstep(0, 1, this.raise);
    const aimed = body.aim.clone().addScaledVector(body.up, this.kick * 0.13 * this.heft - this.slide * 0.025).normalize();
    const shouldered = pointing(aimed, body.up);
    const butt = v(-0.13, 0.155, 0.075 - this.kick * 0.05);
    const aimAt = butt.sub(parts.butt.clone().applyQuaternion(shouldered));

    // On the way up the muzzle comes round before the butt settles.
    const at = carryAt.lerp(aimAt, up), turn = carry.slerp(shouldered, up);
    if (this.loading > 0.01) {
      const l = smoothstep(0, 1, this.loading);
      at.lerp(v(-0.17, -0.13, 0.2), l);
      turn.slerp(pointing(v(0.5, 0.42, 0.76), v(-0.75, 0.62, 0.1)), l);
    }
    const on = (p: Vector3) => p.clone().applyQuaternion(turn).add(at);
    const right = on(parts.grip);
    // Working a bolt, the right hand leaves the grip, lifts the handle and draws it back.
    if (parts.bolt) { const at_ = parts.bolt.clone(); at_.z -= this.slide * parts.stroke; at_.y += Math.min(1, this.slide * 3) * 0.045; right.lerp(on(at_), smoothstep(0, 0.12, this.slide)); }
    arms.reach('R', right, share, lerp(0, 0.55, up));

    const support = parts.support.clone();
    if (!parts.bolt) support.z -= this.slide * parts.stroke;
    const hand = on(support), feeding = gun.feeding;
    this.shellShown = false;
    if (feeding !== null) {
      // Down to the pocket, back up with a shell, and a push with the thumb.
      const port = on(parts.loading), pocket = v(0.17, -0.36, 0.13);
      const down = smoothstep(0, 0.36, feeding), back = smoothstep(0.42, 0.78, feeding);
      hand.lerpVectors(feeding < 0.4 ? port : pocket, feeding < 0.4 ? pocket : port, feeding < 0.4 ? down : back);
      hand.z += Math.sin(Math.PI * (feeding < 0.4 ? down : back)) * 0.05;
      const push = smoothstep(0.78, 0.94, feeding);
      this.shellShown = feeding > 0.42 && push < 0.95;
      this.shell.copy(hand).add(v(-0.01, 0.03, 0.02).applyQuaternion(turn)).addScaledVector(v(0, 0, 1).applyQuaternion(turn), push * 0.05);
    }
    arms.reach('L', hand, share * (1 - body.leftBusy), 0.12);
    return { at, turn };
  }
}

/** One hand by the thigh, or both out in front. The left keeps a torch if it has one. */
export class PistolHold implements Hold {
  raise = 0;
  kick = 0;
  /** Where the magazine is, in the pistol's own space, or null when it is home. */
  magazine: Vector3 | null = null;
  private loading = 0;
  constructor(private gun: SelfLoader) {}

  pose(body: Body, share: number): Pose {
    const { arms } = body, { gun } = this, t = gun.sinceShot;
    this.kick = t < 0.5 ? Math.min(1, t * 60) * Math.exp(-t * 14) : 0;
    this.loading = damp(this.loading, gun.loading ? 1 : 0, 10, body.dt);
    // Hanging, it follows the forearm with the wrist a little cocked.
    const fore = arms.forearm(), low = pointing(fore.clone().add(v(0, 0.12, 0.45)), v(0.1, 0.35, 1));
    const hanging = arms.palm('R').sub(PISTOL.grip.clone().applyQuaternion(low));
    const up = smoothstep(0, 1, this.raise);
    const aimed = body.aim.clone().addScaledVector(body.up, this.kick * 0.24).normalize(), level = pointing(aimed, body.up);
    // At arm's length under the right eye.
    const out = v(-0.045, 0.2, 0.03).addScaledVector(aimed, 0.47 - this.kick * 0.05).addScaledVector(body.up, 0.015 + this.kick * 0.03);
    const at = hanging.lerp(out, up), turn = low.slerp(level, up), l = smoothstep(0, 1, this.loading);
    if (l > 0.01) { at.lerp(v(-0.07, 0.0, 0.33), l); turn.slerp(pointing(v(0.32, 0.35, 0.86), v(0.3, 0.92, -0.2)), l); }
    const on = (p: Vector3) => p.clone().applyQuaternion(turn).add(at);
    const mine = Math.max(up, l);
    if (mine > 0.01) arms.reach('R', on(PISTOL.grip), share * mine, lerp(0, 0.15, up));

    const p = gun.feeding, left = share * mine * (1 - body.leftBusy);
    this.magazine = null;
    const hand = on(PISTOL.support);
    if (p !== null) {
      // Down to the belt for a fresh magazine and up under the grip.
      const well = on(PISTOL.well), pouch = v(0.16, -0.32, 0.12);
      if (p < 0.42) hand.lerp(pouch, smoothstep(0.1, 0.38, p));
      else if (p < 0.8) hand.lerpVectors(pouch, well, smoothstep(0.46, 0.72, p));
      else hand.lerpVectors(well, on(v(0.02, 0.04, -0.01)), smoothstep(0.8, 0.88, p));
      if (!gun.magazineIn) this.magazine = p > 0.42 ? hand.clone().sub(at).applyQuaternion(turn.clone().invert()).add(v(0, 0.045, 0.01)) : v(0, -9, 0);
    }
    arms.reach('L', hand, left, 0.05);
    return { at, turn };
  }
}

export const between = (a: Vector3, via: Vector3, b: Vector3, t: number): Vector3 => {
  const k = clamp(t), s = 1 - k;
  return a.clone().multiplyScalar(s * s).addScaledVector(via, 2 * s * k).addScaledVector(b, k * k);
};
export const mix = (a: Quaternion, b: Quaternion, t: number): Quaternion => a.clone().slerp(b, clamp(t));
