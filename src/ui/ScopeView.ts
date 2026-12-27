import { CONFIG } from '../config';
import { lerp, smoothstep } from '../core/math';

/** What is seen through a rifle scope: a bright round picture in the dark, with fine crosshairs. */
export class ScopeView {
  private root = document.createElement('div');

  constructor(parent: HTMLElement) {
    this.root.className = 'scope';
    this.root.innerHTML = '<svg viewBox="-100 -100 200 200" aria-hidden="true"><g fill="none" stroke="#0a0b0d"><path stroke-width="1.6" d="M-100 0H-34M34 0H100M0 34V100M0 -100V-34"/><path stroke-width="0.35" d="M-34 0H34M0 -34V34"/><path stroke-width="0.5" d="M-3 9H3M-2.2 18H2.2M-1.5 27H1.5"/></g></svg>';
    parent.appendChild(this.root);
  }

  /** 0 away from the eye, 1 looking through. */
  update(shown: number): void {
    // The tube closes in from outside the picture as he comes up to it.
    const k = smoothstep(CONFIG.scope.meets - 0.42, 1, shown);
    this.root.style.visibility = k > 0 ? 'visible' : 'hidden';
    this.root.style.opacity = String(Math.min(1, k * 2.5));
    this.root.style.transform = `scale(${lerp(2.6, 1, k)})`;
  }
}
