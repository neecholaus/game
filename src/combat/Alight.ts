import { Group, Vector3 } from 'three';
import { CONFIG } from '../config';
import { createFlame, dropFlame, setFlame, type Flame } from '../render/flame';
import type { Puffs } from '../render/Puffs';
import type { Foe } from './Foes';

interface Torch { left: number; age: number; passes: number; smoke: number; flames: Flame[] }
/** More than this many burning at once still burn, but without flames of their own. */
const SHOWN = 14;

/** Whoever has caught fire: how long they burn, what it does to them, and who they pass it on to. */
export class Alight {
  readonly group = new Group();
  onCatch: (who: Foe) => void = () => {};
  private burning = new Map<Foe, Torch>();
  private at = new Vector3(); private drift = new Vector3();

  has(who: Foe): boolean { return this.burning.has(who); }
  get count(): number { return this.burning.size; }
  clear(): void { for (const t of this.burning.values()) t.flames.forEach(dropFlame); this.burning.clear(); }

  set(who: Foe): void {
    if (!who.burn || !who.alive) return;
    const on = this.burning.get(who), { bodySeconds } = CONFIG.molotov;
    if (on) { on.left = Math.max(on.left, bodySeconds * 0.7); return; }
    const flames = this.burning.size < SHOWN ? [createFlame(0.62, 1.15, 0.22, 0.6), createFlame(0.5, 0.85, 0.24, 0.8)] : [];
    this.group.add(...flames);
    this.burning.set(who, { left: bodySeconds, age: 0, passes: 0.3, smoke: 0, flames });
    this.onCatch(who);
  }

  update(near: readonly Foe[], puffs: Puffs, dt: number): void {
    const c = CONFIG.molotov;
    for (const [who, t] of [...this.burning]) {
      t.age += dt;
      t.left -= dt;
      if (who.alive) who.burn!(dt / c.killsIn);
      // What has fallen goes on burning a little longer.
      if (t.left <= 0) { t.flames.forEach(dropFlame); this.burning.delete(who); continue; }
      const { x, y, z } = who.position, lies = who.alive ? null : who.wound ?? who.position, heat = Math.min(1, t.age * 4) * Math.min(1, t.left / 1.8);
      t.flames.forEach((f, i) => {
        if (lies) f.position.set(lies.x + (i - 0.5) * 0.35, y - 0.05, lies.z + (i - 0.5) * 0.2); else f.position.set(x, y + (who.middle * (i ? 1.05 : 0.45)), z);
        setFlame(f, heat, lies ? 0.75 : who.middle > 1 ? 1 : 0.7);
      });
      if ((t.smoke -= dt) <= 0) { t.smoke = 0.16; puffs.emit(this.at.set(x, y + who.middle * 1.4, z), this.drift.set((Math.random() - 0.3) * 0.6, 1.7 + Math.random(), (Math.random() - 0.5) * 0.6), 2, 0.4, 0.2 * heat, [0.05, 0.047, 0.045], -0.1); }
      if (!who.alive || (t.passes -= dt) > 0) continue;
      t.passes = 0.3;
      for (const o of near) if (o !== who && o.alive && !this.burning.has(o) && Math.hypot(o.position.x - x, o.position.z - z) < c.passesWithin && Math.random() < c.passes) this.set(o);
    }
  }
}
