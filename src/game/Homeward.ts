import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, DEG, lerp, smoothstep, wrapAngle } from '../core/math';
import { RouteLine } from '../render/RouteLine';
import type { Helicopter } from '../world/Helicopter';
import type { World } from '../world/World';

const UP = new Vector3(0, 1, 0), ORIGIN = new Vector3(), LOOK = new Matrix4();

/** Going home: up from the lab, then round the country he crossed, with the way he went drawn over it in blue. */
export class Homeward {
  readonly line = new RouteLine();
  private world!: World;
  private route: Vector3[] = [];
  /** The middle of the way he went, and how far from it they fly. */
  private centre = new Vector3();
  private far = 400;
  private round = 1;
  private t = 0;
  /** The camera close by, round the helicopter. */
  private yaw = 0;
  private pitch = 0.2;
  private near = 9;
  /** Where he has turned the view to, over the country, and for how long he has left it. */
  private aside = { yaw: 0, pitch: 0, still: 0 };
  private middle = new Vector3();
  private point = new Vector3();
  private ray = new Vector3();
  /** The way to look for all of it. */
  private view = { yaw: 0, pitch: 0 };
  private fov = 55;
  private wide = 55;

  /** How it was all seen as he got in, and how far that is from the way it looks at them in the air. */
  private shot = { at: new Vector3(), to: new Vector3(), fov: 40 };
  private skew = new Quaternion();
  private t0 = false;
  private lean = new Quaternion();

  constructor(private heli: Helicopter) {}

  clear(): void { this.line.draw(0); }

  begin(world: World, shot: { at: Vector3; to: Vector3; fov: number }, route: Vector3[]): void {
    const { heli: h } = this, { rings } = CONFIG.drop.route, c = this.centre;
    this.world = world; this.route = route;
    this.line.lay(route);
    this.t = 0;
    this.middle.copy(h.position).y += 1.5;
    // On the same side of it, and as far off, as where they were seen from.
    this.shot = shot; this.t0 = false;
    const x = shot.at.x - this.middle.x, y = shot.at.y - this.middle.y, z = shot.at.z - this.middle.z;
    this.near = Math.hypot(x, y, z); this.yaw = Math.atan2(x, z); this.pitch = Math.asin(y / this.near);
    this.aside = { yaw: 0, pitch: 0, still: 0 };
    this.fov = this.wide = shot.fov;
    h.speed = 0;
    const low = new Vector3(Infinity, Infinity, Infinity), high = low.clone().negate();
    for (const p of [...route, h.position]) { low.min(p); high.max(p); }
    c.addVectors(low, high).multiplyScalar(0.5);
    this.far = clamp(Math.hypot(high.x - low.x, high.z - low.z) * 0.6, rings[0], rings[1]);
    // Whichever way round needs less of a turn.
    const out = Math.atan2(h.position.x - c.x, h.position.z - c.z);
    this.round = Math.cos(h.heading - out - Math.PI / 2) >= 0 ? 1 : -1;
  }

  fly(dt: number): void {
    const h = this.heli, p = h.position, c = this.centre, { above, speed } = CONFIG.drop.route, up = smoothstep(0, 5, this.t += dt);
    h.speed = speed * smoothstep(2.5, 11, this.t);
    // Round the middle of it, easing in or out to the right distance.
    const out = Math.atan2(p.x - c.x, p.z - c.z), off = clamp((Math.hypot(p.x - c.x, p.z - c.z) - this.far) / 150, -1, 1);
    const turn = clamp(wrapAngle(out + this.round * (Math.PI / 2 + off * 0.9) - h.heading) * 0.5, -0.22, 0.22) * smoothstep(3, 8, this.t);
    h.turning = damp(h.turning, turn, 1.5, dt);
    h.heading += h.turning * dt;
    p.x += Math.sin(h.heading) * h.speed * dt; p.z += Math.cos(h.heading) * h.speed * dt;
    // Gently at first, and never into a hillside.
    const ground = this.world.heightAt(p.x, p.z), high = Math.max(c.y + above, ground + 60);
    p.y += Math.max(clamp((high - p.y) * 0.35, 0, 6.5 + 9 * smoothstep(4, 9, this.t)) * up, 1.5 * (ground + 30 * up - p.y) * up) * dt;
    h.update(dt);
  }

  look(camera: PerspectiveCamera, turn: { x: number; y: number }, wheel: number, dt: number): void {
    const h = this.heli, { opens, starts, takes, beside } = CONFIG.drop.route, much = smoothstep(opens[0], opens[1], this.t), a = this.aside, hand = CONFIG.camera.sensitivity;
    this.line.draw(this.route.length > 1 ? smoothstep(starts, starts + takes, this.t) : 0);
    this.yaw += h.turning * dt - turn.x * hand * (1 - much); this.pitch = clamp(this.pitch + turn.y * hand * (1 - much), -0.5, 1.25);
    a.still = turn.x || turn.y ? 0 : a.still + dt;
    const back = a.still > 2.5 ? 1 : 0;
    a.yaw = damp(clamp(a.yaw - turn.x * hand * much, -2.6, 2.6), 0, back, dt); a.pitch = damp(clamp(a.pitch - turn.y * hand * much, -0.7, 0.6), 0, back, dt);
    this.near = damp(clamp(this.near * Math.exp(wheel * 0.0008), 4, 24), 24, 0.8 * smoothstep(0.5, 5, this.t), dt);
    this.middle.x += h.seat.velocity.x * dt; this.middle.z += h.seat.velocity.z * dt;
    this.middle.lerp(this.point.copy(h.position).setY(h.position.y + 1.9), 1 - Math.exp(-lerp(2.6, 5, smoothstep(1, 6, this.t)) * dt));

    // From looking at the helicopter round to the whole way he went, and always set so that the helicopter stays where it should in the picture.
    const wanted = this.frame(camera, dt), fov = lerp(this.wide = damp(this.wide, 48, 2.5, dt), this.fov = damp(this.fov, wanted, 1.5, dt), much), tall = Math.tan(fov * 0.5 * DEG);
    const yaw = this.yaw + Math.PI + wrapAngle(this.view.yaw - this.yaw - Math.PI) * much, pitch = lerp(-this.pitch, this.view.pitch, much), at = camera.position;
    this.turn(yaw, pitch, camera.quaternion);
    this.ray.set(beside.x * this.round * much * tall * camera.aspect, beside.y * much * tall, -1).applyQuaternion(camera.quaternion).normalize();
    at.copy(this.middle).addScaledVector(this.ray, -lerp(this.near, beside.far, much));
    at.y = Math.max(at.y, this.world.heightAt(at.x, at.z) + 0.7);
    if (a.yaw || a.pitch) this.turn(yaw + a.yaw * much, clamp(pitch + a.pitch * much, -1.5, 1.5), camera.quaternion);
    camera.fov = fov;
    // It begins looking exactly where it did as he got in, and that is let go of little by little.
    if (!this.t0) { this.t0 = true; this.skew.copy(camera.quaternion).invert().multiply(this.lean.setFromRotationMatrix(LOOK.lookAt(this.shot.at, this.shot.to, UP))); }
    const kept = 1 - smoothstep(0, CONFIG.drop.boards.goes, this.t);
    if (kept > 0) camera.quaternion.multiply(this.lean.identity().slerp(this.skew, kept));
  }

  /** Leaves in `view` the way to look for all of the route to be in the picture, clear of the words below. Gives how wide a view that takes. */
  private frame(camera: PerspectiveCamera, dt: number): number {
    const h = this.heli.position, all = this.route.length > 1 ? this.route : [this.centre];
    const mid = Math.atan2(this.centre.x - h.x, this.centre.z - h.z);
    let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
    for (let i = 0; i < all.length; i += Math.max(1, Math.floor(all.length / 60))) {
      const q = all[i], dx = q.x - h.x, dz = q.z - h.z, flat = Math.max(1, Math.hypot(dx, dz));
      // What lies almost under them says nothing about which way to look.
      if (flat < 90) continue;
      const s = clamp(wrapAngle(Math.atan2(dx, dz) - mid), -1.1, 1.1), e = Math.atan2(q.y - h.y, flat);
      left = Math.min(left, s); right = Math.max(right, s); low = Math.min(low, e); high = Math.max(high, e);
    }
    if (left > right) { left = right = 0; low = high = -0.4; }
    const { most, words } = CONFIG.drop.route, wide = (right - left) / 2 + 0.06, tall = (high - low) / 2 + 0.05;
    // The lower part of the picture is kept for the last words.
    const half = clamp(Math.max(Math.atan(Math.tan(Math.min(wide, 1.2)) / camera.aspect), tall / (1 - words)), 20 * DEG, most * 0.5 * DEG);
    const yaw = mid + (left + right) / 2, pitch = clamp((high + low) / 2 - half * words, -1.2, 0.1);
    // Steady, even as they turn.
    const k = this.t < 0.1 ? 1 : 1 - Math.exp(-2.5 * dt), v = this.view;
    v.yaw += wrapAngle(yaw - v.yaw) * k; v.pitch += (pitch - v.pitch) * k;
    return half * 2 / DEG;
  }
  private turn(yaw: number, pitch: number, out: Quaternion): void {
    this.point.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    out.setFromRotationMatrix(LOOK.lookAt(ORIGIN, this.point, UP));
  }
}
