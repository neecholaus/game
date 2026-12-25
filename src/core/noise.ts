import { createRng } from './random';

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const GX = [1, -1, 1, -1, 1, -1, 0, 0, 0.7071, -0.7071, 0.7071, -0.7071];
const GY = [1, 1, -1, -1, 0, 0, 1, -1, 0.7071, 0.7071, -0.7071, -0.7071];

/** Seeded 2D simplex noise, returning roughly -1..1. */
export class Noise {
  private perm = new Uint8Array(512);

  constructor(seed: number) {
    const rng = createRng(seed);
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  get(x: number, y: number): number {
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const t = (i + j) * G2;
    const x0 = x - i + t;
    const y0 = y - j + t;
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = 1 - i1;
    const ii = i & 255;
    const jj = j & 255;
    const p = this.perm;
    return 70 * (
      corner(p[ii + p[jj]], x0, y0) +
      corner(p[ii + i1 + p[jj + j1]], x0 - i1 + G2, y0 - j1 + G2) +
      corner(p[ii + 1 + p[jj + 1]], x0 - 1 + 2 * G2, y0 - 1 + 2 * G2)
    );
  }

  /** Layered noise: each octave is twice as fine and half as strong. */
  fbm(x: number, y: number, octaves: number): number {
    let sum = 0, amp = 1, total = 0;
    for (let o = 0; o < octaves; o++) {
      sum += this.get(x + o * 17.3, y - o * 9.1) * amp;
      total += amp;
      amp *= 0.5;
      x *= 2; y *= 2;
    }
    return sum / total;
  }

  /** Sharp-crested noise for mountain spines, 0..1. */
  ridged(x: number, y: number, octaves: number): number {
    let sum = 0, amp = 1, total = 0, prev = 1;
    for (let o = 0; o < octaves; o++) {
      let r = 1 - Math.abs(this.get(x + o * 31.7, y + o * 11.9));
      r *= r;
      sum += r * amp * prev;
      total += amp;
      prev = r;
      amp *= 0.5;
      x *= 2.05; y *= 2.05;
    }
    return sum / total;
  }
}

function corner(hash: number, x: number, y: number): number {
  const t = 0.5 - x * x - y * y;
  if (t < 0) return 0;
  const g = hash % 12;
  return t * t * t * t * (GX[g] * x + GY[g] * y);
}

const lines = new Map<number, Noise>();
/** Smooth seeded wandering between 0 and 1 along a line. */
export function noiseAt(seed: number, x: number): number {
  let n = lines.get(seed);
  if (!n) { if (lines.size > 4) lines.clear(); lines.set(seed, (n = new Noise(seed))); }
  return 0.5 + 0.5 * n.get(x, 3.7);
}
