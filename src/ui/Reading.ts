/** Words on a scrap of paper or over a radio, one line at a time, for as long as they take to read. */
export class Reading {
  private root = document.createElement('div');
  private queue: string[] = [];
  private left = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'reading';
    this.root.setAttribute('role', 'status');
    parent.appendChild(this.root);
  }

  /** Replaces whatever was being said. */
  say(...lines: string[]): void { this.queue = lines.filter(Boolean); this.next(); }
  clear(): void { this.queue = []; this.next(); }

  update(dt: number): void { if (this.left > 0 && (this.left -= dt) <= 0) this.next(); }

  private next(): void {
    const line = this.queue.shift();
    this.root.classList.toggle('on', line !== undefined);
    if (line === undefined) { this.left = 0; return; }
    this.root.textContent = line;
    this.left = 2.2 + line.length * 0.06;
  }
}
