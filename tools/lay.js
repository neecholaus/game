/**
 * Many worlds at a glance, without playing any. In the page: const L = await import('/tools/lay.js'); await L.maps(['a','b',...])
 * Green star: where he lands. Red: the lab. Yellow: the start of the road and the cabins. T tower, P plane, V village, M mine, dots shelters.
 */
import { WorldGen } from '/src/world/WorldGen.ts';
import { findGlade } from '/src/world/glade.ts';
import { findLabSite } from '/src/world/labSite.ts';
export function world(seed) {
  const t = performance.now(), gen = new WorldGen(seed), made = performance.now() - t, g = findGlade(gen, Math.random()), t2 = performance.now(), s = findLabSite(gen, g);
  let r = s.next(), tries = 1; while (!r.done) { r = s.next(); tries++; }
  return { seed, gen, glade: g, lab: r.value, made, search: performance.now() - t2, tries };
}
/** How steep the way from one place to another is at the least steep: share of the land nobody can climb, and whether there is any way through. */
export function reach(gen, a, b) {
  const C = 12, n = Math.floor((gen.half * 2) / C), h = new Float32Array(n * n), at = (i, j) => gen.sample(-gen.half + i * C, -gen.half + j * C);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const s = at(i, j); h[j * n + i] = s.waterDepth > 0 && s.ice === 0 ? NaN : s.height; }
  const id = (p) => Math.round((p.z + gen.half) / C) * n + Math.round((p.x + gen.half) / C), seen = new Uint8Array(n * n), q = [id(a)], goal = id(b); seen[q[0]] = 1;
  while (q.length) { const k = q.pop(); for (const d of [1, -1, n, -n]) { const m = k + d; if (m < 0 || m >= n * n || seen[m] || Number.isNaN(h[m]) || Math.abs(h[m] - h[k]) / C > 0.9) continue; seen[m] = 1; q.push(m); } }
  let steep = 0, low = 1e9, high = -1e9; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (Math.hypot(h[k + 1] - h[k - 1], h[k + n] - h[k - n]) / (2 * C) > 0.7) steep++; const z = -gen.half + j * C; if (Math.abs(z) < 700) { low = Math.min(low, h[k] || 0); high = Math.max(high, h[k] || 0); } }
  return { way: !!seen[goal], steep: +((steep / n / n) * 100).toFixed(1), high: Math.round(high) };
}
export async function maps(seeds, cols = 4) {
  let o = document.getElementById('sheet'); if (!o) { o = document.createElement('canvas'); o.id = 'sheet'; o.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#111;z-index:99'; document.body.append(o); }
  const W = 320; o.width = cols * W; o.height = Math.ceil(seeds.length / cols) * W; const c = o.getContext('2d'), out = [];
  for (const [n, seed] of seeds.entries()) {
    const w = world(seed), { gen } = w, img = c.createImageData(W, W), S = (gen.half * 2) / W, hs = new Float32Array(W * W), ss = [];
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const s = gen.sample(-gen.half + i * S, -gen.half + j * S); hs[j * W + i] = s.height; ss.push(s); }
    for (let k = 0; k < W * W; k++) {
      const s = ss[k], lit = Math.max(0.35, Math.min(1.3, 0.85 + ((hs[k + 1] ?? hs[k]) - hs[k] + ((hs[k + W] ?? hs[k]) - hs[k])) / S * 0.8)), t = Math.min(1, Math.max(0, s.height / 150));
      const col = s.ice > 0 ? [90, 150, 185] : s.waterDepth > 0 ? [30, 60, 90] : s.road > 0.4 ? [40, 40, 40] : [(95 + 150 * t) * lit, (115 + 125 * t) * lit, (95 + 150 * t) * lit];
      img.data.set([...col, 255], k * 4);
    }
    const X = (n % cols) * W, Y = Math.floor(n / cols) * W; c.putImageData(img, X, Y);
    const dot = (p, color, r, label) => { const x = X + (p.x + gen.half) / S, y = Y + (p.z + gen.half) / S; c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); if (label) { c.font = 'bold 13px sans-serif'; c.fillText(label, x + 5, y + 4); } };
    gen.shelters.forEach((s) => dot(s, '#fff', 2)); gen.landmarks.forEach((l) => dot(l, '#ffb0ff', 4, l.id[0].toUpperCase())); if (gen.tower) dot(gen.tower, '#ffd', 3, 'T');
    dot(gen.findSpawn(), '#ffe000', 5); dot(w.glade, '#00ff50', 6); dot(w.lab, '#ff2010', 6); c.fillStyle = '#fff'; c.fillText(seed, X + 6, Y + 14); c.strokeRect(X, Y, W, W);
    const d = Math.hypot(w.lab.x - w.glade.x, w.lab.z - w.glade.z);
    out.push(`${seed}: made ${w.made.toFixed(0)} ms, lab ${d.toFixed(0)} m ${['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'][Math.round(((Math.atan2(w.lab.x - w.glade.x, w.lab.z - w.glade.z) / Math.PI) * 4 + 8)) % 8]} in ${w.tries} tries ${w.search.toFixed(0)} ms, ${gen.shelters.length} shelters ${gen.tents.length} tents ${gen.landmarks.map((l) => l.id[0]).join('')} ${gen.crags.cliffs.length} cliffs, rivers ${gen.lay.rivers.length} lakes ${gen.lakes.length}, ${JSON.stringify(reach(gen, w.glade, w.lab))}`);
    await new Promise((r) => setTimeout(r));
  }
  return out.join('\n');
}
