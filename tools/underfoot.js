/**
 * Hands out of the ground. In the page, once a game has begun and `place` from grab.js has cleared it:
 * const U = await import('/tools/underfoot.js'); U.held(blackfrost, { tap: 0.2 })
 */
import { sheet } from './jumps.js';
export function held(B, { tap = null, from = 0.6, shoot = null, seconds = 7, shots = [], row = 0, cols = 4, rows = 2 } = {}) {
  const P = B.player, s = shots.length ? sheet(B, cols, rows) : null, said = [], hp = B.condition.health;
  B.zombies.slipping = 0; P.stamina.refill();
  const a = P.heading, z = B.underfoot.grab(P.position.x + Math.sin(a) * 0.5, P.position.z + Math.cos(a) * 0.5), at = P.position.clone();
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
