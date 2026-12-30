/** Whether what he carries stays in his hand. Runs him along for a few strides with each thing out, and tells how far the grip gets from the palm (cm), and how far the thing turns against the hand (degrees). */
import { Quaternion, Vector3 } from 'three';
import { GEAR } from '/src/gear/gear.ts';
import { FORE_TO_PALM, REST } from '/src/people/arms.ts';
import { sheet } from '/tools/jumps.js';
const palmOf = (B, side) => { const h = B.player.rig.bones[`hand${side}`]; return h.localToWorld(REST[side].clone().multiplyScalar(FORE_TO_PALM - h.position.length())); };
export function hold(B, ids = ['pistol', 'axe', 'shotgun', 'ar15', 'machinegun'], { run = true, frames = 90, cols = 6, round = -1.3, away = 2, also = () => {} } = {}) {
  const P = B.player, L = B.loadout, out = {}, pic = sheet(B, cols, ids.length), step = (n) => { for (let i = 0; i < n; i++) { B.condition.restore(1); B.cold.heat = 1; P.stamina && (P.stamina.left = 1); B.update(1 / 60); } };
  const home = P.position.clone();
  B.input.held.add('KeyW'); if (run) B.input.held.add('ShiftLeft');
  ids.forEach((id, row) => {
    B.goTo(home.x, home.z); L.put(id); step(190);
    const model = P.animator.gear.models[id], fore = P.rig.bones.handR, off = [], turn = [], jump = [], g = new Vector3(), q = new Quaternion(), rel = new Quaternion(); let last = null, first = null;
    for (let i = 0; i < frames; i++) {
      also(B, i); step(1); P.rig.object.updateWorldMatrix(true, true);
      off.push(model.localToWorld(g.copy(GEAR[id].grip)).distanceTo(palmOf(B, 'R')) * 100);
      rel.copy(fore.getWorldQuaternion(q)).invert().multiply(model.getWorldQuaternion(new Quaternion()));
      if (last) jump.push(last.angleTo(rel) * 57.3); else first = rel.clone(); turn.push(first.angleTo(rel) * 57.3); last = rel.clone();
      if (i % 7 === 0 && i / 7 < cols) { const p = P.position, a = P.heading + round; pic(row * cols + i / 7, [p.x + Math.sin(a) * away, p.y + 1.3, p.z + Math.cos(a) * away], [p.x, p.y + 1.1, p.z], 36); }
    }
    const most = (l) => +Math.max(...l).toFixed(1);
    out[id] = { offPalm: most(off), turns: most(turn), mostInAFrame: most(jump) };
  });
  B.input.held.delete('KeyW'); B.input.held.delete('ShiftLeft');
  return out;
}
