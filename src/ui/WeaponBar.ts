import type { GearId } from '../gear/types';

/** Side views, muzzle or head to the left, in a box 64 wide and 18 high. A short one gives where it starts, `from`. */
const SHAPES: Record<GearId, { name: string; path: string; from?: number }> = {
  rifle: { name: 'Rifle', path: 'M1 7H27V6H31V4H28V1.5H46V4H42V6H46L49 8L63 7.5V14.5L52 12.5L47 11.5L45 14.5H42.5L43 11H22L20 9H1Z' },
  shotgun: { name: 'Shotgun', path: 'M1 5H34V4H46L49 6L63 8V15.5L52 12L47 11L45 14.5H42.5L43 10.5H34V9.5H30V11.5H15V9.5H4V7.5H1Z' },
  pistol: { name: 'Pistol', from: 35, path: 'M36 2.5H60V4L62 5.5L60 7.5L62.5 16.5H54.5L53 11.5H47.5V8.5H36Z' },
  axe: { name: 'Axe', path: 'M4 1.5C2 5 2 10 4 14C8 11.5 10.5 10.5 15 10.2V8.8H50L61 10.5L62.5 7L51 5.5H15V3.5C10.5 4.5 7.5 3.8 4 1.5Z' },
};

/**
 * The chosen weapon, large, with its neighbours by number shrinking away above and below it.
 * Comes up with the rounds and goes away with them. Sizes for each step away are in `style.css`.
 */
export class WeaponBar {
  private root = document.createElement('div');
  private rows: HTMLElement[] = [];
  private listed = '';
  private left = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'weapons';
    parent.appendChild(this.root);
  }

  show(): void { this.left = 3.5; }
  get shown(): boolean { return this.left > 0; }

  update(owned: readonly GearId[], chosen: GearId | null, dt: number): void {
    const listed = owned.join();
    if (listed !== this.listed) {
      this.root.innerHTML = owned.map((id, i) => {
        const { name, path, from = 0 } = SHAPES[id], wide = 64 - from;
        return `<div><span>${name}</span><svg viewBox="${from} 0 ${wide} 18" style="--part:${wide / 64}" aria-hidden="true"><path d="${path}"/></svg><kbd>${i + 1}</kbd></div>`;
      }).join('');
      this.rows = [...this.root.children] as HTMLElement[];
      this.listed = listed;
    }
    // The rows stay put in the page, so that they grow and shrink as he changes from one to another.
    const at = chosen ? owned.indexOf(chosen) : -1;
    this.rows.forEach((row, i) => {
      const away = at < 0 ? '1' : String(Math.min(3, Math.abs(i - at)));
      if (row.dataset.away !== away) row.dataset.away = away;
    });
    this.left -= dt;
    this.root.style.opacity = this.left > 0 && owned.length ? '1' : '0';
  }
}
