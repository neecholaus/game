import { clamp, lerp, smoothstep } from '../core/math';
import { createRng } from '../core/random';
import { EYE, FACES, MOUTH, type FaceName } from './deadFaces';

/** Points each way in a painted face. */
export const SKIN_SIZE = 512;
/** The painting goes right round the head, with most room given to the front. The same sums are in clothMaterial.ts. */
export const WRAP = { z: -0.005, low: 1.49, high: 0.32, round: 0.085 };

type RGB = [number, number, number];
const rgb = (hex: number): RGB => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const RAW = rgb(0x6e1f1a), DEEP = rgb(0x2c0807), FAT = rgb(0xa88a4e), BONE = rgb(0xb5a683), BLACK = rgb(0x15100f), DRIED = rgb(0x300b08), PUS = rgb(0xaca25a), VEIN = rgb(0x2b2636), WHITE = rgb(0xaea27f), IRIS = rgb(0x9aa09a);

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

/** One painted face: colour with how wet it is, and how the fine detail tilts the surface. */
export function paintSkin(name: FaceName): { color: Uint8Array; tilt: Uint8Array } {
  const f = FACES[name], N = SKIN_SIZE, color = new Uint8Array(N * N * 4), tilt = new Uint8Array(N * N * 4), height = new Float32Array(N * N), rng = createRng(name.charCodeAt(0) * 31 + name.length);
  const pale = rgb(f.skin.pale).map((k) => Math.min(1, k * 1.24)) as RGB, livid = rgb(f.skin.livid), side = (n: number) => (rng() - 0.5) * 2 * n;
  const sores = Array.from({ length: f.skin.sores }, () => ({ s: side(0.13), y: 1.53 + rng() * 0.23, r: 0.0022 + rng() ** 2 * 0.0065, open: rng() < 0.6 }));
  const eyeAt = Math.atan2(EYE.x, EYE.z + EYE.r - WRAP.z) * WRAP.round, gaze = [side(0.004), 0.001 + side(0.0015), side(0.004), 0.001 + side(0.0015)];
  const c: RGB = [0, 0, 0], mix = (to: RGB, k: number) => { if (k > 0) for (let i = 0; i < 3; i++) c[i] += (to[i] - c[i]) * Math.min(k, 1); };
  for (let v = 0, n = 0; v < N; v++) for (let u = 0; u < N; u++, n++) {
    const round = 2 * Math.asin(clamp(((u + 0.5) / N) * 2 - 1, -1, 1)), s = round * WRAP.round, y = WRAP.low + ((v + 0.5) / N) * WRAP.high;
    const x = Math.sin(round) * WRAP.round, z = Math.cos(round) * WRAP.round, front = smoothstep(0.17, 0.1, Math.abs(s));
    const broad = fbm(x * 26 + 3, y * 26, z * 26), mid = fbm(x * 85, y * 85, z * 85 + 9), fine = noise(x * 620, y * 620, z * 620), grit = noise(x * 1300, y * 1300, z * 1300);
    let h = (fine - 0.5) * 0.00035 + (grit - 0.5) * 0.0002 + (mid - 0.5) * 0.0011, wet = 0.12;
    c[0] = pale[0]; c[1] = pale[1]; c[2] = pale[2];
    mix(livid, smoothstep(0.42, 0.68, broad) * 0.85);
    // Blotches, going yellow and green at the edges.
    mix([0.42, 0.42, 0.24], smoothstep(0.5, 0.62, mid) * (1 - smoothstep(0.62, 0.75, mid)) * 0.4);
    const shade = 0.72 + 0.5 * mid + (fine - 0.5) * 0.2;
    c[0] *= shade; c[1] *= shade; c[2] *= shade;
    const el = Math.hypot(s - eyeAt, (y - EYE.y) * 1.1), er = Math.hypot(s + eyeAt, (y - EYE.y) * 1.1), eye = Math.min(el, er), lip = Math.hypot(Math.max(0, Math.abs(s) - f.mouth * 0.95), (y - MOUTH.y) * 1.15);
    // Sunken and bruised round the eyes and mouth.
    mix([0.17, 0.09, 0.12], (1 - smoothstep(0.012, 0.036, eye + (mid - 0.5) * 0.012)) * 0.72);
    mix([0.2, 0.1, 0.1], (1 - smoothstep(0.01, 0.03, lip + (mid - 0.5) * 0.014)) * 0.7);
    // Wrinkles: across the brow, out from the eyes, and down into the mouth.
    const brow = smoothstep(1.695, 1.71, y) * (1 - smoothstep(1.735, 1.755, y)) * front, crease = (wave: number, much: number) => { const k = smoothstep(0.55, 1, Math.sin(wave)) * much; h -= k * 0.0011; const d = 1 - k * 0.42; c[0] *= d; c[1] *= d * 0.95; c[2] *= d * 0.95; };
    if (brow > 0) crease((y + Math.sin(s * 34) * 0.0025 + (mid - 0.5) * 0.007) * 820, brow);
    const inner = el < er ? s - eyeAt : -s - eyeAt;
    if (eye < 0.04 && eye > EYE.r * 0.9) crease(Math.atan2(y - EYE.y, inner) * 15 + mid * 7, (1 - smoothstep(0.022, 0.04, eye)) * 0.8);
    if (lip < 0.03 && y > 1.55) crease(s * 1050 + mid * 8, (1 - smoothstep(0.012, 0.03, lip)));
    // Veins, like roots, standing up under the skin.
    const wx = x * 44 + mid * 2.2, wy = y * 44 + broad * 2, wz = z * 44, ridge = 1 - Math.abs(noise(wx, wy, wz) * 2 - 1), thin = 1 - Math.abs(noise(wx * 2.3 + 4, wy * 2.3, wz * 2.3) * 2 - 1);
    const vein = Math.max(smoothstep(0.9, 0.985, ridge), smoothstep(0.92, 0.99, thin) * 0.7) * f.skin.veins * smoothstep(0.3, 0.55, broad + (eye < 0.05 ? 0.2 : 0));
    mix(VEIN, vein * 0.75); h += vein * 0.0009;
    // Dead stubble, and what is left of a hairline.
    const scalp = smoothstep(1.742, 1.765, y + (1 - front) * 0.06 + (mid - 0.5) * 0.03), jaw = (1 - smoothstep(1.6, 1.625, y - Math.max(0, Math.abs(s) - 0.06) * 0.6)) * smoothstep(1.535, 1.555, y);
    const hairs = smoothstep(0.62, 0.8, noise(x * 1500, y * 420, z * 1500));
    mix(BLACK, hairs * Math.max(scalp * 0.85, jaw * f.skin.stubble * 0.7)); mix(BLACK, scalp * 0.35);
    // Skin coming away in sheets, with a pale curled rim.
    const sheet = fbm(x * 60 + 31, y * 48, z * 60) + (grit - 0.5) * 0.03, line = 0.7 - f.skin.peel * 0.16, off = smoothstep(line, line + 0.012, sheet), rim = smoothstep(line - 0.03, line - 0.004, sheet) * (1 - off);
    if (off > 0) { mix([RAW[0] * (0.7 + mid * 0.5), RAW[1] * 1.3, RAW[2] * 1.3], off * 0.8); h -= off * 0.0013; wet = Math.max(wet, off * 0.5); }
    if (rim > 0) { mix(WHITE, rim * 0.4); h += rim * 0.0009; }
    for (const o of sores) {
      const d = Math.hypot(s - o.s, y - o.y) / o.r + (mid - 0.5) * 0.7;
      if (d > 1.7) continue;
      mix([0.38, 0.1, 0.1], (1 - smoothstep(0.9, 1.7, d)) * 0.75);
      h += (1 - smoothstep(0.3, 1.15, d)) * o.r * 0.42;
      if (o.open) { const pit = 1 - smoothstep(0.35, 0.6, d); mix(DEEP, pit); h -= pit * o.r * 0.6; mix(PUS, smoothstep(0.5, 0.65, d) * (1 - smoothstep(0.75, 0.95, d)) * 0.75); wet = Math.max(wet, 0.8 * (1 - smoothstep(0.6, 1, d))); }
      else mix(PUS, (1 - smoothstep(0.15, 0.6, d)) * 0.85);
    }
    // Old blood, out of the mouth and down the chin, and out of whatever is open above.
    const drip = noise(x * 210 + 5, y * 9, z * 210), smear = fbm(x * 70 + 11, y * 40, z * 70);
    let blood = (1 - smoothstep(0.008, 0.024 + smear * 0.02, lip)) * smoothstep(0.35, 0.6, smear);
    if (y < MOUTH.y) blood = Math.max(blood, (1 - smoothstep(f.mouth * 0.9, f.mouth * 1.25, Math.abs(s))) * smoothstep(0.5, 0.62, drip) * smoothstep(1.49, 1.55, y + drip * 0.03));
    for (const t of f.tears) if (y < t.at[1] && t.shows !== 'rot') blood = Math.max(blood, (1 - smoothstep(t.size[0] * 0.7, t.size[0] * 1.05, Math.abs(s - t.at[0]))) * smoothstep(0.52, 0.64, drip) * (1 - smoothstep(0.02, 0.085, t.at[1] - y)));
    blood *= f.skin.blood;
    mix(DRIED, blood * 0.92); h += blood * 0.0004; wet = Math.max(wet, blood * 0.5);
    for (const t of f.tears) {
      const co = Math.cos(t.turn ?? 0), si = Math.sin(t.turn ?? 0), ds = s - t.at[0], dy = y - t.at[1];
      const d = Math.hypot((ds * co + dy * si) / t.size[0], (dy * co - ds * si) / t.size[1]) + (mid - 0.5) * 0.75 + (noise(x * 300, y * 300, z * 300) - 0.5) * 0.22;
      if (d > 1.5) continue;
      if (t.shows === 'rot') { mix(BLACK, (1 - smoothstep(0.75, 1.3, d)) * 0.93); const crack = 1 - smoothstep(0, 0.09, Math.abs(noise(x * 170, y * 170, z * 170) - 0.5)); mix(RAW, crack * (1 - smoothstep(0.6, 0.95, d)) * 0.9); h -= crack * 0.0012 * (1 - smoothstep(0.7, 1, d)); continue; }
      const inside = 1 - smoothstep(0.9, 0.97, d), edge = smoothstep(0.86, 0.95, d) * (1 - smoothstep(1, 1.12, d));
      mix(DRIED, (1 - smoothstep(1, 1.45, d)) * 0.75);
      if (inside > 0) {
        // Strands of muscle, all lying one way.
        const strand = noise(x * 520 + mid * 5, y * 75, z * 520), deep = 1 - smoothstep(0.1, 0.85, d);
        if (t.shows === 'flesh') { mix([lerp(DEEP[0], RAW[0] * 1.35, strand), lerp(DEEP[1], RAW[1] * 1.2, strand), lerp(DEEP[2], RAW[2] * 1.1, strand)], inside); mix(FAT, inside * smoothstep(0.6, 0.72, mid) * 0.7); h += (strand - 0.7) * 0.0018 * inside; wet = Math.max(wet, inside * 0.9); }
        else if (t.shows === 'bone') { mix(BONE, inside); mix(RAW, inside * (smoothstep(0.55, 0.9, d) + smoothstep(0.52, 0.7, mid) * 0.6)); const crack = 1 - smoothstep(0, 0.035, Math.abs(noise(x * 110, y * 110, z * 110) - 0.5)); mix(DEEP, crack * inside * 0.8); h -= (crack * 0.0008 + 0.0008) * inside; wet = Math.max(wet, inside * 0.4); }
        else { mix(DEEP, inside); mix([0.03, 0.01, 0.01], inside * deep); h -= 0.002 * inside; wet = Math.max(wet * (1 - inside), inside * 0.35); }
      }
      if (edge > 0) { mix(t.shows === 'hole' ? RAW : WHITE, edge * 0.45); h += edge * 0.0015; }
    }
    // The mouth itself, gums and all.
    const gape = 1 - smoothstep(0.0085, 0.0125, lip + (mid - 0.5) * 0.004);
    mix(DEEP, gape); if (gape > 0.5) wet = 0.4;
    // Eyes last, over everything.
    for (const [i, d, dx] of [[0, el, s - eyeAt], [1, er, s + eyeAt]] as const) {
      const kind = f.eyes[i], r = EYE.r;
      if (d > r * 1.35) continue;
      if (kind === 'gone') { mix(DEEP, 1 - smoothstep(r * 0.95, r * 1.3, d + (mid - 0.5) * 0.006)); mix([0.02, 0.008, 0.008], 1 - smoothstep(r * 0.3, r * 0.9, d)); wet = Math.min(wet, 0.15); h = 0; continue; }
      // The lid droops across the top of it, straight and heavy.
      const lidded = 0.0052 - Math.abs(dx) * 0.14 + (mid - 0.5) * 0.002, ball = (1 - smoothstep(r * 0.78, r * 0.9, d)) * (1 - smoothstep(lidded, lidded + 0.0009, y - EYE.y));
      mix(RAW, (1 - smoothstep(r * 0.95, r * 1.3, d)) * (y - EYE.y > lidded + 0.0015 ? 0.25 : 0.7));
      if (ball <= 0) continue;
      const gx = dx - gaze[i * 2], gy = y - EYE.y - gaze[i * 2 + 1], g = Math.hypot(gx, gy), a = Math.atan2(gy, gx);
      const base: RGB = kind === 'red' ? [0.52, 0.2, 0.14] : WHITE;
      mix([base[0] * (0.75 + mid * 0.4), base[1] * (0.75 + mid * 0.4), base[2] * (0.75 + mid * 0.4)], ball);
      // Burst vessels creeping in from the edge.
      mix([0.4, 0.05, 0.04], ball * smoothstep(0.72, 0.95, 1 - Math.abs(noise(a * 5 + 20, d * 260, i * 9) * 2 - 1)) * smoothstep(r * 0.3, r * 0.8, d) * 0.85);
      const iris = 1 - smoothstep(0.0046, 0.0062, g);
      mix(IRIS, iris * 0.95); mix([0.2, 0.22, 0.22], smoothstep(0.0036, 0.005, g) * iris * 0.6);
      mix([0.12, 0.13, 0.13], (1 - smoothstep(0.0016, 0.0024, g)) * (kind === 'red' ? 1 : 0.35));
      mix([0.1, 0.03, 0.03], smoothstep(r * 0.6, r * 0.9, d) * ball * 0.6);
      wet = lerp(wet, 1, ball); h *= 1 - ball;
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
