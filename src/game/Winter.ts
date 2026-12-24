import { CONFIG } from '../config';
import { clamp, lerp } from '../core/math';
import { createRng } from '../core/random';
import type { WeatherKind } from '../render/Weather';
import { num } from './Save';

/** The winter closing in: one curve from the first day to the worst of it, and the great storms that come with it. */
export class Winter {
  /** 0 on the first day, 1 by `fullDay`, and a little more for every day after. */
  depth = 0;
  /** Part of a great storm, or null for ordinary weather. `hush` is the warning of it. */
  storm: Extract<WeatherKind, 'hush' | 'great'> | null = null;
  /** Hours into the run that the next one breaks, and how many there have been. */
  next = 0;
  private count = 0;
  private seed = 0;
  /** Asked before a warning begins: whether it had better come another day. */
  waits: () => boolean = () => false;

  reset(seed: number): void {
    this.seed = seed;
    this.count = 0;
    this.depth = 0;
    this.storm = null;
    this.next = this.byDay(this.after(0));
  }

  save() { return { next: this.next, count: this.count }; }
  /** A run from before there was a winter meets its first storm some way ahead. */
  load(s: ReturnType<Winter['save']> | null, hours: number): void {
    this.count = s ? num(s.count) : 0;
    this.next = s ? num(s.next) : this.byDay(hours + this.after(0));
    this.update(hours);
  }

  /** `hours` since the run began. */
  update(hours: number): void {
    const c = CONFIG.winter, days = hours / 24;
    if (!c.enabled) { this.depth = 0; this.storm = null; return; }
    const t = Math.max(0, (days - c.mildDays) / (c.fullDay - 1 - c.mildDays));
    this.depth = t < 1 ? t : 1 + c.creeps * (1 - Math.exp(-(t - 1)));
    const g = c.great;
    if (hours >= this.next + g.lasts) { this.count++; this.next = this.byDay(hours + this.after(this.count)); }
    if (!this.storm && hours >= this.next - g.warns && this.waits()) this.next = this.byDay(hours + g.warns + g.putOff);
    this.storm = hours >= this.next ? 'great' : hours >= this.next - g.warns ? 'hush' : null;
  }

  /** Hours until the next one, the same for the same seed. */
  private after(n: number): number {
    const g = CONFIG.winter.great, rng = createRng((this.seed ^ 0x51ce) + n * 7919);
    return n === 0 ? lerp(g.first[0], g.first[1], rng()) : lerp(g.between[0], g.between[1], rng()) * (1 - 0.25 * clamp(this.depth));
  }

  /** Moved on to an hour when its coming can be seen in the sky. */
  private byDay(hours: number): number {
    const [from, to] = CONFIG.winter.great.breaks, at = (hours + CONFIG.time.startHour) % 24;
    return at < from ? hours + from - at : at > to ? hours + 24 + from - at : hours;
  }

  /** Something at its day-one value, and what it has become. */
  from(early: number, late: number): number { return lerp(early, late, this.depth); }
}
