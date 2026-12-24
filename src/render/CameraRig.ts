import { PerspectiveCamera, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Input } from '../core/input';
import { clamp, damp, DEG, lerp, smoothstep, wrapAngle } from '../core/math';

export type CameraMode = 'follow' | 'look';

/** Height of the lens above the player's feet when it is as low as it goes. */
const LOW_LENS = 0.4;
/** How gradually it slows down on the way there, in radians. */
const SOFT = 5 * DEG;
/** Looking up also draws the camera in, by up to this share of its distance. */
const DRAW_IN = 0.4;

/** Height above the player's feet that the aim point stays clear of. */
const HEADROOM = 1.55;

/** Lag that builds as the view turns and drains away once it stops. */
class Drift {
  private raw = 0;
  /** `limit` is approached softly, so a fast flick never hits a wall. */
  update(turned: number, limit: number, settle: number, dt: number): number {
    if (limit <= 0) return (this.raw = 0);
    this.raw = clamp((this.raw + turned) * Math.exp(-settle * dt), -limit * 2, limit * 2);
    return limit * Math.tanh(this.raw / limit);
  }
  reset(): void { this.raw = 0; }
}

/**
 * Third-person camera with two modes. `follow` stays locked behind the way the player faces.
 * `look` hands it to the mouse, with weight: the view leads and the body of the camera trails,
 * so the player slides across the frame during a turn and eases back to the middle after it.
 */
export class CameraRig {
  readonly camera = new PerspectiveCamera(CONFIG.camera.fov, 1, 0.3, 500);
  readonly focus = new Vector3();
  mode: CameraMode = CONFIG.camera.mode;
  /** Where the camera is being asked to point, and where it points after smoothing. */
  private aim = 0;
  private yaw = 0;
  private tiltAim = 0;
  private tilt = 0;
  private driftX = new Drift();
  private driftY = new Drift();
  private distance = CONFIG.camera.startDistance;
  private distanceTarget = this.distance;
  /** Which side the player rests on: 1 is right of centre, -1 left. Flips when the view turns the other way. */
  private side = 1;
  private sideTurn = 0;
  private shoulder = 0;
  private jolt = 0;
  private joltAge = 9;
  private lead = new Vector3();
  /** The yaw that movement keys are read against. */
  private steerYaw = 0;
  private lastKeys = '';
  private time = 0;
  /** 0 while following, 1 in mouse look, eased between. */
  private lookBlend = this.mode === 'look' ? 1 : 0;
  private gaze = new Vector3();

  toggleMode(): CameraMode {
    this.mode = this.mode === 'follow' ? 'look' : 'follow';
    return this.mode;
  }

  /** The way the player should face to look at whatever is under the aim point. */
  get heading(): number {
    // They stand to one side of the line of sight, so meet it some way ahead.
    const reach = 14, off = Math.tan(this.shoulder) * this.distance;
    return wrapAngle(this.aim + Math.PI + Math.atan2(off, reach));
  }

  /** A knock from something heavy landing. 1 is a solid axe blow. */
  kick(strength: number): void { this.jolt = strength; this.joltAge = 0; }

  /** How far above level the view has been tilted from its resting angle, for the head to match. */
  get gazePitch(): number {
    const base = this.basePitch();
    const wanted = base + this.tiltAim;
    // Resting counts as level, and the top of the range as the angle it really is.
    const range = base + CONFIG.camera.lookUp * DEG;
    return this.tiltAim < 0 ? ((base - wanted) / range) * CONFIG.camera.lookUp * DEG : -this.tiltAim * 0.7;
  }

  handleInput(input: Input, dt: number): void {
    const cfg = CONFIG.camera;
    const { x, y } = input.takeLook(dt);
    if (this.mode === 'look') {
      this.aim -= x * cfg.sensitivity;
      if (input.wasPressed('KeyQ')) this.aim -= cfg.yawStep * DEG;
      if (input.wasPressed('KeyE')) this.aim += cfg.yawStep * DEG;
      const base = this.basePitch();
      this.tiltAim = clamp(this.tiltAim + y * cfg.sensitivity, -cfg.lookUp * DEG - base, cfg.lookDown * DEG - base);
    }
    this.distanceTarget = clamp(this.distanceTarget * Math.exp(input.takeWheel() * 0.0012), cfg.minDistance, cfg.maxDistance);
  }

  /**
   * Turn held keys into a world direction. While following, the direction is fixed at the
   * moment the keys change: otherwise holding "left" would walk in circles as the view turns.
   */
  steer(x: number, y: number): { x: number; z: number } {
    const keys = `${x.toFixed(2)},${y.toFixed(2)}`;
    if (this.mode === 'look') this.steerYaw = this.aim;
    else if (keys !== this.lastKeys) this.steerYaw = this.yaw;
    this.lastKeys = keys;
    const s = Math.sin(this.steerYaw), c = Math.cos(this.steerYaw);
    return { x: x * c - y * s, z: -x * s - y * c };
  }

  /** Jump straight to a position, behind someone facing `heading`. */
  snapTo(target: Vector3, heading: number): void {
    this.focus.copy(target);
    this.lead.set(0, 0, 0);
    this.aim = this.yaw = this.steerYaw = heading + Math.PI;
    this.tiltAim = this.tilt = 0;
    this.driftX.reset();
    this.driftY.reset();
  }

  update(target: Vector3, velocity: Vector3, heading: number, heightAt: (x: number, z: number) => number, dt: number): void {
    const cfg = CONFIG.camera;
    const looking = this.mode === 'look';
    this.time += dt;
    if (!looking) {
      this.aim += wrapAngle(heading + Math.PI - this.aim) * (1 - Math.exp(-cfg.followTurn * dt));
      this.tiltAim = damp(this.tiltAim, 0, 3, dt);
    }
    const rate = looking ? cfg.lookSmoothing : 6;
    const yawBefore = this.yaw, tiltBefore = this.tilt;
    this.yaw = damp(this.yaw, this.aim, rate, dt);
    this.tilt = damp(this.tilt, this.tiltAim, rate, dt);
    const halfHeight = Math.tan(this.camera.fov * DEG * 0.5);
    const drift = looking ? Math.atan(cfg.lookDrift * halfHeight * this.camera.aspect) : 0;
    const lagX = this.driftX.update(this.yaw - yawBefore, drift, cfg.lookSettle, dt);
    const lagY = this.driftY.update(this.tilt - tiltBefore, looking ? Math.atan(cfg.lookDrift * 0.5 * halfHeight) : 0, cfg.lookSettle, dt);

    this.distance = damp(this.distance, this.distanceTarget, 7, dt);
    this.lead.x = damp(this.lead.x, velocity.x * cfg.lookAhead, 1.8, dt);
    this.lead.z = damp(this.lead.z, velocity.z * cfg.lookAhead, 1.8, dt);
    this.focus.x = damp(this.focus.x, target.x + this.lead.x, cfg.follow, dt);
    this.focus.y = damp(this.focus.y, target.y, cfg.follow * 0.8, dt);
    this.focus.z = damp(this.focus.z, target.z + this.lead.z, cfg.follow, dt);

    // The player rests on the side the view turned away from, until it clearly turns back.
    const turned = this.yaw - yawBefore;
    this.sideTurn = Math.sign(turned) === Math.sign(this.sideTurn) ? this.sideTurn + turned : turned;
    if (Math.abs(this.sideTurn) > 7 * DEG) this.side = Math.sign(this.sideTurn);
    const across = Math.max(cfg.shoulder * halfHeight * this.camera.aspect, 0.55 / this.distance);
    this.shoulder = damp(this.shoulder, looking && cfg.shoulder > 0 ? this.side * Math.atan(across) : 0, 2.6, dt);

    // The camera's body sits where the view was a moment ago.
    const lead = lagX + this.shoulder;
    const orbit = this.yaw - lead;
    // It sinks as the view rises, easing to a stop just above the snow. Past that the view tilts and draws in.
    const wanted = this.basePitch() + this.tilt;
    const lowest = Math.asin(clamp((LOW_LENS - 1) / this.distance, -0.5, 0));
    const ease = (angle: number) => lowest + SOFT * Math.log1p(Math.exp(Math.min(30, (angle - lowest) / SOFT)));
    const pitch = ease(wanted - lagY);
    const upward = ease(wanted) - wanted;
    const distance = this.distance * (1 - DRAW_IN * smoothstep(0, 40 * DEG, upward));
    const flat = Math.cos(pitch) * distance;
    const p = this.camera.position;
    const sin = Math.sin(orbit), cos = Math.cos(orbit);
    // Aim at a spot ahead of the player, which sets them lower in the frame. Looking down
    // stretches that gap on screen, so shorten it to keep them at the same height.
    const ahead = cfg.frameAhead * distance * Math.min(1, Math.sin(this.basePitch()) / Math.max(0.01, Math.sin(pitch)));
    const back = flat - ahead;
    p.set(this.focus.x + sin * back, this.focus.y + 1 + Math.sin(pitch) * distance, this.focus.z + cos * back);

    const clearance = lerp(LOW_LENS, 1.2, smoothstep(0, 12 * DEG, pitch));
    // Rise over any hill between the camera and the player.
    for (let t = 0.15; t <= 1.01; t += 0.17) {
      const ground = heightAt(lerp(this.focus.x, p.x, t), lerp(this.focus.z, p.z, t)) + clearance * t;
      const ray = lerp(this.focus.y + 1, p.y, t);
      if (ground > ray) p.y += (ground - ray) / t;
    }

    // Look past the player, turned by however far the view leads the body.
    this.gaze.set(this.focus.x - sin * ahead, this.focus.y + 1, this.focus.z - cos * ahead).sub(p);
    this.gaze.applyAxisAngle(this.camera.up, lead);
    this.gaze.y -= Math.tan(lagY) * flat;
    // Keep the middle of the view above the player's head, so they never cover what is aimed at.
    this.lookBlend = damp(this.lookBlend, looking ? 1 : 0, 6, dt);
    const level = Math.hypot(this.gaze.x, this.gaze.z);
    const angle = Math.atan2(this.gaze.y, level);
    const overHead = Math.atan2(this.focus.y + HEADROOM - p.y, flat);
    const raise = Math.max(0, overHead - angle) * this.lookBlend + upward;
    if (raise > 0) this.gaze.y = level * Math.tan(Math.min(1.45, angle + raise));
    this.camera.lookAt(this.gaze.add(p));

    this.joltAge += dt;
    if (this.joltAge < 1) this.camera.rotateX(-this.jolt * 0.007 * Math.sin(this.joltAge * 38) * Math.exp(-this.joltAge * 9));

    if (looking) {
      // Lean into the turn, and carry a little of each step.
      const stride = Math.hypot(velocity.x, velocity.z) * cfg.lookSway * 0.001;
      this.camera.rotateZ(lagX * 0.14 + Math.sin(this.time * 4.6) * stride);
      this.camera.rotateX(Math.sin(this.time * 9.2 + 0.6) * stride * 0.7);
      this.camera.rotateY(Math.sin(this.time * 4.1) * stride * 0.8);
    }
    this.camera.updateMatrixWorld();
  }

  /** A ground point some way into the view, where shadows matter most. */
  pointAhead(distance: number, out: Vector3): Vector3 {
    return out.set(this.focus.x - Math.sin(this.yaw) * distance, this.focus.y, this.focus.z - Math.cos(this.yaw) * distance);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private basePitch(): number {
    const cfg = CONFIG.camera;
    const zoom = (this.distance - cfg.minDistance) / (cfg.maxDistance - cfg.minDistance);
    return lerp(cfg.pitchNear, cfg.pitchFar, clamp(zoom)) * DEG;
  }
}
