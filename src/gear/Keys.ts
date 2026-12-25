import type { GearId } from './types';

/** Anything a number brings out. */
export type Keyed = GearId | 'flare' | 'molotov';

/** The number each thing starts with. Anything new needs one here. */
const USUAL: Record<Keyed, number> = { axe: 1, shotgun: 2, pistol: 3, rifle: 4, flare: 5, machinegun: 6, molotov: 7, bow: 8 };
const KEPT = 'blackfrost.keys';

/** Which number brings out what. The player's own choice, kept in the browser from one run to the next. */
export class Keys {
  onChange: () => void = () => {};
  private at = { ...USUAL };

  constructor() {
    try {
      const kept = JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Partial<Record<Keyed, number>>;
      // One at a time, so whatever was kept, no two end up sharing.
      for (const id of Object.keys(USUAL) as Keyed[]) if (kept[id] !== undefined) this.move(id, kept[id]!);
    } catch { /* the usual ones will do */ }
  }

  of(id: Keyed): number { return this.at[id]; }
  get usual(): boolean { return (Object.keys(USUAL) as Keyed[]).every((id) => this.at[id] === USUAL[id]); }

  /** Give something a number, 1 to 9. Whatever had it takes the old one. */
  set(id: Keyed, n: number): void { this.move(id, n); this.keep(); }
  reset(): void { this.at = { ...USUAL }; this.keep(); }

  private move(id: Keyed, n: number): void {
    if (!(id in USUAL) || !Number.isInteger(n) || n < 1 || n > 9) return;
    const other = (Object.keys(this.at) as Keyed[]).find((o) => this.at[o] === n);
    if (other) this.at[other] = this.at[id];
    this.at[id] = n;
  }
  private keep(): void { try { localStorage.setItem(KEPT, JSON.stringify(this.at)); } catch { /* it lasts until the page is closed */ } this.onChange(); }
}
