import { CONFIG } from '../config';
import { ITEMS, type ItemId } from './items';

/** What the player has on them. Knows nothing about the world or the screen. */
export class Inventory {
  onChange: () => void = () => {};
  private stowed = new Map<ItemId, number>();
  private pack = false;
  private inArms: { id: ItemId; scale: number; variant: number } | null = null;

  get hasPack(): boolean { return this.pack; }
  get arms() { return this.inArms; }
  get capacity(): number { return this.pack ? CONFIG.inventory.pack : CONFIG.inventory.pockets; }
  get weight(): number { return [...this.stowed].reduce((sum, [id, n]) => sum + ITEMS[id].weight * n, 0); }
  get list(): { id: ItemId; count: number }[] { return [...this.stowed].map(([id, count]) => ({ id, count })); }

  fits(id: ItemId): boolean { return ITEMS[id].stows && this.weight + ITEMS[id].weight <= this.capacity + 1e-6; }

  count(id: ItemId): number { return this.stowed.get(id) ?? 0; }

  /** `cram` gets it in however full the pack is. */
  stow(id: ItemId, count = 1, cram = false): boolean {
    if (!cram && !this.fits(id)) return false;
    this.stowed.set(id, this.count(id) + count);
    this.onChange();
    return true;
  }

  take(id: ItemId): boolean {
    const n = this.stowed.get(id) ?? 0;
    if (n === 0) return false;
    if (n === 1) this.stowed.delete(id); else this.stowed.set(id, n - 1);
    this.onChange();
    return true;
  }

  hold(item: { id: ItemId; scale: number; variant: number } | null): void {
    this.inArms = item;
    this.onChange();
  }

  wearPack(on: boolean): void {
    this.pack = on;
    this.onChange();
  }

  save() { return { stowed: [...this.stowed], pack: this.pack, arms: this.inArms }; }
  load(s: ReturnType<Inventory['save']>): void {
    this.stowed = new Map(s.stowed.filter(([id, n]) => id in ITEMS && n > 0));
    this.pack = s.pack;
    this.hold(s.arms);
  }

  clear(): void {
    this.stowed.clear();
    this.inArms = null;
    this.pack = false;
    this.onChange();
  }
}
