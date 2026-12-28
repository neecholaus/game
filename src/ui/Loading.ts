/** The ring in the corner while the page is still getting ready. It is in `index.html`, so it is there before any of this has loaded. */
export class Loading {
  private ring = document.getElementById('loading');
  private left = new Set<string>();

  /** Stay up until each of these is `done`. */
  constructor(...jobs: string[]) { this.left = new Set(jobs); }

  get over(): boolean { return !this.left.size; }

  done(job: string): void {
    if (!this.left.delete(job) || this.left.size) return;
    this.ring?.classList.add('over');
    setTimeout(() => this.ring?.remove(), 600);
  }
}
