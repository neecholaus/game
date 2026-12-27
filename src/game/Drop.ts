import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { num } from './Save';
import type { Input } from '../core/input';
import { JOINT_NAMES, restOf } from '../people/skeleton';
import type { Player } from '../player/Player';
import { Helicopter } from '../world/Helicopter';
import type { World } from '../world/World';

/** In a clearing behind the menu, looking up as the helicopter comes, watching him fall, and get up, nothing more to do with it, and going home. */
export type DropPhase = 'menu' | 'arrive' | 'fall' | 'down' | 'done' | 'home';
interface Spot { x: number; z: number }

const DOWN = 1.15; // metres off the ground at which he stops flying and starts tumbling
const UP = new Vector3(0, 1, 0), ACROSS = new Vector3(1, 0, 0), LOOK = new Matrix4();
const FAR = 4200; // metres the camera can see from the air, when the weather lets it

/** How he gets here, seen from the clearing: the helicopter comes over, he jumps, and has a hard landing that does him no harm. */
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
  /** Where he will come down, and the way the helicopter goes over it. */
  private below = new Vector3();
  private over = 0;
  /** The way the menu looks. */
  private ahead = 0;
  private lens = { at: new Vector3(), turn: new Quaternion(), fov: 40, k: 1 };
  private body = new Quaternion();
  private lean = new Quaternion();
  private point = new Vector3();

  constructor(private player: Player) {}

  /** In the air, rather than on his own feet. */
  get aloft(): boolean { return this.phase === 'menu' || this.phase === 'arrive' || this.phase === 'fall' || this.phase === 'home'; }
  /** The middle of what is on screen. */
  get spot(): Vector3 { return this.phase === 'home' ? this.heli.position : this.aloft ? this.eye : this.player.position; }
  /** 0 to 1 as it comes within hearing on its way in. */
  get nearing(): number { return this.phase === 'arrive' ? smoothstep(0.3, CONFIG.drop.pass.jumps, this.t) : 1; }

  /** The menu's clearing in a new world, with him in the helicopter somewhere out of sight. */
  begin(world: World, luck = Math.random()): void {
    this.world = world;
    this.lent = false;
    this.phase = 'menu';
    this.since = this.time = this.left = 0;
    this.lens.k = 1;
    const { glade, pass } = CONFIG.drop, h = this.heli;
    this.ahead = this.findGlade(world, luck);
    this.eye.y = world.gen.sample(this.eye.x, this.eye.z).height + glade.eye;
    this.gaze.setFromRotationMatrix(LOOK.lookAt(this.point.set(0, 0, 0), this.from.set(Math.sin(this.ahead), 0, Math.cos(this.ahead)), UP));
    // It comes from in front, a little to one side, and goes on over the camera.
    this.over = this.ahead + Math.PI + pass.turned;
    h.speed = pass.speed; h.turning = 0; h.heading = this.over;
    h.model.object.visible = false;
    this.fallsFor(pass.above);
    this.place(this.eye.x, this.eye.z, pass.jumps);
    h.update(0.016);
    this.player.getOn(h.seat);
  }
  /** A place in thick woods, level, dry and out of sight of anything built. Leaves `eye` at the edge of it, and gives the way to look from there. */
  private findGlade(world: World, luck: number): number {
    const { glade } = CONFIG.drop, { x: mx, z: mz, wide, deep, from: [from, to] } = glade.along, { gen } = world, found: { a: number; score: number }[] = [];
    const stand = (a: number) => {
      this.eye.set(mx + Math.cos(a) * wide, 0, mz + Math.sin(a) * deep);
      return Math.atan2(-Math.sin(a) * wide, Math.cos(a) * deep) - glade.aside;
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
      // Dry and level where he comes down, too.
      const land = gen.sample(x + Math.sin(way) * glade.lands, z + Math.cos(way) * glade.lands);
      if (land.ice > 0 || land.waterDepth > 0) continue;
      score -= Math.max(0, Math.abs(land.height - here.height) - 0.6) * 20;
      // A little colour among the dark trees.
      found.push({ a, score: score + 14 * Math.min(autumn / 40, 0.3) - Math.max(0, autumn / 40 - 0.5) * 30 - here.bare * 4 });
    }
    found.sort((p, q) => q.score - p.score);
    const way = stand(found[Math.floor(luck * Math.min(6, found.length))]?.a ?? Math.PI);
    gen.glade = { x: this.eye.x + Math.sin(way) * glade.wide * 0.7, z: this.eye.z + Math.cos(way) * glade.wide * 0.7 };
    return way;
  }
  /** Someone else is flying it now. */
  borrow(): void { this.lent = true; }
  private lent = false;
  /** Where the menu looks from, and the way it looks. */
  private eye = new Vector3();
  private gaze = new Quaternion();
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
  /** Out of the menu: here it comes. */
  start(): void {
    this.phase = 'arrive'; this.t = 0;
    this.heli.model.object.visible = true;
    this.landing();
    this.place(this.below.x, this.below.z, CONFIG.drop.pass.jumps);
  }
  /** Put it on its way over a spot, this many seconds before he jumps. */
  private place(x: number, z: number, before: number): void {
    const { above, speed } = CONFIG.drop.pass, back = speed * (before + this.seconds / 3);
    this.heli.position.set(x - Math.sin(this.over) * back, this.eye.y + above, z - Math.cos(this.over) * back);
  }

  /** In front of the camera, on whatever is most level and has nothing in the way. */
  private landing(): void {
    const { gen } = this.world, { glade } = CONFIG.drop, cx = this.eye.x + Math.sin(this.ahead) * glade.lands, cz = this.eye.z + Math.cos(this.ahead) * glade.lands;
    let least = Infinity;
    for (let i = 0; i < 40; i++) {
      const off = 0.4 * Math.sqrt(i), x = cx + Math.cos(i * 2.4) * off, z = cz + Math.sin(i * 2.4) * off, s = gen.sample(x, z);
      const crowded = this.world.propsNear(x, z, 5).filter((o) => o.radius > 0).reduce((sum, o) => sum + Math.max(0, 2.2 - (Math.hypot(o.x - x, o.z - z) - o.radius - o.half)), 0);
      const steep = Math.max(Math.abs(gen.sample(x + 2, z).height - gen.sample(x - 2, z).height), Math.abs(gen.sample(x, z + 2).height - gen.sample(x, z - 2).height)) / 4, score = off + crowded * 4 + steep * 12 + (s.waterDepth > 0 || s.ice > 0 ? 50 : 0);
      if (score < least) { least = score; this.below.set(x, this.world.heightAt(x, z), z); }
    }
  }
  /** Works out how long it takes him to come down from this high. */
  private fallsFor(high: number): void {
    let y = high, v = -1.5, t = 0;
    while (y > 0 && t < 30) { v = Math.min(CONFIG.drop.fallsAt, v + 9.81 / 60); y -= v / 60; t += 1 / 60; }
    this.seconds = Math.max(1, t);
  }

  private jump(): void {
    const { player: p, heli: h } = this;
    this.from.copy(p.position).y += 0.9;
    this.target.copy(this.below).y += DOWN;
    // Out sideways, still going as fast as it was.
    this.carry.set(Math.sin(h.heading) * h.speed + Math.sin(h.seat.heading) * 3, 0, Math.cos(h.heading) * h.speed + Math.cos(h.seat.heading) * 3);
    this.way = Math.atan2(this.target.x - this.from.x, this.target.z - this.from.z);
    this.fallsFor(this.from.y - this.target.y);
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
    this.landed.copy(this.below);
    p.fling(this.way, CONFIG.drop.tumbles, -9);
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

  /** Until he is down, and on the way home: carry the camera along. */
  update(input: Input, camera: PerspectiveCamera, dt: number): void {
    this.time += dt;
    this.fly(dt);
    const { player: p, heli: h } = this, look = input.takeLook(dt), wheel = input.takeWheel();
    if (this.phase !== 'fall' && this.phase !== 'menu') p.update({ x: 0, z: 0, run: false, swing: false, aim: null, raise: false }, dt);
    if (this.phase !== 'home') {
      if (this.phase === 'arrive' && (this.t += dt) >= CONFIG.drop.pass.jumps) this.jump();
      if (this.phase === 'fall') this.fall(dt);
      this.watch(camera, dt);
      const l = this.lens;
      if ((this.phase as DropPhase) === 'down') { l.at.copy(camera.position); l.turn.copy(camera.quaternion); l.fov = camera.fov; }
      return;
    }
    this.yaw -= look.x * CONFIG.camera.sensitivity; this.pitch = clamp(this.pitch + look.y * CONFIG.camera.sensitivity, -0.5, 1.25);
    // Round whatever it is looking at, and carried round with it.
    this.yaw += h.turning * dt;
    const far = (this.near = damp(clamp(this.near * Math.exp(wheel * 0.0008), 6, 22), 24, 1.2, dt));
    this.middle.x += h.seat.velocity.x * dt; this.middle.z += h.seat.velocity.z * dt;
    this.middle.lerp(this.point.copy(h.position).setY(h.position.y + 1.9), 1 - Math.exp(-5 * dt));
    const flat = Math.cos(this.pitch) * far, at = camera.position.set(this.middle.x + Math.sin(this.yaw) * flat, this.middle.y + Math.sin(this.pitch) * far, this.middle.z + Math.cos(this.yaw) * flat);
    at.y = Math.max(at.y, this.world.heightAt(at.x, at.z) + 0.7);
    camera.lookAt(this.middle);
    this.through(camera, damp(camera.fov, 48, 2.5, dt));
  }
  /** Someone standing in the clearing: looking about, then up for the helicopter, then after him all the way to the ground. */
  private watch(camera: PerspectiveCamera, dt: number): void {
    const { glade, pass } = CONFIG.drop, t = this.time, at = camera.position.copy(this.eye), him = this.player.position, menu = this.phase === 'menu';
    // Barely a breath.
    at.y += 0.02 * Math.sin(t * 0.31); at.x += 0.035 * Math.sin(t * 0.17);
    this.body.copy(this.gaze).multiply(this.lean.setFromAxisAngle(UP, 0.03 * Math.sin(t * 0.11))).multiply(this.lean.setFromAxisAngle(ACROSS, glade.up));
    if (menu) camera.quaternion.copy(this.body);
    else {
      // At the sky over the trees until there is something in it.
      const to = this.point.copy(this.phase === 'arrive' ? this.heli.position : him); if (this.phase !== 'arrive') to.y += this.phase === 'fall' ? 0 : 0.5;
      const flat = Math.hypot(to.x - at.x, to.z - at.z), open = this.phase === 'arrive' ? smoothstep(0.3, 2.6, this.t) : 1;
      if (this.phase === 'arrive') to.y = Math.max(to.y, at.y + flat * pass.skyline);
      this.lean.setFromRotationMatrix(LOOK.lookAt(at, to, UP));
      this.body.slerp(this.lean, open);
      camera.quaternion.slerp(this.body, 1 - Math.exp(-(this.phase === 'arrive' ? 4 : 18) * dt));
    }
    this.through(camera, menu ? glade.fov : damp(camera.fov, this.phase === 'arrive' ? 50 : glade.fov, 1.2, dt));
  }
  private through(camera: PerspectiveCamera, fov: number): void {
    camera.fov = fov; camera.near = 0.3; camera.far = FAR;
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
  get facing(): number { return this.ahead; }

  /** It flies on without him until it is out of sight. */
  private fly(dt: number): void {
    const h = this.heli;
    if (this.phase === 'home') return this.home(dt);
    if (!h.model.object.visible || this.lent) return;
    h.position.x += Math.sin(h.heading) * h.speed * dt; h.position.z += Math.cos(h.heading) * h.speed * dt;
    if (this.phase !== 'arrive') h.climb(this.world, CONFIG.drop.pass.above + 20 + this.left * 4, dt);
    h.update(dt);
    if (this.phase === 'arrive') return;
    if ((this.left += dt) > 24) h.model.object.visible = false;
  }

  /** On the ground: go on watching while he gets up, then bring the usual camera in from here. */
  ground(camera: PerspectiveCamera, dt: number): void {
    this.since += dt;
    this.fly(dt);
    const l = this.lens;
    if (this.phase === 'down') {
      camera.quaternion.copy(l.turn); camera.fov = l.fov;
      this.time += dt;
      this.watch(camera, dt);
      Object.assign(l, { fov: camera.fov, k: 0 }); l.at.copy(camera.position); l.turn.copy(camera.quaternion);
      if (!this.player.tumbling) { this.phase = 'done'; this.onUp(); }
      camera.far = 500;
      return;
    }
    camera.far = 500;
    if (l.k >= 1) return;
    l.k = Math.min(1, l.k + dt / 1.8);
    const k = 1 - smoothstep(0, 1, l.k), fov = lerp(camera.fov, l.fov, k);
    camera.position.lerp(l.at, k);
    camera.quaternion.slerp(l.turn, k);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
