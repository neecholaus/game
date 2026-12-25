import { DataTexture, DataUtils, HalfFloatType, LinearFilter, NearestFilter, RepeatWrapping, RGBAFormat } from 'three';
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

/** Cells of the layered noise before it repeats, and texels in each. */
export const LAYERED = { cells: 64, texels: 16 };

/**
 * Three layers of noise added together once, here, instead of for every pixel of every picture.
 * Red is the value; green and blue are how steeply it climbs along x and y, per cell.
 */
export function createLayeredNoise(): DataTexture {
  const { cells, texels } = LAYERED, size = cells * texels, rng = createRng(4127), n = 256;
  const values = Float32Array.from({ length: n * n }, () => rng()), sum = new Float32Array(size * size * 3);
  [[1, 0.55], [2, 0.28], [4, 0.17]].forEach(([often, share], layer) => {
    const wrap = cells * often, per = texels / often, off = layer * 71;
    const at = (x: number, y: number) => values[(((y % wrap) + off) & 255) * n + (((x % wrap) + off * 3) & 255)];
    for (let y = 0; y < size; y++) {
      // Texels are read at their middles.
      const fy = (y + 0.5) / per, j = Math.floor(fy), v = fy - j, sv = v * v * (3 - 2 * v), dv = 6 * v * (1 - v);
      for (let x = 0; x < size; x++) {
        const fx = (x + 0.5) / per, i = Math.floor(fx), u = fx - i, su = u * u * (3 - 2 * u), du = 6 * u * (1 - u);
        const a = at(i, j), b = at(i + 1, j) - a, c = at(i, j + 1) - a, k = a + at(i + 1, j + 1) - at(i + 1, j) - at(i, j + 1), o = (y * size + x) * 3;
        sum[o] += share * (a + b * su + c * sv + k * su * sv);
        sum[o + 1] += share * often * du * (b + k * sv);
        sum[o + 2] += share * often * dv * (c + k * su);
      }
    }
  });
  const data = new Uint16Array(size * size * 4);
  for (let i = 0; i < size * size; i++) for (let c = 0; c < 3; c++) data[i * 4 + c] = DataUtils.toHalfFloat(sum[i * 3 + c]);
  const texture = new DataTexture(data, size, size, RGBAFormat, HalfFloatType);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
