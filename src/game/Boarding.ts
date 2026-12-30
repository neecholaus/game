import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { CONFIG } from '../config';
import { clamp, lerp, smoothstep, wrapAngle } from '../core/math';
import type { Mount, Rests } from '../player/mount';
import type { Player } from '../player/Player';
import type { Helicopter } from '../world/Helicopter';
import { HELI } from '../world/helicopterModel';
import type { World } from '../world/World';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const UP = v(0, 1, 0), LOOK = new Matrix4();
const { floor, step, sill } = HELI, FOOT = sill.z;
/** Where he gathers himself, on the ground before the door. */
const STAND = v(1.76, 0, FOOT);

/** One moment of the hop, all of it in the helicopter's own space: seconds in, how far he has turned about, and where his hips, feet and hands are. */
interface Key { t: number; round: number; hips: Vector3; L: Vector3; R: Vector3; handL: Vector3; handR: Vector3 }
const HOP: Key[] = [
  { t: 0, round: 0, hips: v(1.76, 0.93, FOOT), L: v(1.74, 0, FOOT + 0.12), R: v(1.74, 0, FOOT - 0.12), handL: v(1.62, 0.95, FOOT + 0.3), handR: v(1.62, 0.95, FOOT - 0.3) },
  // One foot up on the step and both hands on the floor of it, sinking to spring.
  { t: 0.42, round: 0.06, hips: v(1.6, 0.8, FOOT), L: v(1.72, 0, FOOT + 0.12), R: v(1.2, step, FOOT - 0.02), handL: v(0.92, floor + 0.06, FOOT + 0.3), handR: v(0.92, floor + 0.06, FOOT - 0.3) },
  { t: 0.56, round: 0.12, hips: v(1.54, 0.79, FOOT), L: v(1.68, 0.02, FOOT + 0.12), R: v(1.2, step, FOOT), handL: v(0.92, floor + 0.06, FOOT + 0.3), handR: v(0.92, floor + 0.06, FOOT - 0.3) },
  // Up, and round on that foot, the other swinging past outside.
  { t: 0.86, round: 0.52, hips: v(1.13, 1.27, FOOT), L: v(1.5, 0.42, FOOT + 0.12), R: v(1.2, step, FOOT + 0.06), handL: v(1.3, 1.3, FOOT + 0.3), handR: v(0.84, 1.12, FOOT - 0.08) },
  { t: 1.14, round: 0.94, hips: v(0.8, 1.12, FOOT), L: v(1.34, 0.5, FOOT - 0.1), R: v(1.24, step + 0.04, FOOT + 0.13), handL: v(1.0, 1.08, FOOT - 0.36), handR: v(0.86, 1.0, FOOT + 0.36) },
  // Down onto the sill with his weight, and settled.
  { t: 1.36, round: 1, hips: v(sill.x + 0.02, floor + 0.08, FOOT), L: v(sill.x + 0.46, step + 0.04, FOOT - 0.16), R: v(sill.x + 0.44, step, FOOT + 0.15), handL: v(sill.x + 0.1, floor + 0.05, FOOT - 0.36), handR: v(sill.x + 0.1, floor + 0.05, FOOT + 0.34) },
  { t: 1.72, round: 1, hips: v(sill.x + 0.02, floor + 0.12, FOOT), L: v(sill.x + 0.46, step, FOOT - 0.16), R: v(sill.x + 0.44, step, FOOT + 0.15), handL: v(sill.x + 0.1, floor + 0.05, FOOT - 0.36), handR: v(sill.x + 0.1, floor + 0.05, FOOT + 0.34) },
];
const LASTS = HOP[HOP.length - 1].t;
/** Smooth through every key, stopping at none but the first and last. */
function along(t: number, of: (k: Key) => number): number {
  let i = 0; while (i < HOP.length - 2 && HOP[i + 1].t <= t) i++;
  const a = HOP[i], b = HOP[i + 1], p = HOP[i - 1] ?? a, n = HOP[i + 2] ?? b, long = b.t - a.t, u = clamp((t - a.t) / long);
  // No further than its neighbours: a slope only where it goes on the same way.
  const slope = (x: Key, y: Key, z: Key) => { const s = (of(y) - of(x)) / Math.max(y.t - x.t, 1e-3), e = (of(z) - of(y)) / Math.max(z.t - y.t, 1e-3); return x === y || y === z || s * e <= 0 ? 0 : (2 * s * e) / (s + e); };
  const m = slope(p, a, b) * long, q = slope(a, b, n) * long, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * of(a) + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * of(b) + (u3 - u2) * q;
}

/** Getting in at the end: a few steps to the door, a foot on the step, and up and round to sit in it, all seen from one place. */
export class Boarding {
  private walks = 0;
  /** Seconds into the hop, or below 0 while he walks up to it, and into the whole of it. */
  private t = -1;
  private time = 0;
  private from = { at: new Vector3(), turn: new Quaternion(), fov: 50 };
  /** Where he was as he began, against where the first key has him. */
  private off = new Vector3();
  private askew = 0;
  private at = new Vector3();
  private to = new Vector3();
  private look = new Quaternion();
  private lean = new Quaternion();
  private rests: Rests = { seat: v(0, 0, 0), board: { L: v(0, 0, 0), R: v(0, 0, 0) }, grip: { L: v(0, 0, 0), R: v(0, 0, 0) } };
  private mount: Mount;
  /** The one place it is all seen from. */
  readonly shot = { at: new Vector3(), to: new Vector3(), fov: 40 };
  onHop: (what: 'step' | 'sit') => void = () => {};

  constructor(private heli: Helicopter, private player: Player) {
    this.mount = { position: new Vector3(), velocity: new Vector3(), heading: 0, turn: new Quaternion(), rests: this.rests, upright: true, hitched: (out) => out.copy(heli.position) };
  }

  begin(world: World, camera: PerspectiveCamera): void {
    this.t = -1; this.walks = 0; this.time = 0;
    Object.assign(this.from, { fov: camera.fov }); this.from.at.copy(camera.position); this.from.turn.copy(camera.quaternion);
    // Off the nose, near enough to see his face as he comes round. Further round if anything stands there.
    const { shot, heli } = this, solid = (p: Vector3) => world.shelters.near(p.x, p.z, 1.5) || world.propsNear(p.x, p.z, 6).some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.radius + 1.6);
    for (const [x, z] of [[5, 4.3], [5.9, 2.9], [4, 5.4], [6.3, 0.6], [5, 4.3]]) { heli.place(this.at.set(x, 1.55, z), shot.at); if (!solid(shot.at)) break; }
    shot.at.y = Math.max(shot.at.y, world.heightAt(shot.at.x, shot.at.z) + 0.9);
    heli.place(this.at.set(0.75, 1.3, 0.55), shot.to);
    shot.fov = CONFIG.drop.boards.fov;
  }

  /** True once he is sitting in the door. */
  update(dt: number): boolean {
    const { player: p, heli } = this;
    this.time += dt;
    if (this.t < 0) {
      this.walks += dt;
      heli.place(STAND, this.to);
      const dx = this.to.x - p.position.x, dz = this.to.z - p.position.z, d = Math.hypot(dx, dz), face = heli.heading - Math.PI / 2, off = wrapAngle(face - p.heading);
      if ((d < 0.16 && Math.abs(off) < 0.5) || this.walks > 2.6) this.spring(face);
      else {
        // Turned to the door as he gets there.
        const near = 1 - smoothstep(0.3, 1.1, d), pace = Math.min(1, d / 0.5);
        p.update({ x: d < 0.1 ? 0 : (dx / d) * pace, z: d < 0.1 ? 0 : (dz / d) * pace, run: false, swing: false, raise: false, aim: near > 0.5 ? { heading: face, pitch: 0 } : null }, dt);
        heli.resolve(p.position, 0.27);
        return false;
      }
    }
    const was = this.t;
    this.t += dt;
    if (was < 0.4 && this.t >= 0.4) this.onHop('step');
    if (was < 1.3 && this.t >= 1.3) this.onHop('sit');
    this.pose();
    p.update({ x: 0, z: 0, run: false, swing: false, raise: false, aim: null }, dt);
    if (this.t < LASTS + CONFIG.drop.boards.settles) return false;
    p.getOn(heli.seat);
    return true;
  }

  private spring(face: number): void {
    const { player: p, heli } = this;
    this.t = 0;
    this.off.copy(p.position).sub(heli.place(STAND, this.to)).applyQuaternion(this.lean.copy(heli.turn).invert());
    this.askew = wrapAngle(p.heading - face);
    this.pose();
    p.getOn(this.mount);
  }

  /** Him at this moment, from the keys. */
  private pose(): void {
    const { heli, mount: m, rests, off, at } = this, t = Math.min(this.t, LASTS), left = 1 - smoothstep(0, 0.45, t);
    const yaw = -Math.PI / 2 + Math.PI * along(t, (k) => k.round) + this.askew * left;
    const key = (what: 'hips' | 'L' | 'R' | 'handL' | 'handR', out: Vector3) => out.set(along(t, (k) => k[what].x), along(t, (k) => k[what].y), along(t, (k) => k[what].z)).addScaledVector(off, left);
    const hips = key('hips', at), x = hips.x, z = hips.z, high = hips.y;
    heli.place(this.to.set(x, 0, z), m.position);
    m.turn.copy(heli.turn).multiply(this.lean.setFromAxisAngle(UP, yaw));
    m.heading = heli.heading + yaw;
    // The rest of him from under his hips, the way he is turned.
    const sin = Math.sin(yaw), cos = Math.cos(yaw), own = (p: Vector3) => { const dx = p.x - x, dz = p.z - z; return p.set(dx * cos - dz * sin, p.y, dx * sin + dz * cos); };
    rests.seat.set(0, high - 0.1, 0.04);
    for (const side of ['L', 'R'] as const) { own(key(side, rests.board[side])); own(key(side === 'L' ? 'handL' : 'handR', rests.grip[side])); }
  }

  /** From wherever the picture was, across to the one place, and then still. */
  watch(camera: PerspectiveCamera): void {
    const { shot, from } = this, k = smoothstep(0, CONFIG.drop.boards.comes, this.time);
    this.look.setFromRotationMatrix(LOOK.lookAt(shot.at, shot.to, UP));
    camera.position.lerpVectors(from.at, shot.at, k);
    camera.quaternion.slerpQuaternions(from.turn, this.look, k);
    camera.fov = lerp(from.fov, shot.fov, k);
  }
}
