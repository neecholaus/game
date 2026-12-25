import { Vector3 } from 'three';
import { damp, lerp, smoothstep } from '../core/math';
import type { Bow } from './Bow';
import { BOW, nockAt } from './bowModel';
import { pointing } from './frames';
import type { Body, Hold, Pose } from './types';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** The left hand has the bow, hanging by his thigh or held out at arm's length; the right draws the string to his cheek. */
export class BowHold implements Hold {
  raise = 0;
  kick = 0;
  /** What the model should show: how far the string is back, and where an arrow in his fingers is, in the bow's own space. */
  string = 0;
  loose: { at: Vector3; dir: Vector3 } | null = null;
  private loading = 0;
  constructor(private bow: Bow) {}

  pose(body: Body, share: number): Pose {
    const { arms } = body, { bow } = this, t = bow.sinceShot;
    this.kick = bow.chambered || t > 0.5 ? 0 : Math.min(1, t * 50) * Math.exp(-t * 12) * 0.5;
    this.loading = damp(this.loading, bow.loading ? 1 : 0, 10, body.dt);
    // The string hums for a moment after it goes.
    this.string = !bow.chambered && t < 0.3 ? -0.09 * Math.exp(-t * 16) * Math.cos(t * 95) : bow.drawn;

    // Hanging, the string lies outside his arm and the arrow points down ahead of him.
    const swing = body.bob * 0.05 * body.move, low = pointing(v(-0.32, -0.9, 0.42), v(0.06, 0.42 + swing, 1));
    const hanging = arms.palm('L');
    const up = smoothstep(0, 1, this.raise), left = body.up.clone().cross(body.aim).normalize();
    // Tipped a little to the right, so the arrow lies on it, and nodding forward as the arrow goes.
    const aimed = body.aim.clone().addScaledVector(body.up, -this.kick * 0.3).normalize();
    const level = pointing(aimed, body.up.clone().addScaledVector(left, -0.24));
    // The nock comes to the corner of his mouth; the bow goes wherever that leaves it.
    const cheek = body.eye.clone().addScaledVector(body.aim, 0.03).addScaledVector(body.up, -0.105).addScaledVector(left, -0.052);
    const out = cheek.clone().sub(nockAt(1).applyQuaternion(pointing(body.aim, body.up.clone().addScaledVector(left, -0.24)))).addScaledVector(body.aim, -0.1 * (1 - Math.max(bow.drawn, bow.chambered ? 0 : 1 - smoothstep(0.2, 0.5, t))));
    const at = hanging.lerp(out, up), turn = low.slerp(level, up);
    const l = smoothstep(0, 1, this.loading);
    if (l > 0.01) { at.lerp(v(0.1, -0.06, 0.4), l); turn.slerp(pointing(v(0.62, -0.18, 0.76), v(-0.7, 0.7, 0.35)), l); }

    const on = (p: Vector3) => p.clone().applyQuaternion(turn).add(at), mine = Math.max(up, l);
    arms.reach('L', on(BOW.grip), share * mine * (1 - body.leftBusy), 0.1);

    // The right hand: on the string, or down to the quiver and back.
    const hand = on(nockAt(this.string)), p = bow.feeding;
    this.loose = null;
    if (p !== null) {
      const quiver = v(-0.23, -0.2, -0.13), over = v(-0.2, 0.02, 0.14);
      if (p < 0.4) hand.lerp(quiver, smoothstep(0, 0.36, p)); else {
        const back = smoothstep(0.44, 0.86, p);
        hand.copy(quiver.multiplyScalar((1 - back) ** 2).addScaledVector(over, 2 * back * (1 - back)).addScaledVector(on(nockAt(0)), back * back));
        const inside = turn.clone().invert();
        this.loose = { at: hand.clone().sub(at).applyQuaternion(inside), dir: v(0.15, 0.55, 0.5).normalize().applyQuaternion(inside).lerp(v(0, 0, 1), smoothstep(0.35, 0.95, back)).normalize() };
        if (back < 0.12) this.loose = null;
      }
    } else if (!bow.chambered && t < 0.45) {
      // It flies back past his ear as the string leaves it.
      hand.copy(cheek).addScaledVector(body.aim, -0.02 - 0.12 * smoothstep(0, 0.12, t)).addScaledVector(left, -0.05 * smoothstep(0, 0.15, t));
    }
    const elbow = body.aim.clone().multiplyScalar(-0.8).addScaledVector(left, -0.75).addScaledVector(body.up, lerp(-0.5, 0.35, bow.drawn));
    arms.reach('R', hand, share * mine, p !== null && p < 0.6 ? v(-0.7, 0, -0.8) : elbow);
    return { at, turn };
  }
}
