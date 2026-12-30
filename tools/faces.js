/** The faces of the dead, close up, one of each. `faces(B)` for all from the front, `faces(B, { turn: 1 })` from the side, `only: 2, away: 0.5` for one. */
import { createPerson } from '/src/people/person.ts';
import { DEAD, TURNED } from '/src/people/looks.ts';
import { sheet } from '/tools/jumps.js';
export function faces(B, { looks = [...DEAD, ...TURNED].slice(0, 6), turns = [0], away = 0.62, cols = 3, detail = 0, jaw = 0.12, hour = 12, fov = 30 } = {}) {
  const at = B.player.position, made = [], shots = looks.flatMap((l) => turns.map((t) => [l, t])), s = sheet(B, cols, Math.ceil(shots.length / cols));
  B.clock.hour = hour; for (let i = 0; i < 2; i++) B.update(1 / 60);
  shots.forEach(([look, turn], i) => {
    const m = createPerson(look), x = at.x + 4, z = at.z, y = B.world.heightAt(x, z);
    m.detail(detail); m.object.position.set(x, y, z); m.bones.armL.rotation.z = -0.6; m.bones.armR.rotation.z = 0.6; m.bones.jaw.rotation.x = jaw;
    B.player.rig.object.parent.add(m.object);
    s(i, [x + Math.sin(turn) * away, y + 1.67, z + Math.cos(turn) * away], [x, y + 1.655, z], fov);
    m.object.removeFromParent(); made.push(m.object.children[0].geometry.index.count / 3);
  });
  return made;
}

/** What a crowd costs to draw with faces, and with their heads covered as they used to be. Milliseconds, and thousands of triangles. */
export function cost(B, count = 40, rounds = 9) {
  const at = B.player.position, gl = B.gl.getContext(), px = new Uint8Array(4), sets = [DEAD, DEAD.map((l) => ({ ...l, face: undefined, head: 'balaclava' }))].map((looks) => Array.from({ length: count }, (_, i) => {
    const m = createPerson(looks[i % looks.length]), d = 2.5 + (i / count) * 20, a = ((i * 7) % 11) / 11 - 0.5, x = at.x + Math.sin(a * 0.8) * d, z = at.z + Math.cos(a * 0.8) * d;
    m.object.position.set(x, B.world.heightAt(x, z), z); m.object.rotation.y = Math.PI; m.detail(d); m.object.visible = false; B.player.rig.object.parent.add(m.object); return m;
  }));
  const c = B.rig.camera; c.position.set(at.x, at.y + 1.7, at.z); c.lookAt(at.x, at.y + 1.3, at.z + 10); c.fov = 50; c.updateProjectionMatrix(); c.updateMatrixWorld();
  const times = [[], []], tris = [];
  for (let r = 0; r <= rounds; r++) sets.forEach((set, k) => {
    for (const s of sets) for (const m of s) m.object.visible = s === set;
    B.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t = performance.now(); for (let i = 0; i < 6; i++) B.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (r) times[k].push((performance.now() - t) / 6);
    tris[k] = set.reduce((n, m) => n + m.object.children[0].geometry.index.count / 3, 0) / 1000;
  });
  for (const s of sets) for (const m of s) m.object.removeFromParent();
  const mid = (l) => +l.sort((a, b) => a - b)[l.length >> 1].toFixed(2);
  return { faces: mid(times[0]), covered: mid(times[1]), thousands: tris.map(Math.round) };
}
