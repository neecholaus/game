/** Wounds darken and redden the edges of the view. */
export class Vignette {
  private wound = document.createElement('div');

  constructor(parent: HTMLElement) {
    this.wound.className = 'wound';
    parent.prepend(this.wound);
  }

  set health(h: number) { this.wound.style.opacity = String(Math.min(1, (1 - h) * 1.25)); }

  flash(): void {
    this.wound.classList.remove('hit');
    void this.wound.offsetWidth;
    this.wound.classList.add('hit');
  }
}
