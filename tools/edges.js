/** Going over edges. const E = await import('/tools/edges.js'); E.over(blackfrost, E.tops(blackfrost, 3, 5)[0], { run: true }) after begin(B) from jumps.js. */
import { run } from '/tools/backs.js';
/** Places on cliff lines with a drop between `low` and `high` metres. */
export function tops(B, low, high, most = 4) {
  const C = B.world.gen.crags, out = [];
  for (const c of C.cliffs) for (let i = 2; i < c.points.length - 2 && out.length < most; i += 3) {
    const p = c.points[i], q = c.points[i + 1], h = C.highAt(c, i * 4); if (c.wide || h < low || h > high) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z); out.push({ x: p.x, z: p.z, ux: (q.z - p.z) / d, uz: -(q.x - p.x) / d, high: h }); break;
  }
  return out;
}
/** From `back` metres behind an edge straight out over it. `see(i)` is called each frame; gives how he left, how long he flew, and how he came down. */
export function over(B, f, { runs = true, back = 5, jumps = null, frames = 200, see = null } = {}) {
  const P = B.player, I = B.input, was = P.onPlunge, thump = P.onThump, notes = { harm: 0 };
  B.goTo(f.x + f.ux * back, f.z + f.uz * back); I.takeLook = () => ({ x: 0, y: 0 }); I.aiming = false; I.held.clear();
  B.rig.snapTo(P.position, Math.atan2(-f.ux, -f.uz)); run(B, 40); P.stamina.refill();
  let left = null, down = null, top = 0, hp = 1, under = 0, y0 = P.position.y, stuck = 0;
  const seen = [];
  for (let i = 0; i < frames; i++) {
    I.held.add('KeyW'); if (runs) I.held.add('ShiftLeft');
    if (jumps !== null && i === jumps) I.pressed.add('Space');
    B.cold.heat = 1; if (left === null) B.condition.restore(1);
    B.update(1 / 60);
    const g = B.world.heightAt(P.position.x, P.position.z), state = P.fallen ? 'tumble' : P.leap ? 'air' : P.dodge.now ? 'roll' : P.stumbling > 0 ? 'stumble' : P.low > 0.1 ? 'down' : 'feet';
    if (seen[seen.length - 1]?.[0] !== state) seen.push([state, +(i / 60).toFixed(2)]);
    if (state === 'air') { left ??= i; top = Math.max(top, P.position.y); under = Math.min(under, P.position.y - g); }
    see?.(i, state);
  }
  I.held.clear();
  return { high: +f.high.toFixed(1), seen: seen.map((s) => s.join('@')).join(' '), fell: +(y0 - P.position.y).toFixed(1), health: +B.condition.health.toFixed(2), under: +under.toFixed(2) };
}
