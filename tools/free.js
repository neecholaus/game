/**
 * Frees each of the family by day, by night, by force and by luring the dead in. Dev tool:
 *   const { frees } = await import('/tools/free.js'); frees(blackfrost, ['s1'], ['day', 'night', 'force', 'lure']); then window.freed.
 * `day` waits for the guards to go off, `night` creeps past whoever is awake, `force` walks in shooting,
 * `lure` has eight of the dead come to the house first, as a radio or a flare by the door would bring them.
 */
import { Bot } from '/tools/bot.js';
const DT = 1 / 60, rest = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });

export async function free(B, seed, n, how) {
  window.requestAnimationFrame = () => 0;
  B.loadSeed(seed);
  const F = B.family, m = F.members[n], s = m.holder, S = B.survivors, Z = B.zombies, scan = Z.scan, bot = new Bot(B), out = { seed, who: m.kin.name, how, people: s.stock.people };
  B.CONFIG.wolves.enabled = false; Z.scan = () => {}; for (const z of [...Z.list]) Z.remove(z);
  let t = 0;
  const key = (code, ms = 4) => { dispatchEvent(new KeyboardEvent('keydown', { code })); for (let i = 0; i < ms; i++) B.update(DT); dispatchEvent(new KeyboardEvent('keyup', { code })); B.update(DT); };
  const step = async (act, until, limit) => { const from = t; let i = 0; while (!until() && t - from < limit && !B.player.down) { act(); B.cold.heat = 1; if (bot.once) { dispatchEvent(new KeyboardEvent('keyup', { code: bot.once })); bot.once = null; } bot.wait -= DT; bot.t += DT; t += DT; B.update(DT); if (++i % 30 === 0) await rest(); } return until(); };
  const guards = () => S.list.filter((g) => g.alive && g.home === s), stirred = () => guards().some((g) => g.mood !== 'calm');
  if (how === 'force' || how === 'lure') { for (const g of ['shotgun', 'pistol']) B.loadout.gain(g, false); B.bag.stow('shells', 24); B.bag.stow('bullets', 40); B.bag.stow('bandage', 3); B.guns.shotgun.reset(6); B.guns.pistol.reset(7); }
  B.clock.hour = how === 'night' ? 0.5 : how === 'lure' ? 14 : 10;
  const off = s.beside(s.layout.door, 52), far = B.world.freeSpot(off.x, off.z, 0.4); B.goTo(far.x, far.z);
  const door = s.beside(s.layout.door, 2.5), untie = () => { if (bot.walk(m.position, 1)) { bot.face(Math.atan2(m.position.x - bot.at.x, m.position.z - bot.at.z)); if (!B.player.busy) bot.tap('KeyG'); } };
  const quiet = how === 'day' || how === 'night'; if (quiet) key('KeyC');
  if (how === 'day') out.left = await step(() => {}, () => guards().length > 0 && guards().every((g) => g.out && !s.contains(g.position.x, g.position.z) && Math.hypot(g.position.x - s.plan.x, g.position.z - s.plan.z) > 24), 900);
  else await step(() => {}, () => false, how === 'night' ? 40 : 4);
  if (how === 'lure') { Z.summon(8, s.plan, 38, door, 200); const was = guards().length; await step(() => {}, () => !guards().length || !Z.list.some((z) => z.alive), 150); out.lure = `${was} to ${guards().length} guards, ${Z.list.filter((z) => z.alive).length} dead left`; }
  out.waited = Math.round(t); const at = t; bot.angry = how === 'force';
  let woke = false; const watch = () => { if (stirred()) woke = true; };
  await step(() => { watch(); if (!quiet) { if (bot.fight() || bot.heal()) return; B.input.chopping = false; } untie(); }, () => m.free, 240);
  out.freed = m.free; out.took = Math.round(t - at);
  if (m.free) await step(() => { watch(); if (!quiet && (bot.fight() || bot.heal())) return; bot.walk(off, 2); }, () => Math.hypot(bot.at.x - s.plan.x, bot.at.z - s.plan.z) > 45, 120);
  Object.assign(out, { away: Math.hypot(bot.at.x - s.plan.x, bot.at.z - s.plan.z) > 45, noticed: woke, health: +B.condition.health.toFixed(2), died: B.player.down, guards: guards().length, with: m.where });
  bot.still(); B.input.chopping = B.input.aiming = false; if (B.player.sneaking) key('KeyC'); Z.scan = scan;
  return out;
}
export function frees(B, seeds, hows) { window.freed = []; window.freedDone = false; (async () => { for (const s of seeds) for (const how of hows) for (let n = 0; n < 3; n++) window.freed.push(JSON.stringify(await free(B, s, n, how).catch((e) => ({ s, n, how, failed: String(e.stack) })))); window.freedDone = true; })(); }
