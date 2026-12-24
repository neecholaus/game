import { ITEMS, type ItemId } from './items';
import type { Inventory } from './Inventory';

/** The chest at home. Holds as much as you like. */
export class Chest {
  onChange: () => void = () => {};
  private inside = new Map<ItemId, number>();
  constructor(private bag: Inventory) {}

  get list(): { id: ItemId; count: number }[] { return [...this.inside].map(([id, count]) => ({ id, count })); }
  /** Everything of one kind goes in. */
  store(id: ItemId): void {
    let n = 0;
    while (this.bag.take(id)) n++;
    if (n) this.inside.set(id, (this.inside.get(id) ?? 0) + n);
    this.onChange();
  }
  /** As much of one kind as there is room for comes out. Returns false if not even one would fit. */
  fetch(id: ItemId): boolean {
    let n = this.inside.get(id) ?? 0, got = 0;
    while (n > 0 && this.bag.stow(id)) { n--; got++; }
    if (n) this.inside.set(id, n); else this.inside.delete(id);
    this.onChange();
    return got > 0;
  }
  clear(): void { this.inside.clear(); this.onChange(); }
  save() { return [...this.inside]; }
  load(s: ReturnType<Chest['save']>): void { this.inside = new Map(s.filter(([id, n]) => id in ITEMS && n > 0)); this.onChange(); }
}
