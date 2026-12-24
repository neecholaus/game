import { CONFIG } from '../config';

/**
 * Trades sharpness for smoothness. Drops the pixel ratio a step when frames run long,
 * and tries the next step up again after a good spell.
 */
export class AdaptiveResolution {
  ratio = Math.min(devicePixelRatio, CONFIG.render.maxPixelRatio);
  private slow = 0;
  private good = 0;
  /** Doubles each time a step up fails, so it settles rather than flickers. */
  private patience = 12;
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

    if (this.slow > 0.8 && this.ratio > minPixelRatio) {
      if (this.sinceRaise < 8) this.patience = Math.min(240, this.patience * 2);
      this.ratio = Math.max(minPixelRatio, this.ratio - 0.15);
      this.slow = this.good = 0;
      return true;
    }
    const ceiling = Math.min(devicePixelRatio, maxPixelRatio);
    if (this.good > this.patience && this.ratio < ceiling) {
      this.ratio = Math.min(ceiling, this.ratio + 0.15);
      this.good = this.sinceRaise = 0;
      return true;
    }
    return false;
  }
}
