import { CONFIG } from '../config';

/** Marks the exact point the camera is aimed at, which is always the middle of the screen. */
export class AimDot {
  private root = document.createElement('div');

  constructor(parent: HTMLElement) {
    this.root.className = 'aim-dot';
    parent.appendChild(this.root);
  }

  private light = false;

  /** `behind` is how bright the picture is there, 0 to 1. */
  update(visible: boolean, behind: number): void {
    const { size, color, onDark, darkBelow } = CONFIG.aimDot;
    // A little slack either way, so it never flickers on the edge.
    if (behind < darkBelow - 0.05) this.light = true; else if (behind > darkBelow + 0.05) this.light = false;
    const style = this.root.style;
    style.width = style.height = `${size}px`;
    style.background = this.light ? onDark : color;
    style.opacity = visible ? '1' : '0';
  }
}
