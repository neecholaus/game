/**
 * Slipping past a crowd of the dead, many times over. Dev tool:
 *   const { slip } = await import('/tools/slip.js'); await slip(blackfrost, { how: 'sneak', hour: 23, gap: 12, flare: true })
 * A knot of them stands `gap` metres off the middle of a 50 m walk. Gives the share of tries nobody came after him,
 * and how close the nearest got. `how` is walk, sneak or crawl. With `flare`, one is thrown past them first.
 * He gives any that drift within `wary` metres of his way a wider berth, as anyone would; 0 makes him walk a dead straight line.
 */
export async function slip(B, { how = 'sneak', hour = 23, gap = 12, count = 9, flare = false, wary = 9, tries = 12 } = {}) {
  window.requestAnimationFrame = () => 0;
  const Z = B.zombies, P = B.player, V = P.position.constructor, scan = Z.scan, key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
  Z.scan = () => {}; B.CONFIG.wolves.enabled = false; B.rig.mode = 'look';
  const h = B.home.plan, open = (x, z, a) => { for (let d = 0; d < 50; d += 1) { const v = new V(x + Math.sin(a) * d, 0, z + Math.cos(a) * d), q = { x: v.x, z: v.z }; B.world.resolveCollisions(v, 0.45); if (Math.hypot(v.x - q.x, v.z - q.z) > 0.01 || B.world.gen.sample(q.x, q.z).waterDepth > 0) return false; } return true; };
  const lanes = [];
  for (let i = 0; i < 6000 && lanes.length < 4; i++) { const r = 40 + (i % 50), b = i * 2.4, a = i * 1.7, x = h.x + Math.sin(b) * r, z = h.z + Math.cos(b) * r; if (open(x, z, a)) lanes.push({ x, z, a }); }
  let clean = 0, left = 0; const near = [], lured = [], why = {};
  for (let k = 0; k < tries; k++) {
    const { x, z, a } = lanes[k % lanes.length], side = k % 2 ? 1 : -1, sin = Math.sin(a), cos = Math.cos(a);
    for (const q of [...Z.list]) Z.remove(q);
    B.flares.clear(); B.goTo(x, z); B.clock.hour = hour; B.condition.restore(1); P.heading = a; B.rig.aim = a + Math.PI;
    for (let i = 0; i < 90; i++) B.update(1 / 60);
    for (let i = 0; i < count; i++) {
      const u = 25 + (Math.random() - 0.5) * 10, v = side * (gap + Math.random() * 6), q = Z.bring(`+p${k}.${i}`, x + sin * u + cos * v, z + cos * u - sin * v, Math.random() * 6.28, i % Z.spare.length, 0, Math.random);
      q.thaw = 1; q.lying = 0; q.hardy = 0;
    }
    if (how !== 'walk') { key('keydown', 'KeyC'); for (let i = 0; i < (how === 'crawl' ? 60 : 4); i++) B.update(1 / 60); key('keyup', 'KeyC'); }
    if (flare) { B.flares.strike(); const u = 25, v = side * (gap + 14), at = new V(x + sin * u + cos * v, 0, z + cos * u - sin * v); at.y = B.world.heightAt(at.x, at.z); B.flares.held.object?.updateMatrixWorld?.(); B.update(1 / 60); B.flares.throw(at); for (let i = 0; i < 60 * 8; i++) B.update(1 / 60); }
    let least = 99, chased = false, t = 0;
    lured.push(Z.list.filter((q) => q.mood === 'lured').length);
    key('keydown', 'KeyW');
    for (; t < 90 && Math.hypot(P.position.x - x, P.position.z - z) < 50 && !chased; t += 1 / 60) {
      B.condition.restore(1); B.cold.heat = 1; let px = 0, pz = 0; for (const q of Z.list) { const d = q.position.distanceTo(P.position); if (d < wary) { px += (P.position.x - q.position.x) / d * (1 - d / wary); pz += (P.position.z - q.position.z) / d * (1 - d / wary); } }
      const way = Math.atan2(sin + px * 2.5, cos + pz * 2.5) + Math.PI; B.rig.aim += Math.atan2(Math.sin(way - B.rig.aim), Math.cos(way - B.rig.aim)) * 0.1; B.update(1 / 60);
      for (const q of Z.list) { least = Math.min(least, q.position.distanceTo(P.position)); if (['chase', 'grab', 'beat'].includes(q.mood)) chased = true; if (chased && !why[k]) why[k] = `${q.mood} ${q.position.distanceTo(P.position).toFixed(0)}m`; }
    }
    key('keyup', 'KeyW'); if (how !== 'walk') { key('keydown', 'KeyC'); B.update(1 / 60); key('keyup', 'KeyC'); for (let i = 0; i < 60; i++) B.update(1 / 60); if (P.prone) { key('keydown', 'KeyC'); for (let i = 0; i < 60; i++) B.update(1 / 60); key('keyup', 'KeyC'); } }
    await new Promise((r) => setTimeout(r));
    if (!chased) clean++; near.push(least); left += t;
  }
  Z.scan = scan;
  return { how, hour, gap, flare, clean: `${clean}/${tries}`, nearest: +(near.reduce((p, q) => p + q, 0) / near.length).toFixed(1), lured: +(lured.reduce((p, q) => p + q, 0) / tries).toFixed(1), seconds: +(left / tries).toFixed(0), why: Object.values(why).join(', ') };
}

/** How many of the dead there are within reach, at rings out from home, averaged round the compass. */
export function crowdsAt(B, rings = [20, 60, 120, 200, 300, 450, 700]) {
  const Z = B.zombies, h = B.home.plan, size = B.CONFIG.zombies.cell, all = [];
  const cx = Math.floor(h.x / size), cz = Math.floor(h.z / size);
  for (let i = -17; i <= 17; i++) for (let j = -17; j <= 17; j++) all.push(...Z.dealt(cx + i, cz + j));
  const out = { total: all.length };
  for (const r of rings) { let n = 0, most = 0; for (let k = 0; k < 16; k++) { const x = h.x + Math.sin(k * 0.393) * r, z = h.z + Math.cos(k * 0.393) * r, c = all.filter((q) => Math.hypot(q.x - x, q.z - z) < B.CONFIG.zombies.appear).length; n += c / 16; most = Math.max(most, c); } out[r] = `${n.toFixed(1)} (${most})`; }
  return out;
}

/** Several of those one after another, in the background. Look at window.slips. */
export function slips(B, list) { window.slips = []; window.slipsDone = false; (async () => { for (const o of list) { window.slips.push(JSON.stringify(await slip(B, o))); await new Promise((r) => setTimeout(r)); } window.slipsDone = true; })().catch((e) => window.slips.push(String(e.stack))); }
