/**
 * Hands out of the ground. In the page, once a game has begun and `place` from grab.js has cleared it:
 * const U = await import('/tools/underfoot.js'); U.held(blackfrost, { tap: 0.2 })
 */
import { sheet } from './jumps.js';
export function held(B, { tap = null, from = 0.6, shoot = null, seconds = 7, shots = [], row = 0, cols = 4, rows = 2 } = {}) {
  const P = B.player, s = shots.length ? sheet(B, cols, rows) : null, said = [], hp = B.condition.health;
  B.zombies.slipping = 0; P.stamina.refill();
  const a = P.heading, z = B.underfoot.grab(P.position.x + Math.sin(a) * 0.5, P.position.z + Math.cos(a) * 0.5, true), at = P.position.clone();
  let was = '', since = 0, k = 0, moved = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const t = i / 60;
    if (tap && t > from && P.grabbed && (since += 1 / 60) >= tap) { since = 0; B.input.pressed.add('KeyF'); }
    if (shoot && t >= shoot.at && !shoot.done) { shoot.done = true; const h = z.rig.bones.head.getWorldPosition(P.position.clone()); z.hit({ power: shoot.power, from: P.position.clone().setY(P.position.y + 1.4), at: shoot.head ? h : z.position.clone().setY(z.position.y + 0.4), by: 'shot', drives: 0.3 }); }
    B.update(1 / 60);
    if (P.grabbed) moved = Math.max(moved, at.distanceTo(P.position));
    const now = `${z.mood}${z.grips ? ' grips' : ''}${P.grabbed ? ' HELD' : ''}${z.rag ? ' down' : ''}`;
    if (now !== was) { said.push(`${t.toFixed(2)} ${now} sunk ${z.sunk.toFixed(2)}`); was = now; }
    if (s && k < shots.length && t >= shots[k]) {
      const m = z.position, side = a + 1.1; s(row * cols + k, [m.x + Math.sin(side) * 2.3, m.y + 0.9, m.z + Math.cos(side) * 2.3], [m.x - Math.sin(a) * 0.2, m.y + 0.6, m.z - Math.cos(a) * 0.2], 50); k++;
    }
  }
  const out = { said, lost: +(hp - B.condition.health).toFixed(3), moved: +moved.toFixed(2), sunk: +z.sunk.toFixed(2) };
  B.condition.restore(1);
  return out;
}
/** Walking (or running) along when his foot is caught. Pictures from the side at each of `shots` seconds; the last `back` of them over his shoulder, after he turns round. */
export function tripped(B, { run = false, shots = [0.12, 0.3, 0.5, 0.75, 1, 1.3], back = [1.9, 2.8, 3.8], seconds = 6 } = {}) {
  const P = B.player, s = sheet(B, 3, 3), said = [], keys = run ? ['KeyW', 'ShiftLeft'] : ['KeyW'], step = (on) => { B.input.held.clear(); if (on) keys.forEach((k) => B.input.held.add(k)); B.update(1 / 60); };
  B.zombies.slipping = 0; for (let i = 0; i < 50; i++) step(true);
  const v = P.velocity.clone().setY(0).normalize(), way = Math.atan2(v.x, v.z), from = P.position.clone(), z = B.underfoot.grab(from.x - v.x * 0.1, from.z - v.z * 0.1);
  let was = '', k = 0, fast = 0, far = 0, turned = false; const pace = [];
  for (let i = 0; i < seconds * 60; i++) {
    const t = i / 60;
    if (t > 1.3 && !turned) { turned = true; B.rig.aim += Math.PI; }
    step(t < 1.1); const p = Math.hypot(P.velocity.x, P.velocity.z); fast = Math.max(fast, p); if (i % 9 === 0 && t < 1.4) pace.push(+p.toFixed(1));
    if (t < 1.25) far = from.distanceTo(P.position);
    const now = `${z.mood}${P.grabbed ? ' HELD' : ''}${P.fallen ? ' FELL' : ''}`; if (now !== was) { said.push(`${t.toFixed(2)} ${now} off ${z.position.distanceTo(P.position).toFixed(1)}`); was = now; }
    if (k < shots.length && t >= shots[k]) { const m = P.position, a = way + 1.4; s(k++, [m.x + Math.sin(a) * 3.4, m.y + 1.1, m.z + Math.cos(a) * 3.4], [m.x - v.x * 0.3, m.y + 0.75, m.z - v.z * 0.3], 45); }
    else if (k >= shots.length && k < shots.length + back.length && t >= back[k - shots.length]) s(k++);
  }
  B.input.held.clear(); B.condition.restore(1);
  return { said, fast: +fast.toFixed(2), far: +far.toFixed(2), pace };
}
