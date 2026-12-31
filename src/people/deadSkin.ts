import { clamp, lerp, smoothstep } from '../core/math';
import { createRng } from '../core/random';
import { EYE, FACES, MOUTH, NOSE, type FaceName } from './deadFaces';

/** Points each way in a painted face. */
export const SKIN_SIZE = 512;
/** The painting goes right round the head, with most room given to the front. The same sums are in clothMaterial.ts. */
export const WRAP = { z: -0.005, low: 1.49, high: 0.32, round: 0.085 };

type RGB = [number, number, number];
const rgb = (hex: number): RGB => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const RAW = rgb(0x8a2a20), DARK = rgb(0x0d0908), STAIN = rgb(0x5e4d38), BLOOD = rgb(0x740c08), HIDE = rgb(0x5f6256), WHITE = rgb(0x9c9a86), RED = rgb(0x7a3a2c), IRIS = rgb(0xc4ccc8);

const LUT = (() => { const r = createRng(991), t = new Float32Array(4096); for (let i = 0; i < 4096; i++) t[i] = r(); return t; })();
const at3 = (x: number, y: number, z: number) => LUT[(x * 73 + y * 179 + z * 283) & 4095];
/** Smooth noise from 0 to 1. In three dimensions, so that it meets itself round the back. */
function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = x - i, b = y - j, c = z - k;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  const e = (jj: number, kk: number) => { const l = at3(i, jj, kk); return l + (at3(i + 1, jj, kk) - l) * a; };
  const n = e(j, k), f = e(j, k + 1);
  return lerp(n + (e(j + 1, k) - n) * b, f + (e(j + 1, k + 1) - f) * b, c);
}
const fbm = (x: number, y: number, z: number) => noise(x, y, z) * 0.55 + noise(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.29 + noise(x * 4.3, y * 4.3 + 3, z * 4.3) * 0.16;

/** One painted skull: colour with how wet it is, and how the fine detail tilts the surface. Kept to a few big shapes, so that it reads at a glance: bone, dark holes, a chunk or two of flesh, and red blood down from the crown. */
export function paintSkin(name: FaceName): { color: Uint8Array; tilt: Uint8Array } {
  const f = FACES[name], N = SKIN_SIZE, color = new Uint8Array(N * N * 4), tilt = new Uint8Array(N * N * 4), height = new Float32Array(N * N), rng = createRng(name.charCodeAt(0) * 31 + name.length);
  const bone = rgb(f.bone), side = (n: number) => (rng() - 0.5) * 2 * n;
  const eyeAt = Math.atan2(EYE.x, EYE.z + EYE.r - WRAP.z) * WRAP.round, gaze = [side(0.002), side(0.001), side(0.002), side(0.001)];
  // Runs of blood spread evenly round the front, each stopping somewhere of its own.
  const runs = Array.from({ length: f.blood }, (_, i) => ({ s: ((i + 0.5) / f.blood - 0.5) * 0.25 + side(0.012), wide: 0.002 + rng() ** 2 * 0.0095, end: 1.6 + rng() ** 1.3 * 0.12 }));
  if (f.split) runs.push({ s: 0.034, wide: 0.014, end: 1.6 });
  const c: RGB = [0, 0, 0], mix = (to: RGB, k: number) => { if (k > 0) for (let i = 0; i < 3; i++) c[i] += (to[i] - c[i]) * Math.min(k, 1); };
  for (let v = 0, n = 0; v < N; v++) for (let u = 0; u < N; u++, n++) {
    const round = 2 * Math.asin(clamp(((u + 0.5) / N) * 2 - 1, -1, 1)), s = round * WRAP.round, y = WRAP.low + ((v + 0.5) / N) * WRAP.high, off = Math.abs(s);
    const x = Math.sin(round) * WRAP.round, z = Math.cos(round) * WRAP.round;
    const broad = fbm(x * 18 + 3, y * 18, z * 18), mid = fbm(x * 60, y * 60, z * 60 + 9), fine = noise(x * 420, y * 420, z * 420);
    let h = (fine - 0.5) * 0.0001 + (mid - 0.5) * 0.0006, wet = 0.2;
    const shade = 0.92 + 0.16 * mid;
    c[0] = bone[0] * shade; c[1] = bone[1] * shade; c[2] = bone[2] * shade;
    const el = Math.hypot(s - eyeAt, y - EYE.y), er = Math.hypot(s + eyeAt, y - EYE.y), eye = Math.min(el, er), lip = Math.hypot(Math.max(0, off - f.mouth * 0.95), (y - MOUTH.y) * 1.05);
    // Bone is stained in its hollows: temples, under the cheekbones, and round every hole.
    const hollow = (hs: number, hy: number, rs: number, ry: number) => 1 - smoothstep(0.25, 1, Math.hypot((off - hs) / rs, (y - hy) / ry));
    mix(STAIN, smoothstep(0.45, 0.75, broad) * 0.35);
    mix(STAIN, hollow(0.08, 1.622, 0.036, 0.034) * 0.9); mix(STAIN, hollow(0.1, 1.7, 0.034, 0.03) * 0.65);
    mix(STAIN, (1 - smoothstep(0.018, 0.034, eye)) * 0.6); mix(STAIN, (1 - smoothstep(0.012, 0.026, lip)) * 0.6);
    // The neck is meat, up to where the jaw starts.
    const neck = 1 - smoothstep(-0.006, 0.006, y - lerp(1.552, 1.605, smoothstep(0.1, 0.15, off)) + (mid - 0.5) * 0.012), cord = noise(x * 190 + mid * 3, y * 34, z * 190);
    const meat = (k: number, light = 1) => { const m = (0.55 + 0.4 * cord) * light; mix([RAW[0] * m, RAW[1] * m, RAW[2] * m], k); h += (cord * 0.0012 - 0.0004) * k; wet = Math.max(wet, k * 0.6); };
    if (neck > 0) meat(neck, 0.8);
    for (const t of f.chunks) {
      const co = Math.cos(t.turn ?? 0), si = Math.sin(t.turn ?? 0), ds = s - t.at[0], dy = y - t.at[1];
      const d = Math.hypot((ds * co + dy * si) / t.size[0], (dy * co - ds * si) / t.size[1]) + (mid - 0.5) * 0.6;
      if (d > 1.5) continue;
      mix(BLOOD, (1 - smoothstep(0.95, 1.3, d)) * 0.6);
      const inside = 1 - smoothstep(0.92, 1, d);
      if (inside <= 0) continue;
      meat(inside);
      // Skin on top of the meat, short of its edge.
      if (t.of === 'skin') { const k = 1 - smoothstep(0.7, 0.78, d); mix([HIDE[0] * shade, HIDE[1] * shade, HIDE[2] * shade], k); wet = lerp(wet, 0.14, k); h += k * 0.0012; }
    }
    // Blood over the crown and down from it, and a little out of the mouth.
    const wander = (noise(3, y * 26, 7) - 0.5) * 0.012 + (mid - 0.5) * 0.004;
    let blood = smoothstep(1.738, 1.752, y + (broad - 0.5) * 0.09);
    for (const r of runs) {
      // Round at the end, a little fatter there, as a drop is.
      const over = Math.max(0, r.end - y), w = r.wide * (1 + (mid - 0.5) * 1.3) * (0.75 + 0.45 * (1 - smoothstep(0, 0.02, y - r.end)) + 0.8 * smoothstep(1.715, 1.75, y));
      blood = Math.max(blood, 1 - smoothstep(w * 0.55, w, Math.hypot(s - r.s + wander, over)));
    }
    // Down the chin in one stain, breaking up as it goes.
    blood = Math.max(blood, (1 - smoothstep(f.mouth * 0.5, f.mouth * 1.1, Math.abs(s + wander))) * smoothstep(0.35, 0.6, broad + (y - 1.572) * 9) * smoothstep(1.55, 1.56, y) * (1 - smoothstep(MOUTH.y, 1.615, y)));
    if (blood > 0) { const k = 0.35 + 0.95 * mid; mix([BLOOD[0] * k, BLOOD[1] * k, BLOOD[2] * k], blood * 0.92); h += blood * 0.0004; wet = Math.max(wet, blood * 0.55); }
    // The holes, over everything: split, nose, mouth and sockets.
    const hole = (k: number) => { if (k > 0) { mix(DARK, k); wet = lerp(wet, 0.1, k); h *= 1 - k; } };
    if (f.split) hole(1 - smoothstep(0.75, 1, Math.hypot((s - 0.03 - (1.73 - y) * 0.08) / 0.0105, (y - 1.735) / 0.062) + (mid - 0.5) * 0.4));
    hole(1 - smoothstep(0.8, 1, Math.hypot((off - 0.0045 + (y - NOSE.y) * 0.25) / 0.0066, (y - NOSE.y) / NOSE.high)));
    hole((1 - smoothstep(0.0125, 0.0145, lip)) * 0.95);
    hole(1 - smoothstep(0.0165, 0.0205, eye));
    // Eyes deep in the dark, clouded and dim.
    for (const [i, d, dx] of [[0, el, s - eyeAt], [1, er, s + eyeAt]] as const) {
      const r = EYE.r, ball = 1 - smoothstep(r * 0.66, r * 0.8, d);
      if (f.eyes[i] === 'gone' || ball <= 0) continue;
      const g = Math.hypot(dx - gaze[i * 2], y - EYE.y - gaze[i * 2 + 1] + 0.001);
      mix(f.eyes[i] === 'red' ? RED : WHITE, ball);
      mix(IRIS, (1 - smoothstep(0.002, 0.0055, g)) * 0.9);
      // Shaded from above, and all round its edge.
      mix(DARK, ball * Math.max(smoothstep(r * 0.2, r * 0.7, d) * 0.85, smoothstep(-0.001, 0.0045, y - EYE.y) * 0.85));
      wet = lerp(wet, 1, ball);
    }
    height[n] = h;
    for (let i = 0; i < 3; i++) color[n * 4 + i] = clamp(c[i]) * 255;
    color[n * 4 + 3] = clamp(wet) * 255;
  }
  // How steeply it rises, in metres a metre, from -2 to 2.
  const dy = WRAP.high / N;
  for (let v = 0, n = 0; v < N; v++) for (let u = 0; u < N; u++, n++) {
    const l = v * N + ((u + N - 1) % N), r = v * N + ((u + 1) % N), d = Math.max(0, v - 1) * N + u, t = Math.min(N - 1, v + 1) * N + u, q = ((u + 0.5) / N) * 2 - 1, ds = (2 / Math.sqrt(Math.max(1 - q * q, 0.05))) * (2 / N) * WRAP.round;
    tilt[n * 4] = clamp(((height[r] - height[l]) / (2 * ds)) * 0.25 + 0.5) * 255;
    tilt[n * 4 + 1] = clamp(((height[t] - height[d]) / (2 * dy)) * 0.25 + 0.5) * 255;
    tilt[n * 4 + 3] = 255;
  }
  return { color, tilt };
}
