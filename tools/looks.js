/** People stood in a row where he is, to look at how they are made. `legs(look)` counts faces joining one leg to the other. */
import { Vector3 } from 'three';
import { createPerson } from '/src/people/person.ts';
import { dress } from '/src/people/wardrobe.ts';
import { sculpt } from '/src/people/sculpt.ts';
import { JOINT_NAMES } from '/src/people/skeleton.ts';

export function legs(look, make = sculpt) {
  return [0.0185, 0.026, 0.036].map((cell) => {
    const g = make(dress(look), JOINT_NAMES.length, cell), p = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), ix = g.getIndex();
    let joined = 0, pulled = 0;
    const side = (v) => { let l = 0, r = 0; for (let k = 0; k < 4; k++) { const n = JOINT_NAMES[si.getComponent(v, k)], w = sw.getComponent(v, k); if (/^(thigh|shin|foot)L/.test(n)) l += w; if (/^(thigh|shin|foot)R/.test(n)) r += w; } return [l, r]; };
    for (let i = 0; i < ix.count; i += 3) { const t = [0, 1, 2].map((k) => side(ix.getX(i + k))), low = Math.max(...[0, 1, 2].map((k) => p.getY(ix.getX(i + k)))) < 0.6; if (low && t.some((s) => s[0] > 0.3) && t.some((s) => s[1] > 0.3)) joined++; }
    for (let v = 0; v < p.count; v++) if (p.getY(v) < 0.6) { const [l, r] = side(v); if (Math.min(l, r) > 0.02) pulled++; }
    return `${cell}: ${joined} faces joined, ${pulled} points pulled both ways, ${p.count} points`;
  });
}

/** Mid-stride, `apart` radians each way, one after another to his right. Look with `view`. */
export function row(B, looks, apart = 0.5, detail = 0) {
  const P = B.player, at = P.position.clone();
  return looks.map((look, i) => {
    const m = createPerson(look, detail === 0);
    m.detail(detail);
    m.object.position.set(at.x + 3 + i * 1.1, B.world.heightAt(at.x + 3 + i * 1.1, at.z), at.z);
    m.bones.thighL.rotation.x = -apart; m.bones.thighR.rotation.x = apart; m.bones.shinR.rotation.x = apart; m.bones.skirtL.rotation.x = -apart * 0.6; m.bones.skirtR.rotation.x = apart * 0.5;
    m.bones.armL.rotation.z = -0.6; m.bones.armR.rotation.z = 0.6;
    P.rig.object.parent.add(m.object);
    return m;
  });
}
export function view(B, who, angle, distance, height = 1, fov = 32) {
  const c = B.rig.camera, p = who.object.position;
  c.position.set(p.x + Math.sin(angle) * distance, p.y + height, p.z + Math.cos(angle) * distance);
  c.fov = fov; c.updateProjectionMatrix(); c.lookAt(new Vector3(p.x, p.y + height * 0.95, p.z)); c.updateMatrixWorld();
  B.render();
}
