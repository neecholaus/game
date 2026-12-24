import { Group, Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import { CONFIG } from '../config';
import { clamp, damp } from '../core/math';
import type { Player } from '../player/Player';
import { Footprints, GROOVE } from '../render/Footprints';
import { Rope } from '../render/Rope';
import { createSled, SLED, SLOTS } from './sledModel';
import type { World } from './World';
import { num } from '../game/Save';

interface Log { scale: number; variant: number; mesh: InstancedMesh }

/** A sled on a rope: it trails behind, runs away downhill, stops at trees, and carries log rounds. */
export class Sled {
  readonly group = new Group();
  readonly position = new Vector3();
  heading = 0;
  towed = false;
  /** Runners whispering over snow. */
  onGlide: (at: Vector3, speed: number) => void = () => {};
  private model = createSled();
  private ropes = [new Rope(0.009, 0x8b7350), new Rope(0.009, 0x8b7350)];
  private tracks = new Footprints(CONFIG.sled.tracks, GROOVE);
  private logs: Log[] = [];
  private speed = 0;
  private travelled = 0;
  private sinceTrack = 0;
  /** Where the loose end of the rope is. */
  private end = new Vector3();
  private a = new Vector3();
  private b = new Vector3();
  private next = new Vector3();
  private turn = new Quaternion();
  private basis = new Matrix4();
  private here = false;

  constructor(private world: World) {
    this.group.add(this.model, ...this.ropes.map((r) => r.mesh), this.tracks.mesh);
    this.group.visible = false;
  }

  get count(): number { return this.logs.length; }
  get full(): boolean { return this.logs.length >= Math.min(CONFIG.sled.holds, SLOTS.length); }

  /** Start a run with the sled standing here, or without one. */
  enter(world: World, at: { x: number; z: number; heading: number } | null): void {
    this.world = world;
    for (const l of this.logs) this.discard(l);
    this.logs = [];
    this.tracks.clear();
    this.towed = false;
    this.speed = 0;
    this.here = this.group.visible = at !== null;
    if (!at) return;
    this.position.set(at.x, world.heightAt(at.x, at.z), at.z);
    this.heading = at.heading;
    const p = this.point(SLED.nose + 0.75);
    this.end.set(p.x + 0.15, world.heightAt(p.x, p.z) + 0.01, p.z);
    this.lay(1);
  }

  save() { return { here: this.here, x: this.position.x, z: this.position.z, heading: this.heading, towed: this.towed, logs: this.logs.map(({ scale, variant }) => ({ scale, variant })) }; }
  load(s: ReturnType<Sled['save']>): void {
    this.enter(this.world, s.here ? { x: num(s.x), z: num(s.z), heading: num(s.heading) } : null);
    for (const l of s.logs) this.put(num(l.scale), num(l.variant));
    this.towed = s.towed;
  }

  /** How near someone is to the sled, and whether they are at the end you pull from. */
  reach(x: number, z: number): { distance: number; front: boolean } {
    if (!this.here) return { distance: Infinity, front: false };
    const dx = x - this.position.x, dz = z - this.position.z, sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    const along = dx * sin + dz * cos, across = dx * cos - dz * sin;
    return { distance: Math.hypot(across, along - clamp(along, SLED.back, SLED.nose)) - SLED.halfWidth, front: along > SLED.nose * 0.75 };
  }

  put(scale: number, variant: number): boolean {
    if (this.full) return false;
    const { mesh } = this.world.mover('round', variant), slot = SLOTS[this.logs.length];
    mesh.setMatrixAt(0, new Matrix4());
    mesh.frustumCulled = false;
    mesh.scale.setScalar(scale);
    mesh.rotation.set(0, 0, -Math.PI / 2);
    mesh.position.copy(slot);
    mesh.position.x -= 0.18 * scale;
    this.model.add(mesh);
    this.logs.push({ scale, variant, mesh });
    return true;
  }

  take(): { scale: number; variant: number } | null {
    const log = this.logs.pop();
    if (log) this.discard(log);
    return log ? { scale: log.scale, variant: log.variant } : null;
  }

  update(player: Player, dt: number): void {
    player.towing = false;
    player.drag = 0;
    if (!this.here) return;
    const { sled } = CONFIG, { world, position: at } = this;
    if (Math.hypot(at.x - player.position.x, at.z - player.position.z) > 90) { this.towed = false; this.group.visible = false; return; }
    this.group.visible = true;

    // On its own it gathers speed downhill and loses it to the snow.
    const e = 0.5, sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    const fall = (world.heightAt(at.x - sin * e, at.z - cos * e) - world.heightAt(at.x + sin * e, at.z + cos * e)) / (2 * e);
    const grip = (sled.grip + 0.12 * Math.abs(this.speed)) * dt;
    this.speed += 9.81 * fall * dt * 0.8;
    this.speed = Math.abs(this.speed) <= grip ? 0 : clamp(this.speed - Math.sign(this.speed) * grip, -sled.topSpeed, sled.topSpeed);
    const from = this.next.copy(at).clone();
    this.next.set(at.x + sin * this.speed * dt, 0, at.z + cos * this.speed * dt);

    const hand = this.a;
    let taut = 0;
    if (this.towed) {
      player.leftHand(hand);
      const nx = this.next.x + sin * SLED.nose, nz = this.next.z + cos * SLED.nose;
      const dx = hand.x - nx, dz = hand.z - nz, gap = Math.hypot(dx, dz), over = gap - sled.rope;
      if (over > 0) {
        taut = 1;
        // The nose comes to the hand, and the rest swings round after it.
        const px = nx + (dx / gap) * over, pz = nz + (dz / gap) * over;
        const bx = px - this.next.x, bz = pz - this.next.z, l = Math.hypot(bx, bz) || 1;
        this.heading = Math.atan2(bx, bz);
        this.next.x = px - (bx / l) * SLED.nose;
        this.next.z = pz - (bz / l) * SLED.nose;
      }
    }
    this.stopAt();
    const moved = Math.hypot(this.next.x - at.x, this.next.z - at.z);
    const ahead = world.gen.sample(this.next.x, this.next.z);
    if (ahead.waterDepth > 0 && ahead.ice === 0) { this.next.copy(from); this.speed = 0; }
    const went = (this.next.x - at.x) * Math.sin(this.heading) + (this.next.z - at.z) * Math.cos(this.heading);
    if (taut) this.speed = damp(this.speed, clamp(went / Math.max(dt, 1e-3), -1, 5), 12, dt);
    else if (Math.abs(went) < Math.abs(this.speed * dt) * 0.4) this.speed *= 0.5;
    at.x = this.next.x;
    at.z = this.next.z;

    if (this.towed) {
      // Caught on something: he comes to the end of the rope.
      const nx = at.x + Math.sin(this.heading) * SLED.nose, nz = at.z + Math.cos(this.heading) * SLED.nose;
      const dx = nx - hand.x, dz = nz - hand.z, over = Math.hypot(dx, dz) - sled.rope - 0.12;
      if (over > 2) this.towed = false;
      else if (over > 0) player.nudge((dx / (over + sled.rope + 0.12)) * over, (dz / (over + sled.rope + 0.12)) * over);
      player.towing = this.towed;
      player.drag = this.towed ? clamp(sled.drag + sled.dragPerLog * this.logs.length + Math.max(0, -fall) * (0.35 + 0.05 * this.logs.length), 0, 0.75) : 0;
    }
    this.keepOff(player);
    this.lay(dt);
    this.mark(moved);
    this.rope(player);
  }

  /** Two circles, nose and tail, kept out of anything solid. */
  private stopAt(): void {
    const ends = [0.48, -0.36].map((d) => {
      const p = this.b.set(this.next.x + Math.sin(this.heading) * d, 0, this.next.z + Math.cos(this.heading) * d).clone();
      this.world.resolveCollisions(p, 0.36);
      return p;
    });
    const dx = ends[0].x - ends[1].x, dz = ends[0].z - ends[1].z;
    this.heading = Math.atan2(dx, dz);
    const mid = 0.36 / 0.84;
    this.next.x = ends[1].x + dx * mid;
    this.next.z = ends[1].z + dz * mid;
  }

  /** He walks round it, not through it. */
  private keepOff(player: Player): void {
    if (player.airborne) return;
    const dx = player.position.x - this.position.x, dz = player.position.z - this.position.z, sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    const along = dx * sin + dz * cos, across = dx * cos - dz * sin;
    const cx = clamp(across, -SLED.halfWidth, SLED.halfWidth), cz = clamp(along, SLED.back, SLED.nose), r = CONFIG.player.radius;
    let ox = across - cx, oz = along - cz;
    const d = Math.hypot(ox, oz);
    if (d >= r) return;
    if (d < 1e-4) { ox = Math.sign(across || 1) * (SLED.halfWidth - Math.abs(across) + r); oz = 0; } else { ox *= (r - d) / d; oz *= (r - d) / d; }
    player.nudge(ox * cos + oz * sin, -ox * sin + oz * cos);
  }

  /** Rest both runners on the ground. */
  private lay(dt: number): void {
    const h = (p: { x: number; z: number }) => this.world.heightAt(p.x, p.z), { a, b } = this;
    const front = h(this.point(0.55)), back = h(this.point(-0.6)), left = h(this.point(0, 0.33)), right = h(this.point(0, -0.33));
    const y = Math.max((front + back) / 2, (left + right) / 2) - 0.02;
    this.position.y = Math.abs(this.position.y - y) > 1 ? y : damp(this.position.y, y, 16, dt);
    const ahead = a.set(Math.sin(this.heading) * 1.15, front - back, Math.cos(this.heading) * 1.15).normalize().clone();
    const side = b.set(Math.cos(this.heading) * 0.66, left - right, -Math.sin(this.heading) * 0.66).addScaledVector(ahead, -b.dot(ahead)).normalize().clone();
    this.turn.setFromRotationMatrix(this.basis.makeBasis(side, ahead.clone().cross(side), ahead));
    this.model.quaternion.slerp(this.turn, 1 - Math.exp(-14 * dt));
    this.model.position.copy(this.position);
  }

  private mark(moved: number): void {
    this.travelled += moved;
    this.sinceTrack += moved;
    if (this.sinceTrack > 0.17) {
      this.sinceTrack = 0;
      const height = (x: number, z: number) => this.world.heightAt(x, z);
      for (const s of [-1, 1]) {
        const p = this.point(-0.5, s * SLED.runner);
        if (this.world.siteAt(p.x, p.z).snowDepth > 0.05) this.tracks.add(p.x, p.z, this.heading, 0.32, height);
      }
    }
    if (this.travelled > 0.75) { this.travelled = 0; this.onGlide(this.position, Math.abs(this.speed)); }
  }

  private rope(player: Player): void {
    if (this.towed) player.leftHand(this.end);
    const floor = (x: number, z: number) => this.world.heightAt(x, z);
    this.model.updateMatrixWorld();
    SLED.eyes.forEach((eye, i) => {
      this.model.localToWorld(this.a.copy(eye));
      this.ropes[i].draw(this.a, this.end, CONFIG.sled.rope + 0.12, floor);
    });
    if (!this.towed) this.end.y = Math.max(floor(this.end.x, this.end.z) + 0.01, this.end.y - 0.03);
    // Left behind, the loose end is dragged along if the sled slides off.
    const far = this.a.distanceTo(this.end);
    if (!this.towed && far > CONFIG.sled.rope + 0.3) this.end.lerp(this.a, 1 - (CONFIG.sled.rope + 0.3) / far);
  }

  private point(along: number, across = 0): { x: number; z: number } {
    const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    return { x: this.position.x + sin * along + cos * across, z: this.position.z + cos * along - sin * across };
  }
  private discard(l: Log): void { this.model.remove(l.mesh); l.mesh.dispose(); }
}
