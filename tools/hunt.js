/**
 * What being hunted costs: a crowd after him through the woods, everything in the frame timed, and which part of it takes the time.
 *   const { hunt } = await import('/tools/hunt.js'); await hunt(blackfrost, { count: 24 })
 * Use after `land`. `at` is where it starts, {x, z}; without it, a thick stretch of woods is found.
 */
export async function hunt(B, { count = 24, seconds = 12, runs = true, from = 16, at = null, parts = true, width = 1512, height = 860, ratio = 1.75, draw = true } = {}) {
  window.requestAnimationFrame = () => 0;
  const Z = B.zombies, P = B.player, W = B.world, gl = B.gl.getContext(), px = new Uint8Array(4), scan = Z.scan, undo = [], cost = {};
  B.CONFIG.wolves.enabled = false;
  if (!at) {
    let most = -1;
    for (let i = 0; i < 260; i++) {
      const a = i * 2.4, r = 60 + i * 1.6, x = P.position.x + Math.cos(a) * r, z = P.position.z + Math.sin(a) * r, s = W.gen.sample(x, z);
      if (s.waterDepth > 0 || s.ice > 0 || W.shelters.near(x, z, 40)) continue;
      const thick = W.gen.clump(x, z) * s.moisture; if (thick > most) { most = thick; at = { x, z }; }
    }
  }
  at = W.freeSpot(at.x, at.z, 0.5); B.goTo(at.x, at.z);
  Z.scan = () => {}; for (const z of [...Z.list]) Z.remove(z);
  B.sizeTo?.(width, height, ratio);
  // The same crowd each time.
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), random = Math.random; Math.random = rng;
  const h = B.rig.heading;
  for (let i = 0; i < count; i++) {
    const a = h + Math.PI + (i / count - 0.5) * 4, d = from + (i % 5) * 3, z = Z.bring('+h' + i, at.x + Math.sin(a) * d, at.z + Math.cos(a) * d, a + Math.PI, i % 3, 0, rng);
    z.thaw = 1; z.roused = 1e4; z.notice = 1; z.goal = { x: at.x, z: at.z }; z.turnTo('chase');
  }
  const time = (o, name, as = name) => {
    const own = Object.hasOwn(o, name), was = o[name]; cost[as] = { ms: 0, n: 0, worst: 0 };
    o[name] = function (...a) { const t = performance.now(); try { return was.apply(this, a); } finally { const d = performance.now() - t, c = cost[as]; c.ms += d; c.n++; c.worst = Math.max(c.worst, d); } };
    undo.push(() => { if (own) o[name] = was; else delete o[name]; });
  };
  if (parts) {
    time(Z, 'update', 'zombies'); time(Z, 'look'); time(Z, 'climbs'); time(Z, 'sprawl'); time(Z, 'haulOn'); time(Z, 'overEdge'); time(Z, 'blocked'); time(B.senses, 'clear', 'sight');
    time(W, 'update', 'land'); time(W, 'cull'); time(W, 'propsNear'); time(W.shelters, 'way'); time(B.foes, 'update', 'foes'); time(B.sound, 'update', 'sound'); time(P, 'update', 'player'); time(B.blood, 'update', 'blood');
    for (const z of Z.list) { if (!cost.animator) cost.animator = { ms: 0, n: 0, worst: 0 }; const was = z.animator.update; z.animator.update = function (...a) { const t = performance.now(); was.apply(this, a); const d = performance.now() - t; cost.animator.ms += d; cost.animator.n++; cost.animator.worst = Math.max(cost.animator.worst, d); }; undo.push(() => { delete z.animator.update; }); }
  }
  const think = [], drawn = [], moods = [];
  if (runs) { B.input.held.add('KeyW'); B.input.held.add('ShiftLeft'); }
  for (let i = 0; i < seconds * 60; i++) {
    B.condition.restore(1); B.cold.heat = 1; P.stamina.level = 1; Z.slipping = 1;
    const a = performance.now(); B.update(1 / 60); const b = performance.now(); think.push(b - a);
    if (draw) { B.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); drawn.push(performance.now() - b); }
    if (i % 120 === 0) { moods.push(Z.list.map((z) => (z.rag ? 'R' : z.haul ? 'H' : z.mood[0])).join('')); await new Promise((r) => setTimeout(r)); }
  }
  B.input.held.clear(); undo.forEach((u) => u()); Z.scan = scan; Math.random = random;
  const q = (l, s) => +([...l].sort((x, y) => x - y)[Math.floor((l.length - 1) * s)] ?? 0).toFixed(2), n = think.length;
  const table = Object.fromEntries(Object.entries(cost).sort((x, y) => y[1].ms - x[1].ms).map(([k, c]) => [k, `${(c.ms / n).toFixed(2)} ms a frame, ${(c.n / n).toFixed(1)} calls, worst ${c.worst.toFixed(1)}`]));
  return { count, at, think: [0.5, 0.95, 0.99, 1].map((s) => q(think, s)), draw: [0.5, 0.95, 1].map((s) => q(drawn, s)), calls: B.gl.info.render.calls, triangles: B.gl.info.render.triangles, moods, table };
}

/** The game as it is played, with him running across country: every frame that took too long, and what in it did. */
export async function hitches(B, { seconds = 40, over = 8, draw = true, heading = null, loud = true } = {}) {
  window.requestAnimationFrame = () => 0;
  const Z = B.zombies, P = B.player, W = B.world, gl = B.gl.getContext(), px = new Uint8Array(4), undo = [], bad = [], think = [], drawn = [], scans = [];
  let now = {}; B.sizeTo?.(1512, 860, 1.75);
  const time = (o, name, as = name) => { const own = Object.hasOwn(o, name), was = o[name]; o[name] = function (...a) { const t = performance.now(); try { return was.apply(this, a); } finally { now[as] = (now[as] ?? 0) + performance.now() - t; } }; undo.push(() => { if (own) o[name] = was; else delete o[name]; }); };
  time(Z, 'update', 'zombies'); time(Z, 'scan'); time(Z, 'bring'); time(Z, 'look'); time(Z, 'climbs'); time(Z, 'sprawl'); time(Z, 'onSound', 'voices'); time(Z, 'act'); time(W, 'update', 'land'); time(W, 'cull'); time(W.shelters, 'update', 'shelters'); time(B.wolves, 'update', 'wolves'); time(B.grazers, 'update', 'grazers'); time(B.survivors, 'update', 'survivors'); time(B.birds, 'update', 'birds'); time(B.sound, 'update', 'sound'); time(B.pickups, 'update', 'pickups'); time(B.mission, 'update', 'mission'); time(B.landmarks, 'update', 'landmarks'); time(B.surprises, 'update', 'surprises'); time(B.herd, 'update', 'herd'); time(B.garage, 'update', 'garage'); time(B.charted, 'update', 'charted'); time(P, 'update', 'player');
  let way = heading ?? B.rig.heading; const most = [];
  B.input.held.add('KeyW'); B.input.held.add('ShiftLeft');
  for (let i = 0; i < seconds * 60; i++) {
    B.condition.restore(1); B.cold.heat = 1; P.stamina.level = 1; Z.slipping = 1; now = {};
    // Round whatever is in the way.
    if (i % 60 === 59 && Math.hypot(P.velocity.x, P.velocity.z) < 1.5) way += 1;
    B.rig.snapTo(P.position, way);
    if (loud && i % 300 === 200) B.senses.make('shotgun' in B.CONFIG.senses.noise ? 'shotgun' : 'shot', P.position.x, P.position.z);
    const a = performance.now(); B.update(1 / 60); const b = performance.now(); think.push(b - a); if (now.scan) scans.push(now.scan);
    const programs = B.gl.info.programs.length, shapes = B.gl.info.memory.geometries;
    let d = 0; if (draw) { B.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); d = performance.now() - b; drawn.push(d); }
    if (b - a > over || d > 30) bad.push({ s: +(i / 60).toFixed(1), think: Math.round(b - a), draw: Math.round(d), programs: B.gl.info.programs.length - programs, shapes: B.gl.info.memory.geometries - shapes, ...Object.fromEntries(Object.entries(now).filter(([, v]) => v > 2).map(([k, v]) => [k, Math.round(v)])) });
    if (i % 120 === 0) { most.push(Z.list.length); await new Promise((r) => setTimeout(r)); }
  }
  B.input.held.clear(); undo.forEach((u) => u());
  const q = (l, s) => +([...l].sort((x, y) => x - y)[Math.floor((l.length - 1) * s)] ?? 0).toFixed(2);
  return { think: [0.5, 0.95, 0.99, 1].map((s) => q(think, s)), draw: [0.5, 0.95, 0.99, 1].map((s) => q(drawn, s)), scan: [0.5, 1].map((s) => q(scans, s)), most, hitches: bad.length, bad: bad.slice(0, 30) };
}
