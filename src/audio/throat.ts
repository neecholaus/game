/**
 * A human voice from the cords up. Two soft folds open and close, no two times quite alike; breath leaks through while
 * they are apart; and the hollow of the throat and mouth shapes both into something like a vowel, which moves.
 */
export interface Utterance {
  seconds: number;
  /** Pitch in Hz, loudness and breathiness (0 to 1), as each goes on; `k` runs from 0 to 1. */
  pitch: (k: number) => number;
  loud: (k: number) => number;
  breath: (k: number) => number;
  /** How far open the mouth is: 0 a closed "uh", 1 a wide "aah". */
  open: (k: number) => number;
  /** How much the folds above join in and make it coarse. */
  coarse: (k: number) => number;
  /** Slack flutter at the back of the throat, 0 to 1. */
  flutter?: number;
  /** Length of the throat: under 1 is a bigger body with a darker voice. */
  size?: number;
}

const RATE = 48000, OVER = 2, STEP = RATE * OVER;
/** The hollows of a mouth nearly closed and wide open: where each rings, and how widely. */
const SHUT = [[430, 90], [980, 110], [2350, 170], [3300, 260], [4300, 380]], WIDE = [[820, 130], [1320, 150], [2650, 220], [3550, 320], [4500, 450]];

export function utter(u: Utterance): (t: number, noise: () => number) => number {
  const hollows = SHUT.map(() => new Hollow()), size = u.size ?? 1;
  const slow = wander(2.3), quick = wander(9), swell = wander(5), mouth = wander(3.1), wet = wander(24), wet2 = wander(37);
  let at = 0, cycle = 0, rate = 1, strength = 1, tilt = 0, hiss = 0, shaped = 0, count = 0, before = 0;
  return (t, noise) => {
    const k = Math.min(1, t / u.seconds), coarse = u.coarse(k), breath = u.breath(k), loud = u.loud(k);
    if (count++ % 48 === 0) {
      const o = Math.max(0, Math.min(1, u.open(k) + mouth(t) * 0.12));
      hollows.forEach((h, i) => h.tune((SHUT[i][0] + (WIDE[i][0] - SHUT[i][0]) * o) * size, (SHUT[i][1] + (WIDE[i][1] - SHUT[i][1]) * o) * (1 + breath * 0.5)));
    }
    const hz = u.pitch(k) * (1 + 0.035 * slow(t) + 0.016 * quick(t));
    let sum = 0;
    for (let i = 0; i < OVER; i++) {
      at += (hz * rate) / STEP;
      if (at >= 1) {
        // A new opening. Changes come only here, where the folds are shut, so nothing clicks.
        at -= 1; cycle++;
        rate = 1 + (noise() + noise()) * 0.5 * (0.012 + 0.075 * coarse);
        strength = (1 + noise() * (0.05 + 0.24 * coarse)) * (cycle % 2 ? 1 - 0.5 * coarse : 1) * (cycle % 3 ? 1 : 1 - 0.18 * coarse);
      }
      const span = 0.62 + 0.14 * breath, q = at / span, apart = q < 1 ? 6.75 * q * q * (1 - q) : 0, push = q < 1 ? 2 * q - 3 * q * q : 0;
      // Folds meet softly, more so when it is breathy.
      tilt += (push * strength - tilt) * (0.34 - 0.2 * breath);
      const air = noise();
      hiss += (air - hiss) * 0.5;
      let x = tilt * (1 - 0.45 * breath) + (hiss - before * 0.6) * (0.05 + 0.34 * breath + 0.1 * coarse) * (0.35 + 0.65 * apart);
      before = hiss;
      for (const h of hollows) x = h.pass(x);
      sum += x;
    }
    // Loose tissue gives the breath an uneven rattle, never a steady one.
    const rattle = 1 - (u.flutter ?? 0) * (0.5 + 0.5 * Math.max(-1, Math.min(1, wet(t) + 0.6 * wet2(t))));
    const y = sum / OVER * loud * rattle * (1 + 0.16 * swell(t));
    // Lips let the higher part out more easily.
    const out = y - shaped * 0.55;
    shaped = y;
    return out / (1 + Math.abs(out) * 0.6);
  };
}

/** One hollow ringing at one pitch. */
class Hollow {
  private a = 1; private b = 0; private c = 0; private y1 = 0; private y2 = 0;
  tune(hz: number, width: number): void {
    this.c = -Math.exp((-2 * Math.PI * width) / STEP);
    this.b = 2 * Math.exp((-Math.PI * width) / STEP) * Math.cos((2 * Math.PI * hz) / STEP);
    this.a = 1 - this.b - this.c;
  }
  pass(x: number): number { const y = this.a * x + this.b * this.y1 + this.c * this.y2; this.y2 = this.y1; this.y1 = y; return y; }
}

/** Smooth, aimless movement between -1 and 1, about `hz` changes of mind a second. */
function wander(hz: number): (t: number) => number {
  const marks = Array.from({ length: 64 }, () => Math.random() * 2 - 1);
  return (t) => { const p = t * hz, i = Math.floor(p), f = p - i, e = f * f * (3 - 2 * f); return marks[i & 63] * (1 - e) + marks[(i + 1) & 63] * e; };
}

const ease = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const between = (a: number, b: number) => a + Math.random() * (b - a);

/** A low growl on a long breath out, mouth hanging. */
export function growl(seconds: number): ReturnType<typeof utter> {
  const f = between(68, 92), peak = between(0.3, 0.55), gape = between(0.25, 0.5);
  return utter({
    seconds, size: between(0.84, 0.94), flutter: between(0.35, 0.6),
    pitch: (k) => f * (0.86 + 0.26 * ease(0, peak, k) - 0.34 * ease(peak, 1, k)),
    loud: (k) => ease(0, 0.16, k) * (1 - ease(0.6, 1, k)),
    breath: (k) => 0.3 + 0.5 * (1 - ease(0, 0.15, k)) + 0.55 * ease(0.55, 0.95, k),
    open: (k) => gape * ease(0.05, peak, k) * (1 - 0.7 * ease(peak, 1, k)),
    coarse: (k) => 0.75 + 0.25 * ease(0.4, 0.9, k),
  });
}

/** A furious bark of a growl, thrown at someone. */
export function roar(seconds: number): ReturnType<typeof utter> {
  const f = between(105, 150), lift = between(0.35, 0.7);
  return utter({
    seconds, size: between(0.87, 0.97), flutter: between(0.15, 0.35),
    pitch: (k) => f * (0.75 + lift * ease(0, 0.28, k) - (lift + 0.1) * ease(0.4, 1, k)),
    loud: (k) => ease(0, 0.08, k) * (1 - ease(0.5, 1, k)),
    breath: (k) => 0.22 + 0.3 * (1 - ease(0, 0.1, k)) + 0.5 * ease(0.6, 1, k),
    open: (k) => 0.2 + 0.75 * ease(0, 0.25, k) - 0.6 * ease(0.5, 1, k),
    coarse: () => 0.9,
  });
}

/** A wet, tearing cough from low in the chest, with something coming up behind it. */
export function retch(seconds: number): ReturnType<typeof utter> {
  const f = between(82, 125);
  return utter({
    seconds, size: between(0.85, 0.95), flutter: between(0.55, 0.8),
    pitch: (k) => f * (1.5 - 0.75 * ease(0, 0.4, k)),
    // The burst, and then what is left of the breath gurgling out.
    loud: (k) => ease(0, 0.02, k) * (0.4 + 0.6 * (1 - ease(0.08, 0.35, k))) * (1 - ease(0.55, 1, k)),
    breath: (k) => 0.75 - 0.35 * ease(0.05, 0.3, k) + 0.3 * ease(0.6, 1, k),
    open: (k) => 0.75 - 0.5 * ease(0.1, 0.8, k),
    coarse: () => 1,
  });
}

/** Someone screaming until the voice gives way. */
export function shriek(seconds: number): ReturnType<typeof utter> {
  const f = between(390, 610), breaks = between(0.45, 0.65), drop = between(0.62, 0.8), size = f > 500 ? between(1.02, 1.12) : between(0.94, 1.02);
  return utter({
    seconds, size,
    // Up into it, holding, a crack where the voice slips, and down as the breath runs out.
    pitch: (k) => f * (0.5 + 0.5 * ease(0, 0.09, k) + 0.09 * ease(0.1, 0.4, k)) * (1 - (1 - drop) * ease(breaks, breaks + 0.012, k) * (1 - ease(breaks + 0.05, breaks + 0.075, k))) * (1 - 0.48 * ease(0.68, 1, k)),
    loud: (k) => ease(0, 0.045, k) * (1 - 0.3 * ease(0.45, 0.7, k)) * (1 - ease(0.72, 1, k)),
    breath: (k) => 0.3 + 0.15 * ease(0.3, 0.6, k) + 0.4 * ease(0.7, 1, k),
    open: (k) => 0.35 + 0.65 * ease(0, 0.1, k) - 0.45 * ease(0.75, 1, k),
    coarse: (k) => 0.3 + 0.35 * ease(0.2, 0.55, k) + 0.3 * ease(0.65, 0.9, k),
  });
}
