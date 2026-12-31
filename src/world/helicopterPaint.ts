import { CanvasTexture, SRGBColorSpace } from 'three';
import { createRng } from '../core/random';

/**
 * Everything on the helicopter wears one picture. Its upper part is the machine seen from the side, which is what the
 * hull, the engine housing and the fin are painted with; below are the door, the cabin, the dials, and plain swatches.
 */
const W = 2048, H = 1024, SIDE = { back: -7.75, foot: 0.5, scale: 185, tall: 600 };
type Box = readonly [x: number, y: number, w: number, h: number];
export const PANELS = { door: [8, 612, 236, 270], quilt: [252, 612, 256, 200], dials: [516, 612, 300, 110], floor: [824, 612, 200, 260], ribs: [1032, 612, 200, 200] } as const satisfies Record<string, Box>;
/** Colour, roughness and metal of the plain parts. */
const SWATCHES = {
  olive: ['#59634f', 0.62, 0.1], orange: ['#a4532a', 0.6, 0.05], black: ['#17191a', 0.7, 0.1], rubber: ['#0f1011', 0.95, 0], steel: ['#6e7375', 0.38, 0.75], dull: ['#3a3e40', 0.55, 0.5], burnt: ['#4a3c33', 0.6, 0.55],
  lining: ['#3d4240', 0.95, 0], web: ['#7a3a26', 0.95, 0], suit: ['#4c5038', 0.95, 0], vest: ['#2b2e27', 0.95, 0], helmet: ['#b9b6a8', 0.35, 0.05], visor: ['#0a0c0e', 0.08, 0.3], glove: ['#26221e', 0.9, 0], lens: ['#dfe6e2', 0.08, 0.2], yellow: ['#b99326', 0.6, 0.05], red: ['#8d2419', 0.6, 0.05],
} as const satisfies Record<string, readonly [string, number, number]>;
export type Swatch = keyof typeof SWATCHES;
const names = Object.keys(SWATCHES) as Swatch[], cell = (n: Swatch): Box => { const i = names.indexOf(n); return [8 + (i % 24) * 40, 960, 32, 32]; };

/** Where a place on its side, or on a panel, or a plain swatch, is in the picture. */
export const sideUV = (z: number, y: number): [number, number] => [((z - SIDE.back) * SIDE.scale) / W, 1 - (SIDE.tall - (y - SIDE.foot) * SIDE.scale) / H];
export const panelUV = (n: keyof typeof PANELS, u: number, v: number): [number, number] => { const [x, y, w, h] = PANELS[n]; return [(x + u * w) / W, 1 - (y + (1 - v) * h) / H]; };
export const swatchUV = (n: Swatch): [number, number] => { const [x, y, w, h] = cell(n); return [(x + w / 2) / W, 1 - (y + h / 2) / H]; };

const canvas = (w: number, h: number): CanvasRenderingContext2D => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d')!; };
type Outline = readonly (readonly [z: number, y: number])[];
/** What is cut out of the hull altogether, for looking and climbing through. The same on both sides. */
export const HOLES: readonly { at: Outline; round: number }[] = [
  { at: [[-0.86, 0.84], [1.38, 0.84], [1.38, 2.24], [-0.86, 2.24]], round: 0.12 }, // the cabin door
  { at: [[1.6, 1.44], [2.4, 1.44], [2.02, 2.17], [1.6, 2.2]], round: 0.07 }, // beside each pilot
  { at: [[2.52, 1.47], [3.4, 1.38], [3.4, 2.7], [2.13, 2.7], [2.13, 2.18]], round: 0.05 }, // the windscreen
  { at: [[2.6, 0.9], [2.98, 1.02], [2.96, 1.2], [2.6, 1.2]], round: 0.06 }, // by the pilots' feet
];

/** Colour, with holes where there is nothing; and how rough and how metal, in green and blue. */
export function paintHelicopter(): { map: CanvasTexture; rough: CanvasTexture } {
  const c = canvas(W, H), r = canvas(W, H), rng = createRng(77), X = (z: number) => (z - SIDE.back) * SIDE.scale, Y = (y: number) => SIDE.tall - (y - SIDE.foot) * SIDE.scale, S = SIDE.scale;
  const matter = (rough: number, metal: number, a = 1) => `rgb(0 ${Math.round(rough * 255)} ${Math.round(metal * 255)} / ${a})`;
  const both = (color: string, rough: number, metal: number, draw: (c: CanvasRenderingContext2D) => void) => { c.fillStyle = c.strokeStyle = color; draw(c); r.fillStyle = r.strokeStyle = matter(rough, metal); draw(r); };
  const path = (k: CanvasRenderingContext2D, at: Outline, round: number, grow = 0) => {
    const mid = at.reduce((s, p) => [s[0] + p[0] / at.length, s[1] + p[1] / at.length], [0, 0]), p = at.map(([z, y]) => [X(z + Math.sign(z - mid[0]) * grow), Y(y + Math.sign(y - mid[1]) * grow)]), n = p.length;
    k.beginPath(); k.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2);
    for (let i = 0; i < n; i++) k.arcTo(p[i][0], p[i][1], p[(i + 1) % n][0], p[(i + 1) % n][1], (round + grow) * S);
    k.closePath();
  };

  // Drab all over, darker beneath, with one worn band of orange down the side and the same on the fin.
  both('#59634f', 0.6, 0.08, (k) => k.fillRect(0, 0, W, SIDE.tall + 4));
  const under = c.createLinearGradient(0, Y(1.15), 0, Y(0.6)); under.addColorStop(0, 'rgb(38 43 38 / 0)'); under.addColorStop(0.25, 'rgb(38 43 38 / 0.9)'); under.addColorStop(1, 'rgb(30 34 31 / 1)');
  c.fillStyle = under; c.fillRect(0, Y(1.15), W, S);
  const band = (k: CanvasRenderingContext2D, low: number, high: number) => { k.beginPath(); k.moveTo(X(3.3), Y(low + 0.06)); k.lineTo(X(-1.2), Y(low)); k.bezierCurveTo(X(-2.4), Y(low), X(-2.4), Y(1.86), X(-3.6), Y(1.9)); k.lineTo(X(-7), Y(2.1)); k.lineTo(X(-7), Y(2.1 + (high - low) * 0.5)); k.lineTo(X(-3.6), Y(1.9 + (high - low) * 0.65)); k.bezierCurveTo(X(-2.1), Y(1.9 + (high - low) * 0.8), X(-2.2), Y(high), X(-1.2), Y(high)); k.lineTo(X(3.3), Y(high + 0.02)); k.fill(); };
  both('#a4532a', 0.58, 0.04, (k) => band(k, 1.16, 1.32)); both('#c9c1a8', 0.6, 0.04, (k) => band(k, 1.345, 1.37));
  both('#a4532a', 0.58, 0.04, (k) => { k.beginPath(); k.moveTo(X(-6.4), Y(2.75)); k.lineTo(X(-7.75), Y(3)); k.lineTo(X(-7.75), Y(3.8)); k.lineTo(X(-6.4), Y(3.8)); k.fill(); });
  // The nose is matt black before the glass, so as not to dazzle.
  both('#1b1e1e', 0.95, 0, (k) => { k.beginPath(); k.moveTo(X(2.46), Y(1.5)); k.lineTo(X(3.3), Y(1.36)); k.lineTo(X(3.3), Y(1.6)); k.lineTo(X(2.46), Y(1.6)); k.fill(); });

  // Sun, weather and hands: great soft patches, then streaks running back in the wind, and down.
  const side = () => { c.save(); c.beginPath(); c.rect(0, 0, W, SIDE.tall + 4); c.clip(); }; side();
  for (let i = 0; i < 90; i++) {
    const x = rng() * W, y = rng() * SIDE.tall, s = 30 + rng() * 130, g = c.createRadialGradient(x, y, 0, x, y, s), light = rng() < 0.5, k = 0.05 + rng() * 0.09;
    g.addColorStop(0, light ? `rgb(190 190 165 / ${k})` : `rgb(20 22 18 / ${k})`); g.addColorStop(1, 'rgb(90 90 80 / 0)'); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  for (let i = 0; i < 420; i++) { const x = rng() * W, y = rng() * SIDE.tall, down = rng() < 0.45, long = 8 + rng() ** 2 * 90; c.fillStyle = rng() < 0.55 ? `rgb(22 22 18 / ${0.05 + rng() * 0.12})` : `rgb(205 200 180 / ${0.04 + rng() * 0.09})`; c.fillRect(x, y, down ? 0.8 + rng() * 1.6 : long, down ? long * 0.6 : 0.8 + rng() * 1.4); }
  // Soot from the exhaust, along the top of the tail.
  const soot = c.createLinearGradient(X(-1.9), 0, X(-6), 0); soot.addColorStop(0, 'rgb(12 11 10 / 0.75)'); soot.addColorStop(0.5, 'rgb(14 13 12 / 0.35)'); soot.addColorStop(1, 'rgb(14 13 12 / 0)');
  c.fillStyle = soot; for (let i = 0; i < 26; i++) { const y = 2.12 + rng() * 0.5; c.globalAlpha = 0.18; c.fillRect(X(-6), Y(y), X(-1.8) - X(-6), 6 + rng() * 16); } c.globalAlpha = 1;
  c.restore();

  // Seams with a light edge and a line of rivets to each side of them.
  const seam = (z0: number, y0: number, z1: number, y1: number, rivets = true) => {
    const x0 = X(z0), v0 = Y(y0), x1 = X(z1), v1 = Y(y1), l = Math.hypot(x1 - x0, v1 - v0), nx = -(v1 - v0) / l, ny = (x1 - x0) / l;
    const line = (off: number, style: string, w: number) => { c.strokeStyle = style; c.lineWidth = w; c.beginPath(); c.moveTo(x0 + nx * off, v0 + ny * off); c.lineTo(x1 + nx * off, v1 + ny * off); c.stroke(); };
    line(0, 'rgb(14 16 14 / 0.75)', 1.8); line(1.6, 'rgb(190 195 170 / 0.22)', 1);
    if (rivets) for (let d = 5; d < l; d += 8.5) for (const s of [-5.5, 5.5]) { const x = x0 + ((x1 - x0) * d) / l + nx * s, y = v0 + ((v1 - v0) * d) / l + ny * s; c.fillStyle = 'rgb(16 18 16 / 0.6)'; c.fillRect(x - 0.9, y - 0.6, 2.2, 2.2); c.fillStyle = 'rgb(200 200 180 / 0.35)'; c.fillRect(x - 0.9, y - 1, 1.6, 1.1); }
  };
  for (const [z, a, b] of [[1.49, 0.6, 2.5], [-0.98, 0.6, 2.5], [-1.75, 0.6, 2.5], [-2.45, 0.9, 2.45], [-3.2, 1.4, 2.35], [-4.2, 1.6, 2.3], [-5.2, 1.7, 2.3], [-6.2, 1.8, 2.4], [-6.75, 1.9, 2.4]]) seam(z, a, z, b);
  seam(-2.45, 1.02, 3.1, 1.02); seam(-6.75, 2.13, -1.75, 1.95, false); seam(-1.75, 2.32, 1.49, 2.32); seam(-1.75, 1.62, -2.45, 1.62); seam(-7.4, 2.95, -6.6, 2.75); seam(-1.6, 2.68, 0.7, 2.68); for (const z of [-1.1, -0.35, 0.3]) seam(z, 2.52, z, 2.9);
  // The pilots' doors, with a handle; hatches; and a filler cap.
  const hatch = (at: Outline, round: number) => { c.strokeStyle = 'rgb(12 14 12 / 0.8)'; c.lineWidth = 2.2; path(c, at, round); c.stroke(); };
  hatch([[1.54, 0.74], [2.42, 0.74], [2.52, 1.4], [2.08, 2.24], [1.54, 2.26]], 0.08); hatch([[-2.3, 1.1], [-1.9, 1.1], [-1.9, 1.5], [-2.3, 1.5]], 0.04); hatch([[-2.32, 1.72], [-1.85, 1.72], [-1.85, 2.2], [-2.32, 2.2]], 0.04);
  both('#23272a', 0.5, 0.4, (k) => k.fillRect(X(1.62), Y(1.3), 0.14 * S, 0.035 * S)); both('#2a2d2d', 0.5, 0.5, (k) => { k.beginPath(); k.arc(X(-1.35), Y(1.02), 10, 0, 7); k.fill(); });
  // Grilles where the engine breathes, and slats under the exhaust.
  const grille = (z0: number, z1: number, y0: number, y1: number, step: number) => { both('#0d0e0e', 0.9, 0.1, (k) => k.fillRect(X(z0), Y(y1), (z1 - z0) * S, (y1 - y0) * S)); both('#555c52', 0.6, 0.3, (k) => { for (let y = y0 + 0.02; y < y1; y += step) k.fillRect(X(z0), Y(y), (z1 - z0) * S, 2.4); }); };
  grille(-0.28, 0.24, 2.56, 2.8, 0.045); grille(-1.5, -1.16, 2.56, 2.78, 0.04); grille(-2.28, -1.9, 1.78, 2.12, 0.05);
  // Every edge a hand or a boot has had the paint off.
  const chips = (z: number, y: number, w: number, h: number, count: number) => { for (let i = 0; i < count; i++) { const x = X(z + rng() * w), v = Y(y + rng() * h), a = 0.8 + rng() ** 3 * 5, b = 0.7 + rng() ** 3 * 3; both('#8b8f8c', 0.4, 0.7, (k) => k.fillRect(x, v, a, b)); } };
  chips(-0.95, 0.72, 2.45, 0.12, 170); chips(1.36, 0.8, 0.1, 1.4, 50); chips(1.55, 1.24, 0.3, 0.12, 40); chips(-0.95, 0.8, 0.09, 1.4, 40); chips(2.4, 0.7, 0.8, 0.7, 60); chips(-7.6, 2, 1.1, 1.4, 60);
  // A black seal round everything cut out, then the cut.
  for (const { at, round } of HOLES) { both('#121414', 0.9, 0, (k) => { path(k, at, round, 0.026); k.fill(); }); c.globalCompositeOperation = 'destination-out'; path(c, at, round); c.fill(); c.globalCompositeOperation = 'source-over'; }

  // The sliding door: its own glass, seams and handle.
  const into = (n: keyof typeof PANELS, draw: (w: number, h: number) => void) => { const [x, y, w, h] = PANELS[n]; for (const k of [c, r]) { k.save(); k.beginPath(); k.rect(x - 3, y - 3, w + 6, h + 6); k.clip(); k.translate(x, y); } draw(w, h); c.restore(); r.restore(); };
  into('door', (w, h) => {
    both('#59634f', 0.6, 0.08, (k) => k.fillRect(-4, -4, w + 8, h + 8)); both('#a4532a', 0.58, 0.04, (k) => k.fillRect(-4, h * 0.655, w + 8, h * 0.115)); both('#c9c1a8', 0.6, 0.04, (k) => k.fillRect(-4, h * 0.62, w + 8, h * 0.02)); both('#262b27', 0.7, 0.08, (k) => k.fillRect(-4, h * 0.87, w + 8, h));
    both('#121414', 0.9, 0, (k) => { k.beginPath(); k.roundRect(w * 0.12, h * 0.09, w * 0.76, h * 0.45, 22); k.fill(); });
    both('#101a20', 0.08, 0.35, (k) => { k.beginPath(); k.roundRect(w * 0.145, h * 0.112, w * 0.71, h * 0.405, 18); k.fill(); });
    c.fillStyle = 'rgb(150 175 185 / 0.13)'; c.beginPath(); c.moveTo(w * 0.3, h * 0.115); c.lineTo(w * 0.5, h * 0.115); c.lineTo(w * 0.32, h * 0.51); c.lineTo(w * 0.18, h * 0.51); c.fill();
    c.strokeStyle = 'rgb(14 16 14 / 0.8)'; c.lineWidth = 2; c.strokeRect(4, 4, w - 8, h - 8);
    for (let d = 10; d < w - 8; d += 9) for (const y of [10, h - 11]) { c.fillStyle = 'rgb(16 18 16 / 0.6)'; c.fillRect(d, y, 2.2, 2.2); }
    both('#23272a', 0.45, 0.5, (k) => k.fillRect(w * 0.84, h * 0.72, 22, 7));
    for (let i = 0; i < 90; i++) { const x = rng() * w, y = h * (rng() < 0.6 ? 0.88 + rng() * 0.12 : rng()), l = 1 + rng() ** 3 * 6; both('#8b8f8c', 0.4, 0.7, (k) => k.fillRect(x, y, l, 1 + rng() * 1.5)); }
  });
  into('quilt', (w, h) => {
    both('#474b41', 0.95, 0, (k) => k.fillRect(-4, -4, w + 8, h + 8)); const n = 32;
    for (let x = 0; x < w; x += n) for (let y = 0; y < h; y += n) { const g = c.createRadialGradient(x + n / 2, y + n / 2, 2, x + n / 2, y + n / 2, n * 0.72); g.addColorStop(0, 'rgb(130 132 112 / 0.32)'); g.addColorStop(1, 'rgb(12 13 11 / 0.55)'); c.fillStyle = g; c.fillRect(x, y, n, n); }
    c.fillStyle = 'rgb(180 178 150 / 0.5)'; for (let x = 0; x <= w; x += n) for (let y = 0; y <= h; y += n) c.fillRect(x - 1, y - 1, 2.4, 2.4);
  });
  into('dials', (w, h) => {
    both('#1a1c1c', 0.9, 0.1, (k) => k.fillRect(-4, -4, w + 8, h + 8));
    for (let i = 0; i < 27; i++) {
      const x = 20 + (i % 9) * 32.5, y = 20 + Math.floor(i / 9) * 35, a = rng() * 6.28, q = i % 9 === 4;
      if (q) { c.fillStyle = i < 14 ? '#28442f' : '#30302c'; c.fillRect(x - 13, y - 13, 26, 26); continue; }
      c.fillStyle = '#060707'; c.beginPath(); c.arc(x, y, 14, 0, 7); c.fill(); c.strokeStyle = '#8d9180'; c.lineWidth = 1.6; c.setLineDash([1.5, 3.4]); c.beginPath(); c.arc(x, y, 11, 0, 7); c.stroke(); c.setLineDash([]);
      c.strokeStyle = '#e8dfb4'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); c.stroke();
    }
  });
  into('floor', (w, h) => {
    both('#4a4d4c', 0.55, 0.45, (k) => k.fillRect(-4, -4, w + 8, h + 8)); c.lineWidth = 2.4;
    for (let x = 0, i = 0; x < w; x += 11, i++) for (let y = 0, j = 0; y < h; y += 11, j++) { const s = (i + j) % 2 ? 1 : -1; c.strokeStyle = `rgb(150 153 148 / ${0.25 + rng() * 0.3})`; c.beginPath(); c.moveTo(x + 2, y + 5.5 - s * 3.5); c.lineTo(x + 9, y + 5.5 + s * 3.5); c.stroke(); }
    for (let i = 0; i < 26; i++) { const x = rng() * w, y = rng() * h, s = 12 + rng() * 46, g = c.createRadialGradient(x, y, 0, x, y, s), pale = rng() < 0.35; g.addColorStop(0, pale ? 'rgb(190 195 200 / 0.4)' : 'rgb(28 22 16 / 0.5)'); g.addColorStop(1, 'rgb(30 24 18 / 0)'); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2); }
  });
  into('ribs', (w, h) => { both('#3f443f', 0.9, 0.05, (k) => k.fillRect(-4, -4, w + 8, h + 8)); for (let y = 6; y < h; y += 28) { c.fillStyle = 'rgb(12 14 12 / 0.55)'; c.fillRect(-4, y, w + 8, 4); c.fillStyle = 'rgb(150 155 140 / 0.3)'; c.fillRect(-4, y - 6, w + 8, 5); } });
  for (const n of names) { const [x, y, w, h] = cell(n), [color, rough, metal] = SWATCHES[n]; both(color, rough, metal, (k) => k.fillRect(x - 3, y - 3, w + 6, h + 6)); }

  const map = new CanvasTexture(c.canvas), rough = new CanvasTexture(r.canvas);
  map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  return { map, rough };
}

/** What the eye makes of a turning rotor: a long smear behind each blade, over a faint disc, with the painted tips as a ring. */
export function smear(blades: number, tip: string): CanvasTexture {
  const n = 512, c = canvas(n, n), m = n / 2, g = c.createConicGradient(0, m, m);
  for (let i = 0; i < blades; i++) { const a = i / blades, w = 1 / blades; for (const [t, k] of [[0, 0.3], [0.06, 0.34], [0.2, 0.22], [0.5, 0.13], [0.88, 0.1], [1, 0.3]]) g.addColorStop(a + w * t, `rgb(20 22 24 / ${k})`); }
  c.fillStyle = g; c.beginPath(); c.arc(m, m, m - 2, 0, 7); c.fill();
  c.strokeStyle = tip; c.lineWidth = m * 0.045; c.beginPath(); c.arc(m, m, m * 0.955, 0, 7); c.stroke();
  // Thinner towards the middle, where the blades are only their grips.
  const thin = c.createRadialGradient(m, m, 0, m, m, m); thin.addColorStop(0, 'rgb(0 0 0 / 0.7)'); thin.addColorStop(0.2, 'rgb(0 0 0 / 0.35)'); thin.addColorStop(0.5, 'rgb(0 0 0 / 0)');
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = thin; c.fillRect(0, 0, n, n);
  const t = new CanvasTexture(c.canvas); t.colorSpace = SRGBColorSpace; return t;
}
