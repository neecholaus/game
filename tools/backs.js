/** The camera with his back to something solid. const K = await import('/tools/backs.js'); K.cliff(blackfrost); K.look(blackfrost, 'name', tilt) after begin(B) from jumps.js. */
export const run = (B, n) => { for (let i = 0; i < n; i++) { B.condition.restore(1); B.cold.heat = 1; B.update(1 / 60); } };
/** Places at the foot of high cliffs, and the way out from them. */
export function feet(B, most = 6) {
  const C = B.world.gen.crags, out = [];
  for (const c of C.cliffs) {
    if (c.wide || c.high < 3.5) continue;
    for (const k of [0.3, 0.7]) {
      const i = Math.floor(c.points.length * k), p = c.points[i], q = c.points[i + 1], d = Math.hypot(q.x - p.x, q.z - p.z), ux = (q.z - p.z) / d, uz = -(q.x - p.x) / d;
      if (C.highAt(c, i * 4) < 3) continue;
      out.push({ x: p.x, z: p.z, ux, uz, high: C.highAt(c, i * 4) });
    }
    if (out.length >= most) break;
  }
  return out;
}
/** Stand `off` metres out from the edge's line, back to the cliff, looking `tilt` degrees below rest. */
export function stand(B, f, off = 2.4, tilt = 0, turn = 0) {
  B.goTo(f.x - f.ux * off, f.z - f.uz * off); B.input.takeLook = () => ({ x: 0, y: 0 }); B.input.aiming = false;
  B.rig.snapTo(B.player.position, Math.atan2(-f.ux, -f.uz) + turn); run(B, 5);
  B.rig.tiltAim = (tilt * Math.PI) / 180; run(B, 110);
  return read(B);
}
export function read(B) {
  const p = B.player.position, c = B.rig.camera.position, w = B.world;
  return { up: +(c.y - p.y).toFixed(2), away: +Math.hypot(c.x - p.x, c.z - p.z).toFixed(2), overGround: +(c.y - w.heightAt(c.x, c.z)).toFixed(2), room: +B.rig.room.toFixed(2), inRock: B.rig.building?.(c.clone()) ?? false };
}
