/**
 * Look at the evergreens, and time one lot of tree models against another in the same places. In the page, after `land`:
 *   const E = await import('/tools/evergreens.js'); const s = E.woods(blackfrost); E.look(blackfrost, s); await E.time(blackfrost, s, other)
 * `other` is a second PropRenderer, for instance one made from older files.
 */
import { bench } from './costs.js';
import { sheet } from './jumps.js';
const KINDS = ['spruceTall', 'spruce', 'spruceYoung'];
const settle = (B, n) => { for (let i = 0; i < n; i++) { B.condition.restore(1); B.cold.heat = 1; B.update(1 / 60); } };
/** Where evergreens stand thickest. */
export function woods(B) {
  const { gen } = B.world; let best = null, most = -1;
  for (let i = 0; i < 6000; i++) { const x = Math.random() * 1800 - 900, z = Math.random() * 1800 - 900, p = gen.sample(x, z); if (p.ice || p.waterDepth || p.road > 0.1 || p.bare > 0.1 || p.shore < 0.3 || p.north < 0.25 || p.north > 0.55) continue; let n = 0; for (const [a, b] of [[0, 0], [20, 0], [-20, 0], [0, 20], [0, -20], [40, 0], [-40, 0]]) { const q = gen.sample(x + a, z + b); n += q.waterDepth || q.bare > 0.1 ? 0 : gen.clump(x + a, z + b); } if (n > most) { most = n; best = { x, z }; } }
  B.goTo(best.x, best.z); settle(B, 420);
  return best;
}
export const use = (B, props) => { const W = B.world; W.group.remove(W.props.group); W.props = props; W.group.add(props.group); W.drawn = ''; for (const c of W.chunks.values()) c.version = (c.version ?? 0) + 1; W.cull(B.rig.camera); };
export function look(B, at, row = 0, s = sheet(B, 4, 2)) {
  const near = B.world.propsNear(at.x, at.z, 26).filter((p) => KINDS.includes(p.kind)), one = near.find((p) => p.kind === 'spruce') ?? near[0], h = (x, z) => B.world.heightAt(x, z), i = row * 4;
  s(i, [one.x + 3.2, h(one.x + 3.2, one.z + 2) + 1.7, one.z + 2], [one.x, one.y + 2.2, one.z], 55);
  s(i + 1, [one.x + 9, h(one.x + 9, one.z + 6) + 2, one.z + 6], [one.x, one.y + 3.6, one.z], 50);
  s(i + 2, [at.x - 22, h(at.x - 22, at.z) + 6, at.z - 8], [at.x + 10, h(at.x, at.z) + 2, at.z + 8], 50);
  s(i + 3, [at.x, h(at.x, at.z) + 1.7, at.z], [at.x + 40, h(at.x + 40, at.z + 20) + 6, at.z + 20], 60);
  return s;
}
export async function time(B, at, other, turns = 7) {
  const { draw } = bench(B), own = B.world.props, got = { now: [], other: [] }, info = {};
  B.sizeTo(1512, 860, 1.75); B.goTo(at.x, at.z); B.rig.snapTo(B.player.position, 1); settle(B, 40);
  for (let k = 0; k < turns; k++) for (const w of ['other', 'now']) { use(B, w === 'now' ? own : other); await draw(4); const d = await draw(12); got[w].push(d.all); info[w] = { calls: d.calls, triangles: d.tris }; }
  const say = (l) => { const s = [...l].sort((a, b) => a - b); return { best: +s[0].toFixed(2), middle: +s[s.length >> 1].toFixed(2) }; };
  const trees = B.world.propsNear(at.x, at.z, 75).filter((p) => KINDS.includes(p.kind)).length;
  return { evergreensWithin75m: trees, now: { ...say(got.now), ...info.now }, other: { ...say(got.other), ...info.other } };
}
/** Close pictures of one tree, with nothing made see-through: `lots` is a list of PropRenderers to set side by side. */
export async function close(B, at, lots) {
  const { shared } = await import('/src/render/uniforms.ts'), t = B.world.propsNear(at.x, at.z, 40).filter((p) => p.kind === 'spruce' && p.scale > 0.95).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
  document.getElementById('sheet')?.remove();
  const s = sheet(B, lots.length * 2, 1);
  B.goTo(t.x + 2.6, t.z + 1); settle(B, 40);
  shared.uPlayerView.value.set(0, 0, 1000);
  lots.forEach((p, i) => { use(B, p); s(i * 2, [t.x + 7, t.y + 1.9, t.z + 5], [t.x, t.y + 3.2, t.z], 58); s(i * 2 + 1, [t.x + 2.6, t.y + 1.7, t.z + 2.2], [t.x, t.y + 2.1, t.z], 50); });
}
