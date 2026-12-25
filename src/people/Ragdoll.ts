import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { CONFIG } from '../config';
import { clamp } from '../core/math';
import { restOf, type Bones, type JointName } from './skeleton';

/** What it falls on: the height of the ground, and anything solid to be kept out of. */
export interface Ground { heightAt(x: number, z: number): number; resolveBody(p: Vector3, radius: number): void }

const JOINTS: JointName[] = ['thighL', 'thighR', 'armL', 'armR', 'head', 'foreL', 'handL', 'foreR', 'handR', 'shinL', 'footL', 'shinR', 'footR'];
const TL = 0, TR = 1, AL = 2, AR = 3, NECK = 4, TOP = 13, COUNT = 14;
/** How far each part keeps off the ground, in the order above, and the crown of the head. */
const THICK = [0.12, 0.12, 0.1, 0.1, 0.09, 0.055, 0.05, 0.055, 0.05, 0.07, 0.07, 0.07, 0.07, 0.09];
const CROWN = new Vector3(0, 1.72, 0.03);
/** Which are held out of trees and walls. */
const SOLID = [TL, TR, NECK, TOP, 10, 12];
const LIMBS: [shoulder: number, elbow: number, hand: number, bends: 1 | -1][] = [[AL, 5, 6, -1], [AR, 7, 8, -1], [TL, 9, 10, 1], [TR, 11, 12, 1]];
/** Pairs held at the distance they have at rest, and how firmly. The long ones give, so his back can bend. */
const HELD: [number, number, number][] = [
  [TL, TR, 1], [AL, AR, 1], [NECK, AL, 1], [NECK, AR, 1], [NECK, TL, 0.45], [NECK, TR, 0.45], [TL, AL, 0.5], [TR, AR, 0.5], [TL, AR, 0.4], [TR, AL, 0.4], [NECK, TOP, 1],
  [AL, 5, 1], [5, 6, 1], [AR, 7, 1], [7, 8, 1], [TL, 9, 1], [9, 10, 1], [TR, 11, 1], [11, 12, 1],
];
/** Pairs that may not come closer than this: knees to face, ankles together, chin to shoulder. */
const APART: [number, number, number][] = [[TL, 10, 0.4], [TR, 12, 0.4], [AL, 6, 0.24], [AR, 8, 0.24], [9, NECK, 0.42], [11, NECK, 0.42], [9, 11, 0.13], [10, 12, 0.13], [TOP, AL, 0.21], [TOP, AR, 0.21], [6, TR, 0.16], [8, TL, 0.16], [TOP, TL, 0.62], [TOP, TR, 0.62]];
const REST = [...JOINTS.map(restOf), CROWN];
const STEP = 1 / 120;

/** A body let go of: a handful of joints that fall, tumble and come to rest, and the pose that goes with them. */
export class Ragdoll {
  /** Seconds since it was let go, and seconds it has lain still. */
  age = 0;
  still = 0;
  /** How much of him gathers himself into a roll, 0 to 1. The dead do not. */
  tuck = 0;
  /** Called when it comes down hard, with metres a second. */
  onThump: (hard: number) => void = () => {};
  private at = Array.from({ length: COUNT }, () => new Vector3());
  private was = Array.from({ length: COUNT }, () => new Vector3());
  private lengths: number[];
  private size: number;
  private left = 0;
  private quiet = 0;
  private d = new Vector3(); private side = new Vector3(); private up = new Vector3(); private ahead = new Vector3();
  private m = new Matrix4();

  /** From however the body stands now, going `velocity` metres a second and turning about `spin` radians a second. */
  constructor(object: Object3D, bones: Bones, velocity: Vector3, spin = new Vector3()) {
    object.updateWorldMatrix(true, true);
    JOINTS.forEach((n, i) => bones[n].getWorldPosition(this.at[i]));
    bones.head.localToWorld(this.at[TOP].copy(CROWN).sub(restOf('head')));
    this.size = object.getWorldScale(this.d).x;
    this.lengths = HELD.map(([a, b]) => REST[a].distanceTo(REST[b]) * this.size);
    const middle = this.middle(new Vector3());
    this.at.forEach((p, i) => { this.d.copy(p).sub(middle); const v = new Vector3().crossVectors(spin, this.d).add(velocity); this.was[i].copy(p).addScaledVector(v, -STEP); });
  }

  /** Struck at `where`, going `way`, metres a second at that spot and less further off. */
  shove(where: Vector3, way: Vector3): void {
    this.at.forEach((p, i) => this.was[i].addScaledVector(way, -STEP * Math.max(0.12, 1 - p.distanceTo(where) / 0.75)));
    this.still = 0; this.quiet = 0;
  }

  update(dt: number, ground: Ground): void {
    this.age += dt;
    for (this.left = Math.min(this.left + dt, 0.05); this.left >= STEP; this.left -= STEP) this.step(ground);
    let fastest = 0;
    this.at.forEach((p, i) => { fastest = Math.max(fastest, p.distanceTo(this.was[i]) / STEP); });
    this.still = fastest < 0.55 ? this.still + dt : 0;
  }

  private step(ground: Ground): void {
    const { at, was, d, size } = this, { slides, limp } = CONFIG.falls;
    this.quiet -= STEP;
    for (let i = 0; i < COUNT; i++) {
      d.copy(at[i]).sub(was[i]).multiplyScalar(limp).clampLength(0, 22 * STEP);
      was[i].copy(at[i]);
      at[i].add(d); at[i].y -= 9.81 * STEP * STEP;
    }
    for (let n = 0; n < 7; n++) {
      HELD.forEach(([a, b, firm], k) => this.pull(a, b, this.lengths[k], firm));
      for (const [a, b, least] of APART) if (at[a].distanceTo(at[b]) < least * size) this.pull(a, b, least * size, 0.6);
      if (this.tuck > 0) for (const [a, b, far] of [[9, NECK, 0.62], [11, NECK, 0.62], [6, TOP, 0.26], [8, TOP, 0.26]] as const) if (at[a].distanceTo(at[b]) > far * size) this.pull(a, b, far * size, 0.012 * this.tuck);
      this.bend();
      for (let i = 0; i < COUNT; i++) { const floor = ground.heightAt(at[i].x, at[i].z) + THICK[i] * size; if (at[i].y < floor) at[i].y = floor; }
    }
    for (const i of SOLID) ground.resolveBody(at[i], THICK[i] * size);
    for (let i = 0; i < COUNT; i++) {
      if (at[i].y > ground.heightAt(at[i].x, at[i].z) + THICK[i] * size + 0.004) continue;
      const fell = (was[i].y - at[i].y) / STEP;
      if (fell > 1.8 && this.quiet <= 0 && (i < 5 || i === TOP)) { this.quiet = 0.25; this.onThump(fell); }
      // Snow takes hold of whatever touches it, and gives nothing back.
      was[i].x = at[i].x - (at[i].x - was[i].x) * slides; was[i].z = at[i].z - (at[i].z - was[i].z) * slides;
      was[i].y = at[i].y;
    }
  }
  private pull(a: number, b: number, length: number, firm: number): void {
    const { d, at } = this, now = d.copy(at[b]).sub(at[a]).length();
    if (now < 1e-5) return;
    d.multiplyScalar(((now - length) / now) * 0.5 * firm);
    at[a].add(d); at[b].sub(d);
  }
  /** Knees and elbows only go the one way. */
  private bend(): void {
    const { at, ahead, d } = this;
    this.frame(TL, TR);
    for (const [top, joint, end, way] of LIMBS) {
      if (joint === 5) this.frame(AL, AR); else if (joint === 9) this.frame(TL, TR);
      d.copy(at[top]).add(at[end]).multiplyScalar(0.5).sub(at[joint]);
      const wrong = d.dot(ahead) * way;
      if (wrong <= 0) continue;
      at[joint].addScaledVector(ahead, wrong * way * 0.5); at[top].addScaledVector(ahead, -wrong * way * 0.12); at[end].addScaledVector(ahead, -wrong * way * 0.25);
    }
  }
  /** Which way the hips or the shoulders face. */
  private frame(l: number, r: number): void {
    const { at, side, up, ahead } = this;
    side.copy(at[l]).sub(at[r]).normalize();
    up.copy(at[NECK]).addScaledVector(at[TL], -0.5).addScaledVector(at[TR], -0.5);
    up.addScaledVector(side, -up.dot(side)).normalize();
    ahead.crossVectors(side, up);
  }

  middle(out: Vector3): Vector3 { return out.copy(this.at[TL]).add(this.at[TR]).multiplyScalar(0.25).addScaledVector(this.at[NECK], 0.5); }
  velocity(out: Vector3): Vector3 { return out.copy(this.at[TL]).sub(this.was[TL]).divideScalar(STEP); }
  /** How it lies: which way its head points, and whether on its front (1) or its back (-1). */
  lies(): { heading: number; front: 1 | -1 } {
    this.frame(TL, TR);
    const a = this.at, x = a[NECK].x - (a[TL].x + a[TR].x) / 2, z = a[NECK].z - (a[TL].z + a[TR].z) / 2;
    return { heading: Math.atan2(x, z), front: this.ahead.y < 0 ? 1 : -1 };
  }

  /** Put the bones where the joints have come to, or part of the way there. */
  apply(object: Object3D, bones: Bones, share = 1): void {
    const { at, m, side, up, ahead } = this, much = clamp(share);
    object.updateWorldMatrix(true, false);
    const root = bones.hips.parent!.getWorldQuaternion(new Quaternion());
    const set = (name: JointName, world: Quaternion, parent: Quaternion) => { const q = parent.clone().invert().multiply(world); if (much >= 1) bones[name].quaternion.copy(q); else bones[name].quaternion.slerp(q, much); };
    this.frame(TL, TR);
    const hips = new Quaternion().setFromRotationMatrix(m.makeBasis(side, up, ahead));
    const where = at[TL].clone().add(at[TR]).multiplyScalar(0.5).add(this.d.set(0, 0.04 * this.size, 0).applyQuaternion(hips));
    bones.hips.parent!.updateWorldMatrix(true, false);
    bones.hips.parent!.worldToLocal(where);
    if (much >= 1) bones.hips.position.copy(where); else bones.hips.position.lerp(where, much);
    this.frame(AL, AR);
    const chest = new Quaternion().setFromRotationMatrix(m.makeBasis(side, up, ahead)), spine = hips.clone().slerp(chest, 0.5);
    set('hips', hips, root); set('spine', spine, hips); set('chest', chest, spine);
    // The head keeps to the neck, turned as the shoulders are.
    up.copy(at[TOP]).sub(at[NECK]).normalize(); side.addScaledVector(up, -side.dot(up)).normalize(); ahead.crossVectors(side, up);
    set('head', new Quaternion().setFromRotationMatrix(m.makeBasis(side, up, ahead)), chest);
    const along = (a: number, b: number, from: Quaternion): Quaternion => {
      const rest = REST[b].clone().sub(REST[a]).normalize().applyQuaternion(from), now = at[b].clone().sub(at[a]).normalize();
      return new Quaternion().setFromUnitVectors(rest, now).multiply(from);
    };
    for (const [s, top, joint, end] of [['L', AL, 5, 6], ['R', AR, 7, 8]] as const) {
      const arm = along(top, joint, chest), fore = along(joint, end, arm);
      set(`arm${s}`, arm, chest); set(`fore${s}`, fore, arm); set(`hand${s}`, fore, fore);
    }
    for (const [s, top, joint, end] of [['L', TL, 9, 10], ['R', TR, 11, 12]] as const) {
      const thigh = along(top, joint, hips), shin = along(joint, end, thigh);
      set(`thigh${s}`, thigh, hips); set(`shin${s}`, shin, thigh); set(`foot${s}`, shin, shin);
      set(`skirt${s}`, hips.clone().slerp(thigh, 0.55), hips);
    }
    object.updateWorldMatrix(false, true);
  }
}
