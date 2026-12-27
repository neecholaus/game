/** The lab without the walk: land, find the site, go there, meet them, call, hold out, fly home. */
import { sheet } from './jumps.js';
export function land(B) {
  const D = B.drop, step = (n) => { for (let i = 0; i < n; i++) B.update(1 / 60); };
  if (D.phase === 'menu') document.querySelector('.main-menu nav button').click();
  for (let i = 0; i < 700; i++) { step(1); if (D.phase === 'flight') break; }
  B.input.pressed.add('Space'); step(1);
  let n = 0; while (D.phase !== 'done' && n++ < 1500) step(1);
  n = 0; let worst = 0; while (!B.mission.lab && n++ < 1500) { const t = performance.now(); step(1); worst = Math.max(worst, performance.now() - t); }
  const l = B.mission.lab?.plan, p = B.player.position;
  return { frames: n, worst, away: l && Math.hypot(l.x - p.x, l.z - p.z), plan: l, north: l && B.world.gen.sample(l.x, l.z).north, notes: B.mission.notes, marks: B.mission.marks() };
}
export function views(B) {
  const M = B.mission, l = M.lab, s = sheet(B, 3, 2), step = (n) => { for (let i = 0; i < n; i++) B.update(1 / 60); };
  const a = l.toWorld(3, 22); B.goTo(a.x, a.z); step(30);
  const y = l.floor, at = (x, z, up) => { const p = l.toWorld(x, z); return [p.x, y + up, p.z]; };
  s(0, at(3, 24, 2.2), at(0, 0, 2.5)); s(1, at(-15, 13, 4), at(0, 0, 2)); s(2, at(16, -11, 5), at(0, 0, 2));
  s(3, at(0.6, 60, 24), at(0, 0, 0));
  l.open = true; const i = l.toWorld(0.6, 1.6); B.goTo(i.x, i.z); step(40);
  s(4, at(3.9, 2.4, 1.9), at(-2.5, -2, 0.7), 70); s(5, at(-3.6, 2.4, 1.9), at(2.5, -2.4, 0.8), 70);
  return { phase: M.phase, team: M.team.names, zombies: B.zombies.list.length, notes: M.notes };
}
/** From inside the lab to the last words. He is kept alive, so that only the pickup is being looked at. */
export function pickup(B) {
  const M = B.mission, l = M.lab, s = sheet(B, 3, 3), D = B.drop, out = { zombies: [] };
  const step = (n) => { for (let i = 0; i < n; i++) { B.condition.restore(); B.update(1 / 60); } };
  const i = l.toWorld(0.6, 0.6); B.goTo(i.x, i.z); step(20);
  out.offers = M.actions().map((a) => a.hint);
  B.input.pressed.add('KeyG'); step(2); out.phase = M.phase;
  let n = 0; const view = (k) => { const p = l.toWorld(-9, 9), h = D.heli.position; s(k, [p.x, l.floor + 3, p.z], [h.x, h.y + 1.5, h.z], 55); };
  while (M.phase === 'called' && n++ < 6000) { step(1); if (n % 900 === 0) out.zombies.push(B.zombies.list.filter((z) => z.alive).length); if (n === 60 * 64) view(0); if (n === 60 * 69) view(1); if (n === 60 * 73) view(2); }
  out.wait = n / 60; view(3); step(90); view(4);
  n = 0; while (!M.team.aboard && n++ < 3000) step(1); out.boarded = n / 60; step(10); view(5);
  const h = D.heli, dx = Math.cos(h.heading) * 3, dz = -Math.sin(h.heading) * 3; B.goTo(h.position.x + dx, h.position.z + dz); step(10);
  out.then = M.actions().map((a) => a.hint); out.goal = M.goal;
  s(6, [h.position.x + dx * 1.6 + 1.5, h.position.y + 2.2, h.position.z + dz * 1.6], [h.position.x, h.position.y + 1.3, h.position.z], 60);
  B.input.pressed.add('KeyG'); step(2); out.drop = D.phase; step(240); s(7); step(420); s(8);
  return { ...out, words: M.words, end: document.querySelector('.end').textContent, camera: B.rig.camera.position.y, heli: h.position.y };
}
