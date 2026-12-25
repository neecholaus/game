/** Open rings that run down from the top. To show another, add a line here, pass its level to `update`, and colour it in `style.css`. */
const SHOWN = {
  health: { low: 0.3 },
  warmth: { low: 0.3 },
  stamina: { low: 0 },
};
/** Below this a ring comes up by itself. */
const WORTH_SHOWING = 0.5;
type Vital = keyof typeof SHOWN;

/** How he is doing, at a glance. */
export class Vitals {
  private marks = {} as Record<Vital, { root: HTMLElement; level: SVGElement; last: number }>;

  constructor(parent: HTMLElement) {
    const stack = document.createElement('div');
    stack.className = 'vitals';
    for (const id of Object.keys(SHOWN) as Vital[]) {
      const root = document.createElement('div');
      root.className = `vital ${id}`;
      const ring = 'cx="17" cy="17" r="15" pathLength="100"';
      root.innerHTML = `<svg viewBox="0 0 34 34" aria-hidden="true"><circle ${ring}/><circle class="level" ${ring}/></svg>`;
      stack.append(root);
      this.marks[id] = { root, level: root.querySelector<SVGElement>('.level')!, last: -1 };
    }
    parent.append(stack);
  }

  /** Each from 0, empty, to 1, full. `asked` is whether he is checking what he has. */
  update(levels: Record<Vital, number>, asked: boolean): void {
    for (const id of Object.keys(SHOWN) as Vital[]) {
      this.marks[id].root.classList.toggle('on', asked || levels[id] < WORTH_SHOWING);
      const mark = this.marks[id], now = Math.ceil(levels[id] * 100);
      if (now === mark.last) continue;
      mark.last = now;
      mark.level.style.strokeDashoffset = String(100 - now);
      mark.root.classList.toggle('low', levels[id] < SHOWN[id].low);
    }
  }
}
