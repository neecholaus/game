import { Group, Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import { CONFIG } from '../config';
import { clamp } from '../core/math';
import type { PropKind } from './props/catalog';
import { makeProp, type PropInstance } from './scatter';
import type { World } from './World';

interface Yield {
  hits: number;
  /** Height of the cut, and of the whole tree, at scale 1. */
  cut: number;
  height: number;
  /** Trunk radius at the cut, for the stump. */
  trunk: number;
  stump: PropKind;
  piece: PropKind;
  /** Size of each length of log, from the butt up. */
  lengths: number[];
}

/** What each standing tree gives. Bigger trees make timber for rounds, small ones make poles for kindling. */
export const TREES: Partial<Record<PropKind, Yield>> = {
  spruceTall: { hits: 8, cut: 0.7, height: 12, trunk: 0.23, stump: 'stump', piece: 'timber', lengths: [1.15, 1, 0.82] },
  spruce: { hits: 6, cut: 0.65, height: 7.5, trunk: 0.16, stump: 'stump', piece: 'timber', lengths: [0.88, 0.72] },
  snag: { hits: 5, cut: 0.6, height: 5.4, trunk: 0.19, stump: 'stump', piece: 'timber', lengths: [0.9] },
  birch: { hits: 4, cut: 0.55, height: 6.6, trunk: 0.12, stump: 'stumpBirch', piece: 'poleBirch', lengths: [1.1, 0.95] },
  larch: { hits: 6, cut: 0.65, height: 10, trunk: 0.19, stump: 'stump', piece: 'timber', lengths: [1, 0.85] },
  alder: { hits: 3, cut: 0.4, height: 4.6, trunk: 0.16, stump: 'stump', piece: 'pole', lengths: [0.95, 0.8] },
  aspen: { hits: 5, cut: 0.6, height: 9.5, trunk: 0.14, stump: 'stumpBirch', piece: 'poleBirch', lengths: [1.15, 1] },
  maple: { hits: 7, cut: 0.65, height: 7, trunk: 0.17, stump: 'stump', piece: 'timber', lengths: [0.95, 0.75] },
  rowan: { hits: 3, cut: 0.5, height: 5, trunk: 0.1, stump: 'stump', piece: 'pole', lengths: [1, 0.85] },
  willow: { hits: 2, cut: 0.3, height: 3.1, trunk: 0.14, stump: 'stump', piece: 'pole', lengths: [0.8] },
  spruceYoung: { hits: 2, cut: 0.3, height: 2.9, trunk: 0.07, stump: 'stump', piece: 'pole', lengths: [0.75] },
};

/** Things that split straight into kindling: how many hits, and how many bundles. */
const SPLITS: Partial<Record<PropKind, { hits: number; bundles: number }>> = {
  pole: { hits: 2, bundles: 2 },
  poleBirch: { hits: 2, bundles: 3 },
  driftwood: { hits: 3, bundles: 4 },
  twigs: { hits: 1, bundles: 1 },
  round: { hits: 1, bundles: 3 },
};

/** Rounds in a full log, and hits to cut each one off. */
const ROUNDS = 4, HITS_PER_ROUND = 2;

export type WoodEvent = 'creak' | 'crash' | 'thud' | 'clunk';

interface Falling {
  tree: PropInstance; yields: Yield; mesh: InstancedMesh; wither: { value: number };
  base: Vector3; dir: Vector3; axis: Vector3; size: number;
  angle: number; speed: number; rest: number; settled: number; struck: boolean; laid: boolean;
}

interface Toss { mesh: InstancedMesh; to: PropInstance; from: Vector3; t: number; seconds: number; spin: Vector3; height: number }

const UP = new Vector3(0, 1, 0);

/** Turns chops into fallen trees, logs, rounds and kindling. */
export class Woodcutting {
  readonly group = new Group();
  /** Something worth hearing or seeing. `size` is roughly metres of timber. */
  onEvent: (kind: WoodEvent, at: Vector3, dir: Vector3, size: number) => void = () => {};
  private damage = new WeakMap<PropInstance, number>();
  private falling: Falling[] = [];
  private tosses: Toss[] = [];
  private m = new Matrix4();
  private q = new Quaternion();
  private turn = new Quaternion();
  private p = new Vector3();
  private s = new Vector3();

  constructor(private world: World) {}

  enter(world: World): void {
    for (const f of this.falling) this.drop(f.mesh);
    for (const t of this.tosses) this.drop(t.mesh);
    this.falling = [];
    this.tosses = [];
    this.world = world;
  }

  /** What is in the air now, as it will lie. */
  get loose(): PropInstance[] { return [...this.tosses.map((t) => t.to), ...this.falling.filter((f) => !f.laid).flatMap((f) => this.logsOf(f))]; }

  /** One blow of the axe. `heading` is the way the player faces, which is the way a tree goes over. */
  hit(target: PropInstance, point: Vector3, power: number, heading: number): void {
    const total = (this.damage.get(target) ?? 0) + power;
    this.damage.set(target, total);
    // Two decimals keep three weak hits from falling just short of a strong one.
    const reached = (hits: number) => total > hits * CONFIG.wood.toughness - 0.02;

    const tree = TREES[target.kind];
    if (tree) { if (reached(tree.hits)) this.fell(target, tree, heading); return; }
    const split = SPLITS[target.kind];
    if (split) { if (reached(split.hits)) this.split(target, split.bundles); return; }
    if ((target.kind === 'timber' || target.kind === 'log') && reached(HITS_PER_ROUND)) this.cutRound(target, point);
  }

  update(dt: number): void {
    this.falling = this.falling.filter((f) => this.fall(f, dt));
    this.tosses = this.tosses.filter((t) => this.fly(t, dt));
  }

  /** Throw an item from a point so that it lands as `to`, then leave it in the world. */
  toss(to: PropInstance, from: Vector3, height = 0.45, seconds = 0.5): void {
    const mesh = this.world.mover(to.kind, to.variant).mesh;
    this.group.add(mesh);
    const spin = new Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    this.tosses.push({ mesh, to, from: from.clone(), t: 0, seconds, spin, height });
    this.fly(this.tosses[this.tosses.length - 1], 0);
  }

  private fell(tree: PropInstance, yields: Yield, heading: number): void {
    const cut = yields.cut * tree.scale;
    const { mesh, wither, thaw } = this.world.mover(tree.kind, tree.variant, yields.cut);
    thaw.value = tree.bare ?? 0;
    this.group.add(mesh);
    this.world.remove(tree);
    const thick = (yields.trunk / 0.2) * tree.scale;
    this.world.add(makeProp(yields.stump, tree.x, tree.y, tree.z, { scale: 1, rotation: tree.rotation, stretch: [thick, cut, thick], radius: tree.radius }));

    const reach = yields.height * tree.scale * 0.75;
    const angle = this.clearest(tree, heading, reach);
    const dir = new Vector3(Math.sin(angle), 0, Math.cos(angle));
    const base = new Vector3(tree.x, tree.y + cut, tree.z);
    const end = this.world.heightAt(tree.x + dir.x * reach, tree.z + dir.z * reach);
    this.falling.push({
      tree, yields, mesh, wither, base, dir, axis: new Vector3(dir.z, 0, -dir.x), size: yields.height * tree.scale,
      angle: 0.015, speed: 0.07, rest: Math.PI / 2 + Math.atan2(base.y - end, reach) - 0.05, settled: 0, struck: false, laid: false,
    });
    this.onEvent('creak', base, dir, yields.height * tree.scale);
    this.fall(this.falling[this.falling.length - 1], 0);
  }

  /** Lean the fall a little if another trunk is in the way. */
  private clearest(tree: PropInstance, heading: number, reach: number): number {
    let best = heading, bestScore = Infinity;
    const around = this.world.propsNear(tree.x, tree.z, reach + 1).filter((p) => p !== tree && p.radius > 0);
    for (const off of [0, 0.22, -0.22, 0.45, -0.45, 0.7, -0.7]) {
      const x = Math.sin(heading + off), z = Math.cos(heading + off);
      let score = Math.abs(off);
      for (const p of around) {
        const along = (p.x - tree.x) * x + (p.z - tree.z) * z;
        const aside = Math.abs((p.x - tree.x) * z - (p.z - tree.z) * x);
        if (along > 0.4 && along < reach && aside < p.radius + 0.4) score += 1.5;
      }
      if (score < bestScore) { bestScore = score; best = heading + off; }
    }
    return best;
  }

  /** A rigid pole pivoting at the stump: slow to start, fast at the end. */
  private fall(f: Falling, dt: number): boolean {
    if (f.settled === 0) {
      f.speed += (((1.5 * 9.81) / f.size) * Math.sin(f.angle) - f.speed * 0.22) * dt;
      f.angle += f.speed * dt;
      if (f.angle >= f.rest) {
        f.angle = f.rest;
        if (!f.struck) { f.struck = true; this.onEvent('crash', f.base, f.dir, f.size); }
        // Branches cushion it, so it bounces once and lies still.
        if (f.speed > 0.35) f.speed *= -0.16; else f.settled = 1e-4;
      }
    } else {
      f.settled += dt;
      if (f.settled > 0.5 && !f.laid) { f.laid = true; this.layLogs(f); }
      f.wither.value = clamp((f.settled - 0.5) / 1.5);
    }
    this.turn.setFromAxisAngle(f.axis, f.angle);
    this.q.setFromAxisAngle(UP, f.tree.rotation).premultiply(this.turn);
    f.mesh.setMatrixAt(0, this.m.compose(f.base, this.q, this.s.setScalar(f.tree.scale)));
    f.mesh.instanceMatrix.needsUpdate = true;
    if (f.settled < 2) return true;
    this.drop(f.mesh);
    return false;
  }

  /** Lengths of log appear along the trunk while its branches break up. */
  private layLogs(f: Falling): void { for (const log of this.logsOf(f)) this.world.add(log); }

  private logsOf(f: Falling): PropInstance[] {
    const out: PropInstance[] = [];
    let along = 0.35;
    for (const length of f.yields.lengths) {
      const size = length * f.tree.scale;
      const probe = makeProp(f.yields.piece, 0, 0, 0, { scale: size });
      along += probe.half;
      const x = f.base.x + f.dir.x * along, z = f.base.z + f.dir.z * along;
      const lift = probe.lift * size;
      const h1 = this.world.heightAt(x - f.dir.x * probe.half, z - f.dir.z * probe.half);
      const h2 = this.world.heightAt(x + f.dir.x * probe.half, z + f.dir.z * probe.half);
      out.push(makeProp(f.yields.piece, x, Math.max((h1 + h2) / 2, this.world.heightAt(x, z)) + lift, z, {
        scale: size, rotation: Math.atan2(-f.dir.z, f.dir.x), pitch: Math.atan2(h2 - h1, probe.half * 2),
      }));
      along += probe.half + 0.12;
    }
    return out;
  }

  /** Take a round off whichever end was struck; the last two come apart together. */
  private cutRound(log: PropInstance, point: Vector3): void {
    const ax = Math.cos(log.rotation), az = -Math.sin(log.rotation);
    const long = log.stretch?.[0] ?? 1;
    const left = Math.round(long * ROUNDS);
    const piece = log.half / left; // half the length of one round
    const end = (point.x - log.x) * ax + (point.z - log.z) * az >= 0 ? 1 : -1;
    this.world.remove(log);
    const rise = Math.sin(log.pitch ?? 0);
    const spawn = (side: number) => {
      const along = side * (log.half - piece);
      this.release('round', log.x + ax * along, log.y + rise * along, log.z + az * along, ax * side, az * side, (log.radius / 0.22) * 1.05);
    };
    spawn(end);
    if (left <= 2) { spawn(-end); return; }
    const shift = -end * piece;
    this.world.add({ ...log, x: log.x + ax * shift, y: log.y + rise * shift, z: log.z + az * shift, half: log.half - piece, stretch: [(left - 1) / ROUNDS, 1, 1] });
  }

  private split(wood: PropInstance, bundles: number): void {
    this.world.remove(wood);
    const ax = Math.cos(wood.rotation), az = -Math.sin(wood.rotation);
    for (let i = 0; i < bundles; i++) {
      const along = bundles === 1 ? 0 : wood.half * ((i / (bundles - 1)) * 1.4 - 0.7);
      // Long pieces shed to either side; a round bursts apart all the way round.
      const out = wood.half ? Math.PI / 2 + i * Math.PI : (i / bundles) * Math.PI * 2;
      const dx = ax * Math.cos(out) - az * Math.sin(out), dz = az * Math.cos(out) + ax * Math.sin(out);
      this.release('kindling', wood.x + ax * along, wood.y, wood.z + az * along, dx, dz, 0.9 + Math.random() * 0.25);
    }
  }

  /** Knock a piece loose so it hops aside and settles nearby. */
  private release(kind: PropKind, x: number, y: number, z: number, dx: number, dz: number, scale: number): void {
    const away = 0.3 + Math.random() * 0.25, jitter = (Math.random() - 0.5) * 0.5;
    const spot = this.world.freeSpot(x + dx * away - dz * jitter, z + dz * away + dx * jitter, 0.2 * scale);
    const to = makeProp(kind, spot.x, this.world.heightAt(spot.x, spot.z), spot.z, { scale, rotation: Math.random() * Math.PI * 2, variant: Math.floor(Math.random() * 2) });
    this.toss(to, this.p.set(x, y, z), 0.3 + Math.random() * 0.2, 0.45);
  }

  private fly(t: Toss, dt: number): boolean {
    t.t = Math.min(1, t.t + dt / t.seconds);
    const { to } = t, k = t.t;
    this.p.set(to.x, to.y, to.z).lerp(t.from, 1 - k);
    this.p.y += 4 * t.height * k * (1 - k);
    this.turn.setFromAxisAngle(t.spin, (1 - k) * 1.5);
    this.q.setFromAxisAngle(UP, to.rotation).premultiply(this.turn);
    t.mesh.setMatrixAt(0, this.m.compose(this.p, this.q, this.s.setScalar(to.scale)));
    t.mesh.instanceMatrix.needsUpdate = true;
    if (k < 1) return true;
    this.world.add(to);
    this.onEvent(to.kind === 'round' ? 'thud' : 'clunk', this.p, UP, 0.4);
    this.drop(t.mesh);
    return false;
  }

  private drop(mesh: InstancedMesh): void {
    this.group.remove(mesh);
    mesh.dispose();
  }
}
