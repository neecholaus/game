/** The gears of whatever he is riding, low in the middle, with the one it is in lit. */
export class GearView {
  private root = document.createElement('div');
  private shown = '';

  constructor(parent: HTMLElement) { this.root.className = 'gears'; parent.append(this.root); }

  /** `gear` counts from 0. Null puts it away. */
  update(gear: number | null, of: number): void {
    const now = gear === null ? '' : `${gear}/${of}`;
    if (now === this.shown) return;
    this.shown = now;
    this.root.classList.toggle('on', gear !== null);
    if (gear !== null) this.root.innerHTML = Array.from({ length: of }, (_, i) => `<span${i === gear ? ' class="in"' : ''}>${i + 1}</span>`).join('');
  }
}
