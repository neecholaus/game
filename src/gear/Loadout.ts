import { GEAR } from './gear';
import type { GearId } from './types';

/** Always on key 1 once he has it. The rest follow in the order he finds them. */
const FIRST: GearId = 'axe';

/** What the player owns, what is wanted in hand, and how far along the change is. No looks in here. */
export class Loadout {
  onChange: () => void = () => {};
  /** Called as something leaves the back, and as it goes back there. */
  onSwap: (id: GearId, out: boolean) => void = () => {};
  readonly owned: GearId[] = [];
  /** The one he would hold with his hands free. */
  chosen: GearId | null = null;
  inHand: GearId | null = null;
  /** 0 on the back, 1 in hand. */
  drawn = 0;
  private idle = 0;

  has(id: GearId): boolean { return this.owned.includes(id); }
  /** Out, settled and usable. */
  get ready(): GearId | null { return this.drawn >= 1 && this.inHand === this.chosen ? this.inHand : null; }

  gain(id: GearId, hold = true): void {
    if (!this.has(id)) { if (id === FIRST) this.owned.unshift(id); else this.owned.push(id); }
    if (hold) this.chosen = id;
    this.onChange();
  }

  /** Pick by number. Choosing what is already out puts it away. */
  choose(slot: number): GearId | null {
    const id = this.owned[slot];
    if (!id) return null;
    this.chosen = this.chosen === id ? null : id;
    this.onChange();
    return id;
  }
  put(id: GearId | null): void { if (this.chosen !== id) { this.chosen = id; this.onChange(); } }

  save() { return { owned: [...this.owned], chosen: this.chosen }; }
  load(s: ReturnType<Loadout['save']>): void {
    this.clear();
    for (const id of s.owned) if (id in GEAR && !this.has(id)) { if (id === FIRST) this.owned.unshift(id); else this.owned.push(id); }
    this.chosen = s.chosen && this.has(s.chosen) ? s.chosen : null;
    this.onChange();
  }

  clear(): void {
    this.owned.length = 0;
    this.chosen = this.inHand = null;
    this.drawn = this.idle = 0;
    this.onChange();
  }

  /** `busy` hands put everything on the back until they are free again. */
  update(busy: boolean, dt: number): void {
    this.idle = busy ? 0.3 : Math.max(0, this.idle - dt);
    const target = this.idle > 0 ? null : this.chosen;
    if (this.inHand !== target && this.inHand) {
      const before = this.drawn;
      // Hands that are needed at once put it away faster.
      this.drawn = Math.max(0, before - dt / (GEAR[this.inHand].drawSeconds * (busy ? 0.55 : 0.8)));
      if (before > 0.45 && this.drawn <= 0.45) this.onSwap(this.inHand, false);
      if (this.drawn > 0) return;
      this.inHand = null;
    }
    if (!target) return;
    this.inHand = target;
    const before = this.drawn;
    this.drawn = Math.min(1, before + dt / GEAR[target].drawSeconds);
    if (before < 0.4 && this.drawn >= 0.4) this.onSwap(target, true);
  }
}
