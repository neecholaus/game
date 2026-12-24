/** Wounds darken and redden the edges of the view; collapsing closes it altogether. */
export class Vignette {
  private wound = document.createElement('div');
  private dark = document.createElement('div');

  constructor(parent: HTMLElement) {
    this.wound.className = 'wound';
    this.dark.className = 'dark';
    this.dark.textContent = 'You blacked out';
    parent.prepend(this.wound);
    parent.append(this.dark);
  }

  set health(h: number) { this.wound.style.opacity = String(Math.min(1, (1 - h) * 1.25)); }
  set closed(on: boolean) { this.dark.classList.toggle('on', on); }

  flash(): void {
    this.wound.classList.remove('hit');
    void this.wound.offsetWidth;
    this.wound.classList.add('hit');
  }
}
