import { Color } from 'three';
import { CONFIG } from '../config';
import { damp, lerp, smoothstep } from '../core/math';
import { num } from '../game/Save';
import type { Mood } from './Atmosphere';

export type WeatherKind = 'clear' | 'wind' | 'snow' | 'rain' | 'thunder' | 'hush' | 'great' | 'moonlit';

interface Front {
  /** How far cloud closes over the sky, and how much of the light it takes. */
  cover: number; dim: number;
  /** Share of the usual viewing distance left. */
  sight: number;
  wind: number;
  /** Falling snow (1 is steady, 2.5 a blizzard), snow lifted off the ground, and rain. */
  snow: number; drift: number; rain: number;
  /** Lightning strikes a minute. */
  strikes: number;
  /** A clear night under a yellow moon, with only wisps of cloud. */
  moonlit: number;
  /** Shown as it arrives, if anything. */
  notice: string;
}

/** Every kind of weather. `clear` leaves the time of day as it is. */
export const FRONTS: Record<WeatherKind, Front> = {
  clear: { cover: 0, dim: 0, sight: 1, wind: 0, snow: 0, drift: 0, rain: 0, strikes: 0, moonlit: 0, notice: 'The sky is clearing' },
  wind: { cover: 0.35, dim: 0.12, sight: 0.6, wind: 5.5, snow: 1.1, drift: 1.5, rain: 0, strikes: 0, moonlit: 0, notice: 'The wind is picking up' },
  snow: { cover: 1, dim: 0.45, sight: 0.22, wind: 5, snow: 2.57, drift: 1.6, rain: 0, strikes: 0, moonlit: 0, notice: 'A snowstorm is rolling in' },
  rain: { cover: 0.95, dim: 0.4, sight: 0.62, wind: 1.6, snow: 0, drift: 0, rain: 0.7, strikes: 0, moonlit: 0, notice: 'It is starting to rain' },
  thunder: { cover: 1, dim: 0.62, sight: 0.55, wind: 2.8, snow: 0, drift: 0, rain: 1, strikes: 5, moonlit: 0, notice: 'Thunder in the distance' },
  // The great storm, and the dead calm before it. Neither is announced.
  hush: { cover: 0.94, dim: 0.52, sight: 0.8, wind: 0, snow: 0, drift: 0, rain: 0, strikes: 0, moonlit: 0, notice: '' },
  great: { cover: 1, dim: 0.6, sight: 0.13, wind: 7.5, snow: 3.4, drift: 2.4, rain: 0, strikes: 0, moonlit: 0, notice: '' },
  moonlit: { cover: 0, dim: 0, sight: 1.2, wind: 0.3, snow: 0, drift: 0, rain: 0, strikes: 0, moonlit: 1, notice: 'A yellow moon is up' },
};
const YELLOW = new Color(0xffd27a), DEEP = new Color(0x071230);
const STORMS = ['wind', 'snow', 'rain', 'thunder'] as const;
const TINTS = ['sky', 'ground', 'fog', 'zenith', 'cloudLit', 'cloudDark'] as const;

/** Brings storms in over the time of day and clears them again. */
export class Weather {
  /** What is falling and blowing right now, eased between fronts. */
  now: Front = { ...FRONTS.clear };
  kind: WeatherKind = 'clear';
  onChange: (front: Front) => void = () => {};
  /** Lightning, with how far off it is in metres. */
  onStrike: (distance: number) => void = () => {};
  private before: Front = { ...FRONTS.clear };
  private t = 1;
  private seconds = 1;
  private left = this.spell('clear');
  private held = false;
  private untilStrike = 0;
  private gust = 0;
  private time = 0;
  /** Set while something larger than chance decides the weather. */
  script: WeatherKind | null = null;
  /** How far winter has come, from 0. Storms run longer, and rain gives way to snow. */
  depth = 0;
  /** 0 by day to 1 at night, set each frame. */
  night = 0;
  private dark = false;
  private scripted = false;
  /** 1 while the air has gone still. */
  private still = 0;
  private look: Mood | null = null;
  private moon = new Color();
  private tints = Object.fromEntries(TINTS.map((k) => [k, new Color()])) as Record<(typeof TINTS)[number], Color>;

  /** Already in the thick of it, for as long as such weather lasts. */
  begin(kind: WeatherKind): void {
    this.held = this.scripted = false; this.left = this.spell(kind);
    this.kind = kind; this.before = { ...FRONTS[kind] }; this.t = 1; this.untilStrike = 2.5;
  }

  reset(): void {
    this.held = false;
    this.kind = 'clear';
    this.before = { ...FRONTS.clear };
    this.t = 1;
    this.script = null;
    this.scripted = false;
    this.still = 0;
    this.left = this.spell('clear');
  }

  save() { return { kind: this.kind, left: this.left }; }
  load(s: ReturnType<Weather['save']>): void {
    this.kind = s.kind in FRONTS ? s.kind : 'clear';
    this.before = { ...FRONTS[this.kind] };
    this.t = 1;
    this.left = num(s.left);
    this.untilStrike = 6;
    this.scripted = this.kind === 'hush' || this.kind === 'great';
    this.still = this.kind === 'hush' ? 1 : 0;
  }

  /** Bring one in now and keep it, or pass null to let the weather change by itself again. */
  hold(kind: WeatherKind | null): void {
    this.held = kind !== null;
    if (kind) this.change(kind, 6); else this.left = 0;
  }

  change(kind: WeatherKind, seconds = CONFIG.weather.rollIn): void {
    if (kind === this.kind) return;
    const quietly = this.kind === 'moonlit' && kind === 'clear';
    this.kind = kind;
    this.before = { ...this.now };
    this.t = 0;
    this.seconds = seconds;
    this.left = this.spell(kind);
    this.untilStrike = seconds * 0.6 + 2;
    if (!quietly) this.onChange(FRONTS[kind]);
  }

  /** Lay the weather over a look. The same object comes back every time. */
  update(base: Mood, dt: number): Mood {
    this.time += dt;
    if (!this.held && this.script) {
      this.scripted = true;
      // Slow to gather and quick to break.
      if (this.kind !== this.script) this.change(this.script, this.script === 'hush' ? 110 : 35);
    } else if (!this.held && this.scripted) { this.scripted = false; this.change('clear', 90); }
    else if (!this.held && CONFIG.weather.changes) {
      this.left -= dt;
      // A night may turn out a fine one, as it falls or after a storm, and that ends with the dark.
      const dark = this.night > 0.9, fell = dark && !this.dark;
      this.dark = dark;
      if (this.kind === 'moonlit' && this.night < 0.6) this.change('clear');
      else if (fell && this.kind === 'clear' && Math.random() < CONFIG.weather.moonlit) this.change('moonlit');
      else if (this.left <= 0) this.change(this.kind === 'clear' ? this.pick() : dark && this.kind !== 'moonlit' && Math.random() < CONFIG.weather.moonlit ? 'moonlit' : 'clear');
    }
    this.t = Math.min(1, this.t + dt / this.seconds);
    const to = FRONTS[this.kind], k = smoothstep(0, 1, this.t), now = this.now;
    for (const key of Object.keys(to) as (keyof Front)[]) {
      if (key !== 'notice') now[key] = lerp(this.before[key], to[key], k);
    }
    if (now.strikes > 0.5 && (this.untilStrike -= dt) <= 0) {
      this.untilStrike = (60 / now.strikes) * (0.35 + Math.random() * 1.3);
      this.onStrike(180 + Math.random() ** 1.6 * 2600);
    }
    // Storm wind comes in surges.
    this.gust = 0.5 * Math.sin(this.time * 0.43) + 0.3 * Math.sin(this.time * 0.97 + 1) + 0.2 * Math.sin(this.time * 1.9 + 4);

    const look = (this.look = Object.assign(this.look ?? ({} as Mood), base));
    const { cover, sight } = now;
    // Nights are dark enough already, so storms take less from them.
    const air = this.tints.fog.set(base.fog), day = Math.min(1, (0.2126 * air.r + 0.7152 * air.g + 0.0722 * air.b) * 3);
    const dim = now.dim * lerp(0.35, 1, day);
    for (const name of TINTS) {
      const c = this.tints[name].set(base[name]);
      // Drain the colour to a cold grey of the same brightness, then darken it.
      const grey = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, drain = cover * 0.85, dark = 1 - dim;
      c.setRGB(lerp(c.r, grey * 0.93, drain) * dark, lerp(c.g, grey, drain) * dark, lerp(c.b, grey * 1.1, drain) * dark);
      look[name] = c;
    }
    look.sunPower = base.sunPower * (1 - 0.88 * cover);
    look.clouds = lerp(base.clouds, 0.98, cover);
    look.stars = base.stars * (1 - cover);
    look.aurora = base.aurora * (1 - cover);
    look.glow = base.glow * (1 - 0.8 * cover);
    // The moon turns yellow, and gives more light. The cloud draws out into wisps.
    const gold = now.moonlit * base.moon * smoothstep(0.55, 0.2, day);
    look.gold = gold;
    look.sun = this.moon.set(base.sun).lerp(YELLOW, gold);
    look.sunPower *= 1 + 0.7 * gold;
    look.clouds *= 1 - gold;
    look.aurora *= 1 - gold;
    look.stars *= 1 + 0.5 * gold;
    look.zenith = this.tints.zenith.lerp(DEEP, gold * 0.8);
    look.fogNear = base.fogNear * sight * sight;
    look.fogFar = base.fogFar * sight;
    this.still = damp(this.still, this.kind === 'hush' ? 1 : 0, 0.05, dt);
    look.wind = Math.max(base.wind * (1 - 0.85 * this.still), now.wind * (1 + 0.28 * this.gust));
    look.snowfall = now.rain > 0.02 || this.still > 0.3 ? base.snowfall * (1 - this.still) * Math.max(0, 1 - now.rain * 4) : Math.max(base.snowfall, now.snow);
    return look;
  }

  private pick(): WeatherKind {
    const wet = 1 - CONFIG.winter.lessRain * Math.min(1, this.depth), o = CONFIG.weather.odds, odds = { ...o, rain: o.rain * wet, thunder: o.thunder * wet, snow: o.snow + (o.rain + o.thunder) * (1 - wet) };
    let roll = Math.random() * STORMS.reduce((sum, k) => sum + odds[k], 0);
    return STORMS.find((k) => (roll -= odds[k]) <= 0) ?? 'snow';
  }

  private spell(kind: WeatherKind): number {
    const { clearMinutes, stormMinutes, rollIn } = CONFIG.weather;
    if (kind === 'moonlit') return CONFIG.weather.moonlitMinutes * 60 * (0.8 + Math.random() * 0.4);
    return (kind === 'clear' ? clearMinutes * (1 - CONFIG.winter.clearShorter * Math.min(1, this.depth)) : stormMinutes * (1 + CONFIG.winter.stormsLonger * this.depth)) * 60 * (0.6 + Math.random() * 0.8) + rollIn;
  }
}

export type { Front };
