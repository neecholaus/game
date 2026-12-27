import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../core/math';
import { num } from './Save';
import type { Input } from '../core/input';
import { JOINT_NAMES, restOf } from '../people/skeleton';
import type { Player } from '../player/Player';
import { Helicopter } from '../world/Helicopter';
import type { World } from '../world/World';

/** In a clearing behind the menu, up out of it and being joined by the helicopter, in its door, on the way down, getting up, nothing more to do with it, and going home. */
export type DropPhase = 'menu' | 'arrive' | 'flight' | 'fall' | 'down' | 'done' | 'home';
interface Spot { x: number; z: number }

const DOWN = 1.15; // metres off the ground at which he stops flying and starts tumbling
const UP = new Vector3(0, 1, 0), ACROSS = new Vector3(1, 0, 0), LOOK = new Matrix4();
const FAR = 4200; // metres the camera can see from the air, when the weather lets it

/** How he gets here: a ride round the country, a jump whenever he likes, and a hard landing that does him no harm. */
export class Drop {
  readonly heli = new Helicopter();
  phase: DropPhase = 'done';
  /** Seconds since he came down. */
  since = 0;
  /** Where he came down. */
  readonly landed = new Vector3();
  onJump: () => void = () => {};
  onLand: (at: Vector3) => void = () => {};
  onUp: () => void = () => {};
  private world!: World;
  private around = 0;
  private yaw = 0;
  private pitch = 0.2;
  private near = 9;
  private time = 0;
  private middle = new Vector3();
  private from = new Vector3();
  private carry = new Vector3();
  private target = new Vector3();
  private t = 0;
  private seconds = 1;
  private way = 0;
  private left = 0;
  private lens = { at: new Vector3(), turn: new Quaternion(), fov: 40, k: 1 };
  private body = new Quaternion();
  private lean = new Quaternion();
  private point = new Vector3();

  constructor(private player: Player) {}

  /** In the air, rather than on his own feet. */
  get aloft(): boolean { return this.phase === 'menu' || this.phase === 'arrive' || this.phase === 'flight' || this.phase === 'fall' || this.phase === 'home'; }
  /** The middle of what is on screen. */
  get spot(): Vector3 { return this.phase === 'menu' || this.phase === 'arrive' ? this.seen : this.phase === 'home' ? this.heli.position : this.player.position; }
  /** 0 to 1 as it comes within hearing on its way in. */
  get nearing(): number { return this.phase === 'arrive' ? smoothstep(0.8, CONFIG.drop.arrival.passes, this.t) : 1; }

  /** Up in the air over a new world, with him in the door. */
  begin(world: World, luck = Math.random()): void {
    this.world = world;
    this.lent = false;
    this.phase = 'menu';
    this.since = this.time = this.left = 0;
    const { round, speed, rise, arrival } = CONFIG.drop, h = this.heli;
    this.around = this.findGlade(world, luck);
    h.speed = speed; h.turning = 0;
    // It waits out of sight behind.
    this.around -= (arrival.passes * speed) / Math.hypot(Math.sin(this.around) * round.wide, Math.cos(this.around) * round.deep);
    this.steer(0.001);
    this.eye.y = world.gen.sample(this.eye.x, this.eye.z).height + rise.above;
    h.position.y = this.eye.y + 5;
    this.seen.copy(this.eye);
    h.model.object.visible = false;
    h.update(0.016);
    this.player.getOn(h.seat);
  }
  /** A place in thick woods beside the way it will come, level, dry and out of sight of anything built. Leaves `eye` over it and `gaze` looking up the country, and gives how far round it is. */
  private findGlade(world: World, luck: number): number {
    const { arrival, glade } = CONFIG.drop, { gen } = world, h = this.heli, found: { a: number; score: number }[] = [], [from, to] = glade.from;
    const stand = (a: number) => {
      this.around = a; this.steer(0.001);
      const side = h.heading - Math.PI / 2;
      this.eye.set(h.position.x + Math.sin(side) * arrival.off, 0, h.position.z + Math.cos(side) * arrival.off);
      return h.heading - glade.aside;
    };
    for (let i = 0; i < 160; i++) {
      const a = from + ((to - from) * i) / 160, way = stand(a), { x, z } = this.eye, here = gen.sample(x, z);
      if (here.ice > 0 || here.waterDepth > 0 || here.road > 0.05 || gen.isTaken(x, z, true) || gen.crags?.near(x, z, 16)) continue;
      let score = 0, autumn = 0;
      for (let k = 0; k < 40; k++) {
        // Mostly what lies ahead.
        const off = (k % 8 - 3.5) * 0.16 + way, d = 9 + Math.floor(k / 8) * 8, px = x + Math.sin(off) * d, pz = z + Math.cos(off) * d, s = gen.sample(px, pz);
        const rises = Math.abs(s.height - here.height) / d;
        score += (s.ice > 0 || s.waterDepth > 0 ? -1.5 : 0) + gen.clump(px, pz) * smoothstep(0.35, 0.6, s.moisture) * 2 - Math.max(0, rises - 0.12) * 6 - s.road * 2;
        autumn += s.bare;
      }
      // A little colour among the dark trees.
      found.push({ a, score: score + 14 * Math.min(autumn / 40, 0.3) - Math.max(0, autumn / 40 - 0.5) * 30 - here.bare * 4 });
    }
    found.sort((p, q) => q.score - p.score);
    const a = found[Math.floor(luck * Math.min(6, found.length))]?.a ?? Math.PI, way = stand(a);
    gen.glade = { x: this.eye.x + Math.sin(way) * glade.wide * 0.7, z: this.eye.z + Math.cos(way) * glade.wide * 0.7 };
    this.gaze.setFromRotationMatrix(LOOK.lookAt(this.point.set(0, 0, 0), this.from.set(Math.sin(way), 0, Math.cos(way)), UP));
    return a;
  }
  /** Someone else is flying it now. */
  borrow(): void { this.lent = true; }
  private lent = false;
  /** The top of the way up from the menu's clearing, and the way it looks. */
  private eye = new Vector3();
  private gaze = new Quaternion();
  /** Where the camera is now, while that is what matters. */
  private seen = new Vector3();
  /** Up and away with everyone in it, looking back at what they leave. */
  leave(from: Spot): void {
    const h = this.heli, { x, z } = h.position;
    this.phase = 'home';
    this.t = 0;
    this.middle.copy(h.position).y += 1.5;
    this.yaw = Math.atan2(x - from.x, z - from.z); this.pitch = 0.2; this.near = 9;
    h.speed = 0;
  }
  private home(dt: number): void {
    const h = this.heli, up = smoothstep(0, 5, this.t += dt);
    h.speed = 24 * smoothstep(2.5, 11, this.t);
    h.turning = 0.05 * smoothstep(3, 8, this.t);
    h.heading += h.turning * dt;
    h.position.x += Math.sin(h.heading) * h.speed * dt; h.position.z += Math.cos(h.heading) * h.speed * dt;
    // Gently at first, and never into a hillside.
    h.position.y += Math.max(6.5 * up * (1 - smoothstep(10, 22, this.t)), 1.5 * (this.world.heightAt(h.position.x, h.position.z) + 30 * up - h.position.y) * up) * dt;
    h.update(dt);
  }
  /** Out of the menu: here it comes, past the camera, which then goes after it. */
  start(): void {
    this.phase = 'arrive'; this.t = 0; this.near = 11;
    this.heli.model.object.visible = true;
    this.yaw = wrapAngle(this.heli.heading + 2.5); this.pitch = 0.16;
    this.middle.copy(this.heli.position);
  }

  /** Round the country in a great ring. */
  private steer(dt: number): void {
    const { x, z, wide, deep } = CONFIG.drop.round, h = this.heli, a = this.around, dx = -Math.sin(a) * wide, dz = Math.cos(a) * deep;
    this.around += (h.speed * dt) / Math.hypot(dx, dz);
    h.position.x = x + Math.cos(this.around) * wide;
    h.position.z = z + Math.sin(this.around) * deep;
    const heading = Math.atan2(dx, dz), by = wrapAngle(heading - h.heading);
    if (dt > 0.002) h.turning = damp(h.turning, clamp(by / dt, -0.3, 0.3), 2, dt);
    h.heading = heading;
  }

  /** Somewhere below that a man could land: level, dry, and nothing in the way. */
  private below(): Spot {
    const { gen } = this.world, h = this.heli.heading, p = this.player.position, half = CONFIG.world.size / 2 - 60;
    let best: Spot = { x: p.x, z: p.z }, least = Infinity;
    for (let i = 0; i < 260; i++) {
      const off = i < 90 ? 0.42 * Math.sqrt(i) * 3 : 0.42 * Math.sqrt(i) * 7, a = i * 2.4, x = clamp(p.x + Math.sin(h) * CONFIG.drop.comesDown + Math.cos(a) * off, -half, half), z = clamp(p.z + Math.cos(h) * CONFIG.drop.comesDown + Math.sin(a) * off, -half, half), s = gen.sample(x, z);
      if (s.waterDepth > 0 || s.ice > 0 || gen.crags?.near(x, z, 9) || this.world.shelters.near(x, z, 12) || this.world.tower.distance({ x, z }) < 14) continue;
      // Not on top of anything, and better still with some sky over him.
      const by = this.world.propsNear(x, z, 8).filter((o) => o.radius > 0).map((o) => Math.hypot(o.x - x, o.z - z) - o.radius - o.half);
      if (by.some((d) => d < 1.7)) continue;
      const crowded = by.reduce((sum, d) => sum + Math.max(0, 8 - d), 0);
      const steep = Math.max(Math.abs(gen.sample(x + 3, z).height - gen.sample(x - 3, z).height), Math.abs(gen.sample(x, z + 3).height - gen.sample(x, z - 3).height)) / 6, score = steep * 60 + off * 0.3 + crowded * 1.6;
      if (score < least) { least = score; best = { x, z }; }
    }
    return best;
  }

  private jump(): void {
    const { player: p, heli: h } = this, spot = this.below();
    this.from.copy(p.position).y += 0.9;
    this.target.set(spot.x, this.world.heightAt(spot.x, spot.z) + DOWN, spot.z);
    // Out sideways, still going as fast as it was.
    this.carry.set(Math.sin(h.heading) * h.speed + Math.sin(h.seat.heading) * 3, 0, Math.cos(h.heading) * h.speed + Math.cos(h.seat.heading) * 3);
    this.way = Math.atan2(spot.x - this.from.x, spot.z - this.from.z);
    // How long the drop takes.
    let y = this.from.y, v = -1.5, t = 0;
    while (y > this.target.y && t < 30) { v = Math.min(CONFIG.drop.fallsAt, v + 9.81 / 60); y -= v / 60; t += 1 / 60; }
    this.seconds = Math.max(1, t);
    this.t = 0; this.fell = -1.5;
    p.mount = null;
    this.phase = 'fall';
    this.onJump();
  }
  private fell = 0;

  private fall(dt: number): void {
    const { player: p } = this, at = p.position;
    this.t += dt;
    this.fell = Math.min(CONFIG.drop.fallsAt, this.fell + 9.81 * dt);
    const y = Math.max(this.target.y, at.y + (this.t <= dt * 1.5 ? 0.9 : 0) - this.fell * dt), s = clamp(this.t / this.seconds), T = this.seconds;
    // From how he left it to a standstill over the spot.
    const h1 = s * s * (3 - 2 * s), h2 = s * (1 - s) ** 2 * T;
    at.set(this.from.x + (this.target.x - this.from.x) * h1 + this.carry.x * h2, y, this.from.z + (this.target.z - this.from.z) * h1 + this.carry.z * h2);
    this.pose(s);
    if (y > this.target.y) return;
    // He comes down on his front and goes over and over.
    at.set(this.target.x, this.target.y, this.target.z);
    p.heading = this.way;
    p.velocity.set(0, 0, 0);
    this.landed.set(at.x, this.world.heightAt(at.x, at.z), at.z);
    p.fling(this.way, 5.5, -9);
    this.phase = 'down';
    this.since = 0;
    this.onLand(this.landed);
  }

  /** Spread out on the air, pushed about by it. */
  private pose(s: number): void {
    const { object, bones } = this.player.rig, t = this.time, over = smoothstep(0, 0.16, s), shake = (a: number, b: number) => 0.07 * Math.sin(t * a + b);
    for (const n of JOINT_NAMES) if (n in bones) bones[n].quaternion.slerp(this.lean.identity(), 0.25);
    bones.hips.position.copy(restOf('hips'));
    const put = (n: (typeof JOINT_NAMES)[number], x: number, y: number, z: number) => bones[n].quaternion.slerp(this.lean.setFromEuler(bones[n].rotation.clone().set(x, y, z)), 0.22);
    for (const [side, w] of [['L', 1], ['R', -1]] as const) {
      put(`arm${side}`, -0.35 + shake(9, w), 0, w * (0.95 + shake(7.3, w * 2)));
      put(`fore${side}`, -0.5 + shake(12, w), 0, w * 0.7);
      put(`thigh${side}`, 0.12 + shake(8, w * 3), 0, w * (0.26 + shake(6, w)));
      put(`shin${side}`, 0.75 + 2 * shake(10, w), 0, 0);
      put(`foot${side}`, 0.5, 0, 0);
    }
    put('spine', -0.16, 0, 0); put('head', -0.55, 0.3 * Math.sin(t * 1.3), 0);
    // Chest to the ground, head first along the way he is going.
    this.body.setFromAxisAngle(UP, this.way).multiply(this.lean.setFromAxisAngle(this.point.set(1, 0, 0), lerp(0.2, 1.36, over) + shake(3, 0))).multiply(this.lean.setFromAxisAngle(UP, 0.35 * Math.sin(t * 1.1)));
    object.quaternion.slerp(this.body, 0.2);
    object.position.copy(this.player.position).sub(this.point.set(0, 0.94, 0).applyQuaternion(object.quaternion));
    object.updateMatrixWorld(true);
  }

  /** While he is in the air: fly, or fall, and carry the camera along. */
  update(input: Input, camera: PerspectiveCamera, dt: number): void {
    this.time += dt;
    this.fly(dt);
    const { player: p, heli: h } = this, look = input.takeLook(dt);
    if (this.phase === 'menu') return this.outlook(camera, 0);
    if (this.phase === 'arrive' && (this.t += dt) >= CONFIG.drop.arrival.joins) this.phase = 'flight';
    const riding = this.phase === 'flight' || this.phase === 'arrive';
    { this.yaw -= look.x * CONFIG.camera.sensitivity; this.pitch = clamp(this.pitch + look.y * CONFIG.camera.sensitivity, -0.5, 1.25); }
    this.near = clamp(this.near * Math.exp(input.takeWheel() * 0.0008), 6, 22);
    if (this.phase !== 'fall') p.update({ x: 0, z: 0, run: false, swing: false, aim: null, raise: false }, dt);
    if (this.phase === 'flight' && input.wasPressed('Space')) this.jump();
    if (this.phase === 'fall') { this.fall(dt); this.pitch = damp(this.pitch, 0.62, 0.8, dt); }
    // Round whatever it is looking at, and carried round with it.
    if (riding) this.yaw += h.turning * dt;
    const far = damp(this.near, this.phase === 'home' ? 24 : riding ? 8.5 : 6.5, 1.2, dt);
    this.near = far;
    const want = this.phase === 'home' ? this.point.copy(h.position).setY(h.position.y + 1.9) : riding ? this.point.copy(p.position).lerp(h.position, 0.35).setY(p.position.y + 1.7) : this.point.copy(p.position);
    if (this.phase !== 'fall') { this.middle.x += h.seat.velocity.x * dt; this.middle.z += h.seat.velocity.z * dt; }
    this.middle.lerp(want, 1 - Math.exp(-(this.phase === 'fall' ? 14 : 5) * dt));
    const flat = Math.cos(this.pitch) * far, at = camera.position.set(this.middle.x + Math.sin(this.yaw) * flat, this.middle.y + Math.sin(this.pitch) * far, this.middle.z + Math.cos(this.yaw) * flat);
    at.y = Math.max(at.y, this.world.heightAt(at.x, at.z) + 0.7);
    camera.lookAt(this.middle);
    const fov = damp(camera.fov, this.phase === 'fall' ? 62 : 48, 2.5, dt), near = 0.3;
    if (Math.abs(fov - camera.fov) > 1e-3 || camera.near !== near || camera.far !== FAR) { camera.fov = fov; camera.near = near; camera.far = FAR; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    if (this.phase === 'arrive') this.outlook(camera, smoothstep(CONFIG.drop.arrival.follows, CONFIG.drop.arrival.joins, this.t));
    if (this.phase === 'down') Object.assign(this.lens, { at: camera.position.clone(), turn: camera.quaternion.clone(), fov: camera.fov, k: 0 });
  }
  /** The view from the clearing, then up through the trees with the sky opening overhead, then level, and over to wherever the camera has been put as `k` goes from 0 to 1. */
  private outlook(camera: PerspectiveCamera, k: number): void {
    const { rise, glade } = CONFIG.drop, t = this.time, gone = this.phase === 'arrive' ? clamp(this.t / rise.seconds) : 0, up = smoothstep(0, 1, gone), at = this.seen.copy(this.eye);
    at.y = lerp(this.eye.y - rise.above + glade.eye, this.eye.y, up * (0.35 + 0.65 * gone));
    // Barely a breath on the ground, and more in the open air.
    const breath = 0.05 + 0.95 * up;
    at.y += 0.4 * breath * Math.sin(t * 0.31); at.x += 0.7 * breath * Math.sin(t * 0.17);
    const tilt = lerp(glade.up, 0.045, up) + (rise.up - glade.up) * Math.sin(Math.PI * gone ** 0.8) ** 2;
    this.body.copy(this.gaze).multiply(this.lean.setFromAxisAngle(UP, 0.03 * Math.sin(t * 0.11))).multiply(this.lean.setFromAxisAngle(ACROSS, tilt));
    if (k <= 0) { camera.position.copy(at); camera.quaternion.copy(this.body); } else { camera.position.lerpVectors(at, camera.position, k); camera.quaternion.slerpQuaternions(this.body, this.lean.copy(camera.quaternion), k); }
    camera.fov = lerp(glade.fov, 48, k);
    camera.near = 0.3; camera.far = FAR;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  save() { return { x: this.landed.x, z: this.landed.z, since: this.since }; }
  /** Down already, some time ago. */
  load(s: ReturnType<Drop['save']>): void {
    this.landed.set(num(s.x), 0, num(s.z)); this.since = num(s.since);
    this.phase = 'done'; this.lent = false; this.lens.k = 1;
    this.heli.model.object.visible = false;
  }
  /** The way the picture faces, for the usual camera to take over from. */
  get facing(): number { return this.yaw + Math.PI; }

  /** It flies on without him until it is out of sight. */
  private fly(dt: number): void {
    const h = this.heli;
    if (this.phase === 'home') return this.home(dt);
    if (!h.model.object.visible || this.lent) return;
    this.steer(dt);
    // Level with the camera until it is well past, then up to its proper height.
    if (this.phase === 'arrive') { h.climb(this.world, CONFIG.drop.above, dt * smoothstep(CONFIG.drop.arrival.joins - 2, CONFIG.drop.arrival.joins + 0.6, this.t)); h.position.y = Math.max(h.position.y, this.world.gen.sample(h.position.x, h.position.z).height + 14); } else h.climb(this.world, CONFIG.drop.above + this.left * 4, dt);
    h.update(dt);
    if (this.aloft && this.phase !== 'fall') return;
    if ((this.left += dt) > 24) h.model.object.visible = false;
  }

  /** On the ground: bring the usual camera in from where this one was, and give him time to get up. */
  ground(camera: PerspectiveCamera, dt: number): void {
    this.since += dt;
    camera.far = 500;
    this.fly(dt);
    if (this.phase === 'down' && !this.player.tumbling) { this.phase = 'done'; this.onUp(); }
    const l = this.lens;
    if (l.k >= 1) return;
    l.k = Math.min(1, l.k + dt / 1.6);
    const k = 1 - smoothstep(0, 1, l.k), fov = lerp(camera.fov, l.fov, k);
    camera.position.lerp(l.at, k);
    camera.quaternion.slerp(l.turn, k);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
