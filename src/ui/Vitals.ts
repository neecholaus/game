/** Open rings that run down from the top. To show another, add a line here, pass its level to `update`, and colour it in `style.css`. */
const SHOWN = {
  health: { low: 0.3, tells: 0.02 }, // `tells`: how much it must change, up or down, to come up for a moment
  warmth: { low: 0.3, tells: Infinity },
  stamina: { low: 0, tells: Infinity },
};
/** Seconds it stays up after a change. */
const STAYS = 2.5;
/** Below this a ring comes up by itself. */
const WORTH_SHOWING = 0.5;
type Vital = keyof typeof SHOWN;

/** How he is doing, at a glance. */
export class Vitals {
  private marks = {} as Record<Vital, { root: HTMLElement; level: SVGElement; last: number; /** Its level when it was last up, and seconds left of being up. */ was: number; left: number }>;

  constructor(parent: HTMLElement) {
    const stack = document.createElement('div');
    stack.className = 'vitals';
    for (const id of Object.keys(SHOWN) as Vital[]) {
      const root = document.createElement('div');
      root.className = `vital ${id}`;
      const ring = 'cx="17" cy="17" r="15" pathLength="100"';
      root.innerHTML = `<svg viewBox="0 0 34 34" aria-hidden="true"><circle ${ring}/><circle class="level" ${ring}/></svg>`;
      stack.append(root);
      this.marks[id] = { root, level: root.querySelector<SVGElement>('.level')!, last: -1, was: NaN, left: 0 };
    }
    parent.append(stack);
  }

  /** Each from 0, empty, to 1, full. `asked` is whether he is checking what he has. */
  update(levels: Record<Vital, number>, asked: boolean, dt: number): void {
    for (const id of Object.keys(SHOWN) as Vital[]) {
      const mark = this.marks[id], level = levels[id];
      // Slow changes add up, so bleeding and healing count as well as a bite.
      if (Math.abs(level - mark.was) > SHOWN[id].tells) { mark.left = STAYS; mark.was = level; } else if (Number.isNaN(mark.was)) mark.was = level;
      mark.left -= dt;
      mark.root.classList.toggle('on', asked || level < WORTH_SHOWING || mark.left > 0);
      const now = Math.ceil(levels[id] * 100);
      if (now === mark.last) continue;
      mark.last = now;
      mark.level.style.strokeDashoffset = String(100 - now);
      mark.root.classList.toggle('low', levels[id] < SHOWN[id].low);
    }
  }
}
