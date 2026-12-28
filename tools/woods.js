/**
 * What each kind of tree costs to draw where it stands thickest. In the page: await (await import('/tools/woods.js')).woods(blackfrost)
 * Milliseconds, with the graphics card made to finish; `saves` is how much quicker the picture is without that kind.
 */
export async function woods(B, { width = 1512, height = 860, ratio = 1.75, kinds = null, spots = 2 } = {}) {
  const { bench } = await import('/tools/costs.js'), { draw, versus } = bench(B), r = (v) => +v.toFixed(2), out = [];
  const LEAFY = ['aspen', 'maple', 'rowan', 'willow'], groups = kinds ?? { leafy: LEAFY, spruces: ['spruceTall', 'spruce', 'spruceYoung'], others: ['birch', 'larch', 'alder', 'snag'], grass: ['grass', 'meadow', 'twigs', 'stone'] };
  const seen = [];
  for (const c of B.world.chunks.values()) for (const p of c.props) if (LEAFY.includes(p.kind)) seen.push(p);
  const thick = (p) => seen.reduce((n, q) => n + (Math.hypot(p.x - q.x, p.z - q.z) < 25 ? 1 : 0), 0);
  const best = seen.map((p) => [thick(p), p]).sort((a, b) => b[0] - a[0]), picked = [];
  for (const [n, p] of best) { if (picked.length >= spots) break; if (picked.every(([, q]) => Math.hypot(p.x - q.x, p.z - q.z) > 60)) picked.push([n, p]); }
  B.sizeTo(width, height, ratio);
  for (const [n, p] of picked) {
    const f = B.world.freeSpot(p.x - 16, p.z - 16, 0.5); B.goTo(f.x, f.z); B.rig.aim = Math.atan2(p.x - f.x, p.z - f.z) + Math.PI;
    for (let i = 0; i < 40; i++) { B.condition.restore(1); B.cold.heat = 1; B.player.position.x = f.x; B.player.position.z = f.z; B.update(1 / 60); }
    const batches = [...B.world.props.batches.values()], whole = await draw(20), row = { leafyWithin25m: n, whole: r(whole.all), handing: r(whole.js), triangles: whole.tris, saves: {}, triangle: {} };
    for (const [name, list] of Object.entries(groups)) {
      const m = batches.filter((b) => list.includes(b.kind) && b.mesh?.visible).map((b) => b.mesh), set = (v) => m.forEach((x) => { x.visible = v; });
      row.saves[name] = r(await versus(() => set(false), () => set(true), 16));
      row.triangle[name] = Math.round(m.reduce((s, x) => s + x.count * (x.geometry.index?.count ?? x.geometry.attributes.position.count) / 3, 0));
    }
    const sm = B.gl.shadowMap; row.saves.shadows = r(await versus(() => { sm.autoUpdate = false; }, () => { sm.autoUpdate = true; }, 16));
    out.push(row);
  }
  return out;
}
