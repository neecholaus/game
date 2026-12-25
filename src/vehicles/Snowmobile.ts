import { Matrix4, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import type { Mount } from '../player/mount';
import type { World } from '../world/World';
import { createSnowmobile, RIDE, type SnowmobileModel } from './snowmobileModel';

const C = CONFIG.snowmobile;
/** What the rider asks of it, -1 to 1 each. `steer` is positive to the left. */
export interface Drive { throttle: number; steer: number }

/** One machine: how it stands, what is in its tank, and how it moves over the ground. */
export class Snowmobile implements Mount {
  readonly rests = RIDE;
  hitched(out: Vector3): Vector3 { return this.place(RIDE.hitch, out); }
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly turn = new Quaternion();
  heading: number;
  fuel: number;
  plug: boolean;
  /** 1 as good as it gets, 0 wrecked until it has a new plug. */
  life = 1;
  /** Standing under snow since before all this. */
  buried = true;
  running = false;
  found = false;
  readonly model: SnowmobileModel;
  /** 0 idling to 1 flat out, for the ear. */
  revs = 0;
  airborne = false;
  /** Which of `gears` it is in, counted from 0, and seconds left with the clutch in. */
  gear = 0;
  private clutch = 0;
  /** Open water just ahead. */
  balks = false;
  /** Pulled back by whatever it tows, 0 to 1. */
  load = 0;
  private lift = 0;
  private bars = 0;
  private lean = 0;
  private glow = 0;
  private settled = false;
  private next = new Vector3();
  private probe = new Vector3();
  private want = new Quaternion();
  private roll = new Quaternion();
  private basis = new Matrix4();

  constructor(readonly n: number, private world: World, spot: { x: number; z: number; heading: number; fuel: number; plug: boolean; paint: number }) {
    this.heading = spot.heading;
    this.fuel = spot.fuel;
    this.plug = spot.plug;
    this.model = createSnowmobile(spot.paint);
    this.position.set(spot.x, 0, spot.z);
    this.model.object.visible = false;
  }

  get speed(): number { return this.velocity.x * Math.sin(this.heading) + this.velocity.z * Math.cos(this.heading); }
  /** Why it will not start, or null. */
  get trouble(): string | null { return this.life <= 0 ? 'It is wrecked. A new spark plug might bring it back' : !this.plug ? 'It has no spark plug' : this.fuel <= 0 ? 'The tank is dry' : null; }

  /** A place on the machine, in the world. */
  place(p: Vector3, out: Vector3): Vector3 { return out.copy(p).applyQuaternion(this.turn).add(this.position); }

  /** Up or down some gears. False if there are no more that way. */
  shift(by: number): boolean {
    const to = clamp(this.gear + by, 0, C.gears.length - 1);
    if (to === this.gear) return false;
    this.gear = to;
    this.clutch = C.clutch * 0.6;
    return true;
  }

  /** Stand it on the ground, clear of trees, once there is ground to stand it on. */
  settle(): void {
    if (this.settled) return;
    this.settled = true;
    if (this.buried) { const at = this.world.freeSpot(this.position.x, this.position.z, 0.95); this.position.x = at.x; this.position.z = at.z; }
    this.position.y = this.world.heightAt(this.position.x, this.position.z);
    this.lay(1);
  }

  /** Moves it. Gives back how hard it struck something, in metres a second. */
  update(drive: Drive | null, dt: number): number {
    const { world, position: at, velocity: v } = this, sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    this.settle();
    let ahead = v.x * sin + v.z * cos, aside = v.x * cos - v.z * sin;
    const under = world.siteAt(at.x, at.z), deep = clamp(under.snowDepth / 0.6), ice = world.gen.sample(at.x, at.z).ice > 0;
    const e = 0.9, fall = (world.heightAt(at.x - sin * e, at.z - cos * e) - world.heightAt(at.x + sin * e, at.z + cos * e)) / (2 * e);
    const gas = this.running && drive ? drive.throttle : 0, gear = C.gears[this.gear], top = gear.top * (1 - C.snowDrags * deep) * (1 - C.grassDrags * under.bare) * (1 - 0.45 * this.load) * (0.75 + 0.25 * this.life);
    const lugs = this.gear ? lerp(C.lugs, 1, smoothstep(0, C.gears[this.gear - 1].top * (top / gear.top) * 0.8, ahead)) : 1;
    this.clutch = Math.max(0, this.clutch - dt);
    if (!this.airborne) {
      // Too fast for the gear: the engine holds it back.
      if (this.running && !this.clutch && ahead > gear.top) ahead -= Math.min(ahead - gear.top, C.holdsBack * clamp((ahead - gear.top) / 2) * dt);
      if (gas > 0) ahead += (this.clutch ? 0 : gear.pull) * lugs * gas * clamp(1.35 * (1 - ahead / top)) * (1 - 0.25 * deep) * (1 - 0.3 * this.load) * (ice ? 0.65 : 1) * dt;
      else if (gas < 0) ahead = ahead > 0.4 ? Math.max(0, ahead - C.brakes * (ice ? 0.35 : 1) * dt) : Math.max(-C.reverse, ahead - 2 * dt);
      // Out of its seat it digs in and stops.
      const drag = (drive ? C.coasts : 5) * (gas > 0 ? 0.25 : 1) * dt;
      ahead = gas < 0 ? ahead : Math.abs(ahead) < drag && Math.abs(fall) < 0.3 ? 0 : ahead - Math.sign(ahead) * Math.min(Math.abs(ahead), drag);
      if (drive) ahead += 9.81 * fall * 0.45 * dt;
      ahead = Math.min(ahead, C.topSpeed * 1.25);
      aside *= Math.exp(-C.grip * (ice ? 0.3 : 1 - 0.3 * deep) * dt);
    }
    // It will not turn on the spot, and runs wide flat out.
    const steer = drive ? drive.steer : 0, pace = Math.abs(ahead), bite = smoothstep(0.2, 3.5, pace) * lerp(1, 0.62, smoothstep(6, C.topSpeed, pace)) * (this.airborne ? 0.15 : 1);
    this.bars = damp(this.bars, steer * 0.5, 9, dt);
    const yaw = this.bars * 2 * C.turns * bite * (ahead < -0.2 ? -0.7 : 1);
    this.heading += yaw * dt;
    // The nose turns first and the rest of it slides after.
    v.set(sin * ahead + cos * aside, 0, cos * ahead - sin * aside);
    this.revs = damp(this.revs, this.running ? clamp(0.1 + 0.18 * Math.max(0, gas) + 0.68 * (pace / gear.top) + (this.airborne ? 0.3 : 0) - (this.clutch ? 0.15 : 0)) : 0, gas > 0 ? 5 : 3, dt);
    this.lean = damp(this.lean, clamp(yaw * pace * 0.022, -0.3, 0.3), 7, dt);

    let struck = 0;
    if (Math.hypot(v.x, v.z) > 0.01) struck = this.go(dt);
    const moved = Math.hypot(v.x, v.z) * dt;
    if (this.running) this.fuel = Math.max(0, this.fuel - (moved * (1 + this.load * 0.6) + dt * 0.5) / C.range);

    // Off the lip of a bank it flies.
    const floor = this.floor();
    if (this.airborne) {
      this.lift -= 9.81 * dt;
      at.y += this.lift * dt;
      if (at.y <= floor) {
        // Coming down on to a slope that falls away is far softer than on to the flat.
        const down = (world.heightAt(at.x + v.x * 0.12, at.z + v.z * 0.12) - world.heightAt(at.x - v.x * 0.12, at.z - v.z * 0.12)) / 0.24, hard = clamp(down, -8, 4) - this.lift;
        this.airborne = false; this.onLand(hard); struck = Math.max(struck, (hard - C.landsUpTo) * 1.6); at.y = floor; this.lift = Math.min(0, down);
      }
    } else {
      const climb = (floor - at.y) / Math.max(dt, 1e-3);
      if (pace > 5 && climb < this.lift - 9.81 * dt * 6 && this.lift > 0.7) { this.airborne = true; at.y += this.lift * dt; }
      else if (pace > 2.5 && (world.gen.crags?.face(at.x, at.z)?.off ?? -1) > -0.6) { this.airborne = true; this.lift = Math.max(this.lift, -1.5); }
      else { this.lift = damp(this.lift, clamp(climb, -8, 8), 14, dt); at.y = Math.abs(floor - at.y) > 1.5 ? floor : damp(at.y, floor, 24, dt); }
    }
    this.lay(dt);
    this.model.steer(this.bars);
    this.model.roll(ahead * dt);
    return struck;
  }
  onLand: (hard: number) => void = () => {};

  shine(on: boolean, dt: number): void { this.glow = damp(this.glow, on ? 1 : 0, 10, dt); this.model.lamp(this.glow); }

  /** Two circles, nose and tail, kept out of anything solid. */
  private go(dt: number): number {
    const { position: at, velocity: v, world } = this, sin = Math.sin(this.heading), cos = Math.cos(this.heading), pace = Math.hypot(v.x, v.z);
    // It digs in as open water comes up, rather than meeting a wall there.
    const look = 1.6 + pace * 0.55, w = world.gen.sample(at.x + (v.x / pace) * look, at.z + (v.z / pace) * look);
    this.balks = w.waterDepth > 0 && w.ice === 0 && !this.airborne;
    if (this.balks && pace > 1.2) v.multiplyScalar(Math.exp(-3.4 * dt));
    this.next.set(at.x + v.x * dt, 0, at.z + v.z * dt);
    const s = world.gen.sample(this.next.x + (v.x / pace) * 1.4, this.next.z + (v.z / pace) * 1.4), here = world.heightAt(at.x, at.z);
    const slope = (world.heightAt(at.x + (v.x / pace) * 0.9, at.z + (v.z / pace) * 0.9) - here) / 0.9, limit = CONFIG.world.size / 2 - 32;
    if ((s.waterDepth > 0 && s.ice === 0) || (slope > C.maxSlope && !this.airborne) || (!this.airborne && (world.gen.crags?.bars(at.x, at.z, this.next.x + (v.x / pace) * 1.1, this.next.z + (v.z / pace) * 1.1) ?? 0) > 0) || Math.abs(this.next.x) > limit || Math.abs(this.next.z) > limit) { v.set(0, 0, 0); return s.waterDepth > 0 && s.ice === 0 ? 0 : pace * 0.4; }
    let px = 0, pz = 0;
    if (!this.airborne || at.y - here < 0.9) for (const along of [0.95, -0.7]) {
      const p = this.probe.set(this.next.x + sin * along, 0, this.next.z + cos * along), x = p.x, z = p.z;
      world.resolveCollisions(p, 0.46);
      const dx = p.x - x, dz = p.z - z;
      if (Math.hypot(dx, dz) > Math.hypot(px, pz)) { px = dx; pz = dz; }
    }
    const push = Math.hypot(px, pz);
    at.x = this.next.x + px; at.z = this.next.z + pz;
    if (push < 1e-4) return 0;
    const nx = px / push, nz = pz / push, into = -(v.x * nx + v.z * nz);
    if (into <= 0) return 0;
    // It keeps what runs along the trunk and throws a little back.
    v.x += nx * into * 1.25; v.z += nz * into * 1.25;
    if (into > 2) { v.multiplyScalar(0.55); }
    return into;
  }

  private at4(along: number, aside: number): number { const s = Math.sin(this.heading), c = Math.cos(this.heading); return this.world.heightAt(this.position.x + s * along + c * aside, this.position.z + c * along - s * aside); }
  private floor(): number { return Math.max((this.at4(1, 0) + this.at4(-0.9, 0)) / 2, this.at4(0, 0) - 0.08) - 0.03; }

  private lay(dt: number): void {
    const front = this.at4(1, 0), back = this.at4(-0.9, 0), left = this.at4(0, 0.42), right = this.at4(0, -0.42), sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    const rise = this.airborne ? clamp(this.lift * 0.05, -0.35, 0.35) * 1.9 : front - back;
    const ahead = this.next.set(sin * 1.9, rise, cos * 1.9).normalize().clone(), side = this.probe.set(cos * 0.84, this.airborne ? 0 : left - right, -sin * 0.84).addScaledVector(ahead, -this.probe.dot(ahead)).normalize().clone();
    this.want.setFromRotationMatrix(this.basis.makeBasis(side, ahead.clone().cross(side), ahead)).multiply(this.roll.setFromAxisAngle(Z, -this.lean));
    this.turn.slerp(this.want, dt >= 1 ? 1 : 1 - Math.exp(-(this.airborne ? 3 : 13) * dt));
    this.model.object.position.copy(this.position);
    this.model.object.quaternion.copy(this.turn);
    this.model.snow.visible = this.buried;
  }

  save() { return { n: this.n, x: this.position.x, z: this.position.z, heading: this.heading, fuel: this.fuel, plug: this.plug, life: this.life, buried: this.buried, found: this.found }; }
}
const Z = new Vector3(0, 0, 1);
export { RIDE };
