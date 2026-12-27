/** Word passing among the dead. A line of them, `gap` metres apart, reaching away from a noise only the first can hear. Use after `land`. */
export function line(B, { count = 8, gap = 15, seconds = 40 } = {}) {
  const Z = B.zombies, P = B.player, h = 0, base = P.position.clone(), scan = Z.scan; Z.scan = () => {};
  for (const z of [...Z.list]) Z.remove(z);
  // Too far for any of them to make him out.
  const list = Array.from({ length: count }, (_, i) => Z.bring('+p' + i, base.x + Math.sin(h) * (70 + i * gap), base.z + Math.cos(h) * (70 + i * gap), Math.random() * 6, i % 3, 0, Math.random));
  list.forEach((z) => { z.thaw = 1; z.roused = 1e4; z.fast = false; });
  const first = list[0].position.clone(), out = { joined: Array(count).fill(null), moods: [], early: null }, goal = { x: first.x - 30, z: first.z };
  const start = list.map((z) => z.position.distanceTo(first));
  for (let i = 0; i < 180; i++) B.zombies.update(P, 1 / 60);
  out.early = list.map((z) => z.mood).join();
  list[0].goal = goal; list[0].turnTo('check');
  for (let i = 0; i < seconds * 60; i++) {
    Z.update(P, 1 / 60);
    list.forEach((z, n) => { if (out.joined[n] === null && z.mood === 'follow') out.joined[n] = +(i / 60).toFixed(1); });
    if (i % 300 === 0) out.moods.push(list.map((z) => z.mood[0]).join(''));
  }
  out.came = list.map((z, i) => `${Math.round(Math.hypot(start[i], 30))}>${Math.round(Math.hypot(z.position.x - goal.x, z.position.z - goal.z))}`);
  for (let i = 0; i < 60 * 45; i++) Z.update(P, 1 / 60);
  out.after = list.map((z) => z.mood).join();
  Z.scan = scan; return out;
}
/** A knot of them with only the nearest facing him, in the open. When does each come for him? */
export function knot(B, { count = 9, from = 26, seconds = 25 } = {}) {
  const Z = B.zombies, P = B.player, h = B.rig.heading, scan = Z.scan; Z.scan = () => {}; Z.slipping = 1e9; B.CONFIG.wolves.enabled = false;
  for (const z of [...Z.list]) Z.remove(z);
  const list = Array.from({ length: count }, (_, i) => { const d = from + i * 9, a = h + (Math.random() - 0.5) * 0.4; return Z.bring('+k' + i, P.position.x + Math.sin(a) * d, P.position.z + Math.cos(a) * d, i ? a : a + Math.PI, i % 3, 0, Math.random); });
  list.forEach((z) => { z.thaw = 1; z.roused = 1e4; z.fast = false; });
  const log = []; let ms = 0, n = 0;
  for (let i = 0; i < seconds * 60; i++) { B.condition.restore(1); const t = performance.now(); Z.update(P, 1 / 60); ms += performance.now() - t; n++; if (i % 180 === 0) log.push(list.map((z) => z.mood[0]).join('')); }
  Z.scan = scan; Z.slipping = 0; return { log, near: list.map((z) => Math.round(z.position.distanceTo(P.position))), ms: +(ms / n).toFixed(2) };
}
/** One that runs, set after him from `gap` metres while he runs flat out down a clear lane: how long before it has him? */
export function race(B, { gap = 20, runs = true, seconds = 20 } = {}) {
  const Z = B.zombies, P = B.player, V = P.position.constructor, home = P.position.clone(), scan = Z.scan; Z.scan = () => {}; B.CONFIG.wolves.enabled = false;
  for (const z of [...Z.list]) Z.remove(z);
  const clear = (x, z, a) => { for (let d = -gap; d < 60; d += 0.5) { const v = new V(x + Math.sin(a) * d, 0, z + Math.cos(a) * d), x0 = v.x, z0 = v.z, g = B.world.gen.sample(x0, z0); B.world.resolveCollisions(v, 0.5); if (Math.hypot(v.x - x0, v.z - z0) > 0.01 || g.waterDepth > 0) return false; } return true; };
  let f = null; for (let i = 0; i < 6000 && !f; i++) { const r = 5 + (i % 60), b = i * 2.4, a = i * 1.7, x = home.x + Math.sin(b) * r, z = home.z + Math.cos(b) * r; if (clear(x, z, a)) f = { x, z, a }; }
  if (!f) return 'no clear lane';
  B.goTo(f.x, f.z); B.rig.snapTo(P.position, f.a);
  const z = Z.bring('+r', f.x - Math.sin(f.a) * gap, f.z - Math.cos(f.a) * gap, f.a, 0, 0, Math.random); z.thaw = 1; z.roused = 1e4; z.fast = true; z.notice = 1; z.goal = { x: P.position.x, z: P.position.z }; z.turnTo('chase');
  if (runs) { B.input.held.add('KeyW'); B.input.held.add('ShiftLeft'); }
  let t = 0, top = 0, his = 0; for (; t < seconds && z.mood !== 'grab'; t += 1 / 60) { B.condition.restore(1); B.update(1 / 60); top = Math.max(top, z.speed); his = Math.max(his, Math.hypot(P.velocity.x, P.velocity.z)); }
  B.input.held.clear(); Z.scan = scan;
  return { t: +t.toFixed(1), top: +top.toFixed(1), his: +his.toFixed(1), mood: z.mood, gap: +z.position.distanceTo(P.position).toFixed(1), lane: f };
}
/** How soon one in the open makes him out, facing him, at each distance: null if not in 12 seconds. */
export function noticing(B, distances = [15, 25, 35, 45, 55], sneaks = false) {
  const Z = B.zombies, P = B.player, scan = Z.scan, out = {}; Z.scan = () => {}; B.CONFIG.wolves.enabled = false; Z.slipping = 1e9; P.sneaking = sneaks;
  const clear = B.senses.clear; B.senses.clear = () => 1;
  for (const d of distances) {
    for (const z of [...Z.list]) Z.remove(z);
    const z = Z.bring('+n' + d, P.position.x, P.position.z - d, 0, 0, 0, Math.random); z.thaw = 1; z.roused = 1e4;
    // It stands where it is put.
    const at = z.position.clone(); out[d] = null;
    for (let i = 0; i < 720; i++) { Z.update(P, 1 / 60); if (z.mood === 'chase') { out[d] = +(i / 60).toFixed(1); break; } z.position.copy(at); z.heading = 0; }
  }
  B.senses.clear = clear; Z.scan = scan; Z.slipping = 0; P.sneaking = false; return out;
}
/** Six after someone going across in front of them, who is then lost from sight. Where they are against where he is. */
export function crossing(B, seconds = 6) {
  const Z = B.zombies, P = B.player, V = P.position.constructor, scan = Z.scan, p = P.position.clone(), clear = B.senses.clear; Z.scan = () => {}; Z.slipping = 1e9;
  for (const z of [...Z.list]) Z.remove(z);
  const him = { position: p.clone(), velocity: new V(4.5, 0, 0), sneaking: false, prone: false, down: false, heading: 0, grabbed: false, struggle: 0 };
  const list = Array.from({ length: 6 }, (_, i) => { const z = Z.bring('+c' + i, p.x + (i - 2.5) * 0.8, p.z - 22, 0, i % 3, 0, Math.random); z.thaw = 1; z.roused = 1e4; z.fast = true; z.notice = 1; z.goal = { x: p.x, z: p.z }; z.turnTo('chase'); return z; });
  B.senses.clear = () => 1; let nearest = 99;
  const go = (s) => { for (let i = 0; i < s * 60; i++) { him.position.x += him.velocity.x / 60; him.position.y = B.world.heightAt(him.position.x, him.position.z); Z.update(him, 1 / 60); nearest = Math.min(nearest, ...list.map((z) => z.position.distanceTo(him.position))); } };
  go(seconds / 2); const xs = list.map((z) => z.position.x), spread = Math.max(...xs) - Math.min(...xs), mid = list.map((z) => Math.round(z.position.distanceTo(him.position)));
  B.senses.clear = () => 0; const lost = him.position.x; go(5); const on = list.map((z) => Math.round(z.position.x - lost));
  B.senses.clear = clear; Z.scan = scan; Z.slipping = 0;
  return { mid, spread: +spread.toFixed(1), nearest: +nearest.toFixed(1), wentOnPastWhereLost: on, moods: list.map((z) => z.mood).join() };
}
