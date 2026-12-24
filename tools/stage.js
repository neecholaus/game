/** Puts him on the nearest snowmobile, running, with a clear run ahead. Dev tool for looking at riding: `(await import('/tools/stage.js')).onSled(blackfrost)`. */
export function onSled(B, hour = 12) {
  window.requestAnimationFrame = () => 0;
  B.CONFIG.wolves.enabled = false; B.zombies.scan = () => {}; for (const z of [...B.zombies.list]) B.zombies.remove(z);
  const m = B.garage.list[0], V = B.player.position.constructor;
  window.kd = (code) => dispatchEvent(new KeyboardEvent('keydown', { code })); window.ku = (code) => dispatchEvent(new KeyboardEvent('keyup', { code }));
  window.go = (s) => { for (let i = 0; i < s * 60; i++) { B.condition.restore(1); B.cold.heat = 1; B.update(1 / 60); } };
  B.clock.hour = hour; B.goTo(m.position.x + 3, m.position.z + 3); window.go(10); B.reading.clear(); m.plug = true; m.fuel = 1;
  let best = 0, way = 0;
  for (let i = 0; i < 96; i++) {
    const a = i * 0.0655; let d = 2;
    for (; d < 90; d++) { const x = m.position.x + Math.sin(a) * d, z = m.position.z + Math.cos(a) * d, p = new V(x, 0, z), s = B.world.gen.sample(x, z); B.world.resolveCollisions(p, 1); if (Math.hypot(p.x - x, p.z - z) > 0.001 || (s.waterDepth > 0 && !s.ice)) break; }
    if (d > best) { best = d; way = a; }
  }
  m.heading = way; m.lay(1); B.garage.getOn(m); B.rig.mode = 'look'; B.rig.aim = way + Math.PI;
  while (!m.running) { window.kd('KeyW'); window.go(0.05); window.ku('KeyW'); window.go(1.1); }
  window.m = m;
  return { clear: best, way };
}
