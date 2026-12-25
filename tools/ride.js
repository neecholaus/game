/**
 * Finds the nearest snowmobile on each seed, starts it, drives a kilometre round the trees, crashes it, refuels it and
 * saves and loads. Dev tool: `const { rides } = await import('/tools/ride.js'); rides(blackfrost, ['s1', 's2'])`, then
 * look at window.ridden. `gap` is the nearest the edge of the loaded land came, in metres; the fog hides anything past 190 or so.
 */
const DT = 1 / 60, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rest = () => new Promise((r) => setTimeout(r));
const key = (code, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));
const held = new Set(), hold = (code, on) => { if (on === held.has(code)) return; on ? held.add(code) : held.delete(code); key(code, on); };

export async function ride(B, seed, metres = 1000) {
  window.requestAnimationFrame = () => 0;
  B.loadSeed(seed);
  const P = B.player, G = B.garage, V = P.position.constructor, Z = B.zombies, SIZE = B.CONFIG.world.chunkSize, scan = Z.scan;
  B.CONFIG.wolves.enabled = false; Z.scan = () => {}; for (const z of [...Z.list]) Z.remove(z);
  const home = B.world.gen.findSpawn(), far = (m) => Math.hypot(m.position.x - home.x, m.position.z - home.z), m = [...G.list].sort((a, b) => far(a) - far(b))[0], out = { seed, machines: G.list.length, metres: Math.round(far(m)) };
  B.goTo(m.position.x + 2, m.position.z + 2); B.clock.hour = 12;
  const step = (n) => { for (let i = 0; i < n; i++) { B.condition.restore(1); B.cold.heat = 1; B.update(DT); } };
  step(20);
  // Walk up to it from whichever side has room.
  for (const side of [1, -1]) { const w = m.place(new V(side, 0, -0.3), new V()), f = B.world.freeSpot(w.x, w.z, 0.3); P.stand(f.x, f.z); step(5); if (G.actions().length) break; }
  key('KeyG', true); step(2); key('KeyG', false); step(40);
  if (!P.mount) return { ...out, failed: 'could not get on: ' + JSON.stringify(G.actions().map((a) => a.hint)) };
  let pulls = 0;
  while (!m.running && pulls < 9) { key('KeyW', true); step(2); key('KeyW', false); step(66); pulls++; }
  out.pulls = pulls;
  if (!m.running) return { ...out, failed: m.trouble ?? 'would not start' };
  m.fuel = 1;
  const solid = (x, z) => { const p = new V(x, 0, z); B.world.resolveCollisions(p, 0.75); const s = B.world.gen.sample(x, z); return Math.hypot(p.x - x, p.z - z) > 0.001 || (s.waterDepth > 0 && s.ice === 0) || Math.abs(x) > 1150 || Math.abs(z) > 1150; };
  const loaded = (x, z) => B.world.chunks.has(`${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`);
  let backing = 0, still = 0, went = 0, t = 0, gap = 999, top = 0, jumps = 0, wasUp = false, bumps = 0, aim = m.heading, slowest = 0, crash = G.onCrash;
  G.onCrash = (s, thrown) => { bumps++; crash(s, thrown); };
  hold('KeyW', true);
  while (went < metres && t < 400 && P.mount) {
    if (Math.round(t * 60) % 6 === 0) {
      let best = -9;
      for (let i = -10; i <= 10; i++) {
        const a = m.heading + i * 0.13; let d = 1; let y = m.position.y, steep = 0;
        for (; d < 34; d += 1) { const x = m.position.x + Math.sin(a) * d, z = m.position.z + Math.cos(a) * d; if (solid(x, z)) break; const h = B.world.heightAt(x, z); steep = Math.max(steep, h - y); y = h; if (steep > 0.75) break; }
        const score = d / 34 - Math.abs(i) * 0.022; if (score > best) { best = score; aim = a; out.see = d; }
      }
    }
    const off = wrap(aim - m.heading), v = Math.abs(m.speed), slow = v > 5 && (out.see < v * 1.5 || Math.abs(off) > 0.6);
    still = v < 0.6 && backing <= 0 ? still + DT : 0; if (still > 1.2) { backing = 2.2; still = 0; } backing -= DT; const rev = backing > 0;
    hold('KeyA', rev ? off < 0 : off > 0.05); hold('KeyD', rev ? off >= 0 : off < -0.05); hold('KeyW', !slow && !rev); if (v > B.CONFIG.snowmobile.gears[m.gear].top * 0.8) m.shift(1); hold('KeyS', slow || rev);
    const x = m.position.x, z = m.position.z, a = performance.now();
    B.condition.restore(1); B.cold.heat = 1; B.update(DT); slowest = Math.max(slowest, performance.now() - a);
    went += Math.hypot(m.position.x - x, m.position.z - z); top = Math.max(top, v); if (m.airborne && !wasUp) jumps++; wasUp = m.airborne; t += DT;
    if (Math.round(t * 60) % 10 === 0) { for (let d = 20; d < 200; d += 12) for (const s of [-0.5, 0, 0.5]) if (!loaded(m.position.x + Math.sin(m.heading + s) * d, m.position.z + Math.cos(m.heading + s) * d)) gap = Math.min(gap, d); await rest(); }
  }
  for (const k of [...held]) hold(k, false);
  Object.assign(out, { went: Math.round(went), seconds: Math.round(t), top: +top.toFixed(1), mean: +(went / t).toFixed(1), gap, jumps, bumps, used: +(1 - m.fuel).toFixed(2), life: +m.life.toFixed(2), slowest: +slowest.toFixed(0) });
  if (!P.mount) out.thrown = true;
  // Save, load, and see that it is where it was left.
  if (P.mount) { G.getOff(); step(20); }
  const at = { x: m.position.x, z: m.position.z }, saved = JSON.parse(JSON.stringify(G.save()));
  G.enter(B.world); G.load(saved);
  const again = G.list.find((q) => q.n === m.n); step(5);
  out.saved = Math.hypot(again.position.x - at.x, again.position.z - at.z) < 0.05 && Math.abs(again.fuel - m.fuel) < 1e-6;
  // Fill it up.
  B.bag.stow('fuel', 1); again.fuel = 0.1; const w = again.place(new V(1.0, 0, -0.3), new V()); P.stand(w.x, w.z); step(5);
  key('KeyE', true); step(2); key('KeyE', false); step(150); out.filled = +again.fuel.toFixed(2);
  G.onCrash = crash; Z.scan = scan;
  return out;
}
export function rides(B, seeds, metres) { window.ridden = []; window.riddenDone = false; (async () => { for (const s of seeds) { window.ridden.push(await ride(B, s, metres)); await rest(); } window.riddenDone = true; })().catch((e) => window.ridden.push(String(e.stack))); }
