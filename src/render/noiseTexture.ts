import { DataTexture, NearestFilter, RepeatWrapping, RGBAFormat } from 'three';
import { createRng } from '../core/random';

/**
 * Random values for shader noise. Each texel also holds its three neighbours, so the shader
 * gets all four corners of a noise cell from one read and blends them at full precision.
 */
export function createNoiseTexture(size = 256): DataTexture {
  const rng = createRng(9176);
  const values = Uint8Array.from({ length: size * size }, () => Math.floor(rng() * 256));
  const at = (x: number, y: number) => values[(y % size) * size + (x % size)];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) data.set([at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)], (y * size + x) * 4);
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.magFilter = texture.minFilter = NearestFilter;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
