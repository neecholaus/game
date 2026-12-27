/** The dead getting past things. Puts a row of something across open ground and sets some of them walking at it. */
import { sheet } from '/tools/jumps.js';
import { PROPS } from '/src/world/props/catalog.ts';
export function setup(B, kind = 'fence') {
  const Z = B.zombies, W = B.world, P = B.player; Z.scan = () => {}; Z.slipping = 1e9; B.CONFIG.wolves.enabled = false; B.CONFIG.falls.theirTrips = 0;
  for (const z of [...Z.list]) Z.remove(z);
  const home = P.position; let f = null;
  for (let i = 0; i < 9000 && !f; i++) { const r = 12 + i / 20, a = i * 2.4, x = home.x + Math.sin(a) * r, z = home.z + Math.cos(a) * r; if (!W.propsNear(x, z, 9).some((p) => p.radius > 0) && !W.shelters.near(x, z, 9) && [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].every(([u, v]) => { const s = W.gen.sample(x + u, z + v); return s.waterDepth <= 0 && Math.abs(W.heightAt(x + u, z + v) - W.heightAt(x, z)) < 0.9; })) f = { x, z }; }
  if (!f) return null;
  B.goTo(f.x + 7, f.z + 12);
  const props = []; for (let i = -2; i <= 2; i++) { const x = f.x + i * 2.4; const p = { kind, variant: 0, x, y: W.heightAt(x, f.z), z: f.z, rotation: 0, scale: 1, radius: PROPS[kind].radius, half: PROPS[kind].half ?? 0 }; props.push(p); W.add(p); }
  return { f, props };
}
/** Pictures of one going over. */
export function film(B, at, { fast = false, every = 8, cols = 6, rows = 3, from = 2.2, crawls = false, look = 0, turn = 0, mood = 'chase' } = {}) {
  const Z = B.zombies, { f } = at, pic = sheet(B, cols, rows), y = B.world.heightAt(f.x, f.z), log = [];
  for (const z of [...Z.list]) Z.remove(z);
  const z = Z.bring('+f' + Math.random(), f.x + 0.4 + Math.sin(turn) * from, f.z - from, 0, look, 0, Math.random); z.fast = fast; z.thaw = 1; z.roused = 1e4; z.notice = 1;
  if (crawls) { z.rig.sever('shinL'); z.crawls = true; z.lying = 1; }
  const scan = Z.look; Z.look = () => {}; z.goal = { x: f.x + 0.4 - Math.sin(turn) * 9, z: f.z + 9 }; z.turnTo(mood);
  let t = 0, began = null, i = 0, up = null;
  while (i < cols * rows && t < 25) { B.condition.restore(1); B.update(1 / 60); t += 1 / 60; if (z.haul || z.rag) began ??= t; if (began && up === null && !z.haul && !z.rag) up = t; if (began !== null && Math.round((t - began) * 60) % every === 0) { pic(i++, [f.x + 6.2, y + 1.5, f.z + 0.7], [f.x + 0.4, y + 0.65, f.z + 0.7], 46); log.push(z.haul ? 'h' + z.haul.t.toFixed(1) : z.rag ? (z.rising ? 'r' : 'd') : 'w'); } }
  for (let k = 0; k < 60; k++) B.update(1 / 60);
  Z.look = scan;
  return { t: +t.toFixed(1), began, up, log: log.join(' '), past: +(z.position.z - f.z).toFixed(2), mood: z.mood };
}
