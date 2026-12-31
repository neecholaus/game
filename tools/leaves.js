/** Leaves on the wind. `look(B)` finds autumn country and films them; `cost(B)` is milliseconds to draw and to update, with and without. */
import { sheet } from '/tools/jumps.js';
export function autumn(B) {
  const g = B.world.gen, p = B.player.position; let best = null;
  for (let i = 0; i < 4000; i++) { const a = i * 2.4, d = 4 + i * 0.12, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, s = g.sample(x, z); if (s.bare > 0.8 && !s.waterDepth && Math.abs(x) < 900 && Math.abs(z) < 900) { best = { x, z }; break; } }
  if (best) B.goTo(best.x, best.z);
  return best;
}
const run = (B, n) => { for (let i = 0; i < n; i++) { B.condition.restore(1); B.cold.heat = 1; B.update(1 / 60); } };
export function look(B, kinds = ['clear', 'wind'], cols = 3) {
  const s = sheet(B, cols, kinds.length);
  kinds.forEach((k, row) => { B.weather.begin(k); run(B, 400); for (let i = 0; i < cols; i++) { run(B, 25); const p = B.player.position, a = 0.4 + i * 1.3, x = p.x - Math.sin(a) * 4, z = p.z - Math.cos(a) * 4; s(row * cols + i, [x, B.world.heightAt(x, z) + 1.7, z], [p.x + Math.sin(a) * 4, p.y + 0.9, p.z + Math.cos(a) * 4], 55); } });
}
export function cost(B, mesh, rounds = 11) {
  const gl = B.gl.getContext(), px = new Uint8Array(4), t = { with: [], without: [] }, read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let r = 0; r <= rounds; r++) for (const k of r % 2 ? ['with', 'without'] : ['without', 'with']) { mesh.visible = k === 'with'; B.render(); read(); const s = performance.now(); for (let i = 0; i < 10; i++) B.render(); read(); if (r) t[k].push((performance.now() - s) / 10); }
  mesh.visible = true;
  const mid = (l) => +l.sort((a, b) => a - b)[l.length >> 1].toFixed(2);
  return { with: mid(t.with), without: mid(t.without), leaves: mesh.geometry.instanceCount };
}
