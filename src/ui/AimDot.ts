import { CONFIG } from '../config';

/** Marks the exact point the camera is aimed at, which is always the middle of the screen. */
export class AimDot {
  private root = document.createElement('div');

  constructor(parent: HTMLElement) {
    this.root.className = 'aim-dot';
    parent.appendChild(this.root);
  }

  update(visible: boolean): void {
    const { size, color } = CONFIG.aimDot;
    const style = this.root.style;
    style.width = style.height = `${size}px`;
    style.background = color;
    style.opacity = visible ? '1' : '0';
  }
}
