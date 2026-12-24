/** Somewhere in the world a sound comes from. Without a height it is level with his ears. */
export interface Spot { x: number; y?: number; z: number }

/** Share of the brightness lost directly behind him, which is what tells it from ahead on plain speakers. */
const BEHIND = 0.955;

interface Placed { panner: PannerNode; dull: BiquadFilterNode; spot: Spot; until: number }

/**
 * Where things are heard from. Each sound passes through a model of a head, so it can be told apart ahead, behind, to
 * the sides and above, and loses its brightness with distance and through walls. How loud it is, is up to the caller.
 */
export class Space {
  private ear = { x: 0, y: 1.6, z: 0, ahead: { x: 0, z: -1 } };
  /** Those that move with whatever is making them. */
  private moving: Placed[] = [];
  /** 0 to 1: how much is shut out between him and a place. */
  muffled: (spot: Spot) => number = () => 0;

  constructor(private ctx: BaseAudioContext) {}

  /** His ears are at `at`, and `ahead` is the way the view faces. */
  listen(at: { x: number; y: number; z: number }, ahead: { x: number; y: number; z: number }): void {
    const { listener, currentTime: now } = this.ctx, flat = Math.hypot(ahead.x, ahead.z) || 1, x = ahead.x / flat, z = ahead.z / flat;
    this.ear = { x: at.x, y: at.y, z: at.z, ahead: { x, z } };
    if (listener.positionX) {
      const set = (p: AudioParam, v: number) => p.setTargetAtTime(v, now, 0.015);
      set(listener.positionX, at.x); set(listener.positionY, at.y); set(listener.positionZ, at.z);
      set(listener.forwardX, x); set(listener.forwardY, 0); set(listener.forwardZ, z);
    } else { listener.setPosition(at.x, at.y, at.z); listener.setOrientation(x, 0, z, 0, 1, 0); }
    this.moving = this.moving.filter((p) => { if (p.until < now) return false; this.put(p, 0.03); return true; });
  }

  /** Passes `source` through the air from `spot` and returns the end of the chain. `seconds` follows it as it moves. */
  from(source: AudioNode, spot: Spot, seconds = 0): AudioNode {
    const dx = spot.x - this.ear.x, dz = spot.z - this.ear.z;
    // On top of him there is no direction to speak of.
    if (Math.hypot(dx, dz) < 0.5 && !seconds) return source;
    const panner = this.ctx.createPanner(), dull = this.ctx.createBiquadFilter();
    panner.panningModel = 'HRTF';
    panner.rolloffFactor = 0;
    dull.type = 'lowpass';
    dull.Q.value = 0.3;
    const placed = { panner, dull, spot: seconds ? spot : { ...spot }, until: this.ctx.currentTime + seconds };
    this.put(placed, 0);
    if (seconds) this.moving.push(placed);
    return source.connect(dull).connect(panner);
  }

  /** Move something that has already been placed. */
  put({ panner, dull, spot }: Placed, ease: number): void {
    const { ear, ctx } = this, now = ctx.currentTime, dx = spot.x - ear.x, dz = spot.z - ear.z, d = Math.hypot(dx, dz), y = spot.y === undefined ? ear.y : spot.y + 1.3;
    const behind = d > 0.5 ? Math.max(0, -(dx * ear.ahead.x + dz * ear.ahead.z) / d) : 0;
    const bright = Math.max(700, 19000 * Math.exp(-d / 110) * (1 - BEHIND) ** behind * (1 - 0.94 * this.muffled(spot)));
    const set = (p: AudioParam, v: number) => { if (ease) p.setTargetAtTime(v, now, ease); else p.value = v; };
    set(panner.positionX, spot.x); set(panner.positionY, y); set(panner.positionZ, spot.z);
    set(dull.frequency, bright);
  }

  /** A steady sound that will be moved about with `put`. */
  steady(source: AudioNode): Placed & { out: AudioNode } {
    const spot = { x: this.ear.x, z: this.ear.z + 5 }, panner = this.ctx.createPanner(), dull = this.ctx.createBiquadFilter();
    panner.panningModel = 'HRTF'; panner.rolloffFactor = 0; dull.type = 'lowpass'; dull.Q.value = 0.3;
    return { panner, dull, spot, until: Infinity, out: source.connect(dull).connect(panner) };
  }
}
