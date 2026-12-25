/**
 * What a weapon does to the dead, over many tries. Dev tool:
 *   const { hits } = await import('/tools/hits.js'); await hits(blackfrost, 'machinegun', 6, 50)
 * `burst` is how many seconds the trigger is held; without it, until the target drops. Gives averages.
 */
export async function hits(B, id, metres, tries = 50, burst = 0, up = 1.2) {
  window.requestAnimationFrame = () => 0;
  const Z = B.zombies, P = B.player, V = P.position.constructor, scan = Z.scan, notes = [];
  Z.scan = () => {}; Z.slipping = 1e9; B.CONFIG.wolves.enabled = false; B.clock.hour = 12;
  const run = (n) => { for (let i = 0; i < n; i++) { B.condition.restore(1); B.cold.heat = 1; B.update(1 / 60); } };
  B.loadout.load({ owned: ['axe', id], chosen: id }); run(150);
  const gun = B.guns[id], h = B.rig.heading, home = { x: P.position.x, z: P.position.z };
  for (let k = 0; k < tries; k++) {
    for (const z of [...Z.list]) Z.remove(z);
    B.input.aiming = false; B.goTo(home.x, home.z); run(5);
    gun.stored = 100; gun.chambered = true; gun.stop(); run(80);
    const z = Z.bring('+h' + Math.random(), home.x + Math.sin(h) * metres, home.z + Math.cos(h) * metres, h + Math.PI, k % Z.spare.length, 0, Math.random);
    z.thaw = 1; z.roused = 90; run(2);
    const from = z.position.clone(); let shots = 0, dead = null, most = 0;
    const from3 = P.shoulderPoint(new V()), fire = () => { P.mark3.set(z.position.x, z.position.y + (z.alive && z.lying ? 0.22 : up), z.position.z); };
    const every = gun.numbers.cycleSeconds ?? 0.17;
    let next = 0;
    for (let t = 0; t < (burst || 4); t += 1 / 60) {
      if (t >= next && (burst || z.alive)) { fire(); B.gunfire.fire(id, P, B.world, B.puffs); shots++; next = t + every - 1e-6; }
      run(1); most = Math.max(most, z.position.distanceTo(from));
      if (!z.alive && dead === null) dead = shots;
    }
    run(20);
    notes.push({ shots: dead ?? 99, off: z.rig.lost.size, head: z.rig.lost.has('head'), which: [...z.rig.lost], fell: z.alive && z.lying ? 1 : 0, apart: z.wrecked, back: most });
  }
  Z.scan = scan;
  const kills = notes.map((n) => n.shots).sort((a, b) => a - b), mean = (f) => +(notes.reduce((s, n) => s + f(n), 0) / notes.length).toFixed(2);
  return { id, metres, burst, shotsToKill: mean((n) => n.shots), typical: kills[kills.length >> 1], worst: kills[kills.length - 1], in4: mean((n) => (n.shots <= 4 ? 1 : 0)), lostSomething: mean((n) => (n.off ? 1 : 0)), heads: mean((n) => (n.head ? 1 : 0)), which: notes.flatMap((n) => n.which).reduce((s, p) => ({ ...s, [p]: (s[p] ?? 0) + 1 }), {}), fell: mean((n) => n.fell), partsOff: mean((n) => n.off), apart: mean((n) => (n.apart ? 1 : 0)), back: mean((n) => n.back) };
}
