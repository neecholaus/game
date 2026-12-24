import type { GearId } from '../gear/types';

/** Side views, muzzle or head to the left, in a box 64 wide and 18 high. */
const SHAPES: Record<GearId, { name: string; path: string }> = {
  rifle: { name: 'Rifle', path: 'M1 7H27V6H31V4H28V1.5H46V4H42V6H46L49 8L63 7.5V14.5L52 12.5L47 11.5L45 14.5H42.5L43 11H22L20 9H1Z' },
  shotgun: { name: 'Shotgun', path: 'M1 5H34V4H46L49 6L63 8V15.5L52 12L47 11L45 14.5H42.5L43 10.5H34V9.5H30V11.5H15V9.5H4V7.5H1Z' },
  pistol: { name: 'Pistol', path: 'M36 2.5H60V4L62 5.5L60 7.5L62.5 16.5H54.5L53 11.5H47.5V8.5H36Z' },
  axe: { name: 'Axe', path: 'M4 1.5C2 5 2 10 4 14C8 11.5 10.5 10.5 15 10.2V8.8H50L61 10.5L62.5 7L51 5.5H15V3.5C10.5 4.5 7.5 3.8 4 1.5Z' },
};

/** What he carries, the key that draws each, and which is in his hands. Comes up with the rounds and goes away with them. */
export class WeaponBar {
  private root = document.createElement('div');
  private last = '';
  private left = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'weapons';
    parent.appendChild(this.root);
  }

  show(): void { this.left = 3.5; }
  get shown(): boolean { return this.left > 0; }

  update(owned: readonly GearId[], chosen: GearId | null, dt: number): void {
    const now = `${owned.join()}|${chosen}`;
    if (now !== this.last) {
      this.root.innerHTML = owned.map((id, i) => `<div class="${id === chosen ? 'held' : ''}"><span>${SHAPES[id].name}</span><svg viewBox="0 0 64 18" aria-hidden="true"><path d="${SHAPES[id].path}"/></svg><kbd>${i + 1}</kbd></div>`).join('');
      this.last = now;
    }
    this.left -= dt;
    this.root.style.opacity = this.left > 0 && owned.length ? '1' : '0';
  }
}
