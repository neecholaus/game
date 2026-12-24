import { CONFIG } from '../config';

/** Sleeping through the hours behind a dark screen. It decides when he wakes; `pass` makes the time go by. */
export class Rest {
  /** Let this many hours go by at once. */
  pass: (hours: number) => void = () => {};
  /** Why he should wake now, or null to sleep on. Asked often. */
  disturbed: () => string | null = () => null;
  onWake: (why: string | null) => void = () => {};
  private root = document.createElement('div');
  private left = 0;
  private since = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'sleep';
    this.root.setAttribute('role', 'status');
    parent.append(this.root);
  }

  get asleep(): boolean { return this.left > 0; }
  begin(hours = CONFIG.sleep.hours): void { this.left = hours; this.since = 0; this.root.textContent = ''; this.root.classList.add('on'); }
  wake(why: string | null): void {
    if (!this.asleep) return;
    this.left = 0;
    this.root.classList.remove('on');
    this.onWake(why);
  }
  /** `clock` is shown while he sleeps. */
  update(clock: string, dt: number): void {
    if (!this.asleep) return;
    // Let the screen go dark first.
    if ((this.since += dt) < 1) return;
    this.root.textContent = clock;
    const hours = Math.min(this.left, dt / CONFIG.sleep.secondsPerHour);
    this.pass(hours);
    const why = this.disturbed();
    if (why) return this.wake(why);
    if ((this.left -= hours) <= 1e-6) { this.left = 1e-9; this.wake(null); }
  }
}
