import { Group, Matrix4, Vector3, type InstancedMesh } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, wrapAngle } from '../core/math';
import type { Player } from '../player/Player';
import type { Puffs } from '../render/Puffs';
import { closestOn, makeProp, matrixOf, type PropInstance } from './scatter';
import type { World } from './World';

/** Size of a round at scale 1: see buildRound in props/wood.ts. */
const RADIUS = 0.187, HEIGHT = 0.36;
/** Extra room between his feet and a round he is rolling. */
const ARM = 0.17;

interface Body {
  round: PropInstance;
  mesh: InstancedMesh;
  /** Which way it rolls. Its axis lies square across this. */
  heading: number;
  speed: number;
  /** 0 standing on end, 1 on its side. */
  tip: number;
  tipping: number;
  still: number;
  /** Smoothed ground speed, so a log rattling against a tree counts as still. */
  pace: number;
  /** Metres until it next crunches. */
  crunch: number;
}

/** Log rounds that have been shoved over: they roll, run downhill, bump into things, and come to rest. */
export class Rolling {
  readonly group = new Group();
  onBump: (at: PropInstance, force: number) => void = () => {};
  onCrunch: (at: PropInstance, speed: number) => void = () => {};
  private bodies: Body[] = [];
  /** The standing round being leaned on, and for how long. */
  private leaning: { round: PropInstance; time: number } | null = null;
  private matrix = new Matrix4();
  private next = new Vector3();
  private puffAt = new Vector3();
  private drift = new Vector3();

  constructor(private world: World) {}

  get moving(): number { return this.bodies.length; }
  /** Rounds that are not part of the scenery just now. */
  get loose(): PropInstance[] { return this.bodies.map((b) => ({ ...b.round, tip: 1 })); }

  enter(world: World): void {
    for (const b of this.bodies) this.drop(b);
    this.bodies = [];
    this.leaning = null;
    this.world = world;
  }

  update(player: Player, puffs: Puffs, dt: number): void {
    player.pushing = false;
    const push = player.canPush ? player.wish : null;
    const way = push ? Math.atan2(push.x, push.z) : 0;
    // Only forwards: backing into one just stops him.
    if (push && Math.hypot(push.x, push.z) > 0.1 && Math.cos(way - player.heading) > 0.3) this.shove(player, way, dt);
    else this.leaning = null;
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      this.roll(b, puffs, dt);
      this.keepApart(b, player);
      this.draw(b);
      if (b.still < 0.35) continue;
      this.bodies.splice(i, 1);
      this.drop(b);
      this.world.add(b.round);
    }
  }

  /** Walking into a round: the first press tips it over, and after that it rolls ahead of you. */
  private shove(player: Player, way: number, dt: number): void {
    const { x, z } = player.position;
    const touching = (r: PropInstance, room = 0, square = 0.55) => {
      const c = closestOn(r, x, z), dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz);
      return d < r.radius + CONFIG.player.radius + room + 0.07 && Math.cos(Math.atan2(dx, dz) - way) > square;
    };
    let body = this.bodies.find((b) => touching(b.round, ARM, 0.15));
    if (!body) {
      const round = this.world.propsNear(x, z, 1.4).find((p) => p.kind === 'round' && touching(p));
      if (!round) { this.leaning = null; return; }
      player.pushing = true;
      // A round on end takes a moment's lean, so brushing past one does not knock it over.
      if (this.leaning?.round !== round) this.leaning = { round, time: 0 };
      if (round.roll === undefined && (this.leaning.time += dt) < CONFIG.rolling.lean) return;
      this.leaning = null;
      body = this.wake(round, way);
    }
    player.pushing = true;
    // It rolls either way along its path, so turn it by whichever is nearer.
    const back = Math.cos(way - body.heading) < 0;
    const off = wrapAngle(way + (back ? Math.PI : 0) - body.heading);
    body.heading += off * (1 - Math.exp(-3.5 * dt));
    const wanted = CONFIG.player.walkSpeed * CONFIG.rolling.pushSpeed * Math.cos(off) * (back ? -1 : 1);
    if (Math.abs(body.speed) < Math.abs(wanted) || body.speed * wanted < 0) body.speed += (wanted - body.speed) * (1 - Math.exp(-7 * dt));
    body.still = 0;
    this.guide(body.round, player, way, dt);
  }

  /** His hands steer a lying round back in front of him, so it follows when he turns. */
  private guide(round: PropInstance, player: Player, way: number, dt: number): void {
    if ((round.tip ?? 0) < 1) return;
    const sideX = Math.cos(way), sideZ = -Math.sin(way);
    const off = (round.x - player.position.x) * sideX + (round.z - player.position.z) * sideZ;
    const shift = -clamp(off * 4, -1.1, 1.1) * dt;
    this.next.set(round.x + sideX * shift, 0, round.z + sideZ * shift);
    this.world.resolveCollisions(this.next, round.radius);
    round.x = this.next.x;
    round.z = this.next.z;
  }

  /** Take a round out of the scenery and let it move. */
  private wake(round: PropInstance, way: number): Body {
    this.world.remove(round);
    const lying = round.roll !== undefined;
    const heading = lying ? round.rotation : way;
    const moving: PropInstance = {
      ...makeProp('round', round.x, round.y, round.z, { scale: round.scale, variant: round.variant, rotation: heading, radius: RADIUS * round.scale }),
      half: (HEIGHT / 2) * round.scale, roll: lying ? round.roll : round.rotation - heading, tip: lying ? 1 : 0,
    };
    const { mesh } = this.world.mover('round', round.variant);
    this.group.add(mesh);
    const b: Body = { round: moving, mesh, heading, speed: 0, tip: lying ? 1 : 0, tipping: 0, still: 0, pace: 0, crunch: 0 };
    this.bodies.push(b);
    return b;
  }

  private roll(b: Body, puffs: Puffs, dt: number): void {
    const { round } = b, { grip, snowDrag, topSpeed } = CONFIG.rolling;
    if (b.tip < 1) {
      // Falls the way anything topples: slowly, then all at once.
      b.tipping += (2 + 16 * b.tip) * dt;
      b.tip = Math.min(1, b.tip + b.tipping * dt);
      if (b.tip === 1) { this.onBump(round, 0.5); this.kick(round, puffs, 5, 1); }
    }
    const site = this.world.siteAt(round.x, round.z), e = 0.35;
    const height = (x: number, z: number) => this.world.heightAt(x, z);
    const downX = (height(round.x - e, round.z) - height(round.x + e, round.z)) / (2 * e), downZ = (height(round.x, round.z - e) - height(round.x, round.z + e)) / (2 * e);
    const sin = Math.sin(b.heading), cos = Math.cos(b.heading);
    // A solid cylinder gains two thirds of what a sliding block would.
    if (b.tip > 0.7) b.speed += (2 / 3) * 9.81 * (downX * sin + downZ * cos) * dt;
    const drag = (site.ice > 0 ? grip * 0.3 : grip + snowDrag * site.snowDepth + 0.22 * Math.abs(b.speed)) * dt;
    b.speed = Math.abs(b.speed) <= drag ? 0 : clamp(b.speed - Math.sign(b.speed) * drag, -topSpeed, topSpeed);
    // On a hillside it swings round to face down the slope as it goes.
    const steep = Math.hypot(downX, downZ);
    if (steep > 0.08 && Math.abs(b.speed) > 0.3) {
      const down = Math.atan2(downX, downZ) + (b.speed < 0 ? Math.PI : 0);
      b.heading += clamp(wrapAngle(down - b.heading), -1, 1) * Math.min(1, steep * 2.2 * dt);
    }

    const step = b.speed * dt;
    this.next.set(round.x + Math.sin(b.heading) * step, 0, round.z + Math.cos(b.heading) * step);
    const ahead = this.world.gen.sample(this.next.x + Math.sign(step) * sin * 0.4, this.next.z + Math.sign(step) * cos * 0.4);
    if (ahead.waterDepth > 0 && ahead.ice === 0) { b.speed = 0; this.next.set(round.x, 0, round.z); }
    this.knock(b);
    this.settleAt(b, puffs);

    const went = (this.next.x - round.x) * sin + (this.next.z - round.z) * cos;
    round.x = this.next.x;
    round.z = this.next.z;
    round.rotation = b.heading;
    round.roll = (round.roll ?? 0) - went / round.radius;
    round.tip = b.tip;
    this.lay(round);
    b.crunch -= Math.abs(went);
    if (b.crunch < 0) {
      b.crunch = 0.42;
      this.onCrunch(round, Math.abs(b.speed));
      if (site.snowDepth > 0.05) this.kick(round, puffs, 1 + Math.abs(b.speed) * 1.5, Math.abs(b.speed) * 0.35);
    }
    b.pace = damp(b.pace, went / dt, 3, dt);
    b.still = (b.speed === 0 || Math.abs(b.pace) < 0.05) && b.tip === 1 ? b.still + dt : 0;
  }

  /** Set off any other round it runs into. */
  private knock(b: Body): void {
    if (Math.abs(b.speed) < 0.5) return;
    const other = this.world.propsNear(this.next.x, this.next.z, 0.8).find((p) => p.kind === 'round' && Math.hypot(p.x - this.next.x, p.z - this.next.z) < b.round.radius + p.radius + 0.08);
    if (!other) return;
    const way = Math.atan2(other.x - this.next.x, other.z - this.next.z);
    const hit = this.wake(other, way);
    hit.speed = Math.abs(b.speed) * 0.6 * (Math.cos(way - hit.heading) < 0 ? -1 : 1);
    this.onBump(other, Math.abs(b.speed) / 3);
    b.speed *= 0.4;
  }

  /** Stop at trees, rocks and other rolling rounds, bouncing back a little. */
  private settleAt(b: Body, puffs: Puffs): void {
    const { x, z } = this.next, r = b.round.radius;
    for (const o of this.bodies) {
      if (o === b) continue;
      const dx = this.next.x - o.round.x, dz = this.next.z - o.round.z, d = Math.hypot(dx, dz), gap = r + o.round.radius;
      if (d < gap && d > 1e-4) { this.next.x = o.round.x + (dx / d) * gap; this.next.z = o.round.z + (dz / d) * gap; }
    }
    this.world.resolveCollisions(this.next, r);
    const px = this.next.x - x, pz = this.next.z - z, moved = Math.hypot(px, pz);
    if (moved < 1e-4) return;
    const into = -((px * Math.sin(b.heading) + pz * Math.cos(b.heading)) / moved) * Math.sign(b.speed);
    if (into < 0.3) return;
    const force = Math.abs(b.speed) * into;
    if (force > 0.6) { this.onBump(b.round, force / 3); this.kick(b.round, puffs, 4, force * 0.4); }
    b.speed *= force > 0.6 ? -0.25 : 1 - into;
  }

  /** The player and a round cannot share a spot. It gives way first; if it is stuck, he stops. */
  private keepApart(b: Body, player: Player): void {
    if (player.airborne) return;
    const { round } = b, c = closestOn(round, player.position.x, player.position.z);
    const dx = c.x - player.position.x, dz = c.z - player.position.z, d = Math.hypot(dx, dz) || 1e-3;
    // Pushing, he keeps it at arm's length, clear of his feet.
    const need = round.radius + CONFIG.player.radius + (player.pushing ? ARM * b.tip : 0), over = need - d;
    if (over <= 0) return;
    this.next.set(round.x + (dx / d) * over, 0, round.z + (dz / d) * over);
    this.world.resolveCollisions(this.next, round.radius);
    const sin = Math.sin(b.heading), cos = Math.cos(b.heading);
    round.roll = (round.roll ?? 0) - ((this.next.x - round.x) * sin + (this.next.z - round.z) * cos) / round.radius;
    round.x = this.next.x;
    round.z = this.next.z;
    this.lay(round);
    const e = closestOn(round, player.position.x, player.position.z);
    const ex = player.position.x - e.x, ez = player.position.z - e.z, left = Math.hypot(ex, ez) || 1e-3;
    if (left < need) player.nudge((ex / left) * (need - left), (ez / left) * (need - left));
  }

  /** Rest it on the ground, level with the slope along its length. */
  private lay(round: PropInstance): void {
    const ax = Math.cos(round.rotation) * round.half, az = -Math.sin(round.rotation) * round.half;
    const high = this.world.heightAt(round.x + ax, round.z + az), low = this.world.heightAt(round.x - ax, round.z - az);
    const lean = ((round.tip ?? 1) * Math.PI) / 2;
    round.pitch = Math.atan2(high - low, round.half * 2) * (round.tip ?? 1);
    // Mid-fall it stands on its edge.
    const middle = Math.cos(lean) * round.half + Math.sin(lean) * round.radius;
    round.y = Math.max((high + low) / 2, this.world.heightAt(round.x, round.z)) + middle - 0.012;
  }

  private kick(round: PropInstance, puffs: Puffs, count: number, force: number): void {
    for (let i = 0; i < count; i++) {
      this.puffAt.set(round.x + (Math.random() - 0.5) * 0.3, round.y - round.radius + 0.04, round.z + (Math.random() - 0.5) * 0.3);
      this.drift.set((Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.7, (Math.random() - 0.5) * 1.6).multiplyScalar(0.5 + force);
      puffs.emit(this.puffAt, this.drift, 0.6, 0.13, 0.25);
    }
  }

  private draw(b: Body): void {
    b.mesh.setMatrixAt(0, matrixOf(b.round, this.matrix));
    b.mesh.instanceMatrix.needsUpdate = true;
  }

  private drop(b: Body): void {
    this.group.remove(b.mesh);
    b.mesh.dispose();
  }
}
