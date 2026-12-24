import { Color } from 'three';
import { CONFIG } from '../config';
import { lerp, smoothstep } from '../core/math';
import { num } from '../game/Save';
import { MOODS, type Mood } from './Atmosphere';

/** The look at each hour. Between two entries everything blends. Tweak a mood in Atmosphere.ts, or its hour here. */
const HOURS: [number, string][] = [
  [0, 'night'], [5.2, 'night'], [6.3, 'dusk'], [7.4, 'dawn'], [9.2, 'lowSun'],
  [13, 'noon'], [16.6, 'lowSun'], [18.5, 'sunset'], [19.7, 'dusk'], [21, 'night'], [24, 'night'],
];

const TINTS = ['sun', 'sky', 'ground', 'fog', 'zenith', 'cloudLit', 'cloudDark', 'afterglow'] as const;
type Tint = (typeof TINTS)[number];

/** Keeps the time of day, moves the sun and moon, and mixes the look to match. */
export class DayCycle {
  /** 0 to 24. */
  hour = CONFIG.time.startHour;
  /** Hours that winter has taken from each end of the day. */
  shorter = 0;
  /** Counts up at midnight, from 1. */
  day = 1;
  private tints = new Map(HOURS.map(([, name]) => [name, Object.fromEntries(TINTS.map((k) => [k, new Color(MOODS[name][k])])) as Record<Tint, Color>]));
  private mix = Object.fromEntries(TINTS.map((k) => [k, new Color()])) as Record<Tint, Color>;
  private look: Mood = { ...MOODS.night, ...this.mix };

  reset(): void { this.hour = CONFIG.time.startHour; this.day = 1; }
  save() { return { hour: this.hour, day: this.day }; }
  load(s: ReturnType<DayCycle['save']>): void { this.hour = num(s.hour); this.day = num(s.day); }
  /** The hour on a day of the usual length that has this one's light. */
  private get lightHour(): number {
    const { sunrise, sunset } = CONFIG.time, up = sunrise + this.shorter, down = sunset - this.shorter, h = this.hour;
    if (h >= up && h <= down) return sunrise + ((h - up) / (down - up)) * (sunset - sunrise);
    const night = 24 - (down - up), since = h > down ? h - down : h + 24 - down;
    return (sunset + (since / night) * (24 - sunset + sunrise)) % 24;
  }
  /** 0 in daylight, 1 at night, with an hour or so between. */
  get night(): number { const { sunrise, sunset } = CONFIG.time, h = this.lightHour; return 1 - smoothstep(sunrise - 0.7, sunrise + 1.3, h) * (1 - smoothstep(sunset - 0.8, sunset + 1.8, h)); }
  /** Hours since the run began. */
  get lasted(): number { return (this.day - 1) * 24 + this.hour - CONFIG.time.startHour; }

  /** Move time on and return how everything should look now. The same object is reused each time. */
  update(dt: number): Mood {
    this.hour += (dt * 24) / (CONFIG.time.dayMinutes * 60);
    while (this.hour >= 24) { this.hour -= 24; this.day++; }

    const hour = this.lightHour, next = Math.max(1, HOURS.findIndex(([h]) => h > hour));
    const [h0, from] = HOURS[next - 1], [h1, to] = HOURS[next];
    const t = smoothstep(h0, h1, hour);
    const a = MOODS[from], b = MOODS[to], look = this.look;
    for (const k of Object.keys(a) as (keyof Mood)[]) {
      if (typeof a[k] === 'number' && !(TINTS as readonly string[]).includes(k)) (look[k] as number) = lerp(a[k] as number, b[k] as number, t);
    }
    for (const k of TINTS) this.mix[k].copy(this.tints.get(from)![k]).lerp(this.tints.get(to)![k], t);
    this.placeSun(look);
    return look;
  }

  /** A low winter arc: up in the south-east, over the south, down in the south-west. The moon takes over at night. */
  private placeSun(look: Mood): void {
    const { sunrise, sunset, sunHeight, moonHeight, swing } = CONFIG.time;
    const daylight = sunset - sunrise;
    const since = this.lightHour - sunrise;
    const up = since >= 0 && since < daylight;
    // Share of its path covered. The sun's goes on below 0 and past 1, so its glow lingers in the right place.
    const sunAt = since > daylight / 2 + 12 ? (since - 24) / daylight : since / daylight;
    const share = up ? sunAt : ((since + 24 - daylight) % 24) / (24 - daylight);
    look.moon = up ? 0 : 1;
    look.azimuth = lerp(swing, -swing, share);
    look.elevation = Math.sin(Math.PI * share) * (up ? sunHeight : moonHeight);
    look.glowFrom = lerp(swing, -swing, Math.max(-0.12, Math.min(1.12, sunAt)));
  }
}
