import type { Inventory } from '../items/Inventory';
import type { Keyed, Keys } from '../gear/Keys';
import { ITEMS, type ItemId } from '../items/items';

/** The open pack: what is worn, held and stowed, with a button to drop each thing. */
export class InventoryView {
  onDrop: (what: ItemId | 'arms') => void = () => {};
  /** What is worn or in hand, with its name and a note. */
  gear: () => [Keyed, string, string][] = () => [];
  /** How he is, in a few words. */
  state: () => string = () => '';
  /** Set while a chest is open: what is in it. */
  store: { list: () => { id: ItemId; count: number }[]; put: (id: ItemId) => void; take: (id: ItemId) => void } | null = null;
  onEat: () => void = () => {};
  /** What could be made here and now, and from what. */
  makes: (from: ItemId) => { text: string; run: () => void } | null = () => null;
  /** Whose number is about to be changed: the next one pressed is its own. */
  changing: Keyed | null = null;
  private root = document.createElement('div');

  constructor(parent: HTMLElement, private bag: Inventory, private keys: Keys) {
    this.root.className = 'bag';
    parent.appendChild(this.root);
    this.root.addEventListener('click', (e) => {
      const { drop, put, take, eat, make, number, usual } = (e.target as HTMLElement).closest('button')?.dataset ?? {};
      if (drop) this.onDrop(drop as ItemId | 'arms');
      if (put) this.store?.put(put as ItemId);
      if (take) this.store?.take(take as ItemId);
      if (eat) this.onEat();
      if (make) this.makes(make as ItemId)?.run();
      if (usual) { this.changing = null; this.keys.reset(); }
      if (number) this.pick(number as Keyed);
    });
    // Or drag one onto another, and they change places.
    const under = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('li[data-keyed]');
    let dragged: Keyed | null = null;
    this.root.addEventListener('dragstart', (e) => { dragged = (under(e)?.dataset.keyed as Keyed) ?? null; if (dragged && e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragged); } });
    this.root.addEventListener('dragover', (e) => { const li = under(e); this.mark(dragged && li?.dataset.keyed !== dragged ? li : null); if (dragged && li) e.preventDefault(); });
    this.root.addEventListener('drop', (e) => { const to = under(e)?.dataset.keyed as Keyed | undefined; e.preventDefault(); if (dragged && to && to !== dragged) { this.changing = null; this.keys.set(dragged, this.keys.of(to)); } });
    this.root.addEventListener('dragend', () => { dragged = null; this.mark(null); });
  }

  private mark(over: HTMLElement | null): void { for (const li of this.root.querySelectorAll('li.over')) if (li !== over) li.classList.remove('over'); over?.classList.add('over'); }

  /** A click on a number: the first waits for a new one, and a second on another swaps the two. */
  private pick(id: Keyed): void {
    const first = this.changing;
    this.changing = first ? null : id;
    if (first && first !== id) this.keys.set(first, this.keys.of(id)); else this.render();
  }
  /** The number pressed while one was waiting. */
  give(n: number): void { const id = this.changing; this.changing = null; if (id) this.keys.set(id, n); }

  get open(): boolean { return this.root.classList.contains('open'); }

  /** Show a chest's contents beside the pack, or go back to the pack alone. */
  setStore(store: InventoryView['store']): void { this.changing = null; this.store = store; this.root.classList.toggle('open', store !== null); this.render(); }

  toggle(): boolean {
    this.changing = null;
    this.root.classList.toggle('open');
    this.render();
    return this.open;
  }

  render(): void {
    if (!this.open) return;
    const { bag, keys, changing } = this;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.number;
    const button = (does: string, id: string, text: string) => `<button data-${does}="${id}">${text}</button>`;
    const badge = (id: Keyed) => `<button class="number${changing === id ? ' on' : ''}" data-number="${id}" aria-label="Change number ${keys.of(id)}" aria-pressed="${changing === id}">${changing === id ? '?' : keys.of(id)}</button>`;
    const row = (name: string, note: string, buttons = '', id: Keyed | null = null) => `<li${id ? ` data-keyed="${id}" draggable="true"` : ''}>${id ? badge(id) : ''}<span>${name}</span><em>${note}</em>${buttons}</li>`;
    const line = ({ id, count }: { id: ItemId; count: number }, buttons: string, his = true) => row(`${ITEMS[id].name}${count > 1 ? ` × ${count}` : ''}`, `${(ITEMS[id].weight * count).toFixed(1)} kg`, buttons, his && (id === 'flare' || id === 'molotov') ? id : null);
    const arms = bag.arms;
    const stowed = bag.list.map((i) => line(i, (i.id === 'tin' ? button('eat', i.id, 'Eat') : '') + (this.makes(i.id) ? button('make', i.id, this.makes(i.id)!.text) : '') + (this.store ? button('put', i.id, 'Store') : button('drop', i.id, 'Drop')))).join('');
    const kept = this.store?.list().map((i) => line(i, button('take', i.id, 'Take'), false)).join('');
    const gear = this.gear().sort((a, b) => keys.of(a[0]) - keys.of(b[0]));
    this.root.innerHTML = `
      <p class="state">${this.state()}</p>
      <ul>
        ${gear.map(([id, name, note]) => row(name, note, '', id)).join('')}
        ${bag.hasPack ? row('Backpack', 'worn') : ''}
        ${arms ? row(ITEMS[arms.id].name, 'in your arms', button('drop', 'arms', 'Drop')) : ''}
      </ul>
      ${gear.length ? `<p class="hint">${changing ? 'Press a number from 1 to 9, or click another' : 'Click a number to change it, or drag one onto another'}${keys.usual ? '' : ' <button data-usual="1">Reset</button>'}</p>` : ''}
      <h2>${bag.hasPack ? 'In your pack' : 'In your pockets'}<em>${bag.weight.toFixed(1)} of ${bag.capacity} kg</em></h2>
      <div class="load"><i style="width:${Math.min(100, (bag.weight / bag.capacity) * 100)}%"></i></div>
      <ul>${stowed || '<li class="empty">Nothing yet</li>'}</ul>
      ${this.store ? `<h2>In the chest</h2><ul>${kept || '<li class="empty">Empty</li>'}</ul>` : ''}`;
    if (focused) this.root.querySelector<HTMLElement>(`[data-number="${focused}"]`)?.focus();
  }
}
