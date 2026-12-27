/** The swing on the move, as a strip from the side and one from in front. `walk` false for one standing. Use after `land`. */
import { sheet } from './jumps.js';
export function walking(B, { walk = true, cols = 6, rows = 2, every = 7 } = {}) {
  const P = B.player, pic = sheet(B, cols, rows * 2), step = (n) => { for (let i = 0; i < n; i++) { B.condition.restore(1); B.update(1 / 60); } }, out = { speed: [] };
  B.zombies.scan = () => {}; for (const z of [...B.zombies.list]) B.zombies.remove(z);
  B.loadout.gain('axe'); B.loadout.put?.('axe'); step(60);
  for (const [r, round] of [[0, 1.45], [1, 0.35]].entries()) {
    if (walk) B.input.held.add('KeyW'); step(50);
    B.input.chopping = true; step(1); B.input.chopping = false;
    for (let i = 0; i < cols * rows; i++) {
      step(every); out.speed.push(+Math.hypot(P.velocity.x, P.velocity.z).toFixed(1));
      const a = P.heading + round[1], p = P.position, x = p.x + Math.sin(a) * 3, z = p.z + Math.cos(a) * 3;
      pic(r * cols * rows + i, [x, p.y + 1.2, z], [p.x, p.y + 1, p.z], 42);
    }
    B.input.held.delete('KeyW'); step(60);
  }
  return out;
}
