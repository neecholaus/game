import { CONFIG } from '../config';

const KEY = 'blackfrost.sharpness';

/**
 * Trades sharpness for smoothness. Every change is a hitch in itself, so it goes straight to what the slow frames
 * say will fit, seldom tries for more, and remembers what suited this size of window.
 */
export class AdaptiveResolution {
  ratio = Math.min(devicePixelRatio, CONFIG.render.maxPixelRatio, this.kept());
  private slow = 0;
  private good = 0;
  /** What the late frames of this slow spell add up to. */
  private late = 0;
  private count = 0;
  /** Seconds of good running before it tries for more. Doubles each time that fails, so it settles rather than flickers. */
  private patience = 45;
  private sinceRaise = Infinity;

  /** Feed the real frame time. Returns true when the ratio changed. */
  update(seconds: number): boolean {
    const { minPixelRatio, maxPixelRatio, targetFps } = CONFIG.render;
    // Long gaps are tab switches or loading, not slow drawing.
    if (seconds <= 0 || seconds > 0.2) return false;
    const late = seconds > 1.12 / targetFps;
    this.slow = Math.max(0, this.slow + (late ? seconds : -seconds));
    this.good = late ? Math.max(0, this.good - seconds * 4) : this.good + seconds;
    this.sinceRaise += seconds;
    if (late) { this.late += seconds; this.count++; } else if (this.slow === 0) this.late = this.count = 0;

    if (this.slow > 0.8 && this.ratio > minPixelRatio) {
      if (this.sinceRaise < 20) this.patience = Math.min(600, this.patience * 2);
      // Time goes with the number of dots, which is the square of this. A little further, to be clear of the edge.
      const fits = Math.sqrt(this.count / this.late / targetFps) * 0.97;
      this.ratio = Math.max(minPixelRatio, this.ratio * Math.min(0.93, Math.max(0.65, fits)));
      return this.changed();
    }
    const ceiling = Math.min(devicePixelRatio, maxPixelRatio);
    if (this.good > this.patience && this.ratio < ceiling) {
      this.ratio = Math.min(ceiling, this.ratio + 0.15);
      this.sinceRaise = 0;
      return this.changed();
    }
    return false;
  }

  private changed(): true {
    this.slow = this.good = this.late = this.count = 0;
    try { localStorage.setItem(KEY, JSON.stringify([innerWidth, innerHeight, +this.ratio.toFixed(2)])); } catch { /* found afresh next time */ }
    return true;
  }
  private kept(): number {
    try {
      const [w, h, ratio] = JSON.parse(localStorage.getItem(KEY) ?? '[]') as number[];
      // A little above, in case that was a bad day.
      if (Math.abs(w * h - innerWidth * innerHeight) < w * h * 0.15 && ratio > 0.3) return ratio + 0.05;
    } catch { /* nothing kept */ }
    return Infinity;
  }
}
