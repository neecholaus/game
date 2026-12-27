import { Quaternion, Vector3 } from 'three';
import { clamp } from '../core/math';
import type { Bones } from './skeleton';

/** Shoulder to elbow, and elbow to the middle of the palm. */
export const UPPER = 0.276, FORE_TO_PALM = 0.318;
/** The way each arm points at rest. */
export const REST = { L: new Vector3(1, -1, 0).normalize(), R: new Vector3(-1, -1, 0).normalize() };
const to = new Vector3(), pole = new Vector3(), upper = new Vector3(), lower = new Vector3(), a = new Quaternion(), b = new Quaternion();

/** Bring a palm to a place in the chest's space, the elbow towards `elbow`. `amount` mixes it over what the arm was doing. */
export function poseReach(bones: Bones, side: 'L' | 'R', target: Vector3, amount: number, elbow: Vector3): void {
  const arm = bones[`arm${side}`], fore = bones[`fore${side}`];
  to.copy(target).sub(arm.position);
  const dist = clamp(to.length(), 0.12, UPPER + FORE_TO_PALM - 0.004);
  to.normalize();
  pole.copy(elbow).addScaledVector(to, -elbow.dot(to)).normalize();
  const bend = Math.acos(clamp((UPPER * UPPER + dist * dist - FORE_TO_PALM * FORE_TO_PALM) / (2 * UPPER * dist), -1, 1));
  upper.copy(to).multiplyScalar(Math.cos(bend)).addScaledVector(pole, Math.sin(bend));
  lower.copy(to).multiplyScalar(dist).addScaledVector(upper, -UPPER).normalize();
  a.setFromUnitVectors(REST[side], upper);
  b.setFromUnitVectors(REST[side], lower).premultiply(arm.quaternion.clone().copy(a).invert());
  arm.quaternion.slerp(a, amount);
  fore.quaternion.slerp(b, amount);
}
