/** What a frame costs in three thick woods, as the game stands. In the page, after `land`: await (await import('/tools/woodtime.js')).woodtime(blackfrost) */
import { bench } from './costs.js';
export async function woodtime(B, spots = [[-120.5, 300.9], [-160.5, 330.9]], headings = [1, 3.1, 5.2]) {
  const { draw } = bench(B), out = []; B.sizeTo(1512, 860, 1.75);
  for (const [x, z] of spots) {
    B.goTo(x, z); for (let i = 0; i < 300; i++) { B.condition.restore(1); B.update(1 / 60); }
    for (const h of headings) { B.rig.snapTo(B.player.position, h); for (let i = 0; i < 20; i++) { B.condition.restore(1); B.update(1 / 60); } const l = []; for (let k = 0; k < 6; k++) l.push((await draw(8)).all); l.sort((a, b) => a - b); out.push(+l[0].toFixed(1)); }
  }
  return { each: out, mean: +(out.reduce((a, b) => a + b, 0) / out.length).toFixed(2) };
}
