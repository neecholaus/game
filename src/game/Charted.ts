import { CONFIG } from '../config';
import type { World } from '../world/World';

export interface Mark { x: number; z: number; label: string; kind: 'home' | 'shelter' | 'tower' | 'rescue' | 'machine' | 'kin' | 'goal' }

/** Which places he has come close enough to put on his map. */
export class Charted {
  private seen = new Set<number>();
  /** Marks from elsewhere in the story, such as the tower. */
  extra: () => Mark[] = () => [];
  onFind: (name: string) => void = () => {};

  reset(): void { this.seen.clear(); if (CONFIG.shelters.nearSpawn > 0) this.seen.add(0); }
  has(n: number): boolean { return this.seen.has(n); }

  update(world: World, x: number, z: number): void {
    world.shelters.list.forEach((s, i) => {
      if (s.plan.village || this.seen.has(i) || Math.hypot(s.plan.x - x, s.plan.z - z) > CONFIG.shelters.chartedFrom) return;
      this.seen.add(i);
      this.onFind(s.layout.name);
    });
  }

  marks(world: World): Mark[] {
    const own = [...this.seen].flatMap((i): Mark[] => { const s = world.shelters.list[i]; return s ? [{ x: s.plan.x, z: s.plan.z, label: i === 0 && CONFIG.shelters.nearSpawn > 0 ? 'Home' : s.layout.name.replace(/^An? /, ''), kind: i === 0 ? 'home' : 'shelter' }] : []; });
    return [...own, ...this.extra()];
  }

  save(): number[] { return [...this.seen]; }
  load(s: number[]): void { this.seen = new Set(s.map(Number)); }
}
