/**
 * Catches freezes while the game runs by itself. In the page, with the pane in view:
 *   const { watch } = await import('/tools/stalls.js'); window.S = watch(blackfrost); then later S.report()
 * Every gap between frames over `over` ms is kept with how long thinking and drawing took, the slowest parts of each, and what
 * changed: sharpness, shader programs, textures, shapes, land. A gap that neither accounts for is the browser or graphics card.
 */
export function watch(B, over = 80) {
  const gaps = [], frames = [], long = [], spent = {}, undo = [], from = performance.now();
  const wrap = (name, o, key) => {
    if (!o || typeof o[key] !== 'function') return;
    const own = Object.hasOwn(o, key), f = o[key];
    o[key] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { spent[name] = (spent[name] ?? 0) + performance.now() - t; } };
    undo.push(() => { if (own) o[key] = f; else delete o[key]; });
  };
  for (const k of Object.keys(B)) if (B[k] && typeof B[k] === 'object') wrap(k, B[k], 'update');
  wrap('DRAW', B.gl, 'render'); wrap('RESIZE', B.gl, 'setSize'); wrap('SAVE', Storage.prototype, 'setItem');
  const gl = B.gl.getContext();
  for (const k of ['texImage2D', 'texSubImage2D', 'texStorage2D', 'bufferData', 'bufferSubData', 'compileShader', 'linkProgram', 'getProgramParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'getActiveUniform', 'generateMipmap', 'getBufferSubData', 'clientWaitSync', 'renderbufferStorageMultisample', 'readPixels', 'finish', 'drawElementsInstanced', 'drawElements', 'drawArrays', 'clear', 'blitFramebuffer', 'getError', 'checkFramebufferStatus']) wrap(`gl.${k}`, gl, k);
  const state = () => ({ ratio: +B.resolution.ratio.toFixed(2), programs: B.gl.info.programs?.length, textures: B.gl.info.memory.textures, shapes: B.gl.info.memory.geometries, land: B.world.chunks?.size, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), dead: B.zombies.list.length });
  try { const o = new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > over) long.push({ at: Math.round(e.startTime - from), ms: Math.round(e.duration), scripts: e.scripts?.map((s) => `${s.invoker} ${s.sourceFunctionName} ${s.sourceURL.split('/').pop()} ${Math.round(s.duration)}`) }); }); o.observe({ type: 'long-animation-frame' }); undo.push(() => o.disconnect()); } catch { /* not in this browser */ }
  let last = performance.now(), was = state(), on = true, seen = new Set(B.gl.info.programs);
  const made = [];
  const tick = () => {
    if (!on) return;
    requestAnimationFrame(tick);
    const now = performance.now(), gap = now - last, is = state();
    frames.push(gap);
    if (is.programs !== was.programs) { for (const p of B.gl.info.programs) if (!seen.has(p)) made.push({ at: Math.round(now - from), ms: Math.round(gap), what: `${p.type} ${p.name}`.trim(), users: p.usedTimes }); seen = new Set(B.gl.info.programs); }
    if (is.ratio !== was.ratio) made.push({ at: Math.round(now - from), ms: Math.round(gap), what: `sharpness ${was.ratio} > ${is.ratio}` });
    if (gap > over) gaps.push({ at: Math.round(now - from), ms: Math.round(gap), spent: Object.fromEntries(Object.entries(spent).filter(([, v]) => v > 4).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => [k, Math.round(v)])), changed: Object.fromEntries(Object.keys(is).filter((k) => is[k] !== was[k]).map((k) => [k, `${was[k]}>${is[k]}`])) });
    for (const k in spent) spent[k] = 0;
    last = now; was = is;
  };
  requestAnimationFrame(tick);
  return { gaps, frames, long, state, stop() { on = false; undo.forEach((f) => f()); }, brief() { const r = this.report(); return { typical: r.typical, p95: r.p95, p99: r.p99, worst: r.worst, seconds: r.seconds, stalls: r.gaps.length, lost: r.gaps.reduce((n, g) => n + g.ms, 0), when: r.gaps.map((g) => `${(g.at / 1000).toFixed(1)}:${g.ms}`).join(' '), ratio: r.now.ratio, made: r.made.length }; }, report() { const s = [...frames].sort((a, b) => a - b), q = (p) => +(s[Math.floor((s.length - 1) * p)] ?? 0).toFixed(1); return { seconds: Math.round((performance.now() - from) / 1000), frames: s.length, typical: q(0.5), p95: q(0.95), p99: q(0.99), worst: q(1), now: state(), made, gaps, long }; } };
}
