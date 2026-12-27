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
