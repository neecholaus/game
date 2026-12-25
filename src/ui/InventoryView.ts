import type { Inventory } from '../items/Inventory';
import { ITEMS, type ItemId } from '../items/items';

/** The open pack: what is worn, held and stowed, with a button to drop each thing. */
export class InventoryView {
  onDrop: (what: ItemId | 'arms') => void = () => {};
  /** What is worn or in hand, as name and note. */
  gear: () => [string, string][] = () => [];
  /** How he is, in a few words. */
  state: () => string = () => '';
  /** Set while a chest is open: what is in it. */
  store: { list: () => { id: ItemId; count: number }[]; put: (id: ItemId) => void; take: (id: ItemId) => void } | null = null;
  onEat: () => void = () => {};
  /** What could be made here and now, and from what. */
  makes: (from: ItemId) => { text: string; run: () => void } | null = () => null;
  private root = document.createElement('div');

  constructor(parent: HTMLElement, private bag: Inventory) {
    this.root.className = 'bag';
    parent.appendChild(this.root);
    this.root.addEventListener('click', (e) => {
      const { drop, put, take, eat, make } = (e.target as HTMLElement).closest('button')?.dataset ?? {};
      if (drop) this.onDrop(drop as ItemId | 'arms');
      if (put) this.store?.put(put as ItemId);
      if (take) this.store?.take(take as ItemId);
      if (eat) this.onEat();
      if (make) this.makes(make as ItemId)?.run();
    });
  }

  get open(): boolean { return this.root.classList.contains('open'); }

  /** Show a chest's contents beside the pack, or go back to the pack alone. */
  setStore(store: InventoryView['store']): void { this.store = store; this.root.classList.toggle('open', store !== null); this.render(); }

  toggle(): boolean {
    this.root.classList.toggle('open');
    this.render();
    return this.open;
  }

  render(): void {
    if (!this.open) return;
    const { bag } = this;
    const button = (does: string, id: string, text: string) => `<button data-${does}="${id}">${text}</button>`;
    const row = (name: string, note: string, buttons = '') => `<li><span>${name}</span><em>${note}</em>${buttons}</li>`;
    const line = ({ id, count }: { id: ItemId; count: number }, buttons: string) => row(`${ITEMS[id].name}${count > 1 ? ` × ${count}` : ''}`, `${(ITEMS[id].weight * count).toFixed(1)} kg`, buttons);
    const arms = bag.arms;
    const stowed = bag.list.map((i) => line(i, (i.id === 'tin' ? button('eat', i.id, 'Eat') : '') + (this.makes(i.id) ? button('make', i.id, this.makes(i.id)!.text) : '') + (this.store ? button('put', i.id, 'Store') : button('drop', i.id, 'Drop')))).join('');
    const kept = this.store?.list().map((i) => line(i, button('take', i.id, 'Take'))).join('');
    this.root.innerHTML = `
      <p class="state">${this.state()}</p>
      <ul>
        ${this.gear().map(([name, note]) => row(name, note)).join('')}
        ${bag.hasPack ? row('Backpack', 'worn') : ''}
        ${arms ? row(ITEMS[arms.id].name, 'in your arms', button('drop', 'arms', 'Drop')) : ''}
      </ul>
      <h2>${bag.hasPack ? 'In your pack' : 'In your pockets'}<em>${bag.weight.toFixed(1)} of ${bag.capacity} kg</em></h2>
      <div class="load"><i style="width:${Math.min(100, (bag.weight / bag.capacity) * 100)}%"></i></div>
      <ul>${stowed || '<li class="empty">Nothing yet</li>'}</ul>
      ${this.store ? `<h2>In the chest</h2><ul>${kept || '<li class="empty">Empty</li>'}</ul>` : ''}`;
  }
}
