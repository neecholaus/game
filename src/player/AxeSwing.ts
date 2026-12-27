import { Vector3 } from 'three';
import { clamp, smoothstep } from '../core/math';

/** `side` sweeps level into something standing; `down` comes overhead onto something low. */
export type SwingStyle = 'side' | 'down';

/** Where the axe is and how the body follows, in the chest's own space (+X left, +Z forward). */
export interface SwingPose {
  /** Right hand. */
  hand: Vector3;
  /** Along the handle, from butt to head. */
  dir: Vector3;
  /** The way the blade faces. */
  edge: Vector3;
  /** Distance from the butt to the right hand. It slides down the handle as the blow lands. */
  grip: number;
  /** Turn of the body, split between hips, spine and chest so each follows the last. */
  hipTwist: number;
  twist: number;
  lean: number;
  /** Dip of the right shoulder. */
  tilt: number;
  drop: number;
  /** Weight moving over the front foot, or back onto the rear one. */
  shift: number;
  /** How high the right elbow flares out behind, 0 to 1. */
  elbow: number;
}

interface Key {
  t: number;
  hand: [number, number, number];
  dir: [number, number, number];
  grip: number;
  twist: number;
  lean: number;
  tilt?: number;
  drop: number;
  shift: number;
}
interface Swing { contact: number; whoosh: number; keys: Key[] }

const REST: Omit<Key, 't'> = { hand: [-0.21, -0.2, 0.27], dir: [-0.28, -0.12, 0.95], grip: 0.43, twist: 0, lean: 0, drop: 0, shift: 0 };

/** Edit these to change how a swing looks. `t` is a share of the whole swing; the path curves smoothly through every key. */
const SWINGS: Record<'side' | 'down' | 'light', Swing> = {
  // The head drops and swings back like a pendulum, hangs at the top, then the hips drag it round.
  side: {
    contact: 0.61, whoosh: 0.55,
    keys: [
      { t: 0, ...REST },
      { t: 0.13, hand: [-0.1, -0.2, 0.33], dir: [0.18, -0.42, 0.89], grip: 0.41, twist: 0.3, lean: 0.14, tilt: -0.05, drop: 0.04, shift: 0.05 },
      { t: 0.37, hand: [-0.33, 0.2, 0.17], dir: [-0.6, 0.72, -0.4], grip: 0.36, twist: -1.12, lean: 0.03, tilt: 0.16, drop: 0.06, shift: -0.12 },
      { t: 0.49, hand: [-0.36, 0.35, 0.08], dir: [-0.26, 0.88, -0.46], grip: 0.33, twist: -1.48, lean: 0, tilt: 0.24, drop: 0.09, shift: -0.13 },
      { t: 0.565, hand: [-0.28, 0.13, 0.31], dir: [-0.9, 0.42, 0.12], grip: 0.24, twist: -0.62, lean: 0.17, tilt: 0.08, drop: 0.13, shift: 0.04 },
      { t: 0.61, hand: [-0.07, -0.07, 0.42], dir: [-0.44, 0.07, 0.89], grip: 0.17, twist: 0.3, lean: 0.28, tilt: -0.08, drop: 0.14, shift: 0.13 },
      { t: 0.7, hand: [0.15, -0.1, 0.34], dir: [0.82, -0.02, 0.45], grip: 0.17, twist: 1.2, lean: 0.36, tilt: -0.2, drop: 0.13, shift: 0.14 },
      { t: 0.81, hand: [0.12, -0.2, 0.31], dir: [0.72, -0.5, 0.5], grip: 0.24, twist: 0.86, lean: 0.27, tilt: -0.12, drop: 0.08, shift: 0.09 },
      { t: 1, ...REST },
    ],
  },
  down: {
    contact: 0.585, whoosh: 0.53,
    keys: [
      { t: 0, ...REST },
      { t: 0.14, hand: [-0.13, -0.25, 0.32], dir: [0.02, -0.5, 0.86], grip: 0.4, twist: 0.05, lean: 0.22, drop: 0.07, shift: 0.02 },
      { t: 0.37, hand: [-0.09, 0.42, 0.2], dir: [-0.12, 0.6, -0.79], grip: 0.31, twist: -0.22, lean: -0.22, tilt: 0.06, drop: -0.02, shift: -0.06 },
      { t: 0.47, hand: [-0.08, 0.48, 0.13], dir: [-0.1, 0.16, -0.98], grip: 0.27, twist: -0.24, lean: -0.32, tilt: 0.06, drop: -0.03, shift: -0.07 },
      { t: 0.548, hand: [-0.05, 0.36, 0.35], dir: [-0.03, 0.96, 0.28], grip: 0.2, twist: -0.06, lean: 0.16, drop: 0.06, shift: -0.02 },
      { t: 0.585, hand: [-0.03, -0.14, 0.43], dir: [0, -0.02, 1], grip: 0.16, twist: 0.04, lean: 0.64, drop: 0.18, shift: -0.05 },
      { t: 0.69, hand: [-0.03, -0.3, 0.38], dir: [0, -0.36, 0.93], grip: 0.16, twist: 0.05, lean: 0.86, drop: 0.25, shift: -0.06 },
      { t: 0.8, hand: [-0.08, -0.28, 0.34], dir: [-0.05, -0.4, 0.9], grip: 0.24, twist: 0, lean: 0.5, drop: 0.13, shift: -0.02 },
      { t: 1, ...REST },
    ],
  },
  // On the move: the head sinks and drags behind, he hauls it up off his back foot, throws all of himself after it, and it pulls him on past.
  light: {
    contact: 0.57, whoosh: 0.5,
    keys: [
      { t: 0, ...REST },
      { t: 0.13, hand: [-0.13, -0.25, 0.32], dir: [0.04, -0.48, 0.87], grip: 0.42, twist: 0.24, lean: 0.2, tilt: -0.06, drop: 0.06, shift: 0.02 },
      { t: 0.35, hand: [-0.34, 0.17, 0.16], dir: [-0.56, 0.74, -0.36], grip: 0.37, twist: -0.92, lean: -0.05, tilt: 0.2, drop: 0.02, shift: -0.07 },
      { t: 0.46, hand: [-0.34, 0.28, 0.12], dir: [-0.36, 0.86, -0.37], grip: 0.34, twist: -1.14, lean: -0.02, tilt: 0.24, drop: 0.06, shift: -0.08 },
      { t: 0.53, hand: [-0.22, 0.1, 0.34], dir: [-0.82, 0.4, 0.4], grip: 0.28, twist: -0.4, lean: 0.2, tilt: 0.06, drop: 0.1, shift: 0.03 },
      { t: 0.57, hand: [-0.06, -0.08, 0.42], dir: [-0.28, -0.12, 0.95], grip: 0.24, twist: 0.26, lean: 0.33, tilt: -0.08, drop: 0.13, shift: 0.09 },
      { t: 0.68, hand: [0.14, -0.21, 0.33], dir: [0.76, -0.46, 0.46], grip: 0.24, twist: 1, lean: 0.46, tilt: -0.2, drop: 0.14, shift: 0.1 },
      { t: 0.83, hand: [0.08, -0.28, 0.31], dir: [0.44, -0.74, 0.52], grip: 0.31, twist: 0.6, lean: 0.38, tilt: -0.12, drop: 0.09, shift: 0.04 },
      { t: 1, ...REST },
    ],
  },
};

const LEFT = new Vector3(1, 0, 0);
enum C { HX, HY, HZ, DX, DY, DZ, GRIP, TWIST, LEAN, TILT, DROP, SHIFT }

/** A smooth curve per channel. The blow arrives at full speed, and stops dead if it bites. */
class Track {
  constructor(private times: number[], private values: number[][], private stopAt = -1) {}

  static from(keys: Key[], stopAt = -1): Track {
    return new Track(keys.map((k) => k.t), keys.map((k) => [...k.hand, ...k.dir, k.grip, k.twist, k.lean, k.tilt ?? 0, k.drop, k.shift]), stopAt);
  }

  at(c: C, t: number): number {
    const { times, values } = this;
    const last = times.length - 1;
    if (t <= times[0]) return values[0][c];
    if (t >= times[last]) return values[last][c];
    let i = 0;
    while (t > times[i + 1]) i++;
    const span = times[i + 1] - times[i], u = (t - times[i]) / span;
    const a = values[i][c], b = values[i + 1][c];
    const m0 = this.slope(i, c, true) * span, m1 = this.slope(i + 1, c, false) * span;
    const u2 = u * u, u3 = u2 * u;
    return a * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + m1 * (u3 - u2);
  }

  private slope(i: number, c: C, leaving: boolean): number {
    const { times, values } = this;
    if (i === 0 || i === times.length - 1) return 0;
    if (times[i] === this.stopAt) return leaving ? 0 : ((values[i][c] - values[i - 1][c]) / (times[i] - times[i - 1])) * 1.4;
    return (values[i + 1][c] - values[i - 1][c]) / (times[i + 1] - times[i - 1]);
  }
}

/** Lodged in the wood: hold, wrench it loose with the whole body, then settle. */
function bitten({ contact, keys }: Swing): Track {
  const hit = keys.find((k) => k.t === contact)!;
  const [x, y, z] = hit.hand;
  return Track.from([
    ...keys.filter((k) => k.t <= contact),
    { ...hit, t: contact + 0.09 },
    { ...hit, t: contact + 0.19, hand: [x - 0.03, y + 0.06, z - 0.1], twist: hit.twist - 0.28, lean: hit.lean * 0.45, drop: hit.drop * 0.8, shift: hit.shift - 0.14 },
    { t: 1, ...REST },
  ], contact);
}

const TRACKS = Object.fromEntries(Object.entries(SWINGS).map(([name, s]) => [name, { free: Track.from(s.keys), bite: bitten(s) }])) as Record<keyof typeof SWINGS, { free: Track; bite: Track }>;

interface Run { style: SwingStyle; light: boolean; bites: boolean; dip: number; t: number }

const newPose = (): SwingPose => ({ hand: new Vector3(), dir: new Vector3(0, 0, 1), edge: new Vector3(1, 0, 0), grip: 0.3, hipTwist: 0, twist: 0, lean: 0, tilt: 0, drop: 0, shift: 0, elbow: 0 });
const NUMBERS = ['grip', 'hipTwist', 'twist', 'lean', 'tilt', 'drop', 'shift', 'elbow'] as const;
/** A swing that follows another skips the lead-in, and takes this long to take over from the last, in seconds. */
const CHAIN_FROM = 0.09, CHAIN_SECONDS = 0.42;

/** The timeline of the axe. The Animator reads `pose`; the Player hears when it lands. */
export class AxeSwing {
  active = false;
  /** How far the arms have left their normal motion for the swing, 0 to 1. */
  weight = 0;
  readonly pose = newPose();
  private run: Run = { style: 'side', light: false, bites: false, dip: 0, t: 0 };
  /** The swing before this one, still playing out while the new one takes over. */
  private last: Run | null = null;
  private lastPose = newPose();
  private takeover = 1;

  get style(): SwingStyle { return this.run.style; }
  /** A quick, weak swing made on the move. */
  get light(): boolean { return this.run.light; }

  /** `bites` stops the blade where it lands instead of following through; `dip` angles it lower. */
  start(style: SwingStyle, bites: boolean, dip = 0, light = false): void {
    this.last = this.active ? this.run : null;
    this.takeover = this.last ? 0 : 1;
    this.run = { style, bites, dip, light, t: this.last ? CHAIN_FROM : 0 };
    this.active = true;
  }

  /** The player set off mid-swing: let the blow go through without the body behind it. */
  loosen(): void { if (this.windingUp) this.run.bites = false; }

  /** He has been knocked off his feet. */
  cancel(): void { this.active = false; this.weight = 0; this.last = null; }

  /** It struck a body and stuck: wrench it free rather than carry on through. Call as it lands. */
  lodge(): void { if (!this.run.light) this.run.bites = true; }

  /** How a swing on the move changes his pace: held back while he hauls it up, carried on by it as it goes, then slow to recover. */
  get pull(): number {
    const { t } = this.run, { contact } = shapeOf(this.run);
    return 1 - 0.42 * smoothstep(0.05, 0.3, t) + 0.62 * smoothstep(contact - 0.12, contact, t) - 0.6 * smoothstep(contact + 0.04, contact + 0.24, t) + 0.4 * smoothstep(0.86, 1, t);
  }
  get windingUp(): boolean { return this.active && this.run.t < shapeOf(this.run).contact; }
  /** The blow has landed, so asking for another now counts. */
  get spent(): boolean { return this.active && !this.windingUp; }
  /** Far enough through the recovery for the next wind-up to pick the axe up from here. */
  get ready(): boolean { return this.active && this.run.t > shapeOf(this.run).contact + (this.run.bites ? 0.13 : 0.16); }

  update(dt: number, seconds: number): 'whoosh' | 'land' | null {
    if (!this.active) return null;
    const { run } = this;
    const before = run.t, { contact, whoosh } = shapeOf(run);
    run.t = Math.min(1, run.t + dt / seconds);
    sample(run, this.pose);
    const fadeIn = this.last ? 1 : smoothstep(0, 0.14, run.t);
    if (this.last) {
      // Both keep moving during the hand-over, so the axe never stops or jumps between blows.
      this.last.t = Math.min(1, this.last.t + (dt / seconds) * 0.7);
      this.takeover = Math.min(1, this.takeover + dt / CHAIN_SECONDS);
      sample(this.last, this.lastPose);
      const k = smoothstep(0, 1, this.takeover), p = this.pose, q = this.lastPose;
      p.hand.lerpVectors(q.hand, p.hand, k);
      p.dir.lerpVectors(q.dir, p.dir, k).normalize();
      p.edge.lerpVectors(q.edge, p.edge, k).normalize();
      for (const n of NUMBERS) p[n] = q[n] + (p[n] - q[n]) * k;
    }
    this.weight = Math.max(fadeIn, 0) * (1 - smoothstep(0.8, 1, run.t));
    if (run.t >= 1) { this.active = false; this.weight = 0; this.last = null; }
    if (before < whoosh && run.t >= whoosh) return 'whoosh';
    return before < contact && run.t >= contact ? 'land' : null;
  }
}

const nameOf = (run: Run) => (run.light ? 'light' : run.style);
const shapeOf = (run: Run): Swing => SWINGS[nameOf(run)];

function sample(run: Run, p: SwingPose): void {
  const { t, bites, dip } = run, { contact } = shapeOf(run);
  const tracks = TRACKS[nameOf(run)];
  const track = bites ? tracks.bite : tracks.free;
  // The blow travels up the body: hips lead, chest and arms follow, and the heavy head comes last,
  // all meeting again as it lands.
  const chain = 1 - smoothstep(contact - 0.1, contact, t) * (t < contact ? 1 : 1 - smoothstep(contact, contact + 0.12, t));
  const hips = t + 0.035 * chain, head = t - 0.028 * chain;
  const shudder = bites && t > contact ? Math.sin((t - contact) * 210) * Math.exp(-(t - contact) * 30) : 0;

  p.dir.set(track.at(C.DX, head), track.at(C.DY, head), track.at(C.DZ, head)).normalize();
  if (dip) p.dir.applyAxisAngle(LEFT, dip * smoothstep(contact - 0.1, contact, t) * (1 - smoothstep(contact + 0.18, 1, t)));
  p.hand.set(track.at(C.HX, t), track.at(C.HY, t), track.at(C.HZ, t)).addScaledVector(p.dir, shudder * 0.02);
  p.grip = track.at(C.GRIP, t);
  p.hipTwist = track.at(C.TWIST, hips);
  p.twist = track.at(C.TWIST, t) - shudder * 0.06;
  p.lean = track.at(C.LEAN, t + 0.015 * chain) - shudder * 0.02;
  p.tilt = track.at(C.TILT, t);
  p.drop = track.at(C.DROP, hips);
  p.shift = track.at(C.SHIFT, hips);
  p.elbow = run.style === 'side' ? clamp(-p.dir.z * 1.4) : 0;
  // The blade leads: level round the body, or over the top and down.
  if (run.light) p.edge.set(clamp(p.dir.z, 0.2, 1), -0.8, -p.dir.x).normalize();
  else if (run.style === 'side') p.edge.set(p.dir.z, 0, -p.dir.x).normalize();
  else p.edge.set(0, -p.dir.z, p.dir.y).normalize();
}
