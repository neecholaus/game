/** Each one is a small shape that drains from the top. To show another, add a line here and pass its level to `update`. */
const SHOWN = {
  health: { low: 0.3, path: 'M12 21C5 15.5 2.5 12 2.5 8.3A5 5 0 0 1 12 6A5 5 0 0 1 21.5 8.3C21.5 12 19 15.5 12 21Z' },
  warmth: { low: 0.3, path: 'M12.5 2C13 6.5 18.5 9 18.5 15A6.5 6.5 0 0 1 5.5 15C5.5 11.5 8 10 8.3 7C10 8 10.5 9.3 10.6 10.5C12.3 8.5 12.8 5 12.5 2Z' },
};
type Vital = keyof typeof SHOWN;

/** How he is doing, at a glance. */
export class Vitals {
  private marks = {} as Record<Vital, { root: HTMLElement; level: SVGPathElement; last: number }>;

  constructor(parent: HTMLElement) {
    const row = document.createElement('div');
    row.className = 'vitals';
    for (const id of Object.keys(SHOWN) as Vital[]) {
      const root = document.createElement('div'), { path } = SHOWN[id];
      root.className = `vital ${id}`;
      root.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="back" d="${path}"/><path class="level" d="${path}"/></svg>`;
      row.append(root);
      this.marks[id] = { root, level: root.querySelector<SVGPathElement>('.level')!, last: -1 };
    }
    parent.append(row);
  }

  /** Each from 0, empty, to 1, full. */
  update(levels: Record<Vital, number>): void {
    for (const id of Object.keys(SHOWN) as Vital[]) {
      const mark = this.marks[id], now = Math.ceil(levels[id] * 100);
      if (now === mark.last) continue;
      mark.last = now;
      mark.level.style.clipPath = `inset(${100 - now}% 0 0 0)`;
      mark.root.classList.toggle('low', levels[id] < SHOWN[id].low);
    }
  }
}
