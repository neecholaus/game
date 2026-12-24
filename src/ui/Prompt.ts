/** A key hint for whatever can be done right here, such as picking something up. */
export class Prompt {
  private root = document.createElement('div');

  constructor(parent: HTMLElement) {
    this.root.className = 'prompt';
    parent.appendChild(this.root);
  }

  /** Pairs of key and what it does. Leave the key empty for a plain message. */
  show(...hints: [string, string][]): void {
    const html = hints.map(([key, text]) => `<span>${key && `<kbd>${key}</kbd>`}${text}</span>`).join('');
    if (this.root.innerHTML !== html) this.root.innerHTML = html;
    this.root.classList.add('open');
  }

  hide(): void { this.root.classList.remove('open'); }
}
