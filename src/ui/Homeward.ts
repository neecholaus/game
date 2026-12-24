import type { PerspectiveCamera } from 'three';
import { smoothstep } from '../core/math';

/** A small compass in the corner whose red pointer turns towards home. Straight up means dead ahead. It fades out once you are there. */
export class Homeward {
  private root = document.createElement('div');
  private arrow: SVGElement;

  constructor(parent: HTMLElement) {
    this.root.className = 'homeward';
    this.root.innerHTML = '<svg viewBox="-17 -17 34 34" aria-hidden="true"><path d="M0 -13L4 3L0 0.5L-4 3Z"/></svg>';
    this.arrow = this.root.querySelector('svg')!;
    parent.appendChild(this.root);
  }

  update(from: { x: number; z: number }, home: { x: number; z: number } | null, camera: PerspectiveCamera, asked: boolean): void {
    const dx = (home?.x ?? 0) - from.x, dz = (home?.z ?? 0) - from.z;
    const shown = home ? smoothstep(9, 22, Math.hypot(dx, dz)) : 0;
    this.root.style.opacity = String(asked ? shown : 0);
    if (!shown) return;
    // Only the camera's level bearing counts, however far it is tilted.
    const [rx, , rz] = camera.matrixWorld.elements;
    this.arrow.style.transform = `rotate(${Math.atan2(dx * rx + dz * rz, dx * rz - dz * rx)}rad)`;
  }
}
