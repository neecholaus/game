/** A key hint for whatever can be done right here, such as picking something up. */
export class Prompt {
  private root = document.createElement('div');

  constructor(parent: HTMLElement) {
    this.root.className = 'prompt';
    parent.appendChild(this.root);
  }

  show(key: string, text: string): void {
    const html = `${key && `<kbd>${key}</kbd>`}${text}`;
    if (this.root.innerHTML !== html) this.root.innerHTML = html;
    this.root.classList.add('open');
  }

  hide(): void { this.root.classList.remove('open'); }
}
