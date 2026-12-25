/**
 * How long a frame takes, thinking and drawing apart, with a crowd in view or without. Dev tool:
 *   const { speed } = await import('/tools/speed.js'); await speed(blackfrost, { crowd: 26 })
 * Measures outside the cabin, or at `from` looking towards `look`, both {x, z}.
 * Drawing is forced to finish by reading a pixel back, so it counts the graphics card too.
 */
export async function speed(B, { crowd = 0, hour = 12, frames = 90, width = 1512, height = 860, ratio = 1.75, weather = 'clear', from = null, look = null } = {}) {
  const was = window.requestAnimationFrame;
  window.requestAnimationFrame = () => 0;
  const Z = B.zombies, P = B.player, gl = B.gl.getContext(), px = new Uint8Array(4), wolves = B.CONFIG.wolves.enabled, scan = Z.scan;
  B.CONFIG.wolves.enabled = false;
  const s = B.world.shelters.list[0], w = s.toWorld(0, 30), f = from ?? B.world.freeSpot(w.x, w.z, 2);
  B.goTo(f.x, f.z); B.condition.restore(1); B.clock.hour = hour; B.weather.hold?.(weather);
  Z.scan = () => {};
  for (const z of [...Z.list]) Z.remove(z);
  if (from && look) P.heading = Math.atan2(look.x - from.x, look.z - from.z);
  const ahead = P.heading;
  B.rig.mode = 'look'; B.rig.aim = ahead + Math.PI;
  for (let i = 0; i < crowd; i++) {
    const a = ahead + ((i % 9) / 8 - 0.5) * 1.1, d = 6 + Math.floor(i / 9) * 4 + (i % 2);
    const z = Z.bring(`+s${i}`, f.x + Math.sin(a) * d, f.z + Math.cos(a) * d, a + Math.PI, i % Z.spare.length, 0, Math.random);
    z.thaw = 1; z.roused = 90;
  }
  const think = [], draw = [];
  B.sizeTo?.(width, height, ratio);
  for (let i = 0; i < frames + 60; i++) {
    B.condition.restore(1); B.cold.heat = 1; P.position.x = f.x; P.position.z = f.z;
    const a = performance.now(); B.update(1 / 60);
    const b = performance.now(); B.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (i >= 60) { think.push(b - a); draw.push(performance.now() - b); }
    if (i % 30 === 0) await new Promise((r) => setTimeout(r));
  }
  const at = (list, q) => +[...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * q)].toFixed(2);
  const out = { crowd: Z.list.length, hour, weather, size: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`, think: at(think, 0.5), draw: at(draw, 0.5), typical: at(think.map((t, i) => t + draw[i]), 0.5), worst5: at(think.map((t, i) => t + draw[i]), 0.95), calls: B.gl.info.render.calls, triangles: B.gl.info.render.triangles };
  for (const z of [...Z.list]) Z.remove(z);
  Z.scan = scan; B.CONFIG.wolves.enabled = wolves; window.requestAnimationFrame = was;
  return out;
}
