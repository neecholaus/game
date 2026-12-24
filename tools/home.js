/**
 * Brings the family home on each seed: walks in, unties each one, and walks (or rides) back, watching that nobody is stuck,
 * lost or in a wall. Guards, the dead and wolves are taken away, so this is only about finding the way.
 * Dev tool: `const { homes } = await import('/tools/home.js'); homes(blackfrost, ['s1'], { ride: false })`, then window.brought.
 */
import { Bot } from '/tools/bot.js';
const DT = 1 / 60, rest = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });

export async function bring(B, seed, { ride = false } = {}) {
  window.requestAnimationFrame = () => 0;
  B.loadSeed(seed);
  B.CONFIG.wolves.enabled = false; B.CONFIG.zombies.enabled = false; B.CONFIG.survivors.enabled = false; B.CONFIG.band.raids = false;
  const F = B.family, home = B.home, V = B.player.position.constructor, out = { seed, kin: F.members.length, tokens: F.tokens().length, trips: [] };
  const bot = new Bot(B), step = async (n, act = () => {}) => { for (let i = 0; i < n; i++) { act(); B.condition.restore(1); B.cold.heat = 1; for (const m of F.members) m.heat = Math.max(m.heat, 0.5); if (bot.once) { dispatchEvent(new KeyboardEvent('keyup', { code: bot.once })); bot.once = null; } bot.wait -= DT; bot.t += DT; B.update(DT); if (i % 20 === 0) await rest(); } };
  for (const m of F.members) {
    const s = m.holder, trip = { who: m.kin.name, from: Math.round(Math.hypot(s.plan.x - home.plan.x, s.plan.z - home.plan.z)) }; out.trips.push(trip);
    const door = s.beside(s.layout.door, 3); B.goTo(door.x, door.z); await step(60);
    let t = 0;
    while (m.where === 'held' && t < 40) { await step(1, () => { const p = m.position; if (bot.walk(p, 1.0)) { bot.face(Math.atan2(p.x - bot.at.x, p.z - bot.at.z)); if (!B.player.busy) bot.tap('KeyG'); } }); t += DT; }
    trip.freed = m.where === 'follow' ? +t.toFixed(0) : 'NO';
    if (m.where !== 'follow') continue;
    let far = 0, wall = 0, jumps = 0, last = m.position.clone(); t = 0;
    const watch = () => { const d = m.position.distanceTo(B.player.position); far = Math.max(far, d); if (last.distanceTo(m.position) > 1.5 && m.where === 'follow') jumps++; last.copy(m.position); const p = new V(m.position.x, 0, m.position.z); B.world.resolveCollisions(p, 0.1); if (Math.hypot(p.x - m.position.x, p.z - m.position.z) > 0.05 && m.where !== 'ride') wall++; };
    const goal = home.toWorld(0.3, 0.4), limit = 60 + trip.from * 1.1;
    while (m.where !== 'home' && t < limit) { await step(1, () => { watch(); if (bot.walk(goal, 0.8, Math.floor(t / 20) % 2 === 1)) { /* wait inside */ } }); t += DT; }
    if (m.where !== 'home') { const q = home.toLocal(B.player.position.x, B.player.position.z), k = s.toLocal(B.player.position.x, B.player.position.z); trip.stopped = { fromHome: [q.x, q.z].map(Math.round), fromThere: [k.x, k.z].map(Math.round), door: [home.open, home.door.boards], prompt: document.querySelector('.prompt')?.textContent }; }
    Object.assign(trip, { home: m.where === 'home' ? +t.toFixed(0) : 'NO ' + m.where, far: +far.toFixed(1), wall, jumps, worst: +m.worst.toFixed(1), gap: +m.position.distanceTo(B.player.position).toFixed(1) });
  }
  // A while at home, all of them moving about, and then a save and a load.
  bot.still();
  await step(60 * 60);
  out.strays = F.members.filter((m) => !home.contains(m.position.x, m.position.z)).map((m) => { const q = home.toLocal(m.position.x, m.position.z); return `${m.kin.name} ${q.x.toFixed(1)},${q.z.toFixed(1)} ${home.open} ${home.door.boards}`; });
  const inside = () => F.members.filter((m) => home.contains(m.position.x, m.position.z)).length;
  out.inside = inside();
  const kept = JSON.parse(JSON.stringify(F.save())); F.enter(B.world); F.load(kept); await step(5);
  out.saved = F.members.every((m) => m.where === 'home') && inside();
  return out;
}
export async function homes(B, seeds, how) { window.brought = []; window.broughtDone = false; for (const s of seeds) window.brought.push(await bring(B, s, how).catch((e) => ({ seed: s, failed: String(e.stack) }))); window.broughtDone = true; }
