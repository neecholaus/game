/**
 * Where a frame goes. Dev tool, in the page:
 *   const { costs } = await import('/tools/costs.js'); await costs(blackfrost, { x, z, heading })
 * `thinking` is milliseconds a frame for each system; `drawing` is what the picture saves when that thing is left out.
 * `creatures` puts `count` of a kind at each distance, in front or behind, and gives the cost of ONE.
 */
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const wait = () => new Promise((r) => setTimeout(r));

export function bench(B) {
  const gl = B.gl.getContext(), px = new Uint8Array(4);
  let scene = B.player.rig.object; while (scene.parent) scene = scene.parent;
  const frame = () => { const a = performance.now(); B.render(); const b = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [b - a, performance.now() - a]; };
  const draw = async (n = 24) => { const js = [], all = []; for (let i = 0; i < n + 4; i++) { const f = frame(); if (i > 3) { js.push(f[0]); all.push(f[1]); } if (i % 12 === 0) await wait(); } return { js: mid(js), all: mid(all), calls: B.gl.info.render.calls, tris: B.gl.info.render.triangles }; };
  const think = async (n = 60) => { const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); B.cold.heat = 1; B.condition.restore(1); B.update(1 / 60); t.push(performance.now() - a); if (i % 30 === 0) await wait(); } return t.reduce((s, v) => s + v, 0) / n; };
  /** What something costs, by drawing with and without it turn about, so a machine that warms up fools neither. */
  const versus = async (off, on, n = 40) => { const d = []; for (let i = 0; i < n + 3; i++) { const a = (frame(), frame()[1]); off(); const b = (frame(), frame()[1]); on(); if (i > 2) d.push(a - b); if (i % 8 === 0) await wait(); } return mid(d); };
  return { scene, draw, think, versus };
}

export async function costs(B, { x, z, heading = 0, width = 1512, height = 860, ratio = 1.75 }) {
  const { scene, draw, think } = bench(B), r = (v) => +v.toFixed(2);
  B.sizeTo(width, height, ratio); B.goTo(x, z); B.player.heading = heading; B.rig.mode = 'look'; B.rig.aim = heading + Math.PI;
  await think(60);
  const spent = {}, undo = [];
  const watch = (name, o, key = 'update') => { if (!o || typeof o[key] !== 'function') return; const own = Object.hasOwn(o, key), f = o[key]; spent[name] = 0; o[key] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { spent[name] += performance.now() - t; } }; undo.push(() => { if (own) o[key] = f; else delete o[key]; }); };
  for (const k of Object.keys(B)) if (B[k] && typeof B[k] === 'object') watch(k, B[k]);
  watch('world.cull', B.world, 'cull'); watch('shelters', B.world.shelters);
  const whole = await think(120);
  undo.forEach((f) => f());
  const out = { thinking: { whole: r(whole) }, drawing: {} };
  for (const [k, v] of Object.entries(spent).sort((a, b) => b[1] - a[1])) if (v / 120 > 0.02) out.thinking[k] = r(v / 120);
  const base = await draw(40);
  out.drawing.whole = { ms: r(base.all), handingOver: r(base.js), calls: base.calls, tris: base.tris };
  let t = performance.now(); for (let i = 0; i < 50; i++) scene.updateMatrixWorld(); out.drawing.placingEverything = r((performance.now() - t) / 50);
  let n = 0; scene.traverse(() => n++); out.drawing.objects = n;
  const without = async (name, off, on) => { off(); const d = await draw(24); on(); out.drawing[`without ${name}`] = [r(d.all), d.calls]; };
  const sm = B.gl.shadowMap; await without('shadows redrawn', () => { sm.autoUpdate = false; }, () => { sm.autoUpdate = true; });
  for (const c of scene.children) { let m = 0; c.traverseVisible((o) => { if (o.isMesh || o.isPoints) m++; }); if (m > 1 && c.visible) await without(`${c.name || 'group'} #${scene.children.indexOf(c)} (${m})`, () => { c.visible = false; }, () => { c.visible = true; }); }
  B.sizeTo(width, height, ratio / 2); out.drawing['at a quarter of the pixels'] = r((await draw(24)).all); B.sizeTo(width, height, ratio);
  return out;
}
