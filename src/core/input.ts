/** Without a captured cursor, resting this close to a side edge keeps the view turning. */
const EDGE = 0.07; // share of the window width
const EDGE_SPEED = 800; // pixels per second of pretend mouse movement

/** Keyboard and mouse state. Game code reads this and never touches DOM events. */
export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private wheel = 0;
  private look = { x: 0, y: 0 };
  private clicked = false;
  /** Left button held: keep swinging. */
  private chopping = false;
  /** Right button held: look closer. */
  aiming = false;
  /** This page can never hold the cursor, so the view has to go by where it is over the page. */
  private barred = false;
  /** The mouse turns the view: only once it has been handed over, or a loose cursor would drag the view about. */
  private get steers(): boolean { return !this.paused && (this.locked || this.barred); }
  /** Still waiting for the first click. */
  get idle(): boolean { return this.waiting && !this.locked; }
  private waiting = true;
  /** Nothing clicked yet, or Esc was pressed: leave the view alone until the next click. */
  private paused = true;
  /** Cursor position across the window from 0 to 1, or null when it is elsewhere. */
  private cursor: number | null = null;

  /** Told when the browser will not capture the cursor, and whether another click could help. */
  onCaptureRefused: (canRetry: boolean) => void = () => {};
  /** The browser gave the cursor back without being asked, which is what Escape does. */
  onFreed: () => void = () => {};
  /** While on, nothing typed or clicked reaches the game. */
  asleep = false;
  /** While on, the mouse picks from a wheel, and neither turns the view nor strikes. */
  choosing = false;
  private nudge = { x: 0, y: 0 };
  private refusals = 0;
  private instant = new Map<string, () => void>();

  constructor(private surface: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || (e.target instanceof HTMLInputElement && !(this.asleep && e.code === 'Escape'))) return;
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Alt')) e.preventDefault();
      if (this.asleep && e.code !== 'Escape') return;
      if (!e.repeat) {
        this.pressed.add(e.code);
        this.instant.get(e.code)?.();
      }
      this.held.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => { this.held.clear(); this.cursor = null; this.aiming = this.chopping = false; });
    // Mouse rather than pointer events, which stay silent when a second button joins the first.
    surface.addEventListener('mousedown', (e) => {
      if (e.button === 2) this.aiming = true;
      // The click that takes the mouse back does not also swing.
      if (e.button === 0 && !this.paused) this.clicked = this.chopping = true;
      this.paused = this.waiting = false;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 2) this.aiming = false;
      if (e.button === 0) this.chopping = false;
    });
    surface.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += e.deltaY;
    }, { passive: false });
    // Safari only grants capture from inside a finished click or a key press.
    surface.addEventListener('click', () => { if (!this.locked) this.lock(); });
    surface.addEventListener('pointermove', (e) => {
      this.cursor = e.clientX / innerWidth;
      if (this.choosing) { this.nudge.x += e.movementX; this.nudge.y += e.movementY; return; }
      if (!this.steers) return;
      this.look.x += e.movementX;
      this.look.y += e.movementY;
    });
    surface.addEventListener('pointerleave', () => { this.cursor = null; });
    document.addEventListener('pointerlockchange', () => {
      // Esc frees a captured cursor without sending a key press.
      if (!this.locked && !this.paused) { this.paused = true; this.held.clear(); this.aiming = this.chopping = false; this.onFreed(); }
      if (this.locked) this.refusals = 0;
      this.cursor = null;
    });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Free the cursor for a menu, or hand it back to the camera. */
  freeCursor(on: boolean): void {
    this.paused = on;
    // Leaving a menu counts as the first click.
    if (!on) this.waiting = false;
    this.chopping = false;
    if (on && this.locked) document.exitPointerLock();
    if (!on) this.lock();
  }

  /** Run something during the key press itself, for features browsers only allow then. */
  onPress(code: string, action: () => void): void { this.instant.set(code, action); }

  /** Screen-relative movement: x is right, y is up. */
  get move(): { x: number; y: number } {
    const on = (...codes: string[]) => (codes.some((c) => this.held.has(c)) ? 1 : 0);
    const x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    const y = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    const len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len };
  }

  get running(): boolean {
    return this.held.has('ShiftLeft') || this.held.has('ShiftRight');
  }

  /** Click, or hold the button to keep swinging. */
  get swing(): boolean {
    return !this.choosing && (this.clicked || this.chopping);
  }

  /** The button went down just now, rather than being held. */
  get click(): boolean { return this.clicked && !this.choosing; }

  /** What to call a key in a hint. */
  label(code: string): string { return code.replace(/^(Key|Digit)/, ''); }

  isHeld(code: string): boolean { return this.held.has(code); }
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  /** Hand the mouse to a wheel, or back to the view. */
  choose(on: boolean): void { this.choosing = on; this.nudge = { x: 0, y: 0 }; if (on) this.chopping = false; }
  takeNudge(): { x: number; y: number } { const n = this.nudge; this.nudge = { x: 0, y: 0 }; return n; }
  /** As if a key had been pressed. */
  press(code: string): void { this.pressed.add(code); }

  /** The number key pressed just now, if any, so that nothing else answers to it. */
  takeNumber(): number | null {
    for (let n = 1; n <= 9; n++) if (this.pressed.delete(`Digit${n}`)) return n;
    return null;
  }

  takeWheel(): number { const w = this.wheel; this.wheel = 0; return w; }
  takeLook(dt: number): { x: number; y: number } {
    const l = this.look;
    this.look = { x: 0, y: 0 };
    // An uncaptured cursor runs out of window, so its sides keep the turn going.
    if (this.steers && !this.choosing && !this.locked && this.cursor !== null) {
      const push = Math.max(0, this.cursor - (1 - EDGE)) - Math.max(0, EDGE - this.cursor);
      l.x += Math.max(-1, Math.min(1, push / EDGE)) * EDGE_SPEED * dt;
    }
    return l;
  }

  endFrame(): void { this.pressed.clear(); this.clicked = false; }

  private get locked(): boolean { return document.pointerLockElement === this.surface; }

  private lock(): void {
    // Where this is refused for good, the view follows the cursor over the page instead.
    const refused = (e: unknown) => {
      // An embedded page can be barred for good, which browsers report as the wrong document.
      // Just after Escape the browser will not take it back for a second or so.
      if ((e as Error)?.name !== 'WrongDocumentError' && !this.paused && this.refusals++ < 4) return void setTimeout(() => { if (!this.paused && !this.locked) this.lock(); }, 420);
      this.refusals = 0;
      this.barred = (e as Error)?.name === 'WrongDocumentError';
      this.onCaptureRefused(!this.barred);
    };
    try { void Promise.resolve(this.surface.requestPointerLock()).catch(refused); } catch (e) { refused(e); }
  }
}
