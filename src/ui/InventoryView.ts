import type { Inventory } from '../items/Inventory';
import { ITEMS, type ItemId } from '../items/items';

/** The open pack: what is worn, held and stowed, with a button to drop each thing. */
export class InventoryView {
  onDrop: (what: ItemId | 'arms') => void = () => {};
  /** What is worn or in hand, as name and note. */
  gear: () => [string, string][] = () => [];
  /** How he is, in a few words. */
  state: () => string = () => '';
  private root = document.createElement('div');

  constructor(parent: HTMLElement, private bag: Inventory) {
    this.root.className = 'bag';
    parent.appendChild(this.root);
    this.root.addEventListener('click', (e) => {
      const what = (e.target as HTMLElement).closest('button')?.dataset.drop;
      if (what) this.onDrop(what as ItemId | 'arms');
    });
  }

  get open(): boolean { return this.root.classList.contains('open'); }

  toggle(): boolean {
    this.root.classList.toggle('open');
    this.render();
    return this.open;
  }

  render(): void {
    if (!this.open) return;
    const { bag } = this;
    const row = (name: string, note: string, drop?: string) =>
      `<li><span>${name}</span><em>${note}</em>${drop ? `<button data-drop="${drop}">Drop</button>` : ''}</li>`;
    const arms = bag.arms;
    const stowed = bag.list.map(({ id, count }) =>
      row(`${ITEMS[id].name}${count > 1 ? ` × ${count}` : ''}`, `${(ITEMS[id].weight * count).toFixed(1)} kg`, id)).join('');
    this.root.innerHTML = `
      <p class="state">${this.state()}</p>
      <ul>
        ${this.gear().map(([name, note]) => row(name, note)).join('')}
        ${bag.hasPack ? row('Backpack', 'worn') : ''}
        ${arms ? row(ITEMS[arms.id].name, 'in your arms', 'arms') : ''}
      </ul>
      <h2>${bag.hasPack ? 'In your pack' : 'In your pockets'}<em>${bag.weight.toFixed(1)} of ${bag.capacity} kg</em></h2>
      <div class="load"><i style="width:${Math.min(100, (bag.weight / bag.capacity) * 100)}%"></i></div>
      <ul>${stowed || '<li class="empty">Nothing yet</li>'}</ul>`;
  }
}
