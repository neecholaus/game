/** The yellow moon night: the moon close up, the whole sky round it, the land under it, and an ordinary clear night beside them. `moon(B, 23)` */
import { sheet } from '/tools/jumps.js';
export function moon(B, hour = 23, kinds = ['moonlit', 'clear']) {
  const s = sheet(B, 3, kinds.length), p = B.player.position;
  kinds.forEach((kind, row) => {
    B.weather.begin(kind); B.clock.hour = hour; for (let i = 0; i < 90; i++) B.update(1 / 60);
    const m = B.atmosphere?.mood ?? B.weather.look, e = (m.elevation * Math.PI) / 180, a = (m.azimuth * Math.PI) / 180, eye = [p.x, B.world.heightAt(p.x, p.z) + 9, p.z];
    const at = (turn, up) => [eye[0] + Math.sin(a + turn) * Math.cos(up) * 50, eye[1] + Math.sin(up) * 50, eye[2] + Math.cos(a + turn) * Math.cos(up) * 50];
    s(row * 3, eye, at(0, e), 14); s(row * 3 + 1, eye, at(0.25, e * 0.75), 70); s(row * 3 + 2, [eye[0], eye[1] - 6, eye[2]], at(0.5, 0.02), 60);
  });
}
/** Milliseconds to draw a picture full of sky under each. */
export function cost(B, hour = 23, kinds = ['moonlit', 'clear', 'snow'], rounds = 7) {
  const gl = B.gl.getContext(), px = new Uint8Array(4), p = B.player.position, c = B.rig.camera, times = kinds.map(() => []);
  const read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let r = 0; r <= rounds; r++) kinds.forEach((k, i) => {
    B.weather.begin(k); B.clock.hour = hour; B.update(1 / 60); c.position.set(p.x, p.y + 6, p.z); c.lookAt(p.x + 10, p.y + 16, p.z + 12); c.updateMatrixWorld();
    B.render(); read(); const t = performance.now(); for (let n = 0; n < 8; n++) B.render(); read(); if (r) times[i].push((performance.now() - t) / 8);
  });
  return Object.fromEntries(kinds.map((k, i) => [k, +times[i].sort((a, b) => a - b)[rounds >> 1].toFixed(2)]));
}
