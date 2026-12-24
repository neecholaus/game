import { Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../core/math';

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
  twist: number;
  lean: number;
  drop: number;
}

interface Key extends Omit<SwingPose, 'edge'> { t: number; ease: 'in' | 'out' | 'both' }

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** Fraction of the swing at which the blade lands. */
const CONTACT = 0.54;
const LEFT = v(1, 0, 0);

/** Edit these to change how a swing looks. `t` is a fraction of the whole swing. */
const KEYS: Record<SwingStyle, Key[]> = {
  side: [
    { t: 0.0, ease: 'both', hand: v(-0.2, -0.12, 0.3), dir: v(-0.25, 0.3, 0.9), grip: 0.4, twist: -0.1, lean: 0, drop: 0 },
    { t: 0.36, ease: 'out', hand: v(-0.34, 0.06, 0.16), dir: v(-0.72, 0.42, -0.55), grip: 0.34, twist: -0.75, lean: -0.02, drop: 0.03 },
    { t: 0.47, ease: 'in', hand: v(-0.24, 0.02, 0.34), dir: v(-0.95, 0.08, 0.3), grip: 0.24, twist: -0.3, lean: 0.06, drop: 0.06 },
    { t: CONTACT, ease: 'both', hand: v(-0.06, -0.06, 0.42), dir: v(-0.28, -0.08, 0.96), grip: 0.17, twist: 0.12, lean: 0.12, drop: 0.08 },
    { t: 0.66, ease: 'out', hand: v(0.16, -0.08, 0.36), dir: v(0.88, -0.05, 0.45), grip: 0.17, twist: 0.6, lean: 0.1, drop: 0.06 },
    { t: 1.0, ease: 'both', hand: v(-0.1, -0.15, 0.3), dir: v(0.2, 0.2, 0.95), grip: 0.36, twist: 0, lean: 0, drop: 0 },
  ],
  down: [
    { t: 0.0, ease: 'both', hand: v(-0.16, -0.1, 0.32), dir: v(-0.1, 0.4, 0.9), grip: 0.4, twist: 0, lean: 0, drop: 0 },
    { t: 0.36, ease: 'out', hand: v(-0.1, 0.42, 0.2), dir: v(-0.12, 0.6, -0.79), grip: 0.28, twist: -0.12, lean: -0.16, drop: -0.01 },
    { t: 0.46, ease: 'in', hand: v(-0.06, 0.34, 0.36), dir: v(-0.03, 0.93, 0.36), grip: 0.22, twist: -0.04, lean: 0.12, drop: 0.04 },
    { t: CONTACT, ease: 'both', hand: v(-0.03, -0.2, 0.44), dir: v(0, -0.08, 1), grip: 0.16, twist: 0, lean: 0.62, drop: 0.17 },
    { t: 0.66, ease: 'out', hand: v(-0.03, -0.27, 0.4), dir: v(0, -0.3, 0.95), grip: 0.16, twist: 0, lean: 0.68, drop: 0.19 },
    { t: 1.0, ease: 'both', hand: v(-0.1, -0.15, 0.32), dir: v(-0.05, 0.2, 0.95), grip: 0.36, twist: 0, lean: 0.05, drop: 0 },
  ],
};

const EASE = {
  in: (t: number) => t * t,
  out: (t: number) => 1 - (1 - t) ** 3,
  both: (t: number) => smoothstep(0, 1, t),
};

/** The timeline of one axe swing. The Animator reads `pose`; the Player hears when it lands. */
export class AxeSwing {
  active = false;
  style: SwingStyle = 'side';
  /** How far the arms have left their normal motion for the swing, 0 to 1. */
  weight = 0;
  readonly pose: SwingPose = { hand: v(0, 0, 0), dir: v(0, 0, 1), edge: v(1, 0, 0), grip: 0.3, twist: 0, lean: 0, drop: 0 };
  private t = 0;
  private bites = false;
  private dip = 0;
  private turn = new Quaternion();
  private from = new Vector3();

  /** `bites` stops the blade where it lands instead of following through; `dip` angles it lower. */
  start(style: SwingStyle, bites: boolean, dip = 0): void {
    this.active = true;
    this.style = style;
    this.bites = bites;
    this.dip = dip;
    this.t = 0;
  }

  get windingUp(): boolean { return this.active && this.t < CONTACT; }

  update(dt: number, seconds: number): 'whoosh' | 'land' | null {
    if (!this.active) return null;
    const before = this.t;
    this.t = Math.min(1, this.t + dt / seconds);
    this.weight = smoothstep(0, 0.16, this.t) * (1 - smoothstep(0.76, 1, this.t));
    this.sample(this.t);
    if (this.t >= 1) { this.active = false; this.weight = 0; }
    if (before < 0.42 && this.t >= 0.42) return 'whoosh';
    return before < CONTACT && this.t >= CONTACT ? 'land' : null;
  }

  private sample(t: number): void {
    let keys = KEYS[this.style];
    let shudder = 0;
    if (this.bites && t > CONTACT) {
      // Lodged: hold at contact with a quick shudder, then pull straight back to rest.
      shudder = Math.sin((t - CONTACT) * 190) * Math.exp(-(t - CONTACT) * 26);
      const contact = keys.find((k) => k.t === CONTACT)!;
      keys = [contact, { ...contact, t: 0.7 }, keys[keys.length - 1]];
    }
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1].t) i++;
    const a = keys[i], b = keys[i + 1];
    const k = EASE[b.ease](clamp((t - a.t) / (b.t - a.t)));
    const p = this.pose;
    p.hand.lerpVectors(a.hand, b.hand, k);
    p.dir.copy(a.dir).normalize();
    this.turn.setFromUnitVectors(p.dir, this.from.copy(b.dir).normalize());
    p.dir.applyQuaternion(new Quaternion().slerp(this.turn, k));
    if (this.dip) p.dir.applyAxisAngle(LEFT, this.dip * smoothstep(0.44, CONTACT, t) * (1 - smoothstep(0.72, 1, t)));
    p.hand.addScaledVector(p.dir, shudder * 0.02);
    p.grip = lerp(a.grip, b.grip, k);
    p.twist = lerp(a.twist, b.twist, k) - shudder * 0.05;
    p.lean = lerp(a.lean, b.lean, k);
    p.drop = lerp(a.drop, b.drop, k);
    // The blade leads: level round the body, or over the top and down.
    if (this.style === 'side') p.edge.set(p.dir.z, 0, -p.dir.x).normalize();
    else p.edge.set(0, -p.dir.z, p.dir.y).normalize();
  }
}
