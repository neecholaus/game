import { Vector2, Vector3, Vector4 } from 'three';
import { CONFIG } from '../config';
import { shelterUniforms } from './shelterLight';
import { createLayeredNoise, createNoiseTexture } from './noiseTexture';

/** Values shared by every custom shader. Update once per frame, read everywhere. */
export const shared = {
  ...shelterUniforms,
  uNoise: { value: createNoiseTexture() },
  uLayered: { value: createLayeredNoise() },
  uTime: { value: 0 },
  /** Strength of the painted look, 0 to 1. See paint.ts. */
  uPaint: { value: CONFIG.paint },
  /** The same for trees, rocks and buildings. */
  uPaintWorld: { value: CONFIG.paintWorld },
  /** How far faces are blurred. See faceBlur.ts. */
  uFaceBlur: { value: CONFIG.faceBlur },
  uWind: { value: 1 },
  /** How far the wind has carried things so far: wind added up over time, so a change in it never makes them jump. */
  uBlown: { value: 0 },
  /** Lightning, 0 to 1. */
  uFlash: { value: 0 },
  /** The last tree struck: x, z, time, strength. */
  uHit: { value: new Vector4(0, 0, -100, 0) },
  /** The prop the axe would strike: x, z, brightness. */
  uMark: { value: new Vector4() },
  /** What detail is measured from: x, z, and how much nearer everything counts as, upside down. */
  uDetail: { value: new Vector3(0, 0, 1) },
  /** Player's chest in view space, used to fade trees that block the view. */
  uPlayerView: { value: new Vector3(0, 0, -20) },
  /** Radius of the see-through window: fully clear, and where it ends. */
  uWindow: { value: new Vector2(CONFIG.camera.windowInner, CONFIG.camera.windowOuter) },
};
