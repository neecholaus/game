/**
 * What a crowd does to him. In the page, once a game has begun and after `place` from tools/grab.js:
 * const M = await import('/tools/mob.js'); M.mob(blackfrost, 8, 'stands')
 * He stands, wanders about at a walk, taps F to break free, or runs.
 */
import { bring, step } from '/tools/grab.js';
export function mob(B, count, how = 'stands', seconds = 25) {
  const P = B.player, Z = B.zombies, blows = [], hurt = B.condition.hurt;
  for (const z of [...Z.list]) Z.remove(z);
  B.condition.restore(1); B.cold.heat = 1; P.stamina.refill(); Z.slipping = 0;
  let t = 0, first = null, held = 0, crowded = 0, tap = 0;
  B.condition.hurt = function (n, why) { blows.push([+t.toFixed(2), +n.toFixed(3)]); return hurt.call(this, n, why); };
  const collapse = B.condition.onCollapse; B.condition.onCollapse = () => {};
  for (let i = 0; i < count; i++) bring(B, (i / count) * 6.283, 3 + (i % 3) * 0.7, false);
  for (; t < seconds && !B.condition.down; t += 1 / 60) {
    if (how === 'taps' && P.grabbed && (tap += 1 / 60) > 0.15) { tap = 0; B.input.pressed.add('KeyF'); }
    const keys = how === 'walks' ? [['KeyW', 'KeyD', 'KeyS', 'KeyA'][Math.floor(t / 1.5) % 4]] : how === 'runs' ? ['KeyW', 'ShiftLeft'] : [];
    step(B, 1, ...keys);
    if (P.grabbed) held += 1 / 60;
    if (Z.list.some((z) => z.alive && z.position.distanceTo(P.position) < 1.3)) { crowded += 1 / 60; first ??= t; }
  }
  B.condition.hurt = hurt; B.condition.onCollapse = collapse;
  const out = { count, how, lasted: +t.toFixed(1), health: +B.condition.health.toFixed(2), near: +crowded.toFixed(1), held: +held.toFixed(1), reached: first?.toFixed(1), blows: blows.length, firstBlow: blows[0]?.[0] };
  B.condition.restore(1); P.down = false;
  return out;
}
