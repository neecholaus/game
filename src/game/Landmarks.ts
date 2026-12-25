import { Group, type Sprite } from 'three';
import { CONFIG } from '../config';
import { smoothstep } from '../core/math';
import type { Landmark } from '../world/landmarks';
import { glow } from '../world/Tower';
import type { Mark } from './Charted';
import type { Does } from '../vehicles/Garage';
import type { Parts } from './parts';

/** The places worth the walk, once the world is standing: seen, marked on the map, and what comes when he gets there. */
export class Landmarks {
  readonly group = new Group();
  private lamp: Sprite = glow(0xff4a30);
  private seen = new Set<string>();
  private met = new Set<string>();
  private t = 0;
  private tolls = 0; private next = 0; private ringing: { x: number; z: number } | null = null;
  constructor(private g: Parts) { this.lamp.scale.setScalar(1.7); this.group.add(this.lamp); }
  private get all(): Landmark[] { return this.g.world.gen.landmarks; }
  reset(): void { this.seen.clear(); this.met.clear(); this.tolls = 0; }
  update(dt: number): void {
    const { g } = this, p = g.player.position;
    this.lamp.visible = false;
    this.toll(dt);
    for (const l of this.all) {
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (d > 420) continue;
      if (l.light) this.wink(l.light, d, dt);
      if (d < CONFIG.landmarks.seenFrom && !this.seen.has(l.id)) { this.seen.add(l.id); g.hud.notify(`${l.name}, marked on your map`); }
      if (l.id === 'plane' && d < 16 && !g.wolves.held && !this.met.has(l.id)) { this.met.add(l.id); if (!g.wolves.list.length) g.wolves.spawn(g.player, CONFIG.landmarks.wolves); }
    }
  }
  /** The beacon in the tail has not given up: a red wink, and a chirp for whoever is near. */
  private wink(light: { x: number; z: number; up: number }, d: number, dt: number): void {
    const before = this.t, every = CONFIG.landmarks.blink; this.t += dt;
    this.lamp.position.set(light.x, this.g.world.heightAt(light.x, light.z) + light.up, light.z);
    this.lamp.visible = this.t % every < 0.16;
    this.lamp.material.opacity = 1 - smoothstep(300, 420, d);
    if (Math.floor(before / every) !== Math.floor(this.t / every)) this.g.playAt('beacon', light, 0.5, 13);
  }
  /** Pull the rope once and it goes on swinging for a while by itself: time to be somewhere else. */
  actions(): Does[] {
    const { g } = this, p = g.player.position;
    return this.all.flatMap((l): Does[] => {
      const distance = l.bell ? Math.hypot(l.bell.x - p.x, l.bell.z - p.z) : 9;
      return distance < 1.3 && this.tolls <= 0 ? [{ key: 'G', code: 'KeyG', hint: 'Ring the bell', distance, run: () => { this.tolls = CONFIG.landmarks.tolls; this.next = 0.25; this.ringing = l.bell!; } }] : [];
    });
  }
  private toll(dt: number): void {
    if (this.tolls <= 0 || !this.ringing || (this.next -= dt) > 0) return;
    this.next = CONFIG.landmarks.tollEvery;
    this.g.playAt('bell', this.ringing, 0.5 + 0.7 * (this.tolls / CONFIG.landmarks.tolls), 45);
    this.g.senses.make('bell', this.ringing.x, this.ringing.z);
    this.tolls--;
  }
  marks(): Mark[] { return this.all.filter((l) => this.seen.has(l.id)).map((l) => ({ x: l.x, z: l.z, label: l.name.replace(/^An? /, ''), kind: 'shelter' })); }
  save() { return { seen: [...this.seen], met: [...this.met] }; }
  load(s: ReturnType<Landmarks['save']> | null): void { this.reset(); s?.seen.forEach((i) => this.seen.add(String(i))); s?.met.forEach((i) => this.met.add(String(i))); }
}
