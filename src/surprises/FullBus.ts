import { Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Rng } from '../core/random';
import type { Parts } from '../game/parts';
import type { NoiseKind } from '../world/Senses';
import type { Surprise } from './types';

/** The bus across the road, its windows black. Knock on it, or make a noise too near, and it is full. */
export class FullBus implements Surprise {
  readonly id = 'bus';
  private at: { x: number; z: number; rotation: number } | null = null;
  /** How woken they are, how many are still to come out, and until the next. */
  woken = 0;
  private left = 0;
  private next = 0;
  private bump = 5;
  enter(g: Parts, _: Rng, dealt: boolean): void { this.at = dealt ? g.world.gen.roadside.find((p) => p.kind === 'bus') ?? null : null; this.woken = 0; this.left = CONFIG.surprises.inBus; this.next = 0; }
  /** The way out is at the back, where a door hangs. */
  private door(): { x: number; z: number } { const a = this.at!; return { x: a.x - Math.cos(a.rotation) * 6.7, z: a.z + Math.sin(a.rotation) * 6.7 }; }
  hear(g: Parts, kind: NoiseKind, x: number, z: number): void {
    if (!this.at || this.woken >= 1 || kind === 'walk' || kind === 'crawl' || kind === 'sneak' || kind === 'crank' || kind === 'lid' || kind === 'door') return;
    const d = Math.hypot(x - this.at.x, z - this.at.z), carries = g.senses.carry(kind, x, z);
    if (d < Math.min(17, carries * 0.45)) this.woken += kind === 'run' ? 0.05 : carries > 100 ? 0.7 : 0.3;
  }
  update(g: Parts, _: boolean, dt: number): boolean {
    if (!this.at || this.left <= 0) return false;
    const p = g.player.position, d = Math.hypot(p.x - this.at.x, p.z - this.at.z);
    this.next -= dt;
    if (this.woken < 1) {
      // Something shifts in there now and then, for whoever is near enough to listen.
      if (d < 12 && (this.bump -= dt) <= 0) { this.bump = 7 + Math.random() * 8 - this.woken * 5; g.playAt('thump', this.at, 0.35 + this.woken * 0.7, 6); }
      return false;
    }
    if (this.woken < 2) {
      // All at once they know, and beat on every window. That is the warning.
      this.woken = 2; this.next = 3.6;
      g.playAt('beat', this.at, 1.4, 20); g.playAt('scream', this.at, 0.7, 22);
      return true;
    }
    if (this.left === CONFIG.surprises.inBus && Math.random() < dt * 7) g.playAt('beat', { x: this.at.x + (Math.random() - 0.5) * 6, z: this.at.z }, 0.9, 16);
    if (this.next > 0) return false;
    const out = this.door();
    if (this.left === CONFIG.surprises.inBus) { g.playAt('crash', out, 1, 22); g.playAt('glass', out, 1, 22); for (let i = 0; i < 24; i++) g.puffs.emit(new Vector3(out.x, g.world.heightAt(out.x, out.z) + 1, out.z), new Vector3((Math.random() - 0.5) * 4, Math.random() * 2, (Math.random() - 0.5) * 4), 1, 0.1, 0.5); for (const [what, n, k] of [['bullets', 12, 0], ['shells', 4, 1], ['bandage', 2, 2]] as const) g.pickups.strew(g.world, `bus:${k}`, out.x + (k - 1) * 0.5, out.z + 0.4 * k, what, n, k); }
    this.left--;
    this.next = 1.5 + Math.random() * 0.9;
    const z = g.zombies.rise(out, p, 0);
    if (z) z.fast = this.left % 4 === 3;
    return false;
  }
  save() { return { woken: this.woken, left: this.left }; }
  load(s: { woken: number; left: number }): void { this.woken = Number(s.woken) || 0; this.left = Number(s.left) || 0; }
}
