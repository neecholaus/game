import { Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import { PROPS } from '../world/props/catalog';
import { closestOn, type PropInstance } from '../world/scatter';
import type { World } from '../world/World';
import { AXE_LENGTH } from '../items/axe';
import { Animator } from './Animator';
import type { SwingStyle } from './AxeSwing';
import { createSurvivor, type Rig } from './survivor';

export interface MoveIntent {
  x: number;
  z: number;
  run: boolean;
  swing: boolean;
  /** Where to face and look whichever way the feet go, when the camera is aimed by hand. */
  aim: { heading: number; pitch: number } | null;
}

export interface SwingImpact {
  style: SwingStyle;
  /** What was struck, or null for a swing at the air or ground. */
  target: PropInstance | null;
  material: 'wood' | 'stone';
  point: Vector3;
  heading: number;
}

/** Movement rules: momentum, slopes, deep snow, open water and solid props. */
export class Player {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly rig: Rig = createSurvivor();
  readonly animator = new Animator(this.rig);
  heading = 0;
  snowDepth = 0;
  /** Called as a swing begins to whistle, and when it lands. */
  onWhoosh: () => void = () => {};
  onImpact: (hit: SwingImpact) => void = () => {};
  private swingHeading = 0;
  /** Stepping round on the spot to catch up with where the head is looking. */
  private pivoting = false;
  private target: PropInstance | null = null;
  /** The spot on the target being struck. */
  private mark = { x: 0, z: 0 };
  private next = new Vector3();

  constructor(private world: World) {}

  /** Swap in a new world without rebuilding the character. */
  enter(world: World, x: number, z: number): void {
    this.world = world;
    this.position.set(x, world.heightAt(x, z), z);
    this.velocity.set(0, 0, 0);
  }

  update(intent: MoveIntent, dt: number): void {
    const cfg = CONFIG.player;
    const moving = Math.hypot(intent.x, intent.z) > 0.01;
    this.snowDepth = damp(this.snowDepth, this.world.siteAt(this.position.x, this.position.z).snowDepth, 8, dt);

    let speed = moving ? (intent.run ? cfg.runSpeed : cfg.walkSpeed) : 0;
    speed *= 1 - cfg.snowDrag * clamp(this.snowDepth / 0.6);
    const swing = this.animator.swing;
    if (intent.swing && !swing.active) this.startSwing(intent.aim?.heading ?? this.heading);
    if (moving && intent.aim !== null) speed *= this.strafeSpeed(intent.x, intent.z);
    if (swing.active) speed *= cfg.swingMoveSpeed;
    if (moving) speed *= 1 - clamp(this.gradient(intent.x, intent.z), -0.15, 1) * cfg.slopeDrag;
    this.velocity.x = damp(this.velocity.x, intent.x * speed, cfg.acceleration, dt);
    this.velocity.z = damp(this.velocity.z, intent.z * speed, cfg.acceleration, dt);

    if (swing.windingUp && this.target) this.squareUp(this.target);

    this.step(dt);

    let turnRate = 0;
    const striking = swing.windingUp || (swing.active && this.target);
    // Standing still, the head looks round first and the body follows once it has to.
    const off = intent.aim === null ? 0 : Math.abs(wrapAngle(intent.aim.heading - this.heading));
    if (off > 1.15) this.pivoting = true;
    if (off < 0.06 || moving) this.pivoting = false;
    if (moving || striking || this.pivoting) {
      const before = this.heading;
      const face = striking ? this.swingFacing() : intent.aim?.heading ?? Math.atan2(intent.x, intent.z);
      const turn = wrapAngle(face - before);
      this.heading = wrapAngle(before + turn * (1 - Math.exp(-cfg.turnSpeed * dt)));
      turnRate = wrapAngle(this.heading - before) / Math.max(dt, 1e-3);
    }
    const event = swing.update(dt, cfg.swingSeconds);
    this.animator.update({
      position: this.position, velocity: this.velocity, heading: this.heading, turnRate, snowDepth: this.snowDepth,
      look: intent.aim && { turn: wrapAngle(intent.aim.heading - this.heading), pitch: intent.aim.pitch },
      heightAt: (x, z) => this.world.heightAt(x, z),
    }, dt);
    if (event === 'whoosh') this.onWhoosh();
    if (event === 'land') this.land();
  }

  /** Backing up and sidestepping are slower than walking the way you face. */
  private strafeSpeed(x: number, z: number): number {
    const { backSpeed, sideSpeed } = CONFIG.player;
    const forward = Math.cos(wrapAngle(Math.atan2(x, z) - this.heading));
    return lerp(sideSpeed, forward > 0 ? 1 : backSpeed, Math.abs(forward));
  }

  private swingFacing(): number {
    const m = this.mark;
    return this.target ? Math.atan2(m.x - this.position.x, m.z - this.position.z) : this.swingHeading;
  }

  /** Standing things get a level cut, low things a downward one. */
  private startSwing(heading: number): void {
    this.target = this.findTarget(heading);
    this.swingHeading = heading;
    const chop = this.target && PROPS[this.target.kind].chop!;
    if (this.target) this.mark = closestOn(this.target, this.position.x, this.position.z);
    this.animator.swing.start(chop?.style ?? 'side', chop !== null, chop?.dip ?? 0);
  }

  /** The nearest choppable thing within reach and roughly ahead. */
  private findTarget(heading: number): PropInstance | null {
    let best: PropInstance | null = null;
    let bestScore = Infinity;
    for (const p of this.world.propsNear(this.position.x, this.position.z, 3.5)) {
      if (!PROPS[p.kind].chop) continue;
      const c = closestOn(p, this.position.x, this.position.z);
      const dx = c.x - this.position.x, dz = c.z - this.position.z;
      const gap = Math.hypot(dx, dz) - p.radius;
      const off = Math.abs(wrapAngle(Math.atan2(dx, dz) - heading));
      if (gap > CONFIG.player.swingReach || off > 1.1) continue;
      const score = gap + off * 0.8;
      if (score < bestScore) { bestScore = score; best = p; }
    }
    return best;
  }

  /** Shuffle to the distance where the blade meets the target, not the handle. */
  private squareUp(p: PropInstance): void {
    const dx = this.mark.x - this.position.x, dz = this.mark.z - this.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const speed = clamp((d - p.radius - PROPS[p.kind].chop!.stand) * 7, -1.8, 1.8);
    this.velocity.set((dx / d) * speed, 0, (dz / d) * speed);
  }

  private land(): void {
    const swing = this.animator.swing;
    this.rig.object.updateWorldMatrix(true, true);
    const point = this.rig.axe.localToWorld(new Vector3(0.1, AXE_LENGTH - 0.03, 0));
    this.onImpact({
      style: swing.style, target: this.target, point, heading: this.heading,
      material: this.target ? PROPS[this.target.kind].chop!.material : 'wood',
    });
  }

  private step(dt: number): void {
    const { x, z } = this.position;
    // Try the full move, then each axis alone, so walls slide rather than stick.
    const tries = [[this.velocity.x, this.velocity.z], [this.velocity.x, 0], [0, this.velocity.z]];
    const found = tries.find(([vx, vz]) => (vx || vz) && this.canEnter(x, z, vx, vz, dt));
    if (found) this.next.set(x + found[0] * dt, 0, z + found[1] * dt);
    else this.next.set(x, 0, z);

    this.world.resolveCollisions(this.next, CONFIG.player.radius);
    const limit = CONFIG.world.size / 2 - 30;
    this.next.x = clamp(this.next.x, -limit, limit);
    this.next.z = clamp(this.next.z, -limit, limit);
    // Report the speed actually achieved, so legs stop when a tree does.
    if (dt > 0) this.velocity.set((this.next.x - x) / dt, 0, (this.next.z - z) / dt);
    this.position.set(this.next.x, this.world.heightAt(this.next.x, this.next.z), this.next.z);
  }

  private canEnter(x: number, z: number, vx: number, vz: number, dt: number): boolean {
    const len = Math.hypot(vx, vz);
    if (len < 1e-4) return true;
    const ahead = 0.5;
    const s = this.world.gen.sample(x + vx * dt + (vx / len) * ahead, z + vz * dt + (vz / len) * ahead);
    if (s.waterDepth > 0 && s.ice === 0) return false;
    return this.gradient(vx / len, vz / len) < CONFIG.player.maxSlope;
  }

  private gradient(dx: number, dz: number): number {
    const { x, z } = this.position;
    return (this.world.heightAt(x + dx * 0.6, z + dz * 0.6) - this.world.heightAt(x, z)) / 0.6;
  }
}
