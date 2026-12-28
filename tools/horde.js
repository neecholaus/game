/**
 * A horde after him in real time, and where the time goes: `await horde(blackfrost, { count: 45, seconds: 18, fires: true })`, once he is on the ground.
 * `livedShare` is how fast the world went against real time, 1 being as it should. `parts` is milliseconds a frame on average, for each system; `slowParts` the same for the slowest twentieth of frames.
 */
export async function horde(B, { count = 45, seconds = 18, fires = false } = {}) {
  const [{ watch }, { plug }, { roam }] = await Promise.all(['stalls', 'pad', 'roam'].map((n) => import(`/tools/${n}.js`)));
  const wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), C = plug(), P = B.player, Z = B.zombies;
  const gun = fires === true ? 'machinegun' : fires; if (gun) { B.loadout.gain(gun); B.loadout.put(gun); }
  Z.summon(count, P.position, 26, P.position); await wait(0.5);
  const S = watch(B, 50), rows = [], sp = {}, undo = [];
  const wrap = (n, o, k) => { if (!o || typeof o[k] !== 'function') return; const own = Object.hasOwn(o, k), f = o[k]; o[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { sp[n] = (sp[n] ?? 0) + performance.now() - t; } }; undo.push(() => { if (own) o[k] = f; else delete o[k]; }); };
  for (const k of Object.keys(B)) if (B[k] && typeof B[k] === 'object') wrap(k, B[k], 'update');
  wrap('DRAW', B.gl, 'render'); wrap('world.cull', B.world, 'cull'); wrap('sound.play', B.sound, 'play');
  // The world can stand still while pictures keep coming: how much time it lives through, against how much goes by.
  const lived = { of: 0, real: 0, still: 0, longest: 0, run: 0 }, pass = B.weather.update;
  B.weather.update = function (look, dt) { lived.of += dt; lived.now = dt; return pass.call(this, look, dt); };
  undo.push(() => { delete B.weather.update; });
  let on = true, last = performance.now();
  const tick = () => { if (!on) return; requestAnimationFrame(tick); const n = performance.now(), gone = (n - last) / 1000; lived.real += gone; if ((lived.now ?? 0) < gone * 0.35) { lived.still += gone; lived.run += gone; lived.longest = Math.max(lived.longest, lived.run); } else lived.run = 0; lived.now = 0; rows.push({ ms: n - last, near: Z.list.length, ...sp }); for (const k in sp) sp[k] = 0; last = n; };
  requestAnimationFrame(tick);
  const stop = fires ? (() => {
    const t = setInterval(() => {
      B.condition.restore(1); B.cold.heat = 1; const g = B.guns[gun]; if (g && g.loaded !== undefined && g.loaded < 5) g.reset?.(100);
      let best = null, d = 1e9; for (const z of Z.list) if (z.alive) { const e = z.position.distanceTo(P.position); if (e < d) { d = e; best = z; } }
      if (best) B.rig.aim = Math.atan2(best.position.x - P.position.x, best.position.z - P.position.z) + Math.PI;
      C.set('LT'); C.set('RT', gun !== 'machinegun' && C.pad.buttons[7].value ? 0 : 1);
    }, 90);
    return () => { clearInterval(t); C.free(); };
  })() : roam(B, C);
  const more = setInterval(() => { const n = count - Z.list.filter((z) => z.alive).length; if (n > 0) Z.summon(n, P.position, 24, P.position); }, 2500);
  await wait(seconds); on = false; stop(); clearInterval(more); undo.forEach((f) => f());
  const mean = (l) => { const s = {}; for (const r of l) for (const k in r) s[k] = (s[k] ?? 0) + r[k] / l.length; return Object.fromEntries(Object.entries(s).filter(([, v]) => v > 0.15).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => [k, +v.toFixed(2)])); };
  const slow = [...rows].sort((a, b) => b.ms - a.ms).slice(0, Math.ceil(rows.length / 20)), out = { ...S.brief(), livedShare: +(lived.of / lived.real).toFixed(2), stoodStillShare: +(lived.still / lived.real).toFixed(2), longestStill: +lived.longest.toFixed(2), calls: B.gl.info.render.calls, triangles: B.gl.info.render.triangles, parts: mean(rows), slowParts: mean(slow), dead: Z.list.length, gaps: S.gaps.slice(0, 12).map((g) => `${g.at} ${g.ms} ${JSON.stringify(g.spent)} ${JSON.stringify(g.changed)}`) };
  S.stop(); return out;
}
