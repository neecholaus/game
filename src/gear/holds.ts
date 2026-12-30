import { Quaternion, Vector3 } from 'three';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import type { AxeSwing } from '../player/AxeSwing';
import { pointing, standing } from './frames';
import { CONFIG } from '../config';
import type { Firearm } from './Firearm';
import { PISTOL } from './pistolModel';
import { REST } from '../people/arms';
import { SHELL } from './Repeater';
import { LOADING, type SelfLoader } from './SelfLoader';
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

/** A place a hand goes on its way, and when. It comes to rest at `stop`s and sweeps through the others. */
type Key = [at: number, place: Vector3, how?: 'stop'];
/** Where a hand is along a run of them. */
function along(keys: Key[], t: number): Vector3 {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i + 1], span = t1 - t0, k = clamp((t - t0) / span);
  const pace = (n: number) => { const before = keys[n - 1], after = keys[n + 1]; return !before || !after || keys[n][2] ? v(0, 0, 0) : after[1].clone().sub(before[1]).multiplyScalar(span / (after[0] - before[0])); };
  const k2 = k * k, k3 = k2 * k;
  return a.clone().multiplyScalar(2 * k3 - 3 * k2 + 1).addScaledVector(pace(i), k3 - 2 * k2 + k).addScaledVector(b, 3 * k2 - 2 * k3).addScaledVector(pace(i + 1), k3 - k2);
}
/** A knock that dies away, `t` seconds after it. */
const knock = (t: number, dies = 11) => t < 0 ? 0 : Math.min(1, t * 45) * Math.exp(-t * dies);

/** What the magazine is doing, for the model to follow. `at` is in the gun's own space. */
export interface Loose { at: Vector3; tilt: number; gone: boolean }
/** How a gun jumps in his hands while he loads it: up its own length, along it, and rolled over. */
interface Jump { up: number; along: number; roll: number; all: number }
function jumps(gun: Firearm, p: number): Jump {
  const { loadSeconds } = gun.numbers, since = (at: number, dies?: number) => knock((p - at) * loadSeconds, dies);
  const pull = smoothstep(LOADING.out - 0.05, LOADING.out, p) * (1 - smoothstep(LOADING.out, LOADING.out + 0.05, p)), home = gun.cocks ? since(LOADING.home) : 0;
  const draws = gun.cocks && (gun as SelfLoader).action !== 'catch' ? smoothstep(LOADING.back - 0.05, LOADING.back, p) * (1 - smoothstep(LOADING.home, LOADING.home + 0.02, p)) : 0;
  const seat = since(LOADING.in), slap = since(LOADING.slap);
  return { up: seat * 0.035 + slap * 0.045 - pull * 0.02 + since(LOADING.out) * 0.02, along: home * 0.03 - draws * 0.035, roll: seat * 0.1 + slap * 0.16 - pull * 0.12 + home * 0.08, all: Math.min(1, seat * 0.7 + slap + home * 0.8 + pull * 0.4) };
}
/**
 * His left hand from the old magazine to the new: takes hold, rips it out and flings it down, digs a fresh one
 * out of the pouch, feeds it up from beneath, drives it home with the palm, and works the action if there is nothing in the chamber.
 */
function changing(gun: SelfLoader, p: number, on: (p: Vector3) => Vector3, well: Vector3, far: number, pouch: Vector3, flick: Vector3, work: Vector3, drawn: Vector3, rests: Vector3): Vector3 {
  const L = LOADING, under = (d: number) => well.clone().setY(well.y - d);
  const keys: Key[] = [[0, on(rests), 'stop'], [L.out - 0.05, on(well), 'stop'], [L.out, on(under(far * 0.12)), 'stop'], [L.out + 0.04, on(under(far))], [L.toss, flick], [L.toss + 0.05, flick.clone().add(v(0.02, -0.07, -0.05))],
    [L.pouch - 0.03, pouch, 'stop'], [L.pouch + 0.02, pouch, 'stop'], [L.in - 0.09, on(under(far))], [L.in - 0.045, on(under(far * 0.45))], [L.in, on(well), 'stop'],
    [L.slap - 0.045, on(under(far * 0.75)), 'stop'], [L.slap, on(under(far * 0.1)), 'stop']];
  if (!gun.cocks) keys.push([0.93, on(rests), 'stop'], [1, on(rests), 'stop']);
  else if (gun.action === 'catch') keys.push([L.home - 0.05, on(work.clone().add(v(0.09, 0.02, 0))), 'stop'], [L.home, on(work), 'stop'], [1, on(rests), 'stop']);
  else keys.push([L.back - 0.055, on(work), 'stop'], [L.back, on(drawn), 'stop'], [L.home, on(drawn), 'stop'], [L.home + 0.035, on(drawn.clone().add(v(0.03, 0.03, -0.04)))], [1.001, on(rests), 'stop']);
  return along(keys, p);
}

/** What a gun does while he lies down: everything is measured from where he looks, whichever way he has rolled. */
class Lying {
  readonly left: Vector3;
  /** Along the look with the muzzle let down a little, for a gun that is out but not raised. */
  readonly ready: Vector3;
  readonly elbows: { L: Vector3; R: Vector3 };
  constructor(private body: Body) {
    const { aim, up } = body;
    this.left = up.clone().cross(aim).normalize();
    this.ready = aim.clone().addScaledVector(up, -0.13).normalize();
    // Down on the snow and a little apart, like a bipod. A shoulder that is nearly on the snow has nowhere to go but out.
    const elbow = (side: number, out: number) => up.clone().multiplyScalar(-clamp((body.above(v(side * 0.19, 0.2, 0)) - 0.08) / 0.2, 0.05, 1)).addScaledVector(this.left, out).normalize();
    this.elbows = { L: elbow(1, 0.4), R: elbow(-1, -0.6) };
  }
  /** A place this far along the look, up, and to the left of his eyes. */
  from(ahead: number, up: number, left: number): Vector3 {
    return this.body.eye.clone().addScaledVector(this.body.aim, ahead).addScaledVector(this.body.up, up).addScaledVector(this.left, left);
  }
  /** Raise a gun until none of these places on it is in the snow. */
  lift(at: Vector3, turn: Quaternion, places: Vector3[]): void {
    let short = 0;
    for (const p of places) short = Math.max(short, 0.055 - this.body.above(p.clone().applyQuaternion(turn).add(at)));
    at.addScaledVector(this.body.up, Math.min(short, 0.4) * this.body.flat);
  }
}

/** What a long gun must say about itself to be held. `bolt` is there if the right hand works the action. */
export interface LongGun { muzzle: Vector3; grip: Vector3; butt: Vector3; support: Vector3; loading: Vector3; stroke: number; bolt?: Vector3;
  /** Fed from a box that comes off whole, at `loading`; `handle` is what cocks it afterwards. */
  magazine?: boolean; handle?: Vector3; travel?: number }

const FORE = v(0, 0, 1);
/** A fresh one comes up nose first and straightens as it goes in. */
const tiltOf = (p: number) => p < LOADING.pouch ? smoothstep(LOADING.out, LOADING.toss, p) * 0.9 : 0.55 * (1 - smoothstep(LOADING.in - 0.12, LOADING.in - 0.03, p));

/** Both hands: across the body when carried, into the shoulder to aim, held up and tipped over to load. */
export class LongGunHold implements Hold {
  /** 0 carried, 1 in the shoulder. Set by the Player. */
  raise = 0;
  /** Recoil now, for the body to rock with. */
  kick = 0;
  /** Where the shell in his fingers is, or null. */
  readonly shell = v(0, 0, 0);
  shellShown = false;
  slide = 0;
  /** Where the box of rounds is, or null when it is home. */
  magazine: Loose | null = null;
  /** How far he has turned to loading it, 0 to 1, and each knock of it for the body to feel. */
  loading = 0;
  jolt = 0;
  constructor(private gun: Firearm, private on: LongGun, private heft = 1) {}

  pose(body: Body, share: number): Pose {
    const { arms, run, move } = body, { gun, on: parts } = this;
    const jog = run * move;
    this.loading = damp(this.loading, gun.loading ? 1 : 0, gun.loading ? 13 : 9, body.dt);
    this.jolt = 0;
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

    // Lying down it stays at his shoulder, pointing the way he looks.
    const lying = body.flat > 0.01 ? new Lying(body) : null;
    if (lying) {
      const low = pointing(lying.ready, body.up);
      carryAt.lerp(v(-0.13, 0.155, 0.075).addScaledVector(body.up, -0.035 + sway + body.bob * 0.012 * move).sub(parts.butt.clone().applyQuaternion(low)), body.flat);
      carry.slerp(low, body.flat);
    }

    // On the way up the muzzle comes round before the butt settles.
    const at = carryAt.lerp(aimAt, up), turn = carry.slerp(shouldered, up);
    if (this.loading > 0.01) {
      const l = smoothstep(0, 1, this.loading);
      const { long, shells, longPoints, longUp } = CONFIG.loading, there = parts.magazine ? v(...long) : v(...shells), tipped = pointing(v(...longPoints), v(...longUp));
      there.y += bounce + sway;
      if (lying) {
        // Rolled on its side in front of his face.
        there.lerp(lying.from(0.2, -0.13, -0.04), body.flat);
        tipped.slerp(pointing(body.aim.clone().addScaledVector(lying.left, 0.35).addScaledVector(body.up, 0.12), body.up.clone().addScaledVector(lying.left, -0.9)), body.flat);
      }
      at.lerp(there, l);
      turn.slerp(tipped, l);
      // It jumps in his hands at every knock.
      const p = gun.feeding;
      if (p !== null) {
        const j = parts.magazine ? jumps(gun, p) : { up: knock((p - SHELL.in) * gun.numbers.loadSeconds) * 0.02, along: knock((p - SHELL.in) * gun.numbers.loadSeconds) * 0.012, roll: Math.sin(p * Math.PI * 2) * 0.05, all: knock((p - SHELL.in) * gun.numbers.loadSeconds) * 0.5 };
        turn.multiply(new Quaternion().setFromAxisAngle(FORE, j.roll));
        at.add(v(0, j.up, j.along).applyQuaternion(turn));
        this.jolt = j.all;
      }
    }
    lying?.lift(at, turn, parts.magazine ? [parts.muzzle, parts.grip, parts.support, parts.loading.clone().setY(parts.loading.y - 0.03)] : [parts.muzzle, parts.grip, parts.support]);
    const on = (p: Vector3) => p.clone().applyQuaternion(turn).add(at);
    const right = on(parts.grip);
    // Working a bolt, the right hand leaves the grip, lifts the handle and draws it back.
    if (parts.bolt) { const at_ = parts.bolt.clone(); at_.z -= this.slide * parts.stroke; at_.y += Math.min(1, this.slide * 3) * 0.045; right.lerp(on(at_), smoothstep(0, 0.12, this.slide)); }
    arms.reach('R', right, share, lying && body.flat > 0.5 ? lying.elbows.R : lerp(0, 0.55, up));

    const support = parts.support.clone();
    if (!parts.bolt) support.z -= this.slide * parts.stroke;
    const hand = on(support), feeding = gun.feeding;
    this.shellShown = false;
    this.magazine = null;
    if (feeding !== null && parts.magazine) {
      const pouch = v(...CONFIG.loading.pouch), flick = v(...CONFIG.loading.flick), work = parts.handle!, drawn = work.clone().setZ(work.z - (parts.travel ?? 0));
      if (lying) { pouch.lerp(lying.from(0.02, -0.2, 0.36), body.flat); flick.lerp(lying.from(0.22, -0.12, 0.42), body.flat); }
      hand.copy(changing(gun as SelfLoader, feeding, on, parts.loading, 0.19, pouch, flick, work, drawn, parts.support));
      if (gun.magazine !== 'home') this.magazine = { at: hand.clone().sub(at).applyQuaternion(turn.clone().invert()), tilt: tiltOf(feeding), gone: gun.magazine === 'none' };
    } else if (feeding !== null) {
      // Down to the pocket, back up with a shell, and a push with the thumb.
      const pocket = v(...CONFIG.loading.pouch);
      if (lying) pocket.lerp(lying.from(0.02, -0.2, 0.32), body.flat);
      const under = on(parts.loading.clone().add(v(0, -0.17, 0.06))), mouth = on(parts.loading.clone().add(v(0, -0.045, -0.02))), home = on(parts.loading.clone().add(v(0, 0, 0.035)));
      hand.copy(along([[0, home, 'stop'], [SHELL.pouch - 0.02, pocket, 'stop'], [SHELL.pouch + 0.07, pocket, 'stop'], [0.66, under], [0.76, mouth, 'stop'], [SHELL.in, home, 'stop'], [1, home, 'stop']], feeding));
      this.shellShown = feeding > SHELL.pouch && feeding < SHELL.in - 0.015;
      this.shell.copy(hand).add(v(-0.005, 0.022, 0.035).applyQuaternion(turn));
    }
    arms.reach('L', hand, share * (1 - body.leftBusy), lying && body.flat > 0.5 ? lying.elbows.L : lerp(0.12, 0.4, this.loading));
    return { at, turn };
  }
}

/** The way the right elbow and wrist hinge, on the arm at rest. */
const ACROSS = v(1, -1, 0).normalize();

/** One hand by the thigh, or both out in front. The left keeps a torch if it has one. */
export class PistolHold implements Hold {
  raise = 0;
  kick = 0;
  magazine: Loose | null = null;
  loading = 0;
  jolt = 0;
  private sag = new Give(160, 14);
  constructor(private gun: SelfLoader) {}

  pose(body: Body, share: number): Pose {
    const { arms } = body, { gun } = this, t = gun.sinceShot;
    this.kick = t < 0.5 ? Math.min(1, t * 60) * Math.exp(-t * 14) : 0;
    this.loading = damp(this.loading, gun.loading ? 1 : 0, gun.loading ? 14 : 10, body.dt);
    this.jolt = 0;
    // It is fixed in the fist, so that however the arm swings it goes along: muzzle down by the thigh, and level when the elbow bends.
    const wrist = arms.wrist(), jog = body.run * body.move, cock = lerp(0.42, 0.1, jog) + this.sag.step(body.bob * 0.07 * jog, body.dt);
    const hinge = ACROSS.clone().applyQuaternion(wrist), ahead = REST.R.clone().applyQuaternion(wrist).applyAxisAngle(hinge, -cock), low = pointing(ahead, ahead.clone().cross(hinge));
    const hanging = arms.palm('R').sub(PISTOL.grip.clone().applyQuaternion(low));
    const up = smoothstep(0, 1, this.raise);
    const aimed = body.aim.clone().addScaledVector(body.up, this.kick * 0.24).normalize(), level = pointing(aimed, body.up);
    // At arm's length under the right eye.
    const out = v(-0.045, 0.2, 0.03).addScaledVector(aimed, 0.47 - this.kick * 0.05).addScaledVector(body.up, 0.015 + this.kick * 0.03);
    const l = smoothstep(0, 1, this.loading), { short, shortPoints, shortUp } = CONFIG.loading, there = v(...short), tipped = pointing(v(...shortPoints), v(...shortUp));
    // Lying down, both hands hold it out along the way he looks, let down a little until he raises it to his eye.
    const lying = body.flat > 0.01 ? new Lying(body) : null;
    if (lying) {
      hanging.lerp(lying.from(0.21, -0.23 + body.bob * 0.012 * body.move, -0.02), body.flat);
      low.slerp(pointing(lying.ready, body.up), body.flat);
      out.lerp(lying.from(0.27 - this.kick * 0.05, -0.085 + this.kick * 0.03, -0.02), body.flat);
      there.lerp(lying.from(0.2, -0.16, -0.03), body.flat);
      tipped.slerp(pointing(body.aim.clone().addScaledVector(lying.left, 0.35).addScaledVector(body.up, 0.35), body.up), body.flat);
    }
    const at = hanging.lerp(out, up), turn = low.slerp(level, up);
    if (l > 0.01) { at.lerp(there, l); turn.slerp(tipped, l); }
    if (gun.feeding !== null) {
      const j = jumps(gun, gun.feeding);
      turn.multiply(new Quaternion().setFromAxisAngle(FORE, j.roll * 1.3));
      at.add(v(0, j.up, j.along).applyQuaternion(turn));
      this.jolt = j.all * 0.8;
    }
    lying?.lift(at, turn, [PISTOL.muzzle, PISTOL.well]);
    const on = (p: Vector3) => p.clone().applyQuaternion(turn).add(at);
    const mine = Math.max(up, l, body.flat), down = lying && body.flat > 0.5;
    // The gun sets off from his palm, so the hand can be with it from the start: it must not lag behind on the way up.
    if (mine > 0.001) arms.reach('R', on(PISTOL.grip), share * smoothstep(0, 0.12, mine), down ? lying.elbows.R : lerp(0, 0.15, up));

    const p = gun.feeding, left = share * mine * (1 - body.leftBusy);
    this.magazine = null;
    const hand = on(PISTOL.support);
    if (p !== null) {
      const pouch = v(...CONFIG.loading.pouch), flick = v(...CONFIG.loading.flick), work = v(0.012, 0.062, 0.0), drawn = v(0.012, 0.062, -0.04);
      if (lying) { pouch.lerp(lying.from(0.02, -0.2, 0.32), body.flat); flick.lerp(lying.from(0.22, -0.12, 0.4), body.flat); }
      hand.copy(changing(gun, p, on, PISTOL.well, 0.13, pouch, flick, work, drawn, PISTOL.support));
      if (gun.magazine !== 'home') this.magazine = { at: hand.clone().sub(at).applyQuaternion(turn.clone().invert()).add(v(0, 0.045, 0.01)), tilt: 0.24 + tiltOf(p), gone: gun.magazine === 'none' };
    }
    arms.reach('L', hand, left, down ? lying.elbows.L : lerp(0.05, 0.4, l));
    return { at, turn };
  }
}

export const between = (a: Vector3, via: Vector3, b: Vector3, t: number): Vector3 => {
  const k = clamp(t), s = 1 - k;
  return a.clone().multiplyScalar(s * s).addScaledVector(via, 2 * s * k).addScaledVector(b, k * k);
};
export const mix = (a: Quaternion, b: Quaternion, t: number): Quaternion => a.clone().slerp(b, clamp(t));
