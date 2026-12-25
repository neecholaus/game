/**
 * The scripted player against so many of the dead, awake and coming, with so many rounds. Dev tool:
 *   const { duel } = await import('/tools/duel.js'); await duel(blackfrost, 1, 8, { shells: 2 })
 * Gives how often he lived, the health he had left and how long it took.
 */
import { Bot } from './bot.js';
export async function duel(B, count, tries = 8, { shells = 0, bullets = 0, fast = 0, metres = 14, seconds = 40, health = 1, heat = 1, bot: make = (b) => new Bot(b) } = {}) {
  window.requestAnimationFrame = () => 0;
  const Z = B.zombies, out = [], scan = Z.scan;
  Z.scan = () => {}; B.CONFIG.wolves.enabled = false; B.clock.hour = 12;
  const w = B.home.toWorld(0, 26), at = B.world.freeSpot(w.x, w.z, 0.5);
  for (let k = 0; k < tries; k++) {
    for (const z of [...Z.list]) Z.remove(z);
    B.goTo(at.x, at.z); B.condition.restore(health); B.cold.heat = heat;
    B.loadout.load({ owned: ['axe', 'shotgun', 'pistol'], chosen: 'shotgun' });
    for (const g of ['shotgun', 'pistol']) B.guns[g].reset(g === 'shotgun' ? Math.min(5, shells) : Math.min(7, bullets));
    for (let i = 0; i < count; i++) { const a = Math.random() * 1.6 + k, z = Z.bring('+d' + k + i, at.x + Math.sin(a) * (metres + i), at.z + Math.cos(a) * (metres + i), a + Math.PI, i % Z.spare.length, 0, Math.random); z.thaw = 1; z.roused = 90; z.fast = i < fast; z.goal = { x: at.x, z: at.z }; z.notice = 1; z.turnTo('chase'); }
    const bot = make(B); bot.think = () => { if (!bot.fight()) { B.input.aiming = B.input.chopping = false; bot.still(); } };
    await bot.play(seconds, () => !Z.list.some((z) => z.alive));
    out.push({ lived: !B.player.down, health: B.condition.health, t: bot.t, left: Z.list.filter((z) => z.alive).length });
    if (B.player.down) B.loadSeed(B.world.gen.seedText);
    Z.scan = () => {};
  }
  Z.scan = scan;
  const mean = (f) => +(out.reduce((s, o) => s + f(o), 0) / out.length).toFixed(2);
  return { count, shells, bullets, fast, lived: mean((o) => +o.lived), health: mean((o) => o.health), seconds: mean((o) => o.t), left: mean((o) => o.left) };
}
