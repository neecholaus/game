/** The last thing seen in a run: how long it was, what ended it, and one key to begin again. */
export class EndScreen {
  private root = document.createElement('div');
  private since = 0;

  constructor(parent: HTMLElement, private name: (code: string) => string) {
    this.root.className = 'end';
    this.root.setAttribute('role', 'status');
    parent.append(this.root);
  }

  get shown(): boolean { return this.root.classList.contains('on'); }
  /** A moment's pause, so a key already held does not skip it. */
  get ready(): boolean { return this.shown && performance.now() - this.since > 1500; }

  show(title: string, lines: string[], aloft = false): void {
    this.root.classList.toggle('aloft', aloft);
    const line = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
    const hint = document.createElement('p');
    hint.className = 'again';
    hint.append(line('kbd', this.name('Enter')), 'Main menu');
    this.root.replaceChildren(line('h1', title), ...lines.map((t) => line('p', t)), hint);
    this.root.classList.add('on');
    this.since = performance.now();
  }
  hide(): void { this.root.classList.remove('on'); }
}

/** "2 days and 3 hours", from hours. */
export function span(hours: number): string {
  const h = Math.floor(hours), d = Math.floor(h / 24), rest = h % 24, say = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
  if (h < 1) return 'less than an hour';
  return [d && say(d, 'day'), rest && say(rest, 'hour')].filter(Boolean).join(' and ');
}
