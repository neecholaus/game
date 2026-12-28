import type { PerspectiveCamera } from 'three';

interface Spot { x: number; z: number }

/** A small compass in the corner. The white line turns to north and the yellow one to where he is going; straight up means he is facing it. */
export class Compass {
  private root = document.createElement('div');
  private needle: SVGElement;
  private goal: SVGElement;
  private word = document.createElement('p');

  constructor(parent: HTMLElement) {
    this.root.className = 'compass';
    this.root.innerHTML = '<svg viewBox="-17 -17 34 34" aria-hidden="true"><path d="M0 0V-13.5"/><path class="goal" d="M0 0V-13.5"/></svg>';
    this.needle = this.root.querySelector('path')!;
    this.goal = this.root.querySelector('.goal')!;
    this.root.append(this.word);
    parent.appendChild(this.root);
  }

  /** `goal` is where he has to get to, if anywhere. With `name`, it is large in the middle of the picture and says what the yellow line is for. */
  update(camera: PerspectiveCamera, from: Spot, goal: Spot | null, name: string | null = null): void {
    this.root.classList.toggle('large', name !== null && goal !== null);
    if (name && goal) { const text = `${name}, ${Math.round(Math.hypot(goal.x - from.x, goal.z - from.z) / 10) * 10} m`; if (this.word.textContent !== text) this.word.textContent = text; }
    // Only the camera's level bearing counts, however far it is tilted. North is -Z.
    const [rx, , rz] = camera.matrixWorld.elements;
    const north = Math.atan2(-rz, rx);
    this.needle.style.transform = `rotate(${north}rad)`;
    this.goal.style.display = goal ? '' : 'none';
    if (goal) this.goal.style.transform = `rotate(${north + Math.atan2(goal.x - from.x, from.z - goal.z)}rad)`;
  }
}
