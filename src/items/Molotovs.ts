import { Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import { num } from '../game/Save';
import { createFlame, dropFlame, setFlame, type Flame } from '../render/flame';
import type { Puffs } from '../render/Puffs';
import type { World } from '../world/World';
import { buildBottle, RAG } from './molotovModel';
import { lob, meets } from './throwing';

/** One in his hand or in the air. */
export interface Molotov { lit: boolean; x: number; y: number; z: number; /** Seconds until the rag burns down into it. */ left: number }
interface Bottle extends Molotov { state: 'held' | 'flying'; model: Mesh; flame: Flame; v: Vector3; axis: Vector3; spin: number; spark: number }

const glass = new MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.1 });

/** Bottles of fuel with a burning rag: brought out, lit, and thrown to break where they land. What burns after that is Spills. */
export class Molotovs {
  readonly group = new Group();
  /** It has broken here. `who` is whatever it struck, if that was somebody. */
  onBreak: (at: Vector3, lit: boolean) => void = () => {};
  /** Anyone standing at a spot, for it to break on. */
  strikes: (at: Vector3) => boolean = () => false;
  private list: Bottle[] = [];
  private shape = buildBottle(true);
  private next = new Vector3(); private turn = new Quaternion(); private drift = new Vector3(); private tip = new Vector3();

  get held(): Molotov | null { return this.list.find((b) => b.state === 'held') ?? null; }
  /** How brightly a lit one shows whoever stands here. */
  get shows(): number { return this.held?.lit ? 0.8 : 0; }

  draw(): void { this.make({ lit: false, x: 0, y: -99, z: 0, left: CONFIG.molotov.holdSeconds }); }
  strike(): void {
    if (!this.held) this.draw();
    this.held!.lit = true;
  }
  pocket(): void { const b = this.list.find((o) => o.state === 'held' && !o.lit); if (b) this.drop(b); }
  letFall(): void { const b = this.list.find((o) => o.state === 'held'); if (!b) return; b.v.set(0, 0, 0); b.axis.set(1, 0, 0); b.spin = 2; b.state = 'flying'; }
  throw(to: Vector3): void {
    const b = this.list.find((o) => o.state === 'held' && o.lit);
    if (!b) return;
    lob(b, to, b.v);
    b.axis.set(b.v.z, 0, -b.v.x).normalize();
    b.spin = 9;
    b.state = 'flying';
  }

  clear(): void { for (const b of [...this.list]) this.drop(b); }
  save() { const h = this.held; return h && { lit: h.lit, left: h.left }; }
  load(s: ReturnType<Molotovs['save']>): void { this.clear(); if (s) { this.draw(); this.held!.lit = s.lit === true; this.held!.left = num(s.left); } }

  private make(m: Molotov): void {
    const model = new Mesh(this.shape, glass), flame = createFlame(0.13, 0.24, 0, 0.3);
    model.castShadow = true;
    model.position.set(m.x, m.y, m.z);
    this.group.add(model, flame);
    this.list.push({ ...m, state: 'held', model, flame, v: new Vector3(), axis: new Vector3(1, 0, 0), spin: 0, spark: 0 });
  }
  private drop(b: Bottle): void { this.group.remove(b.model); dropFlame(b.flame); this.list.splice(this.list.indexOf(b), 1); }

  /** Call once the player has been posed. `palm` is where the left hand is. */
  update(palm: Vector3, heading: number, world: World, puffs: Puffs, dt: number): void {
    for (const b of [...this.list]) {
      const { model } = b, p = model.position;
      if (b.state === 'held') {
        model.rotation.set(0.3, heading, -0.12, 'YXZ');
        p.set(0, 0.035, 0).applyQuaternion(model.quaternion).add(palm);
        // Held too long, it goes off in his hand.
        if (b.lit && (b.left -= dt) <= 0) { this.shatter(b); continue; }
      } else {
        b.v.y -= 9.8 * dt;
        this.next.copy(p).addScaledVector(b.v, dt);
        const floor = world.heightAt(this.next.x, this.next.z) + 0.04;
        if (meets(world, p, this.next)) { this.shatter(b); continue; }
        p.copy(this.next);
        model.quaternion.premultiply(this.turn.setFromAxisAngle(b.axis, b.spin * dt));
        if (p.y <= floor) { p.y = floor; this.shatter(b); continue; }
        if (this.strikes(p)) { this.shatter(b); continue; }
      }
      b.x = p.x; b.y = p.y; b.z = p.z;
      // The flame grows as the rag burns down, which is the only warning.
      model.updateMatrixWorld();
      this.tip.copy(RAG).applyMatrix4(model.matrixWorld);
      b.flame.position.copy(this.tip).y -= 0.02;
      setFlame(b.flame, b.lit ? 0.75 : 0, 1 + 0.9 * (1 - b.left / CONFIG.molotov.holdSeconds) ** 2 + (b.state === 'flying' ? 0.5 : 0));
      if (b.lit && (b.spark -= dt) <= 0) { b.spark = b.state === 'flying' ? 0.02 : 0.14; puffs.emit(this.tip, this.drift.set((Math.random() - 0.5) * 0.6, 0.6 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6), 0.5, 0.012, 1, [5, 1.7, 0.35], 0.3); }
    }
  }
  private shatter(b: Bottle): void { const at = b.model.position.clone(), { lit } = b; this.drop(b); this.onBreak(at, lit); }
}
