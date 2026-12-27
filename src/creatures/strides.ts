/**
 * Ways the dead have of hurrying. Every one keeps the same for as long as it is up, so a crowd coming on is a crowd of
 * different bodies. All but `stride` are added to, or multiply, the plain run that all are zero and one in.
 */
export interface Stride {
  name: string;
  /** How often each turns up, against the others. */
  odds: number;
  /** Ground covered by a pair of steps, how high the feet come and how much it bounces, as shares of the usual. */
  stride: number; lift: number; bounce: number;
  /** Bent forward at the hips and at the back, and the head lifted, in radians. */
  lean: number; stoop: number; head: number;
  /** How far each arm is held forward (negative trails behind) and out to the side; first the arm on its bad side. */
  forward: [number, number]; out: [number, number];
  /** How much the arms swing and the elbows bend, and how much the shoulders turn, as shares and radians. */
  swing: [number, number]; bend: number; twist: number;
  /** A leg that will not bend: thrown round from the hip, the body dropping on to it. */
  stiff: number;
  /** Rolling from side to side. */
  roll: number;
}
const plain: Stride = { name: 'thrown about', odds: 2, stride: 1, lift: 1, bounce: 1, lean: 0, stoop: 0, head: 0, forward: [0, 0], out: [0, 0], swing: [1, 1], bend: 0, twist: 1, stiff: 0, roll: 0 };
export const STRIDES: readonly Stride[] = [
  plain,
  { ...plain, name: 'sprinting', odds: 2, stride: 1.14, lift: 1.3, bounce: 0.8, lean: 0.1, stoop: -0.14, head: 0.14, out: [-0.12, -0.12], swing: [1.3, 1.3], bend: 0.95, twist: 1.15 },
  { ...plain, name: 'reaching', odds: 2, stride: 0.82, lift: 0.8, bounce: 0.8, lean: 0.14, stoop: -0.04, head: 0.16, forward: [1.35, 1.7], out: [0.06, -0.08], swing: [0.28, 0.2], bend: -0.05, twist: 0.45 },
  { ...plain, name: 'lame', odds: 2, stride: 0.92, bounce: 0.7, stoop: 0.04, forward: [-0.12, 0.75], out: [-0.1, 0.1], swing: [0.22, 0.7], bend: 0.1, twist: 0.8, stiff: 1, roll: 0.13 },
  { ...plain, name: 'bent double', odds: 1.4, stride: 1.02, lift: 1.1, bounce: 0.9, lean: 0.24, stoop: 0.28, head: 0.62, forward: [-0.95, -0.75], out: [0.2, 0.28], swing: [0.3, 0.34], bend: -0.15, twist: 0.7 },
  { ...plain, name: 'bounding', odds: 1, stride: 1.34, lift: 1.65, bounce: 2, lean: 0.04, stoop: -0.08, forward: [0.15, 0], out: [0.5, 0.42], swing: [0.95, 0.8], bend: 0.15, twist: 0.9, roll: 0.05 },
];
export function pickStride(roll = Math.random()): Stride {
  let left = roll * STRIDES.reduce((sum, s) => sum + s.odds, 0);
  return STRIDES.find((s) => (left -= s.odds) <= 0) ?? plain;
}
