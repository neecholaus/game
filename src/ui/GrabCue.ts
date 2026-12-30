import { Vector3, type PerspectiveCamera } from 'three';
import { clamp } from '../core/math';

/** Times each word is shown under the key. */
const TEACHES = 4;

/** The key that saves him, on the one that is coming for him or has him: a ring that closes, or one to fill. */
export class GrabCue {
  private root = document.createElement('div');
  private level: SVGElement;
  private key: HTMLElement;
  private word: HTMLElement;
  private at = new Vector3();
  /** How often each word has come up: after a few times the key alone says it. */
  private said = new Map<string, number>();
  private saying = '';

  constructor(parent: HTMLElement) {
    this.root.className = 'grab-cue';
    const ring = 'cx="32" cy="32" r="28" pathLength="100"';
    this.root.innerHTML = `<div><svg viewBox="0 0 64 64" aria-hidden="true"><circle ${ring}/><circle class="level" ${ring}/></svg><kbd></kbd></div><span></span>`;
    this.level = this.root.querySelector('.level')!;
    this.key = this.root.querySelector('kbd')!;
    this.word = this.root.querySelector('span')!;
    parent.append(this.root);
  }

  /** `share` is how much of the ring is left, or filled. `held` is whether it has him. */
  show(where: Vector3, camera: PerspectiveCamera, share: number, held: boolean, key: string, word: string): void {
    const p = this.at.copy(where).project(camera), behind = p.z > 1;
    // One he cannot see is shown low in the picture, on its own side.
    const x = behind ? clamp(-p.x, -0.55, 0.55) : clamp(p.x, -0.8, 0.8), y = behind ? -0.45 : clamp(p.y, -0.6, 0.7);
    this.root.style.left = `${(x * 0.5 + 0.5) * 100}%`;
    this.root.style.top = `${(0.5 - y * 0.5) * 100}%`;
    this.level.style.strokeDashoffset = `${100 - clamp(share) * 100}`;
    this.root.classList.toggle('held', held);
    if (this.key.textContent !== key) this.key.textContent = key;
    if (!this.root.classList.contains('on') || this.saying !== word) {
      this.saying = word;
      const times = (this.said.get(word) ?? 0) + 1;
      this.said.set(word, times);
      this.word.textContent = times > TEACHES ? '' : word;
    }
    this.root.classList.add('on');
  }
  /** A press has told. */
  beat(): void { this.key.animate?.([{ transform: 'scale(0.78)' }, { transform: 'scale(1)' }], { duration: 110, easing: 'ease-out' }); }
  hide(): void { this.root.classList.remove('on'); }
}
