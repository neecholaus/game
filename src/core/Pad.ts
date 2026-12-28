import { CONFIG } from '../config';
import { liked } from './liked';
import { clamp } from './math';

/** Where each button is on a standard controller, by its place on an Xbox one. */
const AT = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;
export type PadButton = keyof typeof AT;

/** Which keys each button stands for. Change the layout here; hints and the list of controls follow it. */
const KEYS: Partial<Record<PadButton, string[]>> = {
  A: ['Space', 'Enter'], B: ['KeyC'], X: ['KeyF', 'KeyR'], Y: ['KeyG'], LB: ['AltLeft'], RB: ['Tab'],
  BACK: ['KeyM'], R3: ['KeyQ'], DOWN: ['KeyE'], LEFT: ['KeyH'], RIGHT: ['KeyX'],
};
/** One button with two uses: a tap, and holding it. */
const TWICE: Partial<Record<PadButton, [tap: string, hold: string]>> = { UP: ['KeyL', 'KeyT'] };
/** What a button does on a snowmobile instead, where the triggers are the throttle and the brake. */
const RIDING: Partial<Record<PadButton, string[]>> = { RT: ['KeyW'], LB: [], RB: [] };

const NAMES: Record<'xbox' | 'sony', Record<PadButton, string>> = {
  xbox: { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', BACK: 'View', START: 'Menu', L3: 'L3', R3: 'R3', UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' },
  sony: { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', BACK: 'Share', START: 'Options', L3: 'L3', R3: 'R3', UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' },
};

/** Take out the slack in the middle, and give back the way it points with 0 to 1 of push. */
function stick(x: number, y: number, dead: number): { x: number; y: number; far: number } {
  const d = Math.hypot(x, y), far = clamp((d - dead) / (0.95 - dead));
  return d < 1e-4 ? { x: 0, y: 0, far: 0 } : { x: (x / d) * far, y: (y / d) * far, far };
}

/** A controller, turned into the keys it stands for. Read once a frame. */
export class Pad {
  /** Keys held down by it, and those that have just gone down. */
  readonly held = new Set<string>();
  readonly pressed = new Set<string>();
  /** x is right, y is up, and how far it is pushed counts. */
  move = { x: 0, y: 0 };
  look = { x: 0, y: 0 };
  aim = false; fire = false;
  /** The trigger went down just now. */
  fired = false;
  running = false;
  /** Set from outside: on a snowmobile, and how much the view slows, 0 to 1, with something in his sights. */
  riding = false;
  slows = 0;
  connected = false;
  private now = new Array<number>(16).fill(0);
  private was = new Array<number>(16).fill(0);
  private since: Partial<Record<PadButton, number>> = {};
  private runs = false;
  private turning = 0;
  private kind: 'xbox' | 'sony' = 'xbox';
  private pad: Gamepad | null = null;

  /** Buttons only count as down again once let go, however the game was left. */
  hit(b: PadButton): boolean { return this.now[AT[b]] > 0.5 && this.was[AT[b]] <= 0.5; }
  down(b: PadButton): boolean { return this.now[AT[b]] > 0.5; }

  /** `live` is whether the keys go to the game, rather than a menu. True if it was touched at all. */
  poll(live: boolean, dt: number): boolean {
    const c = CONFIG.pad;
    this.pressed.clear(); this.held.clear(); this.fired = false;
    const pads = navigator.getGamepads?.() ?? [], pad = [...pads].filter((p): p is Gamepad => p !== null && p.connected && p.axes.length >= 4).sort((a, b) => b.timestamp - a.timestamp)[0] ?? null;
    this.pad = pad; this.connected = pad !== null;
    if (pad) this.kind = /054c|dualsense|dualshock|playstation|^wireless controller/i.test(pad.id) ? 'sony' : 'xbox';
    const before = this.was; this.was = this.now; this.now = before;
    for (let i = 0; i < 16; i++) this.now[i] = pad?.buttons[i]?.value ?? 0;
    const left = stick(pad?.axes[0] ?? 0, -(pad?.axes[1] ?? 0), c.dead), right = stick(pad?.axes[2] ?? 0, pad?.axes[3] ?? 0, c.dead);
    const used = left.far > 0.1 || right.far > 0.1 || this.now.some((v) => v > 0.5);
    this.move = { x: left.x, y: left.y };
    this.right = right;
    if (!live) { this.look = { x: 0, y: 0 }; this.move = { x: 0, y: 0 }; this.aim = this.fire = this.running = this.runs = false; this.since = {}; return used; }

    for (const b of Object.keys(AT) as PadButton[]) {
      const twice = TWICE[b];
      if (twice) {
        if (this.hit(b)) this.since[b] = 0;
        const t = this.since[b];
        if (t === undefined) continue;
        if (!this.down(b)) { this.pressed.add(twice[0]); delete this.since[b]; } else if ((this.since[b] = t + dt) >= c.holdSeconds) { this.pressed.add(twice[1]); delete this.since[b]; }
        continue;
      }
      for (const key of (this.riding ? RIDING[b] : undefined) ?? KEYS[b] ?? []) { if (this.hit(b)) this.pressed.add(key); if (this.down(b)) this.held.add(key); }
    }
    if (this.riding) {
      this.move.y = this.now[AT.RT] - this.now[AT.LT];
      this.aim = this.down('LB'); this.fire = this.down('RB'); this.fired = this.hit('RB');
      this.runs = false;
    } else { this.aim = this.down('LT'); this.fire = this.down('RT'); this.fired = this.hit('RT'); }
    // A click sets him running until he slows down. Standing still, it steadies a scope for as long as it is held.
    if (this.hit('L3')) this.runs = !this.runs;
    if (left.far < 0.35 && !this.down('L3')) this.runs = false;
    this.running = left.far < 0.1 ? this.down('L3') : this.runs;

    // Small pushes turn slowly, and one held right over gathers speed.
    this.turning = right.far > 0.96 ? Math.min(1, this.turning + dt / c.gathers) : 0;
    const much = right.far > 0 ? right.far ** (c.curve - 1) : 0, rate = liked.stick * (1 - this.slows) * much;
    this.look = { x: right.x * rate * c.turns * (1 + this.turning * c.gathersBy), y: right.y * rate * c.tilts };
    return used;
  }
  /** The right stick as it is, for the wheel. */
  right = { x: 0, y: 0, far: 0 };
  /** Where the left stick or the cross points, for menus, whatever the game is doing. */
  steps(): { x: number; y: number } {
    const p = this.pad, x = p?.axes[0] ?? 0, y = p?.axes[1] ?? 0;
    if (this.down('LEFT') || this.down('RIGHT') || this.down('UP') || this.down('DOWN')) return { x: (this.down('RIGHT') ? 1 : 0) - (this.down('LEFT') ? 1 : 0), y: (this.down('DOWN') ? 1 : 0) - (this.down('UP') ? 1 : 0) };
    return Math.hypot(x, y) < 0.55 ? { x: 0, y: 0 } : Math.abs(x) > Math.abs(y) ? { x: Math.sign(x), y: 0 } : { x: 0, y: Math.sign(y) };
  }

  /** What its button for a key is called, if it has one. */
  name(code: string): string | null {
    const names = NAMES[this.kind];
    if (code === 'Click') return this.riding ? names.RB : names.RT;
    if (code === 'KeyW') return names.RT;
    for (const [b, [tap, hold]] of Object.entries(TWICE) as [PadButton, [string, string]][]) if (tap === code) return names[b]; else if (hold === code) return `Hold ${names[b]}`;
    const b = (Object.keys(KEYS) as PadButton[]).find((k) => KEYS[k]!.includes(code));
    return b ? names[b] : null;
  }
  button(b: PadButton): string { return NAMES[this.kind][b]; }

  /** Shake it: 1 is a solid knock. */
  rumble(strength: number, seconds = 0.12): void {
    if (!liked.rumble || !this.pad) return;
    const s = clamp(strength * 0.6);
    void this.pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: Math.round(seconds * 1000 * (0.6 + s)), strongMagnitude: s, weakMagnitude: Math.min(1, s * 0.8 + 0.1) }).catch(() => { /* It has nothing to shake with. */ });
  }
}
