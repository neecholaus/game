/** The way in, on one sheet: menu, flight, looking down, the jump, the fall, landing, up. Use straight after loading. */
import { sheet } from './jumps.js';
export function drop(B) {
  const errors = [], was = console.error; console.error = (e) => errors.push(String(e?.stack ?? e).slice(0, 300));
  const step = (n) => { for (let i = 0; i < n; i++) B.update(1 / 60); };
  // Not in the middle of a flash.
  const calm = () => { for (let n = 0; B.lightning.flash > 0.02 && n < 200; n++) step(1); };
  const s = sheet(B, 3, 3), shot = (i) => { calm(); s(i); }, D = B.drop, out = {};
  step(150); shot(0);
  document.querySelector('.main-menu nav button').click();
  step(150); shot(1); D.pitch = 0.8; step(20); shot(2);
  B.input.pressed.add('Space'); step(1); out.phase = D.phase; out.seconds = D.seconds;
  step(20); s(3); step(60); s(4); step(60); s(5);
  let n = 0; while (D.phase === 'fall' && n++ < 900) step(1);
  step(8); s(6); step(40); s(7);
  n = 0; while (D.phase !== 'done' && n++ < 600) step(1);
  out.gotUp = n / 60; step(20); s(8);
  console.error = was;
  return { ...out, phaseAfter: D.phase, errors: errors.slice(0, 3) };
}

/** From landing to the crate standing open in front of him. Use after `drop`. */
export function crate(B) {
  const step = (n) => { for (let i = 0; i < n; i++) B.update(1 / 60); }, s = sheet(B, 3, 2), C = B.crate, P = B.player, out = {};
  let n = 0; while (!C.object.visible && n++ < 600) step(1);
  out.after = n / 60;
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
