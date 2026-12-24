import { Color, type ColorRepresentation, DirectionalLight, Fog, HemisphereLight, Vector3, type Scene } from 'three';
import { CONFIG } from '../config';
import { DEG, smoothstep } from '../core/math';
import { Sky, type SkyLook } from './Sky';
import { shared } from './uniforms';

export interface Mood extends SkyLook {
  sun: ColorRepresentation; sunPower: number; elevation: number; azimuth: number;
  sky: ColorRepresentation; ground: ColorRepresentation; ambient: number;
  fog: ColorRepresentation; fogNear: number; fogFar: number;
  exposure: number; snowfall: number; wind: number;
}

/** Whole-scene looks. Add one here and it appears in the tuning panel. DayCycle.ts says which hour each belongs to. */
export const MOODS: Record<string, Mood> = {
  dawn: { sun: 0xffb08c, sunPower: 3, elevation: 7, azimuth: 70, sky: 0x8d9fd0, ground: 0x7d7f9e, ambient: 2.1, fog: 0xb3a3b4, fogNear: 22, fogFar: 160, exposure: 1.02, snowfall: 0.2, wind: 0.4,
    zenith: 0x33538f, cloudLit: 0xffc3b0, cloudDark: 0x6d6f95, clouds: 0.4, stars: 0.05, aurora: 0, moon: 0, afterglow: 0xff8a6a, glow: 0.55, glowFrom: 70 },
  lowSun: { sun: 0xffd8b0, sunPower: 4.4, elevation: 23, azimuth: 285, sky: 0x9dbbe2, ground: 0x8c9ab4, ambient: 2.1, fog: 0xb9c0cc, fogNear: 34, fogFar: 178, exposure: 1.02, snowfall: 0.3, wind: 0.8,
    zenith: 0x3f72b5, cloudLit: 0xfff1e0, cloudDark: 0x8393ae, clouds: 0.42, stars: 0, aurora: 0, moon: 0, afterglow: 0xffc890, glow: 0, glowFrom: 285 },
  noon: { sun: 0xffeed8, sunPower: 4.7, elevation: 28, azimuth: 0, sky: 0xa6c4ea, ground: 0x97a6be, ambient: 2.15, fog: 0xbcc8d6, fogNear: 40, fogFar: 185, exposure: 0.98, snowfall: 0.2, wind: 1,
    zenith: 0x3a75c0, cloudLit: 0xffffff, cloudDark: 0x8fa0b8, clouds: 0.38, stars: 0, aurora: 0, moon: 0, afterglow: 0xffc890, glow: 0, glowFrom: 0 },
  sunset: { sun: 0xff9a5c, sunPower: 3.6, elevation: 6, azimuth: 290, sky: 0x8494c6, ground: 0x7c7690, ambient: 1.9, fog: 0xb89a98, fogNear: 26, fogFar: 165, exposure: 1.02, snowfall: 0.2, wind: 0.7,
    zenith: 0x34508c, cloudLit: 0xffa878, cloudDark: 0x66607f, clouds: 0.42, stars: 0, aurora: 0, moon: 0, afterglow: 0xff7a38, glow: 0.9, glowFrom: 290 },
  dusk: { sun: 0xa9c0ea, sunPower: 0.7, elevation: 8, azimuth: 60, sky: 0x5570ab, ground: 0x343f60, ambient: 2.6, fog: 0x4f5c80, fogNear: 18, fogFar: 150, exposure: 1.1, snowfall: 0.2, wind: 0.6,
    zenith: 0x14254c, cloudLit: 0x8d83a6, cloudDark: 0x363f62, clouds: 0.32, stars: 0.35, aurora: 0.1, moon: 1, afterglow: 0xe0683c, glow: 0.4, glowFrom: 285 },
  overcast: { sun: 0xd5deea, sunPower: 1.1, elevation: 55, azimuth: 250, sky: 0xaebccb, ground: 0x7d8894, ambient: 1.9, fog: 0xa4afba, fogNear: 14, fogFar: 120, exposure: 0.8, snowfall: 1, wind: 2,
    zenith: 0x8c98a6, cloudLit: 0xbcc5ce, cloudDark: 0x76828f, clouds: 0.95, stars: 0, aurora: 0, moon: 0, afterglow: 0xffc890, glow: 0, glowFrom: 250 },
  blueHour: { sun: 0xb4cbee, sunPower: 1.5, elevation: 32, azimuth: 60, sky: 0x4c6da3, ground: 0x2c3a55, ambient: 3, fog: 0x4a5f82, fogNear: 18, fogFar: 150, exposure: 1.15, snowfall: 0.45, wind: 0.6,
    zenith: 0x14264a, cloudLit: 0x7488ad, cloudDark: 0x2f4064, clouds: 0.32, stars: 0.5, aurora: 0.35, moon: 1, afterglow: 0xe0683c, glow: 0, glowFrom: 285 },
  night: { sun: 0xa9c0ea, sunPower: 1.1, elevation: 38, azimuth: 40, sky: 0x33497a, ground: 0x18223a, ambient: 2.2, fog: 0x1b2842, fogNear: 14, fogFar: 135, exposure: 1.2, snowfall: 0.15, wind: 0.5,
    zenith: 0x050a18, cloudLit: 0x34435f, cloudDark: 0x101828, clouds: 0.18, stars: 1, aurora: 1, moon: 1, afterglow: 0xe0683c, glow: 0, glowFrom: 285 },
};

const FLASH = new Color(0.55, 0.62, 0.9);

/** Lower than this and shadows would stretch right out of the shadow map. */
const LOWEST_LIGHT = 5;
/** The light turns in steps this big, because shadow edges would shimmer if it turned every frame. */
const TURN_STEP = Math.cos(0.1 * DEG);

/** Sun, sky light and fog, with a shadow box that follows the player. */
export class Atmosphere {
  mood: Mood = MOODS.lowSun;
  private sun = new DirectionalLight();
  private skyLight = new HemisphereLight();
  private sky = new Sky();
  private fog = new Fog(0xffffff);
  /** Where the light comes from, and where the sun or moon really is. */
  private toSun = new Vector3();
  private toDisc = new Vector3();
  private wanted = new Vector3();
  private backdrop = new Color();
  private right = new Vector3();
  private up = new Vector3();
  private centre = new Vector3();

  constructor(scene: Scene) {
    const { shadowSize, shadowRange: r } = CONFIG.render;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 260 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 2.5;
    scene.add(this.sun, this.sun.target, this.skyLight, this.sky.mesh);
    scene.fog = this.fog;
    scene.background = this.backdrop;
    this.apply(this.mood);
  }

  apply(mood: Mood): void {
    this.mood = mood;
    this.sun.color.set(mood.sun);
    // Sun and moon change places on the horizon, where neither gives any light.
    const risen = smoothstep(-0.5, 7, mood.elevation);
    this.sun.intensity = mood.sunPower * risen;
    this.skyLight.color.set(mood.sky);
    this.skyLight.groundColor.set(mood.ground);
    this.skyLight.intensity = mood.ambient;
    this.fog.color.set(mood.fog);
    this.fog.near = mood.fogNear;
    this.fog.far = mood.fogFar;
    this.backdrop.set(mood.fog);
    direction(mood.azimuth, mood.elevation, this.toDisc);
    this.sky.apply(mood, mood.fog, mood.sun, this.toDisc, risen, direction(mood.glowFrom, 0, this.wanted));
    direction(mood.azimuth, Math.max(LOWEST_LIGHT, mood.elevation), this.wanted);
    if (this.wanted.dot(this.toSun) > TURN_STEP) return;
    this.toSun.copy(this.wanted);
    this.right.set(0, 1, 0).cross(this.toSun).normalize();
    this.up.crossVectors(this.toSun, this.right);
  }

  update(focus: Vector3): void {
    // Lightning lights the whole scene from the clouds.
    const flash = shared.uFlash.value;
    this.skyLight.intensity = this.mood.ambient + flash * 9;
    this.fog.color.copy(this.backdrop).lerp(FLASH, flash * 0.4);
    // Move the shadow box in whole texels, otherwise shadow edges crawl as you walk.
    const texel = (CONFIG.render.shadowRange * 2) / CONFIG.render.shadowSize;
    const r = Math.round(focus.dot(this.right) / texel) * texel;
    const u = Math.round(focus.dot(this.up) / texel) * texel;
    this.centre.copy(this.toSun).multiplyScalar(focus.dot(this.toSun)).addScaledVector(this.right, r).addScaledVector(this.up, u);
    this.sun.target.position.copy(this.centre);
    this.sun.position.copy(this.centre).addScaledVector(this.toSun, 130);
  }
}

/** 0 is south, 90 east, 180 north. */
function direction(azimuth: number, elevation: number, out: Vector3): Vector3 {
  const e = elevation * DEG, a = azimuth * DEG;
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
}
