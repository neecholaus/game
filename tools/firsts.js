/** Brings things into a run that have not been seen in it yet, one every `gap` seconds, with the game running, to see which of them makes it stop. */
export async function firsts(B, gap = 1.6) {
  const P = B.player, wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), at = [], t0 = performance.now();
  const ahead = (d, side = 0) => { const h = B.rig.aim + Math.PI, x = P.position.x + Math.sin(h) * d + Math.cos(h) * side, z = P.position.z + Math.cos(h) * d - Math.sin(h) * side; return { x, z, y: B.world.heightAt(x, z) }; };
  const alive = setInterval(() => { B.condition.restore(1); B.cold.heat = 1; }, 100);
  let zed, a;
  const steps = {
    zombie: () => { a = ahead(7); zed = B.zombies.bring('+first', a.x, a.z, 0, 0, 0, Math.random); },
    limb: () => { const piece = zed.rig.sever('armL'); if (piece) B.zombies.onSever(zed, piece, { x: 0, z: 1 }, 1); },
    survivorLook: () => { a = ahead(8, 2); B.zombies.bring('+second', a.x, a.z, 0, B.zombies.spare.length - 1, 0, Math.random); },
    flare: () => B.flares.lay(ahead(5, -2)),
    fire: () => { a = ahead(5, 3); B.fires.build(a.x, a.z); },
    fallingTree: () => { let best = null, d = 1e9; for (const c of B.world.chunks.values()) for (const p of c.props) if (/spruce|birch|tree|pine/i.test(p.kind)) { const e = Math.hypot(p.x - P.position.x, p.z - P.position.z); if (e < d) { d = e; best = p; } } if (best) B.wildfire.ignite(best); return best?.kind; },
    drops: () => { for (const [i, k] of ['kindling', 'shells', 'arrow', 'fuel'].entries()) B.pickups.leave(`t${i}`, ahead(3, i - 1), k, 1); },
    shot: () => { B.loadout.gain('shotgun'); B.gunfire.light.intensity = 20; B.gunfire.flash.visible = true; B.gunfire.hulls.count = 1; },
  };
  for (const [name, f] of Object.entries(steps)) { const e = { name, at: Math.round(performance.now() - t0) }; try { const r = f(); if (typeof r === 'string') e.r = r; } catch (x) { e.err = String(x); } at.push(e); await wait(gap); }
  clearInterval(alive);
  return at;
}
