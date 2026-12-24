import { CONFIG } from '../config';
import { clamp, smoothstep } from '../core/math';
import { num } from '../game/Save';

/** What the weather and the place are doing to him right now. */
export interface Exposure {
  /** 0 by day, 1 in the dead of night. */
  night: number;
  wind: number;
  /** Falling rain and snow, as the weather gives them. */
  rain: number; snow: number;
  /** Snow he is wading through, in metres. */
  depth: number;
  moving: number;
  /** Under a roof, and how warm the room is. */
  roof: boolean; room: number;
  /** Heat from the nearest fire, 0 to 1, and whether he carries a torch. */
  fire: number; torch: boolean;
  /** How far winter has come, from 0, and how hard a great storm is biting: 1 when there is none. */
  winter: number; bitter: number;
  /** Lately eaten. */
  fed: boolean;
}

/** Body heat and wet clothes. Knows nothing about health or how any of it looks. */
export class Cold {
  /** 1 warm through, 0 frozen. */
  heat = 1;
  wet = 0;

  /** 0 comfortable to 1 shaking hard. */
  get shiver(): number { return smoothstep(0.55, 0.12, this.heat); }
  /** Cold enough to be dying of it. */
  get freezing(): boolean { return this.heat < 0.015; }

  update(e: Exposure, dt: number): void {
    const c = CONFIG.cold, warm = clamp(Math.max(e.fire, e.roof ? e.room * 0.6 : 0));
    const wetting = e.roof ? 0 : e.rain / c.rainSoaks + (Math.min(2.5, e.snow) / 2.5) / c.snowSoaks + e.moving * smoothstep(0.3, 0.6, e.depth) / c.wadingSoaks;
    this.wet = clamp(this.wet + (wetting - warm / c.fireDries - (e.roof ? 1 : 0) / c.roofDries) * dt);

    const wind = e.roof ? 0 : clamp((e.wind - 1.4) / 4, 0, 1.25);
    let loss = e.night / (c.nightMinutes * 60) + wind / (c.windMinutes * 60) + this.wet / (c.wetMinutes * 60);
    loss *= (1 + c.wetBites * this.wet) * (e.roof ? c.underRoof : 1) * (1 - 0.25 * e.moving) * (e.fed ? CONFIG.food.chillSlowed : 1) * (1 + CONFIG.winter.colder * e.winter) * (e.roof ? 1 : e.bitter);
    // A still winter's day holds its own against the walk.
    const mild = ((1 - e.night) * (1 - clamp(wind)) * (1 - this.wet)) / (c.dayWarmsMinutes * 60) * (1 - Math.min(1, CONFIG.winter.bleaker * e.winter));
    this.heat = clamp(this.heat + (warm / c.fireWarms + (e.torch ? c.torchWarms : 0) + mild - loss) * dt);
  }

  restore(): void { this.heat = 1; this.wet = 0; }
  save() { return { heat: this.heat, wet: this.wet }; }
  load(s: ReturnType<Cold['save']>): void { this.heat = num(s.heat); this.wet = num(s.wet); }
}
