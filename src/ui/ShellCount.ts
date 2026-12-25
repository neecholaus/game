import type { ItemId } from '../items/items';

/** The outline of one round standing on its base, in a box this wide and 16 high. */
const ROUNDS: Partial<Record<ItemId, { wide: number; path: string }>> = {
  shells: { wide: 6, path: 'M0.5 1.6Q0.5 0.5 1.6 0.5H4.4Q5.5 0.5 5.5 1.6V11.4H0.5ZM0 12.4H6V15.5H0Z' },
  bullets: { wide: 5, path: 'M0.5 8.2C0.5 5.6 1.4 4 2.5 4S4.5 5.6 4.5 8.2ZM0.5 9.2H4.5V15.5H0.5Z' },
  belt: { wide: 3.4, path: 'M0.6 5C0.6 2.8 1.1 1.4 1.7 0.6S2.8 2.8 2.8 5ZM0.3 6H3.1V15.5H0.3Z' },
  arrow: { wide: 5, path: 'M2.5 0L4.2 3.4H3V10.5L4.8 11.8V15.5L2.5 14L0.2 15.5V11.8L2 10.5V3.4H0.8Z' },
  cartridges: { wide: 4.6, path: 'M1.1 4.6C1.1 2.4 1.7 0.8 2.3 0S3.5 2.4 3.5 4.6ZM1.1 5.5H3.5V6.6L4.4 8V15.5H0.2V8L1.1 6.6Z' },
};

/** Beyond this many, each mark stands for several rounds. */
const MOST = 20;

/** The rounds in the gun, drawn one by one, and how many are spare. Shows only when it matters. */
export class ShellCount {
  private root = document.createElement('div');
  private last = '';
  private left = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'shells';
    parent.appendChild(this.root);
  }

  /** Bring it up now, such as when he checks what he has. */
  show(): void { this.left = 3.5; }

  /** `ammo` is null with no gun in hand. The one in the chamber comes last, nearest the count. */
  update(ammo: ItemId | null, busy: boolean, chambered: boolean, stored: number, most: number, spare: number, dt: number): void {
    const now = `${ammo}${chambered}${stored}/${spare}`;
    if (now !== this.last || busy) this.left = 3.5; else this.left -= dt;
    if (now !== this.last && ammo) {
      const { wide, path } = ROUNDS[ammo] ?? ROUNDS.bullets!;
      const mark = (full: boolean) => `<svg class="${full ? 'full' : ''}" viewBox="0 0 ${wide} 16" style="width:${wide}px" aria-hidden="true"><path d="${path}"/></svg>`;
      this.root.innerHTML = `${Array.from({ length: Math.min(most, MOST) }, (_, i, n = Math.min(most, MOST)) => mark(i >= n - Math.ceil((stored / most) * n))).join('')}<b></b>${mark(chambered)}<span>${spare}</span>`;
      this.root.classList.toggle('dry', !chambered && !stored);
    }
    this.last = now;
    this.root.style.opacity = ammo && this.left > 0 ? '1' : '0';
  }
}
