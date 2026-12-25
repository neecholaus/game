import type { Keyed } from '../gear/Keys';
import { SHAPES } from './WeaponBar';

/** Something on the wheel. `rounds` is what is loaded and spare, or how many there are, to show in the middle. */
export interface Choice { id: Keyed | 'nothing'; rounds: string; held: boolean }

/** In pixels: the inside and outside of the ring, and how far the mouse goes before it counts. */
const RING = { inner: 104, outer: 208, gap: 2.5, slack: 26, reach: 90 };
const EMPTY = { path: 'M24 9A8 8 0 1 0 40 9A8 8 0 1 0 24 9ZM26 9A6 6 0 0 1 35.6 4.2L27.2 12.6A6 6 0 0 1 26 9ZM28.6 14A6 6 0 0 0 37 5.6Z', from: 20, wide: 24 };

/** Everything he carries in a ring about the middle of the screen, open for as long as its key is held. Letting go takes what the mouse has moved towards. */
export class WeaponWheel {
  private root = document.createElement('div');
  private list: Choice[] = [];
  private at = { x: 0, y: 0 };
  /** The one lit up. There always is one: it stays where it was while the mouse is near the middle. */
  private over = 0;
  open = false;

  constructor(parent: HTMLElement) {
    this.root.className = 'wheel';
    parent.appendChild(this.root);
    addEventListener('blur', () => this.cancel());
  }

  begin(list: Choice[]): void {
    this.list = list;
    this.at = { x: 0, y: 0 };
    this.open = true;
    this.draw();
    // It starts on what is in his hands, so letting go at once changes nothing.
    this.show(Math.max(0, list.findIndex((c) => c.held)));
    this.root.classList.add('open');
  }
  cancel(): void { this.open = false; this.root.classList.remove('open'); }
  /** Close it, and give back what was lit. */
  end(): Choice['id'] | null { const id = this.list[this.over]?.id ?? null; this.cancel(); return id; }

  /** How far the mouse has gone since the last frame, and any steps of its wheel. */
  steer(dx: number, dy: number, steps: number): void {
    const { at } = this, n = this.list.length;
    if (steps) {
      const next = (this.over + steps + n) % n, a = this.middle(next);
      at.x = Math.sin(a) * RING.reach; at.y = -Math.cos(a) * RING.reach;
      return this.show(next);
    }
    if (!dx && !dy) return;
    at.x += dx; at.y += dy;
    // Never far out, so turning back is as quick as setting off.
    const d = Math.hypot(at.x, at.y);
    if (d > RING.reach) { at.x *= RING.reach / d; at.y *= RING.reach / d; }
    const turn = (Math.atan2(at.x, -at.y) / (Math.PI * 2) + 1) % 1;
    if (d >= RING.slack) this.show(Math.round(turn * n) % n);
  }

  private middle(i: number): number { return (i / this.list.length) * Math.PI * 2; }

  private show(over: number): void {
    this.over = over;
    [...this.root.querySelectorAll('g')].forEach((g, i) => g.classList.toggle('over', i === over));
    this.root.querySelector('text')!.textContent = this.list[over]?.rounds ?? '';
  }

  private draw(): void {
    const n = this.list.length, half = Math.PI / Math.max(2, n), { inner, outer, gap } = RING, size = outer + 6;
    const p = (r: number, a: number) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
    const slices = this.list.map(({ id, held }, i) => {
      const a = this.middle(i), off = (r: number) => half - gap / r, wide = half > Math.PI / 2 ? 1 : 0;
      const { path, from = 0, width } = id === 'nothing' ? { ...EMPTY, width: EMPTY.wide } : { ...SHAPES[id], width: 64 - (SHAPES[id].from ?? 0) };
      const r = (inner + outer) / 2, scale = Math.min(1.25, (2 * r * Math.sin(Math.min(half, 1.2)) - 14) / 64), x = Math.sin(a) * r, y = -Math.cos(a) * r;
      return `<g class="${held ? 'held' : ''}"><path class="slice" d="M${p(inner, a - off(inner))}A${inner} ${inner} 0 ${wide} 1 ${p(inner, a + off(inner))}L${p(outer, a + off(outer))}A${outer} ${outer} 0 ${wide} 0 ${p(outer, a - off(outer))}Z"/>
        <path class="shape" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)}) translate(${-(from + width / 2)} -9)" fill-rule="evenodd" d="${path}"/></g>`;
    });
    this.root.innerHTML = `<svg viewBox="${-size} ${-size} ${size * 2} ${size * 2}" width="${size * 2}" height="${size * 2}" aria-hidden="true">${slices.join('')}<text text-anchor="middle" dy="0.35em"></text></svg>`;
  }
}
