/** Thin marks that run down from the right. To show another, add a line here, pass its level to `update`, and colour it in `style.css`. */
const SHOWN = {
  /** Cut in quarters, because rest only brings back what is left of the one he is in. */
  health: { low: 0.3 },
  warmth: { low: 0.3 },
};
type Vital = keyof typeof SHOWN;

/** How he is doing, at a glance. */
export class Vitals {
  private marks = {} as Record<Vital, { root: HTMLElement; level: HTMLElement; last: number }>;

  constructor(parent: HTMLElement) {
    const stack = document.createElement('div');
    stack.className = 'vitals';
    for (const id of Object.keys(SHOWN) as Vital[]) {
      const root = document.createElement('div'), level = document.createElement('i');
      root.className = `vital ${id}`;
      root.append(level);
      stack.append(root);
      this.marks[id] = { root, level, last: -1 };
    }
    parent.append(stack);
  }

  /** Each from 0, empty, to 1, full. */
  update(levels: Record<Vital, number>): void {
    for (const id of Object.keys(SHOWN) as Vital[]) {
      const mark = this.marks[id], now = Math.ceil(levels[id] * 100);
      if (now === mark.last) continue;
      mark.last = now;
      mark.level.style.width = `${now}%`;
      mark.root.classList.toggle('low', levels[id] < SHOWN[id].low);
    }
  }
}
