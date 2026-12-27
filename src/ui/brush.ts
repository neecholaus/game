import { createRng } from '../core/random';

/** A band of dry paint laid round a circle, as a stiff brush leaves it: many hairs, each starting, stopping and thinning by itself. */
export interface Band {
  /** Radii of its edges, and where it starts and ends, clockwise from the top. */
  inner: number; outer: number; from: number; to: number;
  /** Red, green and blue, 0 to 255, and how thick it lies, 0 to 1. */
  color: readonly [number, number, number]; cover: number;
  /** How far the hairs stray past the ends, in pixels, and the share of the band left bare in streaks. */
  ragged: number; bare: number;
  seed: number;
}

/** The middle of the canvas is the middle of the circle. The same seed always paints the same strokes. */
export function brushRound(c: CanvasRenderingContext2D, b: Band): void {
  const rng = createRng(b.seed), [r, g, blue] = b.color;
  c.lineCap = 'butt';
  // Paint gathers in some hairs and is missing from others, changing slowly across the brush.
  let load = rng();
  for (let at = b.inner; at < b.outer; at += 0.8 + rng() * 0.8) {
    load = Math.min(1, Math.max(0, load + (rng() - 0.5) * 0.6));
    const edge = Math.min(1, (at - b.inner + 1.5) / 5, (b.outer - at + 1.5) / 5), stray = () => ((rng() + rng() - 0.75) * b.ragged) / at;
    const start = b.from - stray(), end = b.to + stray(), alpha = b.cover * (0.62 + 0.38 * load) * (0.45 + 0.55 * edge);
    let t = start;
    while (t < end) {
      // Now and then a hair lifts off and touches down again.
      const long = (0.12 + rng() * 0.5) * Math.max(0.3, end - start), stop = Math.min(end, t + long), dry = rng() < b.bare;
      c.strokeStyle = `rgb(${r} ${g} ${blue} / ${(alpha * (dry ? 0.25 : 1)).toFixed(3)})`;
      c.lineWidth = 1 + rng() * 1.1;
      c.beginPath();
      // A little out of round, so no edge is quite true.
      c.arc((rng() - 0.5) * 1.2, (rng() - 0.5) * 1.2, at, t - Math.PI / 2, stop - Math.PI / 2 + 0.004);
      c.stroke();
      t = stop;
    }
  }
}

type Rgb = readonly [number, number, number];
/** A slow wander about nothing, up to 1 either way, the same each time for the same seed. */
function wander(seed: number): (t: number) => number {
  const rng = createRng(seed), waves = Array.from({ length: 5 }, (_, i) => ({ f: 1.7 * 1.9 ** i, p: rng() * 6.28, a: 0.75 ** i }));
  return (t) => waves.reduce((sum, w) => sum + Math.sin(t * w.f + w.p) * w.a, 0) / 2.4;
}

/** A flat wash over part of a ring, its edges wavering by a few pixels as if cut in by hand. */
export function washRound(c: CanvasRenderingContext2D, b: { inner: number; outer: number; from: number; to: number; fill: string | CanvasGradient; rough: number; seed: number }): void {
  const w = wander(b.seed), whole = b.to - b.from > 6.28, put = (r: number, a: number) => c.lineTo(Math.sin(a) * r, -Math.cos(a) * r), steps = Math.ceil((b.to - b.from) * 60);
  const edge = (r: number, side: number) => (k: number) => { const a = b.from + (b.to - b.from) * k; put(r + w(a * r * 0.03 + side) * b.rough, a); };
  c.beginPath();
  const out = edge(b.outer, 0), back = edge(b.inner, 40);
  for (let i = 0; i <= steps; i++) out(i / steps);
  if (whole) c.closePath(); else for (let r = b.outer; r > b.inner; r -= 4) put(r, b.to + (w(r * 0.21 + 9) * b.rough * 0.7) / r);
  if (whole) { const last = b.from; c.moveTo(Math.sin(last) * b.inner, -Math.cos(last) * b.inner); }
  for (let i = steps; i >= 0; i--) back(i / steps);
  if (!whole) for (let r = b.inner; r < b.outer; r += 4) put(r, b.from + (w(r * 0.21 + 70) * b.rough * 0.7) / r);
  c.closePath();
  c.fillStyle = b.fill;
  c.fill('evenodd');
}

/** Old stains and rubbed patches, only where there is paint already. */
export function stain(c: CanvasRenderingContext2D, radius: number, count: number, dark: Rgb, light: Rgb, much: number, seed: number): void {
  const rng = createRng(seed);
  c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < count; i++) {
    const a = rng() * 6.283, d = Math.sqrt(rng()) * radius, r = 8 + rng() ** 2 * 60, [red, green, blue] = rng() < 0.55 ? dark : light, x = Math.sin(a) * d, y = Math.cos(a) * d;
    const g = c.createRadialGradient(x, y, 0, x, y, r), k = much * (0.4 + 0.6 * rng());
    g.addColorStop(0, `rgb(${red} ${green} ${blue} / ${k})`); g.addColorStop(0.6, `rgb(${red} ${green} ${blue} / ${k * 0.5})`); g.addColorStop(1, `rgb(${red} ${green} ${blue} / 0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine scratches and specks.
  for (let i = 0; i < count * 3; i++) {
    const a = rng() * 6.283, d = Math.sqrt(rng()) * radius, x = Math.sin(a) * d, y = Math.cos(a) * d, [red, green, blue] = rng() < 0.5 ? dark : light;
    c.fillStyle = `rgb(${red} ${green} ${blue} / ${much * (0.5 + rng())})`;
    c.fillRect(x, y, 0.6 + rng() ** 4 * 14, 0.5 + rng() * 0.9);
  }
  c.globalCompositeOperation = 'source-over';
}

/** One thin, uneven line outward from the middle. */
export function lineOut(c: CanvasRenderingContext2D, a: number, inner: number, outer: number, color: Rgb, cover: number, seed: number): void {
  const w = wander(seed);
  for (let r = inner; r < outer; r += 2) {
    const k = cover * (0.65 + 0.5 * w(r * 0.13)) * Math.min(1, (r - inner) / 14, (outer - r) / 14), x = (r2: number) => a + (w(r2 * 0.05) * 1.1) / r2;
    c.strokeStyle = `rgb(${color.join(' ')} / ${Math.max(0, k).toFixed(3)})`;
    c.lineWidth = 1.1 + 0.5 * w(r * 0.2 + 5);
    c.beginPath(); c.moveTo(Math.sin(x(r)) * r, -Math.cos(x(r)) * r); c.lineTo(Math.sin(x(r + 2.2)) * (r + 2.2), -Math.cos(x(r + 2.2)) * (r + 2.2)); c.stroke();
  }
}

const canvas = (w: number, h: number): CanvasRenderingContext2D => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d')!; };

/** One dry stroke from left to right, thick where the brush came down and streaked where it left, as a picture address. */
export function strokeAcross(w: number, h: number, seed: number): string {
  const c = canvas(w, h), rng = createRng(seed), bow = wander(seed + 1);
  let load = 0.8;
  for (let y = h * 0.1; y < h * 0.9; y += 0.7 + rng() * 0.6) {
    load = Math.min(1, Math.max(0.15, load + (rng() - 0.5) * 0.5));
    const edge = Math.min(1, (y - h * 0.1 + 2) / 9, (h * 0.9 - y + 2) / 9);
    let x = rng() * 16 * (1.4 - edge);
    const end = w * (0.6 + 0.4 * load * edge) - rng() * w * 0.16;
    while (x < end) {
      const stop = Math.min(end, x + 20 + rng() * w * 0.5), along = x / w, dry = rng() < 0.12 + 0.55 * along;
      c.strokeStyle = `rgb(226 221 208 / ${((dry ? 0.12 : 0.5) * (0.5 + 0.5 * load) * (1 - 0.65 * along)).toFixed(3)})`;
      c.lineWidth = 0.8 + rng() * 1.1;
      c.beginPath(); c.moveTo(x, y + bow(x * 0.004) * 3); c.lineTo(stop, y + bow(stop * 0.004) * 3); c.stroke();
      x = stop;
    }
  }
  return c.canvas.toDataURL();
}

/** A mask of print that has been rubbed and scratched: solid, with chips and hairlines missing. */
export function wear(w: number, h: number, seed: number): string {
  const c = canvas(w, h), rng = createRng(seed);
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2200; i++) {
    // Chips gather in patches.
    const px = Math.floor(rng() * 14) * (w / 14) + rng() * 46, py = rng() * h, r = 0.35 + rng() ** 5 * 2;
    c.fillStyle = `rgb(0 0 0 / ${(0.35 + rng() * 0.65).toFixed(2)})`;
    c.beginPath(); c.ellipse(px, py, r * (1 + rng()), r, rng() * 3, 0, 7); c.fill();
  }
  for (let i = 0; i < 46; i++) {
    const x = rng() * w, y = rng() * h, a = -0.35 + rng() * 0.5, long = 20 + rng() * 110;
    c.strokeStyle = `rgb(0 0 0 / ${(0.3 + rng() * 0.5).toFixed(2)})`; c.lineWidth = 0.4 + rng() * 0.9;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long); c.stroke();
  }
  return c.canvas.toDataURL();
}
