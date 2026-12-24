import type { PerspectiveCamera } from 'three';

/** A small compass in the corner whose fine line turns towards home. Straight up means dead ahead. */
export class Homeward {
  private root = document.createElement('div');
  private arrow: SVGElement;

  constructor(parent: HTMLElement) {
    this.root.className = 'homeward';
    this.root.innerHTML = '<svg viewBox="-17 -17 34 34" aria-hidden="true"><path d="M0 0V-13.5"/></svg>';
    this.arrow = this.root.querySelector('svg')!;
    parent.appendChild(this.root);
  }

  update(from: { x: number; z: number }, home: { x: number; z: number } | null, camera: PerspectiveCamera): void {
    const dx = (home?.x ?? 0) - from.x, dz = (home?.z ?? 0) - from.z;
    this.root.style.opacity = home ? '1' : '0';
    if (!home) return;
    // Only the camera's level bearing counts, however far it is tilted.
    const [rx, , rz] = camera.matrixWorld.elements;
    this.arrow.style.transform = `rotate(${Math.atan2(dx * rx + dz * rz, dx * rz - dz * rx)}rad)`;
  }
}
