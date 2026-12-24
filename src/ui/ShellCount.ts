/** Small marks for what is in the gun: one apart for the chamber, then the tube. Shows only when it matters. */
export class ShellCount {
  private root = document.createElement('div');
  private last = '';
  private left = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'shells';
    parent.appendChild(this.root);
  }

  update(held: boolean, busy: boolean, chambered: boolean, tube: number, most: number, spare: number, dt: number): void {
    const now = `${chambered}${tube}${spare}${held}`;
    if (now !== this.last || busy) this.left = 3.5; else this.left -= dt;
    if (now !== this.last) {
      this.last = now;
      const mark = (full: boolean) => `<i class="${full ? 'full' : ''}"></i>`;
      this.root.innerHTML = `${mark(chambered)}<b></b>${Array.from({ length: most }, (_, i) => mark(i < tube)).join('')}<span>${spare}</span>`;
    }
    this.root.style.opacity = held && this.left > 0 ? '0.75' : '0';
  }
}
