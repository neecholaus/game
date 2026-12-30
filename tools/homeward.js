/**
 * The flight home and the blue line, without the walk. In the page, once a game has begun (see lab.js `land`):
 * const H = await import('/tools/homeward.js'); H.walked(blackfrost); H.off(blackfrost); H.shots(blackfrost)
 * Only the getting in: H.shots(blackfrost, [0.4, 1.2, 1.8, 2.1, 2.4, 2.7, 3.1, 4.5, 6.5], 3, 3)
 */
import { sheet } from './jumps.js';
const step = (B, n) => { for (let i = 0; i < n; i++) { B.condition.restore(); B.update(1 / 60); } };

/** As if he had wandered from where he landed to the lab. */
export function walked(B, sway = 110) {
  const a = B.drop.landed, l = B.mission.lab.plan, dx = l.x - a.x, dz = l.z - a.z, d = Math.hypot(dx, dz);
  for (let i = 1; i <= d / 3; i++) { const t = (i * 3) / d, s = Math.sin(t * Math.PI) * sway * (Math.sin(t * 7) + 0.4 * Math.sin(t * 23)); B.mission.trail.add(a.x + dx * t + (dz / d) * s, a.z + dz * t - (dx / d) * s); }
  return { away: d, spots: B.mission.trail.spots.length / 2 };
}
/** Straight into the lab, the helicopter down at once, and away in it. */
export function off(B, from = [3.6, 0, 1.6]) {
  const M = B.mission, i = M.lab.toWorld(0.6, 0.6); B.goTo(i.x, i.z); step(B, 30);
  const met = M.phase; B.drop.heli.model.object.visible = false; M.call(); M.waves = 99; M.left = 0.01; step(B, 5);
  for (const z of [...B.zombies.list]) B.zombies.remove(z);
  // Everyone else in, and him a few steps from the door, or `from` it in the helicopter's own space.
  for (const m of M.team.list) m.aboard = true;
  const V = B.player.position.constructor, h = B.drop.heli, d = h.place(new V(...from), new V()); B.goTo(d.x, d.z); B.player.heading = h.heading - 1.6; step(B, 90);
  M.leave();
  return { met, phase: M.phase, drop: B.drop.phase };
}
/** A picture at each of these seconds, and how it moved between them. */
export function shots(B, at = [2, 6, 9, 12, 16, 24], cols = 3, rows = 2) {
  const s = sheet(B, cols, rows), cam = B.rig.camera, h = B.drop.heli, out = [], was = cam.quaternion.clone(), p = cam.position.clone();
  let turn = 0, leap = 0, t = 0, slow = 0;
  at.forEach((end, i) => {
    for (; t < end; t += 1 / 60) {
      const o = performance.now(); step(B, 1); slow = Math.max(slow, performance.now() - o);
      turn = Math.max(turn, was.angleTo(cam.quaternion)); leap = Math.max(leap, p.distanceTo(cam.position)); was.copy(cam.quaternion); p.copy(cam.position);
    }
    s(i);
    const route = B.drop.homeward.route, seen = route.filter((q) => { const v = q.clone().project(cam); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1; }).length, v = h.position.clone().project(cam);
    out.push(`${end}s: ${Math.round((seen / route.length) * 100)}% of the way in view, helicopter ${v.x.toFixed(2)} ${v.y.toFixed(2)}, up ${(h.position.y - B.world.heightAt(h.position.x, h.position.z)).toFixed(0)}, fov ${cam.fov.toFixed(0)}, drawn ${B.drop.homeward.line.mesh.material.uniforms.uDrawn.value.toFixed(2)}`);
  });
  return { out, turn: +((turn * 180) / Math.PI * 60).toFixed(1), leap: +(leap * 60).toFixed(1), slow: +slow.toFixed(1), late: B.renderer.readied.late.map((l) => l.what) };
}
