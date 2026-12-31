/** The helicopter to look at, and what it costs. In the page, once a game has begun (see lab.js `land`): const H = await import('/tools/heli.js'); H.looks(blackfrost); H.cost(blackfrost) */
import { sheet } from '/tools/jumps.js';
const out = (B, up = 0) => { const h = B.drop.heli, p = B.player.position, x = p.x + 9, z = p.z; h.position.set(x, B.world.heightAt(x, z) + up, z); h.heading = 0; h.speed = 0; h.update(1 / 60); h.model.object.visible = true; return h; };
/** From in front, the side, behind, below, through the door, and the nose. */
export function looks(B, { spin = 1, up = 30, hour = 13 } = {}) {
  B.weather.begin('clear'); B.clock.hour = hour; B.update(1 / 60);
  const h = out(B, up); h.spin = spin; for (let i = 0; i < 9; i++) h.update(1 / 60);
  const s = sheet(B, 3, 2), { x, y, z } = h.position;
  [[[6, 2.4, 7], [0, 1.6, -0.6], 50], [[11, 2.2, -2], [0, 1.8, -2], 50], [[5, 3.6, -11], [0, 1.9, -2], 50], [[4, -3, 5], [0, 1.4, -1], 60], [[3.4, 1.9, 1.9], [0, 1.4, 0.3], 50], [[1.9, 1.9, 5.6], [0, 1.4, 1.5], 40]]
    .forEach(([a, b, fov], i) => { const lift = i === 3 ? 5 : 0; h.position.y = y + lift; h.update(1e-4); s(i, [x + a[0], y + lift + a[1], z + a[2]], [x + b[0], y + lift + b[1], z + b[2]], fov); });
}
/** Things drawn, triangles, and milliseconds a picture, with it filling the view and without it. */
export function cost(B, rounds = 60) {
  const h = out(B), cam = B.rig.camera, { x, y, z } = h.position, gl = B.gl.getContext?.() ?? B.gl.domElement.getContext('webgl2'), px = new Uint8Array(4), o = {};
  cam.position.set(x + 6, y + 2.4, z + 7); cam.lookAt(x, y + 1.6, z); cam.fov = 50; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); B.world.cull(cam);
  let meshes = 0, tris = 0; h.model.object.traverse((m) => { if (m.isMesh || m.isSprite) { meshes++; const g = m.geometry; tris += m.isMesh ? (g.index?.count ?? g.attributes.position.count) / 3 : 2; } });
  for (const pass of [0, 1, 2, 3]) { const on = pass % 2 === 0; h.model.object.visible = on; B.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < rounds; i++) B.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); (o[on ? 'with' : 'without'] ??= []).push(+((performance.now() - t) / rounds).toFixed(2)); }
  return { meshes, tris, ...o };
}
/** The highest ground in each of these worlds, and how much of the country is above some heights. */
export function peaks(B, WorldGen, seeds, cell = 24) {
  return seeds.map((seed) => { const g = new WorldGen(seed), all = []; for (let x = -1200; x <= 1200; x += cell) for (let z = -1200; z <= 1200; z += cell) all.push(g.sample(x, z).height); return `${seed}: top ${Math.max(...all).toFixed(0)}, over 100 m ${((all.filter((h) => h > 100).length / all.length) * 100).toFixed(1)}%`; });
}
