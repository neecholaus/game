const SKULL = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="M8 .8c-3.7 0-6.4 2.5-6.4 6 0 2 .9 3.6 2.4 4.6v2.3c0 .7.5 1.2 1.2 1.2h1v-1.8h1.1v1.8h1.4v-1.8h1.1v1.8h1c.7 0 1.2-.5 1.2-1.2v-2.3c1.5-1 2.4-2.6 2.4-4.6 0-3.5-2.7-6-6.4-6ZM5.2 6a1.7 1.7 0 1 1 0 3.4A1.7 1.7 0 0 1 5.2 6Zm5.6 0a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4Z"/></svg>';

/** How many of the dead he has put down, small in the corner. It lights up for a moment with each. */
export class KillCount {
  n = 0;
  private root = document.createElement('div');
  private text = document.createElement('span');

  constructor(parent: HTMLElement) {
    this.root.className = 'kills';
    this.root.innerHTML = SKULL;
    this.root.append(this.text);
    parent.append(this.root);
    this.show();
  }
  add(): void { this.n++; this.show(); this.root.classList.remove('fresh'); void this.root.offsetWidth; this.root.classList.add('fresh'); }
  reset(): void { this.n = 0; this.show(); }
  private show(): void {
    this.text.textContent = String(this.n);
    this.root.setAttribute('aria-label', this.words);
    this.root.classList.toggle('none', this.n === 0);
    if (!this.n) this.root.classList.remove('fresh');
  }
  /** For the last words. */
  get words(): string { return `You killed ${this.n || 'no'} zombie${this.n === 1 ? '' : 's'}.`; }
  save(): number { return this.n; }
  load(n: number | null): void { this.n = Math.max(0, Math.floor(Number(n) || 0)); this.show(); }
}
