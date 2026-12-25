import { CONFIG } from '../config';
import type { Rng } from '../core/random';
import type { Parts } from '../game/parts';
import type { Surprise } from './types';

/** Shots over a hill: some of the band have walked into a crowd of the dead. He can watch, slip by, take a side, or wait and pick over what is left. */
export class TheirFight implements Surprise {
  readonly id = 'fight';
  private done = false;
  private due = 0;
  enter(_: Parts, rng: Rng, dealt: boolean): void { this.done = !dealt; this.due = CONFIG.surprises.fightAfter * (0.8 + rng() * 0.9); }
  update(g: Parts, free: boolean, dt: number): boolean {
    if (this.done) return false;
    const { player: { position: p }, world, survivors, zombies } = g;
    this.due -= dt;
    if (this.due > 0 || !free || world.shelters.near(p.x, p.z, 60) || g.player.down) return false;
    this.due = 6;
    const homes = world.shelters.list.filter((s) => survivors.living(s) > 0);
    if (!homes.length) return false;
    // Ahead of him, on level dry ground, and out of sight to begin with.
    for (let t = 0; t < 16; t++) {
      const a = g.player.heading + (Math.random() - 0.5) * 2, d = 62 + Math.random() * 22, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, s = world.gen.sample(x, z);
      if (s.waterDepth > 0 || s.ice > 0 || world.shelters.near(x, z, 35) || Math.abs(world.gen.sample(x + 8, z).height - s.height) > 3 || (t < 11 && zombies.inView(x, z))) continue;
      this.done = true;
      for (let i = 0; i < 3; i++) {
        const b = (i / 3) * 6.28, one = survivors.post(`road.${i}`, homes[i % homes.length], { x: x + Math.sin(b) * 2.4, z: z + Math.cos(b) * 2.4 }, i);
        if (one) one.leaves = { x: x - Math.sin(a) * 25, z: z - Math.cos(a) * 25 };
      }
      // Already close about them when he first hears it.
      for (let i = 0; i < CONFIG.surprises.fightDead; i++) {
        const b = i * 0.9 + a, r = 14 + (i % 3) * 3, at = { x: x + Math.sin(b) * r, z: z + Math.cos(b) * r }, g0 = world.gen.sample(at.x, at.z);
        if (g0.waterDepth === 0 || g0.ice > 0) zombies.rise(at, { x, z }, 0);
      }
      g.flares.lay({ x: x + 1, y: s.height + 0.04, z: z + 1 });
      return true;
    }
    return false;
  }
  save() { return { done: this.done, due: this.due }; }
  load(s: { done: boolean; due: number }): void { this.done = s.done === true; this.due = Number(s.due) || 0; }
}
