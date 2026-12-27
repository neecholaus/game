/** The way in, on one sheet: menu, looking up, the helicopter, the jump, the fall, landing, up. Use straight after loading. */
import { sheet } from './jumps.js';
export function drop(B) {
  const step = (n) => { for (let i = 0; i < n; i++) B.update(1 / 60); };
  // Not in the middle of a flash.
  const calm = () => { for (let n = 0; B.lightning.flash > 0.02 && n < 200; n++) step(1); };
  const s = sheet(B, 3, 4), shot = (i) => { calm(); s(i); }, D = B.drop, P = B.player.position, out = {};
  const until = (go, most = 900) => { let n = 0; while (!go() && n++ < most) step(1); return n / 60; };
  step(30); shot(0);
  document.querySelector('.main-menu .new').click();
  step(230); shot(1); until(() => B.crate.aloft); out.crateFell = 0; step(20); s(2); step(60); s(3); step(60); s(4);
  out.crateFell = 140 / 60 + until(() => B.crate.landed); s(5); out.himThen = D.phase + ' ' + Math.round(P.y - D.below.y); step(14); s(6); step(35); s(7);
  out.himAfter = until(() => D.phase === 'down'); s(8); step(14); s(9);
  out.gotUp = until(() => D.phase === 'done'); out.off = Math.hypot(P.x - D.eye.x, P.z - D.eye.z); out.crateOff = P.distanceTo(B.crate.position); s(10); step(150); s(11);
  return { ...out, phaseAfter: D.phase };
}

/** From landing to the crate standing open in front of him. Use after `drop`. */
export function crate(B) {
  const step = (n) => { for (let i = 0; i < n; i++) B.update(1 / 60); }, s = sheet(B, 3, 2), C = B.crate, P = B.player, out = {};
  let n = 0;
  B.rig.snapTo(P.position, Math.atan2(C.position.x - P.position.x, C.position.z - P.position.z)); step(100); s(0);
  n = 0; while (!C.landed && n++ < 600) step(1);
  step(6); s(1); step(60); s(2);
  out.off = P.position.distanceTo(C.position);
  B.input.held.add('KeyW'); n = 0; while (C.behind(P.position, P.heading) === null && n++ < 600) { B.rig.snapTo(P.position, Math.atan2(C.position.x - P.position.x, C.position.z - P.position.z)); step(1); }
  step(20); B.input.held.delete('KeyW'); step(20); out.reached = n / 60;
  B.input.pressed.add('KeyG'); step(90); s(3); out.first = C.trunk.list.length;
  B.input.held.add('KeyG'); B.input.pressed.add('KeyG'); step(100); s(4); step(400); s(5); B.input.held.delete('KeyG');
  return { ...out, left: C.trunk.list.map((l) => l.key ?? l.what), has: B.loadout.owned ?? Object.keys(B.loadout), pack: B.player.rig.backpack.visible, errors: 0 };
}

/** The landing in several worlds, one row each: the helicopter in sight, the crate landing, him down, and up. Give a weather for each row. */
export async function worlds(B, seeds, skies) {
  const s = sheet(B, 4, seeds.length), D = B.drop, out = [];
  let worst = 0; const step = (n) => { for (let i = 0; i < n; i++) { const t = performance.now(); B.update(1 / 60); worst = Math.max(worst, performance.now() - t); } };
  const until = (go, most = 1200) => { let n = 0; while (!go() && n++ < most) step(1); return n / 60; };
  for (const [i, seed] of seeds.entries()) {
    B.loadSeed(seed); B.weather.begin(skies[i]); step(150); worst = 0;
    document.querySelector('.main-menu .new').click();
    step(320); s(i * 4); until(() => B.crate.landed); step(4); s(i * 4 + 1); until(() => D.phase === 'down'); step(14); s(i * 4 + 2);
    const up = until(() => D.phase === 'done'), P = B.player.position, eye = Math.hypot(P.x - D.eye.x, P.z - D.eye.z), before = until(() => B.crate.landed); step(40); s(i * 4 + 3);
    out.push({ seed, up, eye, before, crate: P.distanceTo(B.crate.position), worst: Math.round(worst) });
  }
  return out;
}
