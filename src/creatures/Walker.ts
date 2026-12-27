import { Vector3 } from 'three';
import { clamp, damp, wrapAngle } from '../core/math';
import type { World } from '../world/World';

export interface Spot { x: number; z: number }

/** Someone on foot finding their way: round trees and buildings, in and out of doors, never through each other. */
export class Walker {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  heading = 0;
  speed = 0;
  /** Seconds it has made almost no headway. */
  stuck = 0;
  /** A shut door or window it has come up against. */
  private dodge = 0;
  private dodgeTime = 0;
  private next = new Vector3();
  /** Goes over the edge of a cliff after what it wants, instead of looking for a way down. */
  protected heedless = false;
  /** How soon it is up to speed, and stopped. */
  brisk = 5;

  constructor(readonly radius = 0.29) {}

  place(world: World, x: number, z: number, heading: number): void {
    this.position.set(x, world.heightAt(x, z), z);
    this.heading = heading;
    this.speed = this.stuck = 0;
    this.velocity.set(0, 0, 0);
  }

  /** Walk towards `goal`, or slow to a stop without one. `face` turns the body another way. Returns how far is left. */
  walk(world: World, goal: Spot | null, pace: number, agility: number, others: readonly Walker[], dt: number, face: number | null = null): number {
    let want = 0, way = face ?? this.heading, left = 0;
    if (goal) {
      left = Math.hypot(goal.x - this.position.x, goal.z - this.position.z);
      const door = world.shelters.way(this.position, goal), step = door === goal ? world.gen.crags?.way(this.position, goal, this.heedless) ?? goal : door, gap = Math.hypot(step.x - this.position.x, step.z - this.position.z);
      way = Math.atan2(step.x - this.position.x, step.z - this.position.z);
      want = pace * clamp(left / 0.5, 0, 1);
      if (gap < 0.05) want = 0;
    }
    this.dodgeTime -= dt;
    if (this.dodgeTime > 0 && want > 0) way += this.dodge;
    this.heading = wrapAngle(this.heading + wrapAngle((face ?? way) - this.heading) * (1 - Math.exp(-agility * dt)));
    this.speed = damp(this.speed, want * (face !== null ? 1 : clamp(1.25 - Math.abs(wrapAngle(way - this.heading)) * 0.7, 0.15, 1)), this.brisk, dt);
    const { x, z } = this.position, along = face !== null && goal ? way : this.heading, step = this.speed * dt;
    this.next.set(x + Math.sin(along) * step, 0, z + Math.cos(along) * step);
    const ground = step > 1e-4 ? world.gen.sample(this.next.x + Math.sin(along) * 0.4, this.next.z + Math.cos(along) * 0.4) : null;
    const edge = step > 1e-4 ? world.gen.crags?.bars(x, z, this.next.x + Math.sin(along) * 0.35, this.next.z + Math.cos(along) * 0.35) ?? 0 : 0;
    const wet = (ground !== null && ground.waterDepth > 0 && ground.ice === 0 && !world.shelters.near(x, z)) || edge > 0 || (edge < 0 && !this.heedless);
    if (wet) this.next.set(x, 0, z);
    for (const o of others) {
      if (o === this) continue;
      const dx = this.next.x - o.position.x, dz = this.next.z - o.position.z, gap = this.radius + o.radius, d2 = dx * dx + dz * dz;
      if (d2 >= gap * gap || d2 < 1e-8) continue;
      const d = Math.sqrt(d2);
      this.next.x = o.position.x + (dx / d) * gap;
      this.next.z = o.position.z + (dz / d) * gap;
    }
    world.resolveCollisions(this.next, this.radius);
    const got = Math.hypot(this.next.x - x, this.next.z - z);
    if (step > 1e-4 && got < step * 0.4) {
      this.stuck += dt;
      if (this.dodgeTime <= 0) { this.dodge = (Math.random() < 0.5 ? -1 : 1) * (wet ? 2.2 : 0.9 + Math.random() * 0.9); this.dodgeTime = 0.45 + Math.random() * 0.5; }
    } else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (dt > 0) this.velocity.set((this.next.x - x) / dt, 0, (this.next.z - z) / dt);
    this.position.set(this.next.x, world.heightAt(this.next.x, this.next.z), this.next.z);
    return left;
  }

  protected thrown = { x: 0, z: 0 };
  /** How fast a blow is driving it, ahead or back the way it faces. */
  get stagger(): number { return this.thrown.x * Math.sin(this.heading) + this.thrown.z * Math.cos(this.heading); }
  /** Sent staggering that way, over a moment. Call `slide` each frame. */
  knock(x: number, z: number, metres: number): void { this.thrown.x += x * metres * 7; this.thrown.z += z * metres * 7; }
  slide(world: World, dt: number): void {
    const { thrown: t } = this;
    if (Math.hypot(t.x, t.z) < 0.03) return;
    this.next.set(this.position.x + t.x * dt, 0, this.position.z + t.z * dt);
    const s = world.gen.sample(this.next.x, this.next.z), k = Math.exp(-7 * dt);
    t.x *= k; t.z *= k;
    if (s.waterDepth > 0 && s.ice === 0) return;
    world.resolveCollisions(this.next, this.radius);
    this.position.set(this.next.x, world.heightAt(this.next.x, this.next.z), this.next.z);
  }

  /** Shoved, by a blow or a struggle. */
  push(world: World, from: Spot, distance: number): void {
    const dx = this.position.x - from.x, dz = this.position.z - from.z, d = Math.hypot(dx, dz) || 1;
    this.next.set(this.position.x + (dx / d) * distance, 0, this.position.z + (dz / d) * distance);
    world.resolveCollisions(this.next, this.radius);
    this.position.set(this.next.x, world.heightAt(this.next.x, this.next.z), this.next.z);
  }
}
