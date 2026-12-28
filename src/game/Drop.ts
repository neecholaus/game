import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { CONFIG } from '../config';
import { Fall } from '../core/Fall';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { num } from './Save';
import type { Input } from '../core/input';
import { JOINT_NAMES, restOf } from '../people/skeleton';
import type { Player } from '../player/Player';
import { Helicopter } from '../world/Helicopter';
import { HELI } from '../world/helicopterModel';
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
  /** Out goes the crate, from here to there, with its open side that way. */
  onPush: (from: Vector3, x: number, z: number, heading: number) => void = () => {};
  /** The crate, while it is something to look at. */
  crate: { position: Vector3; aloft: boolean } | null = null;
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
  private target = new Vector3();
  private falling = new Fall(CONFIG.drop.fallsAt, 1.5);
  /** Where the crate comes down, and what the camera is following and for how long. */
  private beside = new Vector3();
  private pushed = false;
  private shown = -1;
  private eyed: 'heli' | 'crate' | 'him' = 'heli';
  private held = 0;
  private jar = 0;
  private t = 0;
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
  get nearing(): number { return this.phase === 'arrive' ? smoothstep(0, CONFIG.drop.pass.jumps, this.t) : 1; }

  /** The menu's clearing in a new world, with him in the helicopter somewhere out of sight. */
  begin(world: World, luck = Math.random()): void {
    this.world = world;
    this.lent = false;
    this.phase = 'menu';
    this.since = this.time = this.left = 0;
    this.lens.k = 1;
    this.pushed = false; this.shown = -1; this.eyed = 'heli'; this.held = this.jar = 0;
    const { glade, pass } = CONFIG.drop, h = this.heli;
    this.ahead = this.findGlade(world, luck);
    this.eye.y = world.gen.sample(this.eye.x, this.eye.z).height + glade.eye;
    this.gaze.setFromRotationMatrix(LOOK.lookAt(this.point.set(0, 0, 0), this.from.set(Math.sin(this.ahead), 0, Math.cos(this.ahead)), UP));
    // It comes from in front, a little to one side, and goes on over the camera.
    this.over = this.ahead + Math.PI + pass.turned;
    h.speed = pass.speed; h.turning = 0; h.heading = this.over;
    h.model.object.visible = false;
    this.place(this.eye.x, this.eye.z);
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
    this.place(this.below.x, this.below.z);
  }
  /** How fast it comes over: it slows almost to a stop above the clearing, and once he is out it is off again. */
  private get paces(): number {
    const { speed, creeps, jumps, crateLeads, brakes } = CONFIG.drop.pass;
    return this.phase === 'arrive' ? lerp(speed, creeps, smoothstep(jumps - crateLeads - brakes, jumps - crateLeads, this.t)) : lerp(creeps, speed + 4, smoothstep(0.4, 5, this.left));
  }
  /** Put it as far back as it must be to come over a spot just as he jumps. */
  private place(x: number, z: number): void {
    const { above, jumps, creeps } = CONFIG.drop.pass, was = this.t;
    let back = creeps * 3;
    if (this.phase === 'arrive') for (this.t = 0; this.t < jumps; this.t += 1 / 60) back += this.paces / 60;
    else back += CONFIG.drop.pass.speed * jumps;
    this.t = was;
    this.heli.position.set(x - Math.sin(this.over) * back, this.eye.y + above, z - Math.cos(this.over) * back);
  }

  /** How bad a place this is to come down: crowded, steep or wet. */
  private rough(x: number, z: number, room: number): number {
    const { gen } = this.world, s = gen.sample(x, z);
    const crowded = this.world.propsNear(x, z, 5).filter((o) => o.radius > 0).reduce((sum, o) => sum + Math.max(0, room - (Math.hypot(o.x - x, o.z - z) - o.radius - o.half)), 0);
    const steep = Math.max(Math.abs(gen.sample(x + 2, z).height - gen.sample(x - 2, z).height), Math.abs(gen.sample(x, z + 2).height - gen.sample(x, z - 2).height)) / 4;
    return crowded * 4 + steep * 12 + (s.waterDepth > 0 || s.ice > 0 ? 50 : 0);
  }
  /** Both in front of the camera, he on whatever is most level and has nothing in the way, and the crate a few steps to one side of him. */
  private landing(): void {
    const { glade } = CONFIG.drop, { eye, ahead } = this, cx = eye.x + Math.sin(ahead) * glade.lands, cz = eye.z + Math.cos(ahead) * glade.lands;
    let least = Infinity;
    for (let i = 0; i < 40; i++) {
      const off = 0.4 * Math.sqrt(i), x = cx + Math.cos(i * 2.4) * off, z = cz + Math.sin(i * 2.4) * off, score = off + this.rough(x, z, 2.2);
      if (score < least) { least = score; this.below.set(x, this.world.heightAt(x, z), z); }
    }
    least = Infinity;
    for (let i = 0; i < 60; i++) {
      // To the side he will not be sliding from first, then anywhere about him that is not between him and the camera.
      const a = ahead - 0.95 + (i % 12) * 0.17, d = 4.4 + Math.floor(i / 12) * 0.5, x = this.below.x + Math.sin(a) * d, z = this.below.z + Math.cos(a) * d, score = (i % 12) * 0.12 + (d - 4.4) * 0.5 + this.rough(x, z, 1.8);
      if (score < least) { least = score; this.beside.set(x, this.world.heightAt(x, z), z); }
    }
  }

  private push(): void {
    this.pushed = true;
    // Out of the door on the far side from his.
    const out = this.heli.place(this.point.copy(HELI.sill).setX(-HELI.sill.x - 0.7), new Vector3()), { beside: b, below } = this;
    out.y += HELI.floor;
    this.onPush(out, b.x, b.z, Math.atan2(below.x - b.x, below.z - b.z));
  }

  private jump(): void {
    const { player: p } = this;
    this.from.copy(p.position).y += 0.9;
    this.target.copy(this.below).y += DOWN;
    this.falling.begin(this.from, this.target, 1.2);
    this.way = this.over;
    this.t = 0;
    p.mount = null;
    this.phase = 'fall';
    this.onJump();
  }

  private fall(dt: number): void {
    const { player: p } = this;
    this.t += dt;
    const down = this.falling.update(dt), v = this.falling.velocity;
    p.position.copy(this.falling.position);
    this.pose(this.t);
    if (!down) return;
    // He comes down on his front, bounces, and goes over and over.
    const { tumbles } = CONFIG.drop;
    p.heading = this.way;
    p.velocity.set(0, 0, 0);
    this.landed.copy(this.below);
    p.fling(this.way, Math.max(tumbles, Math.hypot(v.x, v.z)), v.y * 0.4);
    this.phase = 'down';
    this.since = 0;
    this.jar = 1;
    this.onLand(this.landed);
  }

  /** Spread out on the air, pushed about by it. */
  private pose(s: number): void {
    // Tipped forward by the jump, he swings past flat and back before the air steadies him.
    const tipped = 1.36 - 1.2 * Math.cos(s * 3.4) * Math.exp(-s * 1.5);
    const { object, bones } = this.player.rig, t = this.time, shake = (a: number, b: number) => 0.07 * Math.sin(t * a + b);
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
    this.body.setFromAxisAngle(UP, this.way).multiply(this.lean.setFromAxisAngle(this.point.set(1, 0, 0), tipped + 1.4 * shake(3, 0))).multiply(this.lean.setFromAxisAngle(UP, 0.35 * Math.sin(t * 1.1)));
    object.quaternion.slerp(this.body, 0.2);
    object.position.copy(this.player.position).sub(this.point.set(0, 0.94, 0).applyQuaternion(object.quaternion));
    object.updateMatrixWorld(true);
  }

  /** Until he is down, and on the way home: carry the camera along. */
  update(input: Input, camera: PerspectiveCamera, dt: number): void {
    this.time += dt; this.jar = damp(this.jar, 0, 5, dt);
    this.fly(dt);
    const { player: p, heli: h } = this, look = input.takeLook(dt), wheel = input.takeWheel();
    if (this.phase !== 'fall' && this.phase !== 'menu') p.update({ x: 0, z: 0, run: false, swing: false, aim: null, raise: false }, dt);
    if (this.phase !== 'home') {
      const { jumps, crateLeads } = CONFIG.drop.pass;
      if (this.phase === 'arrive') { this.t += dt; if (!this.pushed && this.t >= jumps - crateLeads) this.push(); if (this.t >= jumps) this.jump(); }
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
      // At the sky over the trees until there is something in it; the crate all the way down; then quickly up again for him.
      const { crate } = this, coming = this.phase === 'arrive';
      if (crate && this.pushed) this.shown = crate.aloft ? 0 : this.shown + dt;
      if (crate && this.shown >= 0 && this.shown - dt < 0 && !crate.aloft) this.jar = 0.8;
      const eyed = this.pushed && this.shown < 0.35 ? 'crate' : coming ? 'heli' : 'him';
      if (eyed !== this.eyed) { this.eyed = eyed; this.held = 0; }
      this.held += dt;
      const to = this.point.copy(eyed === 'crate' && crate ? crate.position : eyed === 'heli' ? this.heli.position : him); if (eyed === 'him' && this.phase !== 'fall') to.y += 0.5;
      const flat = Math.hypot(to.x - at.x, to.z - at.z), open = coming ? smoothstep(0, pass.looksUp, this.t) : 1;
      if (eyed === 'heli') to.y = Math.max(to.y, at.y + flat * pass.skyline);
      this.lean.setFromRotationMatrix(LOOK.lookAt(at, to, UP));
      this.body.slerp(this.lean, open);
      camera.quaternion.slerp(this.body, 1 - Math.exp(-(eyed === 'heli' ? 4 : lerp(3, 18, smoothstep(0, 0.9, this.held))) * dt));
      // The ground jumps as each of them hits it.
      if (this.jar > 0.01) camera.quaternion.multiply(this.lean.setFromAxisAngle(ACROSS, 0.012 * this.jar * Math.sin(t * 46)));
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
    h.speed = this.paces;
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
      this.time += dt; this.jar = damp(this.jar, 0, 5, dt);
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
