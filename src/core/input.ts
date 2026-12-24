/** Without a captured cursor, resting this close to a side edge keeps the view turning. */
const EDGE = 0.07; // share of the window width
const EDGE_SPEED = 800; // pixels per second of pretend mouse movement

/** Keyboard and mouse state. Game code reads this and never touches DOM events. */
export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private wheel = 0;
  private look = { x: 0, y: 0 };
  private travelled = 0;
  private clicked = false;
  /** Right button held: look closer. */
  aiming = false;
  private mouseLook = false;
  /** Esc was pressed: leave the view alone until the next click. */
  private paused = false;
  /** Cursor position across the window from 0 to 1, or null when it is elsewhere. */
  private cursor: number | null = null;

  /** Told when the browser will not capture the cursor, and whether another click could help. */
  onCaptureRefused: (canRetry: boolean) => void = () => {};
  private instant = new Map<string, () => void>();

  constructor(private surface: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.target instanceof HTMLInputElement) return;
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      if (e.code === 'Escape' && this.mouseLook) this.paused = true;
      if (!e.repeat) {
        this.pressed.add(e.code);
        this.instant.get(e.code)?.();
      }
      this.held.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => { this.held.clear(); this.cursor = null; this.aiming = false; });
    // Mouse rather than pointer events, which stay silent when a second button joins the first.
    surface.addEventListener('mousedown', (e) => { if (e.button === 2) this.aiming = true; });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.aiming = false; });
    surface.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += e.deltaY;
    }, { passive: false });
    surface.addEventListener('pointerdown', (e) => {
      this.travelled = 0;
      if (!this.mouseLook) return surface.setPointerCapture(e.pointerId);
      // The click that takes the mouse back does not also swing.
      if (e.button === 0 && !this.paused) this.clicked = true;
      this.paused = false;
    });
    // Safari only grants capture from inside a finished click or a key press.
    surface.addEventListener('click', () => { if (this.mouseLook && !this.locked) this.lock(); });
    surface.addEventListener('pointerup', (e) => {
      // A press that hardly moved is a click; anything more was a drag.
      if (!this.mouseLook && e.button === 0 && this.travelled < 6) this.clicked = true;
    });
    surface.addEventListener('pointermove', (e) => {
      this.travelled += Math.abs(e.movementX) + Math.abs(e.movementY);
      this.cursor = e.clientX / innerWidth;
      if (!this.mouseLook || this.paused) return;
      this.look.x += e.movementX;
      this.look.y += e.movementY;
    });
    surface.addEventListener('pointerleave', () => { this.cursor = null; });
    document.addEventListener('pointerlockchange', () => {
      // Esc frees a captured cursor without sending a key press.
      if (!this.locked && this.mouseLook) this.paused = true;
      this.cursor = null;
    });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Free the cursor for a menu, or hand it back to the camera. */
  freeCursor(on: boolean): void {
    if (!this.mouseLook) return;
    this.paused = on;
    if (on && this.locked) document.exitPointerLock();
    if (!on) this.lock();
  }

  /** Run something during the key press itself, for features browsers only allow then. */
  onPress(code: string, action: () => void): void { this.instant.set(code, action); }

  /** Moving the mouse steers, no button needed. Esc frees the cursor; a click takes it back. */
  setMouseLook(on: boolean): void {
    this.mouseLook = on;
    this.paused = false;
    this.look = { x: 0, y: 0 };
    if (on) this.lock(); else if (this.locked) document.exitPointerLock();
  }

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

  /** Click, or hold Space to keep swinging. */
  get swing(): boolean {
    return this.clicked || this.held.has('Space') || this.pressed.has('Space');
  }

  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  takeWheel(): number { const w = this.wheel; this.wheel = 0; return w; }
  takeLook(dt: number): { x: number; y: number } {
    const l = this.look;
    this.look = { x: 0, y: 0 };
    // An uncaptured cursor runs out of window, so its sides keep the turn going.
    if (this.mouseLook && !this.paused && !this.locked && this.cursor !== null) {
      const push = Math.max(0, this.cursor - (1 - EDGE)) - Math.max(0, EDGE - this.cursor);
      l.x += Math.max(-1, Math.min(1, push / EDGE)) * EDGE_SPEED * dt;
    }
    return l;
  }

  endFrame(): void { this.pressed.clear(); this.clicked = false; }

  private get locked(): boolean { return document.pointerLockElement === this.surface; }

  private lock(): void {
    // Where this is refused, the view still follows the cursor over the page.
    const refused = (e: unknown) => {
      // An embedded page can be barred for good, which browsers report as the wrong document.
      if (this.mouseLook) this.onCaptureRefused((e as Error)?.name !== 'WrongDocumentError');
    };
    try { void Promise.resolve(this.surface.requestPointerLock()).catch(refused); } catch (e) { refused(e); }
  }
}
