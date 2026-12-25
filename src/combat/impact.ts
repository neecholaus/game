import { CONFIG } from '../config';
import { smoothstep } from '../core/math';
import type { FirearmId } from '../gear/firearms';

/** Anything that can strike a blow with weight behind it. */
export type Weapon = 'axe' | 'snowmobile' | FirearmId;

/** What a blow may take off whoever it lands on. */
export interface Takes {
  /** Chance of something coming off, by where it lands. */
  limb: number; head: number; body: number;
  /** Chance of each piece after the first, and how many at most. */
  more: number; most: number;
  /** Chance that a killing shot to the body takes the head too. */
  heads: number;
  /** Goes on until there is nothing left to come off. */
  wrecks: boolean;
  /** From far enough off that only what was hit can go. */
  strict: boolean;
  /** Share of those chances each round has then. */
  each: number;
}

/** How hard a weapon's blow is felt, by whoever takes it and by whoever is watching. */
export const impactOf = (weapon: Weapon) => CONFIG.impact[weapon];

/** What this blow may take. `share` is how much of it landed, 0 to 1, from `metres` off. */
export function takes(weapon: Weapon, share: number, metres: number): Takes {
  const i = CONFIG.impact[weapon], near = weapon === 'shotgun' ? 1 - smoothstep(CONFIG.gore.shotClose, CONFIG.gore.shotFar, metres) : 1, k = near * (weapon === 'shotgun' ? Math.min(1, Math.sqrt(share / CONFIG.gore.shotWhole)) : Math.min(1, share * 1.4));
  // Between the two distances it may go either way, so there is no line to notice.
  const strict = Math.random() < smoothstep(CONFIG.gore.looseWithin, CONFIG.gore.strictBeyond, metres);
  return { strict, each: i.wrecks ? CONFIG.gore.burstLimb : 1, limb: i.limb * k, head: i.head * k, body: i.body * k, more: strict ? 0 : i.more * k, most: i.most, heads: i.heads * k, wrecks: i.wrecks && !strict };
}

/** Holds everything still for an instant as a blow lands: once for a burst, not on every round. */
export class Catch {
  private left = 0;
  private since = 9;
  hold(seconds: number): void {
    if (this.since > CONFIG.gore.burstGap) this.left = Math.max(this.left, seconds);
    this.since = 0;
  }
  /** Takes the real time gone by and gives back how much of it the world should live through. */
  pass(dt: number): number {
    this.since += dt;
    if (this.left <= 0) return dt;
    this.left -= dt;
    return dt * 0.1;
  }
}
