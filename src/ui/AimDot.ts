import { CONFIG } from '../config';
import type { FirearmId } from '../gear/firearms';

/** Drawn in screen pixels about the middle. To give another gun its own, add it here. */
const RETICLES: Record<FirearmId, string> = {
  // The bead, and a ring for the spread of the shot.
  shotgun: '<circle r="9.5" stroke-dasharray="11.92 3" stroke-dashoffset="-1.5"/><circle class="solid" r="1.3"/>',
  // Iron sights: a post between two shoulders.
  pistol: '<path d="M-9 0H-4.5M4.5 0H9M0 4.5V8"/><circle class="solid" r="1.2"/>',
  // Four corners, about as wide as it scatters.
  machinegun: '<path d="M-8 -4.5V-8H-4.5M4.5 -8H8V-4.5M8 4.5V8H4.5M-4.5 8H-8V4.5"/><circle class="solid" r="1.1"/>',
  // A broken ring close about the dot.
  ar15: '<circle r="6" stroke-dasharray="5.4 4.02" stroke-dashoffset="-2"/><circle class="solid" r="1"/>',
};

const stencil = (marks: string): string => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="-13 -13 26 26" fill="none" stroke="#000" stroke-width="${CONFIG.aimDot.line}"><style>.solid{fill:#000;stroke:none}</style>${marks}</svg>`)}")`;

/**
 * Marks the exact point the camera is aimed at, which is always the middle of the screen: a dot, or the sights of a gun that is up and ready to fire.
 * Each is a small window that turns what lies behind it black where that is bright and white where it is dark. The browser does that as it
 * puts the page together. The game must never read the picture itself: it would have to stop until the graphics card had caught up.
 */
export class AimDot {
  private marks = new Map<FirearmId | null, HTMLElement>();
  private shown: FirearmId | null | undefined;
  private seen = false;

  constructor(parent: HTMLElement) {
    const { size, darkBelow } = CONFIG.aimDot, all: [FirearmId | null, string][] = [[null, `<circle class="solid" r="${size / 2}"/>`], ...(Object.entries(RETICLES) as [FirearmId, string][])];
    for (const [id, marks] of all) {
      const mark = document.createElement('div');
      mark.className = 'aim-dot';
      mark.style.setProperty('--lift', `${0.5 / darkBelow}`);
      this.cut(mark, marks);
      this.marks.set(id, mark);
      parent.append(mark);
    }
  }

  /** `gun` is the one ready to fire, if any. */
  update(visible: boolean, gun: FirearmId | null): void {
    if (gun === this.shown && visible === this.seen) return;
    this.shown = gun; this.seen = visible;
    for (const [id, mark] of this.marks) mark.classList.toggle('on', visible && id === gun);
  }

  private cut(mark: HTMLElement, marks: string): void { mark.style.maskImage = mark.style.webkitMaskImage = stencil(marks); }
}
