import { Group, Matrix4, Quaternion, Vector3, Euler } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../core/math';
import { PROPS } from '../world/props/catalog';
import type { PropInstance } from '../world/scatter';
import { TREES } from '../world/Woodcutting';
import type { World } from '../world/World';
import { BirdMesh, CHICKADEE, RAVEN } from './birdModel';

interface Bird {
  at: Vector3; from: Vector3; to: Vector3;
  heading: number;
  /** Progress of a flight and how long it takes, or null when perched. */
  flight: { t: number; seconds: number; arc: number } | null;
  /** Seconds until it next hops or looks about, and until it leaves. */
  fidget: number; wait: number;
  beat: number; spread: number; pitch: number;
  size: number;
  ground: boolean;
}

/** Small birds that flit from tree to tree in a loose flock, and ravens circling high up. They sit out nights and storms. */
export class Birds {
  readonly group = new Group();
  onSong: (kind: 'chirp' | 'croak', at: Vector3) => void = () => {};
  /** A whole flock going up at once. */
  onFlush: (at: Vector3) => void = () => {};
  private small = new BirdMesh(CHICKADEE, CONFIG.birds.flock);
  private big = new BirdMesh(RAVEN, CONFIG.birds.ravens);
  private flock: Bird[] = [];
  private tree: PropInstance | null = null;
  private stay = 0;
  private song = 4;
  private croak = 20;
  /** 0 roosting, 1 out and about. */
  private about = 0;
  private middle = new Vector3();
  private time = Math.random() * 100;
  private m = new Matrix4();
  private q = new Quaternion();
  private e = new Euler(0, 0, 0, 'YXZ');
  private s = new Vector3();
  private p = new Vector3();

  constructor(private world: World) {
    this.group.add(this.small.mesh, this.big.mesh);
    for (let i = 0; i < CONFIG.birds.flock; i++) this.flock.push({ at: new Vector3(), from: new Vector3(), to: new Vector3(), heading: 0, flight: null, fidget: Math.random() * 3, wait: 0, beat: Math.random() * 6, spread: 0, pitch: 0, size: 0.9 + Math.random() * 0.25, ground: false });
  }

  enter(world: World, near: Vector3): void {
    this.world = world;
    this.tree = null;
    this.about = 0;
    this.middle.copy(near);
  }

  /** Something loud. Those close enough take off. */
  startle(x: number, z: number, reach: number): void {
    if (this.tree && Math.hypot(this.tree.x - x, this.tree.z - z) < reach) this.flush({ x, z });
  }

  update(player: Vector3, night: number, storm: number, dt: number): void {
    this.time += dt;
    const wanted = CONFIG.birds.enabled && night < 0.55 && storm < 0.45 ? 1 : 0;
    this.about = clamp(this.about + (wanted ? dt : -dt) / 4);
    this.group.visible = this.about > 0;
    if (!this.group.visible) { this.tree = null; return; }
    this.ravens(player, dt);
    if (!this.tree || Math.hypot(this.tree.x - player.x, this.tree.z - player.z) > 75) { this.arrive(player); if (!this.tree) { this.small.mesh.visible = false; return; } }
    this.small.mesh.visible = true;
    this.stay -= dt;
    if (this.stay <= 0) this.moveOn(player);
    // Nobody creeps right up on a chickadee, but it lets them get close.
    if (this.flock.some((b) => !b.flight && b.at.distanceTo(player) < 3.4)) this.flush(player);
    this.flock.forEach((b, i) => this.fly(b, i, dt));
    this.small.mesh.instanceMatrix.needsUpdate = this.small.pose.needsUpdate = true;
    this.song -= dt * this.about;
    if (this.song <= 0) {
      this.song = CONFIG.birds.chirpEvery * (0.35 + Math.random() * 1.3);
      const singer = this.flock[Math.floor(Math.random() * this.flock.length)];
      this.onSong('chirp', singer.at);
      // Another often answers.
      if (Math.random() < 0.45) this.song = 0.9 + Math.random() * 1.3;
    }
  }

  private trees(x: number, z: number, near: number, far: number): PropInstance[] {
    return this.world.propsNear(x, z, far).filter((t) => TREES[t.kind] && t.kind !== 'spruceYoung' && t.kind !== 'willow' && t.kind !== 'alder' && Math.hypot(t.x - x, t.z - z) > near);
  }

  /** Come in from out of sight to somewhere near the player. */
  private arrive(player: Vector3): void {
    const options = this.trees(player.x, player.z, 9, 40);
    this.tree = options.length ? options[Math.floor(Math.random() * options.length)] : null;
    if (!this.tree) return;
    const a = Math.random() * 6.28;
    for (const b of this.flock) {
      b.at.set(this.tree.x + Math.sin(a) * 60 + Math.random() * 6, this.tree.y + 16 + Math.random() * 5, this.tree.z + Math.cos(a) * 60 + Math.random() * 6);
      this.send(b, this.perch(this.tree, b), Math.random() * 1.2);
    }
    this.stay = this.spell();
  }

  private moveOn(player: Vector3, away: { x: number; z: number } | null = null): void {
    const from = this.tree!;
    let options = this.trees(from.x, from.z, 5, 32).filter((t) => Math.hypot(t.x - player.x, t.z - player.z) < 60);
    if (away) {
      const further = options.filter((t) => Math.hypot(t.x - away.x, t.z - away.z) > Math.max(14, Math.hypot(from.x - away.x, from.z - away.z)));
      if (further.length) options = further;
    }
    this.stay = this.spell();
    if (!options.length) { if (away) this.tree = null; return; }
    this.tree = options[Math.floor(Math.random() * options.length)];
    // They go in ones and twos, except when they are frightened.
    for (const b of this.flock) this.send(b, this.perch(this.tree, b, away !== null), away ? Math.random() * 0.35 : Math.random() * 4.5);
  }

  private flush(from: { x: number; z: number }): void {
    if (this.flock.filter((b) => b.flight).length > this.flock.length / 2) return;
    this.onFlush(this.p.copy(this.flock[0].at));
    this.moveOn(this.middle.set(from.x, 0, from.z), from);
  }

  /** On a bough, at the very top, or down on the snow looking for seeds. */
  private perch(tree: PropInstance, b: Bird, high = false): Vector3 {
    const { height } = TREES[tree.kind]!, a = Math.random() * 6.28;
    b.ground = !high && Math.random() < 0.3;
    if (b.ground) {
      const r = 1.6 + Math.random() * 3, spot = this.world.freeSpot(tree.x + Math.cos(a) * r, tree.z + Math.sin(a) * r, 0.1);
      return new Vector3(spot.x, this.world.heightAt(spot.x, spot.z) + 0.01, spot.z);
    }
    const up = 0.45 + Math.random() * 0.45, bare = tree.kind === 'snag' || tree.kind === 'birch' || tree.kind === 'larch';
    const out = bare ? 0.12 : (PROPS[tree.kind].canopy ?? 1) * (1 - up) * 0.72;
    return new Vector3(tree.x + Math.cos(a) * out * tree.scale, tree.y + height * up * tree.scale, tree.z + Math.sin(a) * out * tree.scale);
  }

  private send(b: Bird, to: Vector3, after: number): void {
    b.wait = after;
    b.to.copy(to);
    b.flight = null;
    b.fidget = 99;
  }

  private fly(b: Bird, i: number, dt: number): void {
    if (b.fidget > 50 && (b.wait -= dt) <= 0) {
      const d = b.at.distanceTo(b.to);
      b.from.copy(b.at);
      b.flight = { t: 0, seconds: Math.max(0.35, d / (6.5 + Math.random() * 2)), arc: Math.min(2.4, d * 0.11) };
      b.fidget = Math.random() * 2;
    }
    let stroke = 0, bob = 0;
    if (b.flight) {
      const f = b.flight;
      f.t = Math.min(1, f.t + dt / f.seconds);
      const before = this.p.copy(b.at), k = lerp(f.t, smoothstep(0, 1, f.t), 0.55);
      b.at.lerpVectors(b.from, b.to, k);
      // A burst of beats, then a short fall with the wings shut: that is what makes a small bird's flight bounce.
      const cycle = (this.time * 1.7 + i * 0.37) % 1, beating = cycle < 0.62;
      b.at.y += f.arc * 4 * f.t * (1 - f.t) + Math.sin(cycle * 6.283 - 0.9) * 0.16 * smoothstep(0, 0.12, f.t) * (1 - smoothstep(0.85, 1, f.t));
      const dx = b.at.x - before.x, dy = b.at.y - before.y, dz = b.at.z - before.z, flat = Math.hypot(dx, dz);
      if (flat > 1e-5) b.heading += wrapAngle(Math.atan2(dx, dz) - b.heading) * (1 - Math.exp(-9 * dt));
      b.pitch = damp(b.pitch, clamp(Math.atan2(dy, flat || 1e-3), -0.7, 0.9) + (f.t > 0.88 ? 0.7 : 0), 8, dt);
      b.beat += dt * 105;
      b.spread = damp(b.spread, beating || f.t > 0.85 ? 1 : 0.12, 26, dt);
      stroke = Math.sin(b.beat) * (beating || f.t > 0.85 ? 1 : 0.1);
      if (f.t >= 1) { b.flight = null; b.at.copy(b.to); b.fidget = 0.6 + Math.random() * 2; }
    } else {
      b.spread = damp(b.spread, 0, 16, dt);
      b.pitch = damp(b.pitch, b.ground && Math.sin(this.time * 2.3 + i * 1.7) > 0.55 ? -0.75 : 0.28, 14, dt);
      if (b.fidget < 50 && (b.fidget -= dt) <= 0) {
        // A quick turn, or a hop.
        b.fidget = 0.4 + Math.random() * 2.2;
        b.heading += (Math.random() - 0.5) * 2.4;
        if (b.ground) { b.at.x += Math.sin(b.heading) * 0.16; b.at.z += Math.cos(b.heading) * 0.16; b.at.y = this.world.heightAt(b.at.x, b.at.z) + 0.01; }
      }
      bob = Math.max(0, b.fidget < 50 ? 0.35 - b.fidget : 0) * 0.02;
    }
    this.place(this.small, i, this.p.copy(b.at).setY(b.at.y + bob), b.heading, b.pitch, 0, b.size * smoothstep(0, 0.4, this.about), b.spread, stroke);
  }

  private ravens(player: Vector3, dt: number): void {
    // Their circle follows him at its own pace.
    this.middle.x = damp(this.middle.x, player.x, 0.06, dt);
    this.middle.z = damp(this.middle.z, player.z, 0.06, dt);
    for (let i = 0; i < CONFIG.birds.ravens; i++) {
      const a = this.time * (0.21 - i * 0.02) + i * 0.75, r = 26 + 7 * Math.sin(this.time * 0.07 + i * 2), ground = this.world.gen.sample(this.middle.x, this.middle.z).height;
      this.p.set(this.middle.x + Math.sin(a) * r, Math.max(player.y, ground) + lerp(60, 21, smoothstep(0, 1, this.about)) + i * 3 + 2.5 * Math.sin(this.time * 0.23 + i), this.middle.z + Math.cos(a) * r);
      const beating = smoothstep(0.25, 0.6, Math.sin(this.time * 0.5 + i * 2.1));
      this.place(this.big, i, this.p, a + Math.PI / 2, 0.04, -0.24 + 0.05 * Math.sin(this.time + i), 1, 1, 0.16 + Math.sin(this.time * 14 + i) * 0.62 * beating);
    }
    this.big.mesh.instanceMatrix.needsUpdate = this.big.pose.needsUpdate = true;
    if ((this.croak -= dt) > 0) return;
    this.croak = CONFIG.birds.croakEvery * (0.5 + Math.random());
    this.onSong('croak', this.p);
  }

  private place(set: BirdMesh, i: number, at: Vector3, heading: number, pitch: number, bank: number, size: number, spread: number, stroke: number): void {
    this.q.setFromEuler(this.e.set(-pitch, heading, bank));
    set.mesh.setMatrixAt(i, this.m.compose(at, this.q, this.s.setScalar(Math.max(1e-4, size))));
    set.pose.setXY(i, spread, stroke);
  }

  private spell(): number { return 12 + Math.random() * 22; }
}
