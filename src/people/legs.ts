import { Quaternion, Vector3 } from 'three';
import { clamp } from '../core/math';
import { LEG, type Bones } from './skeleton';

const target = new Vector3(), turn = new Quaternion();

/** Put a foot somewhere, measured from the body's own root: two-bone IK solved in the hips' space. */
export function poseLeg(bones: Bones, side: 'L' | 'R', foot: { x: number; y: number; z: number; pitch: number }, toeOut = 0.14): void {
  const hips = bones.hips, thigh = bones[`thigh${side}`], shin = bones[`shin${side}`], ankle = bones[`foot${side}`], { thigh: a, shin: b } = LEG;
  target.set(foot.x, foot.y, foot.z).sub(hips.position).applyQuaternion(turn.copy(hips.quaternion).invert()).sub(thigh.position);
  const dist = clamp(target.length(), 0.25, a + b - 0.002);
  const out = Math.atan2(target.x, -target.y), forward = Math.atan2(target.z, Math.hypot(target.x, target.y));
  const hipBend = Math.acos(clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1));
  const knee = Math.PI - Math.acos(clamp((a * a + b * b - dist * dist) / (2 * a * b), -1, 1));
  thigh.rotation.set(-(forward + hipBend), 0, out, 'ZYX');
  shin.rotation.set(knee, 0, 0);
  ankle.rotation.set(foot.pitch + forward + hipBend - knee - hips.rotation.x, side === 'L' ? toeOut : -toeOut, -out * 0.7 - hips.rotation.z * 0.6);
}
