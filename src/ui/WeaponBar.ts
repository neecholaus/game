import type { Keyed } from '../gear/Keys';

/** Something on the dial, and the number that brings it out. */
export interface Slot { id: Keyed; key: number }

/** Side views, muzzle or head to the left, in a box 64 wide and 18 high. A short one gives where it starts, `from`. */
export const SHAPES: Record<Slot['id'], { path: string; from?: number }> = {
  rifle: { path: 'M1 7H27V6H31V4H28V1.5H46V4H42V6H46L49 8L63 7.5V14.5L52 12.5L47 11.5L45 14.5H42.5L43 11H22L20 9H1Z' },
  shotgun: { path: 'M1 5H34V4H46L49 6L63 8V15.5L52 12L47 11L45 14.5H42.5L43 10.5H34V9.5H30V11.5H15V9.5H4V7.5H1Z' },
  pistol: { from: 35, path: 'M36 2.5H60V4L62 5.5L60 7.5L62.5 16.5H54.5L53 11.5H47.5V8.5H36Z' },
  machinegun: { path: 'M1 6H7V7H18V5.5H20V7H34V4H36V5.5H50V7H63.5V14.5L51 12L49.5 17H46L46.5 11.5H43V17.5H32V11.5H31V10.5H20V9.5H7V9H1Z' },
  bow: { path: 'M1 12.5L3 10.5C12 3 22 1.5 28 3.5H36C42 1.5 52 3 61 10.5L63 12.5L61.5 12.8C52 6.5 44 5 36 6.3H28C20 5 12 6.5 2.5 12.8ZM3 13.4H61V14.2H3Z' },
  axe: { path: 'M4 1.5C2 5 2 10 4 14C8 11.5 10.5 10.5 15 10.2V8.8H50L61 10.5L62.5 7L51 5.5H15V3.5C10.5 4.5 7.5 3.8 4 1.5Z' },
  molotov: { from: 26, path: 'M27 7.2L31 5.5L30 8L36 7.6H44C47 7.6 48 4 52 4H61C62.3 4 63 4.7 63 6V12C63 13.3 62.3 14 61 14H52C48 14 47 10.4 44 10.4H36L31 10.8Z' },
  flare: { from: 22, path: 'M33 7H59V6.4H63V12.6H59V12H33ZM31.6 8.2V10.8L23 9.5ZM30.6 6.9L25.4 3.6L29.2 7.6ZM30.6 12.1L25.4 15.4L29.2 11.4Z' },
};

/** The dial's shape, in pixels. Places are counted from the centre: 1 is the next weapon round. */
const DIAL = {
  /** How far up or down the first place is, and each one after it. */
  first: 40, next: 29,
  /** How many show above the centre and below it. */
  above: 1, below: 2,
  /** How far the middle of the rim stands out from its ends. */
  bulge: 16,
  /** Higher turns faster. */
  speed: 15,
};
const still = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * A dial of what he carries. Choosing a weapon turns it to the centre, which never moves, and the rest follow round.
 * Comes up with the rounds and goes away with them.
 */
export class WeaponBar {
  private root = document.createElement('div');
  private rows: HTMLElement[] = [];
  private listed = '';
  private left = 0;
  /** Which place is at the centre, in between two while turning, and how fast it is going. */
  private turn = 0;
  private spin = 0;
  /** 1 with the centre one in his hands, 0 with it put away. */
  private held = 0;
  private drawn = '';
  private second = -1;

  constructor(parent: HTMLElement) {
    this.root.className = 'weapons';
    parent.appendChild(this.root);
  }

  show(): void { this.left = 3.5; }
  get shown(): boolean { return this.left > 0; }

  update(slots: readonly Slot[], chosen: Slot['id'] | null, other: Slot['id'] | null, dt: number): void {
    const n = slots.length, at = slots.findIndex((s) => s.id === chosen), listed = slots.map((s) => s.id + s.key).join();
    if (listed !== this.listed) {
      this.root.innerHTML = slots.map(({ id, key }) => {
        const { path, from = 0 } = SHAPES[id], wide = 64 - from;
        return `<div><svg viewBox="${from} 0 ${wide} 18" style="--part:${wide / 64}" aria-hidden="true"><path d="${path}"/></svg><kbd>${key}</kbd></div>`;
      }).join('');
      this.rows = [...this.root.children] as HTMLElement[];
      this.listed = listed;
      this.turn = at < 0 ? Math.min(Math.round(this.turn), Math.max(0, n - 1)) : at;
      this.spin = 0;
      this.drawn = '';
    }
    // What his other hand has is marked too, wherever it is on the dial.
    const second = slots.findIndex((s) => s.id === other);
    if (second !== this.second) { this.second = second; this.drawn = ''; }
    this.left -= dt;
    this.root.style.opacity = this.left > 0 && n ? '1' : '0';
    if (!n) return;

    // With nothing in hand it rests where it was. Otherwise it goes the short way round.
    const goal = at < 0 ? Math.round(this.turn) : at, ahead = goal - this.turn, off = ahead - n * Math.round(ahead / n);
    if (still.matches) { this.turn = goal; this.spin = 0; this.held = at < 0 ? 0 : 1; } else {
      // A spring that settles without swinging past. `gap` is how far past the goal it is.
      const k = DIAL.speed, fade = Math.exp(-k * dt), gap = -off, pull = (this.spin + k * gap) * dt;
      this.turn += (gap + pull) * fade - gap;
      this.spin = (this.spin - k * pull) * fade;
      this.held += ((at < 0 ? 0 : 1) - this.held) * (1 - Math.exp(-14 * dt));
    }
    this.draw(n);
  }

  private draw(n: number): void {
    const now = `${this.turn.toFixed(3)} ${this.held.toFixed(2)}`;
    if (now === this.drawn) return;
    this.drawn = now;
    // Where the rim goes out of sight at the top, to come back in at the bottom.
    const top = -Math.min(DIAL.above, Math.floor((n - 1) / 2)) - 0.5, end = Math.min(top + n, DIAL.below + 0.5);
    this.rows.forEach((row, i) => {
      const place = i - this.turn, p = place - n * Math.floor((place - top) / n), away = Math.abs(p);
      const near = Math.max(0, 1 - away), big = near * near * (3 - 2 * near) * (0.35 + 0.65 * this.held);
      const y = Math.sign(p) * (Math.min(away, 1) * DIAL.first + Math.max(0, away - 1) * DIAL.next);
      const x = -DIAL.bulge * Math.max(0, 1 - (away * away) / 5);
      const edge = n > 1 ? Math.max(0, Math.min(1, 2 * Math.min(p - top, end - p))) : 1;
      row.style.transform = `translate(${x.toFixed(1)}px, calc(-50% + ${y.toFixed(1)}px))`;
      row.style.opacity = ((1 - 0.17 * Math.min(away, 2)) * edge).toFixed(2);
      row.style.setProperty('--big', big.toFixed(3));
      // Its number only fills in as it arrives, so that it can be read all the way round.
      const filled = i === this.second ? 1 : Math.max(0, near * this.held - 0.6) / 0.4;
      row.style.setProperty('--held', filled.toFixed(2));
      row.classList.toggle('held', filled > 0.4);
    });
  }
}
