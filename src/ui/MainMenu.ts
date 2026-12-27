/** What the game opens on, over the helicopter flying through the storm. Add another entry to `choices` to put it on the list. */
export class MainMenu {
  private root = document.createElement('div');
  private first: HTMLButtonElement | null = null;

  constructor(private parent: HTMLElement, choices: [text: string, run: () => void][]) {
    this.root.className = 'main-menu';
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', 'Main menu');
    for (const [text, run] of choices) {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
      b.addEventListener('click', () => { if (this.open) run(); });
      nav.append(b);
      this.first ??= b;
    }
    this.root.append(Object.assign(document.createElement('h1'), { textContent: 'Blackfrost' }), nav);
    parent.append(this.root);
  }

  get open(): boolean { return this.root.classList.contains('on'); }
  show(on: boolean): void {
    this.root.classList.toggle('on', on);
    this.parent.classList.toggle('at-menu', on);
    if (on) this.first?.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur();
  }
}
