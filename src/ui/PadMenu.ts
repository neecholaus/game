import { CONFIG } from '../config';
import type { Pad } from '../core/Pad';

/** Menus a controller can move about in, the topmost first. */
const OPEN = ['.main-menu.on', '.pause.on', '.bag.open'];
const press = (code: string, key = code) => { for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true })); };

/** Moves between the buttons of whichever menu is open with a stick or the cross, and presses them. */
export class PadMenu {
  /** Seconds until a direction held down goes on another step, and which it is. */
  private wait = 0;
  private going = '';
  private last: string | null = null;

  constructor(private pad: Pad) {}

  /** The menu a controller is in now, if any. */
  get root(): HTMLElement | null { for (const s of OPEN) { const el = document.querySelector<HTMLElement>(s); if (el) return el; } return null; }

  update(dt: number): void {
    const { pad, root } = this;
    if (pad.hit('START')) return press('Escape');
    if (!root) { this.last = null; return; }
    if (root.classList.contains('waiting')) { if (pad.hit('A') || pad.hit('B') || pad.hit('X') || pad.hit('Y')) press('Enter'); return; }
    if (pad.hit('B') || (root.classList.contains('bag') && pad.hit('RB'))) return press('Escape');
    const all = [...root.querySelectorAll<HTMLElement>('button, input')].filter((b) => b.offsetParent !== null && !(b as HTMLButtonElement).disabled);
    if (!all.length) return;
    let at = all.find((b) => b === document.activeElement) ?? all.find((b) => b.classList.contains('in-hand'));
    // The inventory is drawn afresh whenever it changes, so stay as near as can be to where he was.
    if (!at) { at = all[Math.min(all.length - 1, Number(this.last ?? 0))]; at.focus({ preventScroll: false }); }
    if (pad.hit('A') && at instanceof HTMLButtonElement) { this.last = `${all.indexOf(at)}`; at.click(); return; }
    // The right stick scrolls, and with only the one button so does everything.
    const long = pad.right.far > 0 || all.length === 1 ? this.long(at) : null;
    if (long) long.scrollTop += (pad.right.y + (all.length === 1 ? pad.steps().y : 0)) * CONFIG.pad.scrolls * dt;
    const { x, y } = pad.steps(), way = `${x},${y}`;
    const fresh = way !== this.going;
    this.going = way;
    if ((!x && !y) || (!fresh && (this.wait -= dt) > 0)) return;
    this.wait = fresh ? CONFIG.pad.menuFirst : CONFIG.pad.menuNext;
    if (x && at instanceof HTMLInputElement) { if (x > 0) at.stepUp(); else at.stepDown(); at.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const to = this.next(at, all, x, y);
    this.last = `${all.indexOf(to)}`;
    to.focus({ preventScroll: true });
    // The browser keeps this to itself while the window is not the one in front.
    if (!document.hasFocus()) to.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    to.scrollIntoView({ block: 'nearest' });
  }

  /** What it is in that is longer than there is room for. */
  private long(from: HTMLElement): HTMLElement | null {
    for (let el = from.parentElement; el; el = el.parentElement) if (el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
    return null;
  }

  /** The nearest that way, or round to the far end of a list. */
  private next(from: HTMLElement, all: HTMLElement[], x: number, y: number): HTMLElement {
    const mid = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left }; }, a = mid(from);
    let best: HTMLElement | null = null, least = Infinity;
    for (const b of all) {
      if (b === from) continue;
      const m = mid(b), along = x ? (m.x - a.x) * x : (m.y - a.y) * y, off = x ? Math.abs(m.y - a.y) : Math.abs(m.x - a.x);
      if (along < 4 || (x && off > 20)) continue;
      const score = along + off * (x ? 2 : 0.3);
      if (score < least) { least = score; best = b; }
    }
    if (best || x) return best ?? from;
    return y > 0 ? all[0] : all[all.length - 1];
  }
}
