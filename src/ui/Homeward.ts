import type { PerspectiveCamera } from 'three';
import { smoothstep } from '../core/math';

/** A small compass in the corner whose arrow turns towards home. Straight up means dead ahead. It fades out once you are there. */
export class Homeward {
  private root = document.createElement('div');
  private arrow: SVGElement;

  constructor(parent: HTMLElement) {
    this.root.className = 'homeward';
    this.root.innerHTML = `<svg class="dial" viewBox="-20 -20 40 40" aria-hidden="true"><path d="M0 -19.5V-14M19.5 0H17M-19.5 0H-17M0 19.5V17"/></svg>
      <svg viewBox="-20 -20 40 40" aria-hidden="true"><path class="needle" d="M0 -13L2.6 0H-2.6Z"/><path class="tail" d="M0 11L2.6 0H-2.6Z"/></svg>`;
    this.arrow = this.root.querySelector('svg:last-child')!;
    parent.appendChild(this.root);
  }

  update(from: { x: number; z: number }, home: { x: number; z: number } | null, camera: PerspectiveCamera): void {
    const dx = (home?.x ?? 0) - from.x, dz = (home?.z ?? 0) - from.z;
    const shown = home ? smoothstep(9, 22, Math.hypot(dx, dz)) : 0;
    this.root.style.opacity = String(shown);
    if (!shown) return;
    // Only the camera's level bearing counts, however far it is tilted.
    const [rx, , rz] = camera.matrixWorld.elements;
    this.arrow.style.transform = `rotate(${Math.atan2(dx * rx + dz * rz, dx * rz - dz * rx)}rad)`;
  }
}
