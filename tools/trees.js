/**
 * What more kinds of tree would cost, before any are made. Stand-ins are put in place of some of the trees already
 * there, so the number of trees stays the same. Dev tool; reload the page afterwards:
 *   const { variety } = await import('/tools/trees.js'); await variety(blackfrost, { x, z })
 */
import { Color, Vector3 } from 'three';
import { PROPS } from '/src/world/props/catalog.ts';
import { PropRenderer } from '/src/world/props/PropRenderer.ts';
import { MeshBuilder } from '/src/world/props/MeshBuilder.ts';
import { buildBirch } from '/src/world/props/trees.ts';
import { bench } from './costs.js';

const TREES = ['spruceTall', 'spruce', 'spruceYoung', 'birch', 'snag'], v = (x, y, z) => new Vector3(x, y, z);
/** A trunk, a few limbs, and a crown of little bunches of leaves. */
function leafy(rng, bunches, big, tall, low, color) {
  const m = new MeshBuilder(), bark = new Color(0x4b4038);
  m.tube(v(0, -0.3, 0), v(0, tall * 0.8, 0), 0.16, 0.05, 6, bark);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, y = low + (tall * 0.75 - low) * (i / 9); m.tube(v(0, y, 0), v(Math.cos(a) * 1.5, y + 1, Math.sin(a) * 1.5), 0.05, 0.015, 3, bark); }
  for (let i = 0; i < bunches; i++) {
    const a = rng() * 6.283, u = rng() * 2 - 1, r = 0.55 + 0.45 * rng(), h = Math.sqrt(1 - u * u), n = v(Math.cos(a) * h, u, Math.sin(a) * h), c = v(n.x * 1.9 * r, (tall + low) / 2 + (n.y * r * (tall - low)) / 2, n.z * 1.9 * r);
    const s = () => v(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(big), t = color.clone().multiplyScalar(0.7 + rng() * 0.5);
    m.tri([c.clone().add(s()), c.clone().add(s()), c.clone().add(s())], [t, t, t], [n, n, n]);
    m.tri([c.clone().add(s()), c.clone().add(s()), c.clone().add(s())], [t, t, t], [n, n, n]);
  }
  return m.build();
}
const HUES = [0xb5521f, 0x9c2f1c, 0xc99a2a, 0x7d8a3a, 0xd07a22, 0x5f7a3c];

export async function variety(B, { x, z, heading = 0, width = 1512, height = 860, ratio = 1.75 }) {
  const { draw } = bench(B), W = B.world, r = (n) => +n.toFixed(2), was = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
  B.sizeTo(width, height, ratio); B.goTo(x, z); B.player.heading = heading; B.rig.snapTo(B.player.position, heading);
  B.weather.hold('clear'); for (let i = 0; i < 420; i++) { B.condition.restore(); B.update(1 / 60); }
  const chunks = [...W.chunks.values()], own = chunks.map((c) => c.props.map((p) => [p.kind, p.variant])), old = W.props;
  /** `share` of the trees become one of `n` new kinds, `bare` of them leafless. */
  const setup = (n, variants, share, bare, detail, alike = false) => {
    for (const k of Object.keys(PROPS)) if (k.startsWith('try')) delete PROPS[k];
    for (let i = 0; i < n; i++) {
      const tall = 4 + (i % 4) * 2.2, low = i % 2 ? 0.8 : 2.4, color = new Color(HUES[i % HUES.length]);
      PROPS[`try${i}`] = alike ? { ...PROPS.spruce, variants } : i < bare ? { ...PROPS.birch, surface: undefined, variants, build: (g, far) => buildBirch(g, far) }
        : { ...PROPS.birch, surface: undefined, variants, canopy: 2, build: (g, far) => leafy(g, far ? 40 : 420 * detail, far ? 1.7 : 0.62 / Math.sqrt(detail), tall, low, color), lighter: (g) => leafy(g, 170 * detail, 0.95 / Math.sqrt(detail), tall, low, color) };
    }
    let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    chunks.forEach((c, i) => { c.props.forEach((p, k) => { [p.kind, p.variant] = own[i][k]; if (n && TREES.includes(p.kind) && rng() < share) { p.kind = `try${Math.floor(rng() * n)}`; p.variant = Math.floor(rng() * variants); } }); c.version = (c.version ?? 0) + 1; });
    const t = performance.now(), next = n ? new PropRenderer(W.gen.seed) : old, built = performance.now() - t;
    W.group.remove(W.props.group); W.props = next; W.group.add(next.group);
    const at = B.player.position; const t2 = performance.now(); next.rebuild(chunks.filter((c) => c.mesh.visible !== false), at.x, at.z); return { built, refill: performance.now() - t2 };
  };
  const cases = { now: [0], 'the same trees in 4 more batches': [4, 3, 0.5, 0, 1, true], '6 new kinds': [6, 2, 0.6, 2, 1], '10 new kinds': [10, 3, 0.6, 3, 1], '10 new kinds, half the leaves': [10, 2, 0.6, 3, 0.5] };
  const got = {}, info = {};
  for (let turn = 0; turn < 3; turn++) for (const [name, args] of Object.entries(cases)) { const s = setup(...args); await draw(6); const d = await draw(20); (got[name] ??= []).push(d); info[name] = s; }
  setup(0); window.requestAnimationFrame = was;
  const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
  let trees = 0; chunks.forEach((c) => c.props.forEach((p) => { if (TREES.includes(p.kind)) trees++; }));
  return { trees, ...Object.fromEntries(Object.entries(got).map(([k, l]) => [k, { ms: r(mid(l.map((d) => d.all))), handing: r(mid(l.map((d) => d.js))), calls: l[0].calls, tris: l[0].tris, built: r(info[k].built), refill: r(info[k].refill) }])) };
}
