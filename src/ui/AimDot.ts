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
  // Three pins for near, further and far, and two marks that close on them as the string comes back.
  bow: '<circle class="solid" r="1.2"/><circle class="solid" cy="4.5" r="0.8"/><circle class="solid" cy="9" r="0.6"/><path style="transform:translateX(calc((1 - var(--pull, 0)) * -5px))" d="M-6 -3.5V3.5"/><path style="transform:translateX(calc((1 - var(--pull, 0)) * 5px))" d="M6 -3.5V3.5"/>',
  // Fine crosshairs, open in the middle.
  rifle: '<path d="M-12 0H-3.5M3.5 0H12M0 -12V-3.5M0 3.5V12"/><circle class="solid" r="0.8"/>',
};

/** Marks the exact point the camera is aimed at, which is always the middle of the screen: a dot, or the sights of a gun that is up and ready to fire. */
export class AimDot {
  private root = document.createElement('div');
  private marks = new Map<FirearmId | null, SVGElement>();
  private shown: FirearmId | null | undefined;
  private light = false;

  constructor(parent: HTMLElement) {
    this.root.className = 'aim-dot';
    const all: [FirearmId | null, string][] = [[null, `<circle class="solid" r="${CONFIG.aimDot.size / 2}"/>`], ...(Object.entries(RETICLES) as [FirearmId, string][])];
    this.root.innerHTML = all.map(([, marks]) => `<svg width="26" height="26" viewBox="-13 -13 26 26" stroke-width="${CONFIG.aimDot.line}" aria-hidden="true">${marks}</svg>`).join('');
    all.forEach(([id], i) => this.marks.set(id, this.root.children[i] as SVGElement));
    parent.appendChild(this.root);
  }

  /** `behind` is how bright the picture is there, 0 to 1. `gun` is the one ready to fire, if any. */
  update(visible: boolean, behind: number, gun: FirearmId | null, pull = 0): void {
    if (gun === 'bow') this.root.style.setProperty('--pull', pull.toFixed(2));
    const { color, onDark, darkBelow } = CONFIG.aimDot;
    // A little slack either way, so it never flickers on the edge.
    if (behind < darkBelow - 0.05) this.light = true; else if (behind > darkBelow + 0.05) this.light = false;
    this.root.style.color = this.light ? onDark : color;
    this.root.style.opacity = visible ? '1' : '0';
    if (gun === this.shown) return;
    this.shown = gun;
    for (const [id, mark] of this.marks) mark.classList.toggle('on', id === gun);
  }
}
