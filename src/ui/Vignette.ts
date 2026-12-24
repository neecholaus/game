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
  /** Words on the dark, if any. */
  set words(text: string) { this.dark.textContent = text; }
  set closed(on: boolean) { this.dark.classList.toggle('on', on); }

  flash(): void {
    this.wound.classList.remove('hit');
    void this.wound.offsetWidth;
    this.wound.classList.add('hit');
  }
}
