/** How much a crowd of the dead takes out of him if he stands still, or runs from it. Dev tool: `crowd(blackfrost, 4, true)`. */
export async function crowd(B, count, runs, seconds = 12) {
  window.requestAnimationFrame = () => 0;
  const Z = B.zombies, P = B.player, key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
  const on = B.CONFIG.zombies.enabled, wolves = B.CONFIG.wolves.enabled;
  B.CONFIG.wolves.enabled = false;
  // Somewhere with a clear lane to run down.
  const s = B.world.shelters.list[0], V = P.position.constructor, clear = (x, z, a) => { for (let d = 0; d < 45; d += 0.4) { const v = new V(x + Math.sin(a) * d, 0, z + Math.cos(a) * d), x0 = v.x, z0 = v.z, g = B.world.gen.sample(x0, z0); B.world.resolveCollisions(v, 0.45); if (Math.hypot(v.x - x0, v.z - z0) > 0.01 || g.waterDepth > 0) return false; } return true; };
  let f = null, out = 0;
  for (let i = 0; i < 4000 && !f; i++) { const r = 20 + (i % 40), b = i * 2.4, a = i * 1.7, x = s.plan.x + Math.sin(b) * r, z = s.plan.z + Math.cos(b) * r; if (clear(x, z, a)) { f = { x, z }; out = a; } }
  if (!f) return 'no clear lane';
  B.goTo(f.x, f.z); B.condition.restore(1); B.cold.heat = 1; B.clock.hour = 12;
  const scan = Z.scan; Z.scan = () => {};
  for (const z of [...Z.list]) Z.remove(z);
  for (let i = 0; i < count; i++) {
    const a = out + Math.PI + (count > 1 ? (i / (count - 1) - 0.5) * Math.PI * 1.2 : 0), z = Z.bring(`+t${i}`, f.x + Math.sin(a) * 0.95, f.z + Math.cos(a) * 0.95, a + Math.PI, 0, 0, Math.random);
    z.thaw = 1; z.roused = 90; z.goal = { x: f.x, z: f.z }; z.notice = 1; z.turnTo('chase');
  }
  B.rig.mode = 'look'; B.rig.aim = out + Math.PI;
  let t = 0, held = 0, bites = 0, hp = 1;
  if (runs) { key('keydown', 'KeyW'); key('keydown', 'ShiftLeft'); }
  for (; t < seconds && !P.down; t += 1 / 60) { B.update(1 / 60); if (P.grabbed) held += 1 / 60; if (B.condition.health < hp - 0.04) { bites++; } hp = B.condition.health; }
  key('keyup', 'KeyW'); key('keyup', 'ShiftLeft');
  const nearest = Math.min(...Z.list.filter((z) => z.alive).map((z) => z.position.distanceTo(P.position)));
  Z.scan = scan; B.CONFIG.zombies.enabled = on; B.CONFIG.wolves.enabled = wolves;
  return { count, runs, t: +t.toFixed(1), bites, held: +held.toFixed(1), health: +hp.toFixed(2), nearest: +nearest.toFixed(1), went: +Math.hypot(P.position.x - f.x, P.position.z - f.z).toFixed(1) };
}
