import type { PerspectiveCamera } from 'three';

/** A small compass in the corner whose fine line turns to north. Straight up means he is facing it. */
export class Compass {
  private root = document.createElement('div');
  private needle: SVGElement;

  constructor(parent: HTMLElement) {
    this.root.className = 'compass';
    this.root.innerHTML = '<svg viewBox="-17 -17 34 34" aria-hidden="true"><path d="M0 0V-13.5"/></svg>';
    this.needle = this.root.querySelector('svg')!;
    parent.appendChild(this.root);
  }

  update(camera: PerspectiveCamera): void {
    // Only the camera's level bearing counts, however far it is tilted. North is -Z.
    const [rx, , rz] = camera.matrixWorld.elements;
    this.needle.style.transform = `rotate(${Math.atan2(-rz, rx)}rad)`;
  }
}
