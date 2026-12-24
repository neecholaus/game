import { Color, DirectionalLight, Fog, HemisphereLight, Vector3, type Scene } from 'three';
import { CONFIG } from '../config';
import { DEG } from '../core/math';
import { Sky, type SkyLook } from './Sky';

export interface Mood extends SkyLook {
  sun: number; sunPower: number; elevation: number; azimuth: number;
  sky: number; ground: number; ambient: number;
  fog: number; fogNear: number; fogFar: number;
  exposure: number; snowfall: number; wind: number;
}

/** Whole-scene looks. Add one here and it appears in the tuning panel. */
export const MOODS: Record<string, Mood> = {
  lowSun: { sun: 0xffd8b0, sunPower: 4.4, elevation: 23, azimuth: 285, sky: 0x9dbbe2, ground: 0x8c9ab4, ambient: 2.1, fog: 0xb9c0cc, fogNear: 34, fogFar: 178, exposure: 1.02, snowfall: 0.3, wind: 0.8,
    zenith: 0x3f72b5, cloudLit: 0xfff1e0, cloudDark: 0x8393ae, clouds: 0.42, stars: 0, aurora: 0 },
  overcast: { sun: 0xd5deea, sunPower: 1.1, elevation: 55, azimuth: 250, sky: 0xaebccb, ground: 0x7d8894, ambient: 1.9, fog: 0xa4afba, fogNear: 14, fogFar: 120, exposure: 0.8, snowfall: 1, wind: 2,
    zenith: 0x8c98a6, cloudLit: 0xbcc5ce, cloudDark: 0x76828f, clouds: 0.95, stars: 0, aurora: 0 },
  blueHour: { sun: 0xb4cbee, sunPower: 1.5, elevation: 32, azimuth: 60, sky: 0x4c6da3, ground: 0x2c3a55, ambient: 3, fog: 0x4a5f82, fogNear: 18, fogFar: 150, exposure: 1.15, snowfall: 0.45, wind: 0.6,
    zenith: 0x14264a, cloudLit: 0x7488ad, cloudDark: 0x2f4064, clouds: 0.32, stars: 0.5, aurora: 0.35 },
  night: { sun: 0xa9c0ea, sunPower: 1.1, elevation: 38, azimuth: 40, sky: 0x33497a, ground: 0x18223a, ambient: 2.2, fog: 0x1b2842, fogNear: 14, fogFar: 135, exposure: 1.2, snowfall: 0.15, wind: 0.5,
    zenith: 0x050a18, cloudLit: 0x34435f, cloudDark: 0x101828, clouds: 0.18, stars: 1, aurora: 1 },
};

/** Sun, sky light and fog, with a shadow box that follows the player. */
export class Atmosphere {
  mood: Mood = MOODS[CONFIG.atmosphere];
  private sun = new DirectionalLight();
  private skyLight = new HemisphereLight();
  private sky = new Sky();
  private fog = new Fog(0xffffff);
  private toSun = new Vector3();
  private right = new Vector3();
  private up = new Vector3();
  private centre = new Vector3();

  constructor(private scene: Scene) {
    const { shadowSize, shadowRange: r } = CONFIG.render;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 260 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 2.5;
    scene.add(this.sun, this.sun.target, this.skyLight, this.sky.mesh);
    scene.fog = this.fog;
    this.apply(this.mood);
  }

  apply(mood: Mood): void {
    this.mood = mood;
    this.sun.color.set(mood.sun);
    this.sun.intensity = mood.sunPower;
    this.skyLight.color.set(mood.sky);
    this.skyLight.groundColor.set(mood.ground);
    this.skyLight.intensity = mood.ambient;
    this.fog.color.set(mood.fog);
    this.fog.near = mood.fogNear;
    this.fog.far = mood.fogFar;
    this.scene.background = new Color(mood.fog);
    const e = mood.elevation * DEG, a = mood.azimuth * DEG;
    this.toSun.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    this.sky.apply(mood, mood.fog, mood.sun, this.toSun);
    this.right.set(0, 1, 0).cross(this.toSun).normalize();
    this.up.crossVectors(this.toSun, this.right);
  }

  update(focus: Vector3): void {
    // Move the shadow box in whole texels, otherwise shadow edges crawl as you walk.
    const texel = (CONFIG.render.shadowRange * 2) / CONFIG.render.shadowSize;
    const r = Math.round(focus.dot(this.right) / texel) * texel;
    const u = Math.round(focus.dot(this.up) / texel) * texel;
    this.centre.copy(this.toSun).multiplyScalar(focus.dot(this.toSun)).addScaledVector(this.right, r).addScaledVector(this.up, u);
    this.sun.target.position.copy(this.centre);
    this.sun.position.copy(this.centre).addScaledVector(this.toSun, 130);
  }
}
