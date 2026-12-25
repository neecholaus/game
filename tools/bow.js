// Look at the bow and shoot it at someone. In the page: const A = await import('/tools/bow.js'); A.begin(blackfrost)
import { begin as quiet, sheet } from '/tools/jumps.js';
export { sheet };
export function begin(B, x = 739, z = 451.5) {
  quiet(B);
  B.goTo(x, z);
  B.loadout.gain('bow'); B.bag.stow('arrow', 30); B.guns.bow.reset(1);
  B.rig.aim = B.player.heading + Math.PI;
  run(B, 90);
}
/** `holding` is the mouse button. */
export function run(B, frames, holding = false, raised = false) {
  for (let i = 0; i < frames; i++) {
    B.cold.heat = 1; B.condition.restore(1);
    B.input.chopping = holding; B.input.aiming = raised;
    B.update(1 / 60);
  }
}
/** Where to stand to look at him: `side` radians round from in front, metres off. */
export function from(B, side, off = 2.6, up = 1.4) {
  const p = B.player.position, a = B.player.heading + side;
  return [[p.x + Math.sin(a) * off, p.y + up, p.z + Math.cos(a) * off], [p.x, p.y + 1.15, p.z]];
}
