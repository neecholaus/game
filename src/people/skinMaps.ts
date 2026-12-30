import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { benches } from '../workshop/workshop';
import { FACE_NAMES } from './deadFaces';
import { SKIN_SIZE } from './deadSkin';

const blank = (fill: number[]): DataArrayTexture => { const t = new DataArrayTexture(new Uint8Array(FACE_NAMES.flatMap(() => fill)), 1, 1, FACE_NAMES.length); t.needsUpdate = true; return t; };
/** Every painted face of the dead, one to a layer. Plain until they have been painted. */
export const skinMaps = { uSkin: { value: blank([110, 105, 95, 40]) }, uSkinTilt: { value: blank([128, 128, 0, 255]) } };

/** Painted in the workshop, once, however many wear them. */
export async function prepareSkins(): Promise<void> {
  const made = await Promise.all(FACE_NAMES.map((name) => benches.faces.ask('skin', name))), one = SKIN_SIZE * SKIN_SIZE * 4;
  const whole = (part: 'color' | 'tilt') => {
    const all = new Uint8Array(one * made.length);
    made.forEach((m, i) => all.set(m[part], i * one));
    const t = new DataArrayTexture(all, SKIN_SIZE, SKIN_SIZE, made.length);
    t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.wrapS = RepeatWrapping; t.generateMipmaps = true; t.anisotropy = 4;
    if (part === 'color') t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  skinMaps.uSkin.value = whole('color'); skinMaps.uSkinTilt.value = whole('tilt');
}
