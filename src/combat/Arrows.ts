import { type Bone, Group, type Mesh, type Object3D, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import { DEG, lerp } from '../core/math';
import { createArrow } from '../gear/bowModel';
import type { Bow } from '../gear/Bow';
import type { Puffs } from '../render/Puffs';
import type { World } from '../world/World';
import { startOf, trace, type Struck } from './Ballistics';
import type { Foe } from './Foes';
import type { Shooter } from './Gunfire';

interface Flying { model: Mesh; at: Vector3; speed: Vector3; from: Vector3; by: Shooter; share: number; gone: number }
interface Stuck { model: Mesh; foe: Foe | null; broken: boolean }
const AHEAD = new Vector3(0, 0, 1);

/** Arrows in the air, and wherever they end up: in the snow, in a tree, or in somebody. Most can be had back. */
export class Arrows {
  readonly group = new Group();
  onHit: (hit: Struck, by: Shooter, share: number, from: Vector3) => void = () => {};
  /** Something went into the ground or wood, for whoever hears it. */
  onLand: (hit: Struck) => void = () => {};
  private flying: Flying[] = [];
  private stuck: Stuck[] = [];
  private spare: Mesh[] = [];
  private p = new Vector3();
  private dir = new Vector3();
  private q = new Quaternion();

  private one(): Mesh { const m = this.spare.pop() ?? createArrow(); m.visible = true; m.scale.setScalar(1); return m; }
  private done(m: Mesh): void { m.removeFromParent(); m.visible = false; this.spare.push(m); }

  /** Let one go at what he is aiming at. A short draw sends it slowly and wide. */
  loose(by: Shooter, bow: Bow, world: World): void {
    const { speed, spread } = bow.numbers, pull = bow.loosed, from = startOf(world, by), aim = by.mark3.clone().sub(from).normalize();
    const v = speed * lerp(0.42, 1, pull), wide = spread * lerp(5, 1, pull) * DEG, { zero } = CONFIG.bow;
    aim.add(this.dir.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2 * wide)).normalize().multiplyScalar(v);
    // Aimed up by what a full draw will have fallen by `zero`.
    aim.y += (4.905 * zero) / speed;
    const model = this.one();
    model.visible = false;
    this.group.add(model);
    this.flying.push({ model, at: from.clone(), speed: aim, from, by, share: lerp(0.35, 1, pull * pull), gone: 0 });
  }

  update(world: World, puffs: Puffs, dt: number): void {
    for (const f of [...this.flying]) {
      let hit: Struck | null = null;
      for (let t = 0; t < dt && !hit; t += 0.012) {
        const h = Math.min(0.012, dt - t), far = f.speed.length() * h;
        this.dir.copy(f.speed).normalize();
        hit = trace(world, f.by.foes, f.at, this.dir, far);
        if (!hit) { f.at.addScaledVector(f.speed, h); f.speed.y -= 9.81 * h; f.gone += far; }
      }
      f.model.visible = f.gone > 0.8;
      f.model.position.copy(f.at);
      f.model.quaternion.setFromUnitVectors(AHEAD, this.dir.copy(f.speed).normalize());
      if (!hit) { if (f.gone > CONFIG.bow.range) { this.flying.splice(this.flying.indexOf(f), 1); this.done(f.model); } continue; }
      this.flying.splice(this.flying.indexOf(f), 1);
      this.land(f, hit, puffs);
    }
    // Whoever has been cleared away takes with him what was in him.
    for (const s of [...this.stuck]) if (s.foe && !this.shown(s.model)) this.drop(s);
  }
  /** Still part of something that is in the world. */
  private shown(o: Object3D): boolean { while (o.parent) o = o.parent; return (o as { isScene?: boolean }).isScene === true; }
  private drop(s: Stuck): void { this.stuck.splice(this.stuck.indexOf(s), 1); this.done(s.model); }

  private land(f: Flying, hit: Struck, puffs: Puffs): void {
    const { model } = f, c = CONFIG.bow, stone = hit.what === 'prop' && ['boulder', 'giant', 'crag', 'stone'].includes(hit.prop.kind);
    model.visible = true;
    model.position.copy(hit.at).addScaledVector(this.dir, hit.what === 'body' ? 0.14 : hit.what === 'ground' ? 0.2 : 0.05);
    let foe: Foe | null = null;
    if (hit.what === 'body') {
      ({ foe } = hit);
      const bone = this.nearest(foe.rig?.object ?? null, hit.at);
      this.onHit(hit, f.by, f.share, f.from);
      if (bone) { this.group.updateWorldMatrix(true, false); bone.updateWorldMatrix(true, false); bone.attach(model); }
      else model.position.y = Math.max(foe.position.y + 0.1, model.position.y);
    } else {
      this.onHit(hit, f.by, f.share, f.from);
      this.onLand(hit);
      for (let i = 0; i < 5; i++) puffs.emit(hit.at, new Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).sub(this.dir), 0.6, hit.what === 'ground' ? 0.12 : 0.03, hit.what === 'ground' ? 0.4 : 1, hit.what === 'ground' ? undefined : stone ? [0.5, 0.5, 0.52] : [0.55, 0.4, 0.26], hit.what === 'ground' ? undefined : 8);
      // Stone shatters it.
      if (stone) return this.done(model);
    }
    this.stuck.push({ model, foe, broken: Math.random() < (hit.what === 'body' ? c.breaksInBody : hit.what === 'ground' ? c.breaksInSnow : c.breaksInWood) });
    if (this.stuck.length > c.most) this.drop(this.stuck[0]);
  }

  /** The bone closest to where it went in, to be carried along by. */
  private nearest(root: Object3D | null, at: Vector3): Object3D | null {
    let best: Object3D | null = null, least = Infinity;
    root?.traverse((o) => { if (!(o as Bone).isBone) return; const d = o.getWorldPosition(this.p).distanceToSquared(at); if (d < least) { least = d; best = o; } });
    return best;
  }

  /** The ones within his reach, though not out of somebody who can still object. */
  private within(x: number, y: number, z: number): { s: Stuck; d: number }[] {
    return this.stuck.filter((s) => !s.foe?.alive).map((s) => { s.model.getWorldPosition(this.p); return { s, d: Math.hypot(this.p.x - x, this.p.z - z), up: this.p.y - y }; }).filter((e) => e.d < CONFIG.bow.reach && e.up > -1 && e.up < 2.5);
  }
  near(at: Vector3): { count: number; distance: number } | null {
    const all = this.within(at.x, at.y, at.z);
    return all.length ? { count: all.length, distance: Math.min(...all.map((e) => e.d)) } : null;
  }
  /** Pull out all he can reach. Gives back how many are whole, and how many were not. */
  gather(at: Vector3): { whole: number; broken: number } {
    const got = { whole: 0, broken: 0 };
    for (const { s } of this.within(at.x, at.y, at.z)) { got[s.broken ? 'broken' : 'whole']++; this.drop(s); }
    return got;
  }

  clear(): void { for (const f of this.flying) this.done(f.model); for (const s of [...this.stuck]) this.drop(s); this.flying = []; }

  save() {
    return this.stuck.map(({ model, broken }) => { model.getWorldPosition(this.p); model.getWorldQuaternion(this.q); return { at: this.p.toArray(), turn: this.q.toArray() as number[], broken }; });
  }
  load(list: ReturnType<Arrows['save']> | null): void {
    this.clear();
    for (const a of list ?? []) { const model = this.one(); model.position.fromArray(a.at); model.quaternion.fromArray(a.turn as [number, number, number, number]); this.group.add(model); this.stuck.push({ model, foe: null, broken: a.broken }); }
  }
  /** For tests. */
  get count(): { flying: number; stuck: number } { return { flying: this.flying.length, stuck: this.stuck.length }; }
}
