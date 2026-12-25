import { Group, type Sprite } from 'three';
import { CONFIG } from '../config';
import { smoothstep } from '../core/math';
import type { Landmark } from '../world/landmarks';
import { glow } from '../world/Tower';
import type { Mark } from './Charted';
import type { Parts } from './parts';

/** The places worth the walk, once the world is standing: seen, marked on the map, and what comes when he gets there. */
export class Landmarks {
  readonly group = new Group();
  private lamp: Sprite = glow(0xff4a30);
  private seen = new Set<string>();
  private met = new Set<string>();
  private t = 0;
  constructor(private g: Parts) { this.lamp.scale.setScalar(1.7); this.group.add(this.lamp); }
  private get all(): Landmark[] { return this.g.world.gen.landmarks; }
  reset(): void { this.seen.clear(); this.met.clear(); }
  update(dt: number): void {
    const { g } = this, p = g.player.position;
    this.lamp.visible = false;
    for (const l of this.all) {
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (d > 420) continue;
      // The beacon in the tail has not given up: a red wink, and a chirp for whoever is near.
      const before = this.t; this.t += dt;
      const beat = this.t % CONFIG.landmarks.blink, on = beat < 0.16;
      this.lamp.position.set(l.light.x, g.world.heightAt(l.light.x, l.light.z) + l.light.up, l.light.z);
      this.lamp.visible = on;
      this.lamp.material.opacity = 1 - smoothstep(300, 420, d);
      if (Math.floor(before / CONFIG.landmarks.blink) !== Math.floor(this.t / CONFIG.landmarks.blink)) g.playAt('beacon', l.light, 0.5, 13);
      if (d < CONFIG.landmarks.seenFrom && !this.seen.has(l.id)) { this.seen.add(l.id); g.hud.notify(`${l.name}, marked on your map`); }
      if (d < 16 && !g.wolves.held && !this.met.has(l.id)) { this.met.add(l.id); if (!g.wolves.list.length) g.wolves.spawn(g.player, CONFIG.landmarks.wolves); }
    }
  }
  marks(): Mark[] { return this.all.filter((l) => this.seen.has(l.id)).map((l) => ({ x: l.x, z: l.z, label: l.name.replace(/^An? /, ''), kind: 'shelter' })); }
  save() { return { seen: [...this.seen], met: [...this.met] }; }
  load(s: ReturnType<Landmarks['save']> | null): void { this.reset(); s?.seen.forEach((i) => this.seen.add(String(i))); s?.met.forEach((i) => this.met.add(String(i))); }
}
