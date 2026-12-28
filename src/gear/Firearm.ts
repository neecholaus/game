/** Numbers any gun needs, whatever is inside it. All of them live in config.ts. */
export interface FirearmNumbers {
  /** Rounds it holds besides the one in the chamber, and how many are in it when found. */
  holds: number; foundWith: number;
  loadSeconds: number; raiseSeconds: number;
  /** Each shot: how many pieces of lead, how far they stray (degrees), how far they go, and what each does against an axe blow's 1. */
  pellets: number; spread: number; range: number; power: number;
  /** Degrees the aim wanders at his worst, and how hard it jolts the view. */
  sway: number; kick: number;
  /** The chance each wolf in earshot runs. */
  frightens: number;
  /** Seconds from one shot to the next, for guns that load themselves. */
  cycleSeconds?: number;
  /** Fires once for each pull of the trigger, not for as long as it is held. */
  semi?: boolean;
  /** How much further it wanders with each shot, and how much its weight slows him. */
  wild?: number; slows?: number;
}

/** The workings of a gun: what is in it and what it is doing. Knows nothing about looks or aim. */
export abstract class Firearm {
  onFire: () => void = () => {};
  onDry: () => void = () => {};
  /** The action starts to move, by hand or by itself. */
  onCycle: () => void = () => {};
  onEject: () => void = () => {};
  /** Loading: a magazine drops, or one goes in, or a single round. */
  onUnload: () => void = () => {};
  onInsert: () => void = () => {};
  /** Takes one round from wherever they are kept. False when there are none. */
  takeRound: () => boolean = () => false;
  hasMore: () => boolean = () => false;
  stored = 0;
  chambered = false;
  /** Seconds since the last shot, for recoil. */
  sinceShot = 9;

  constructor(readonly numbers: FirearmNumbers) {}

  get loaded(): number { return this.stored + (this.chambered ? 1 : 0); }
  get full(): boolean { return this.stored >= this.numbers.holds && this.chambered; }
  abstract get loading(): boolean;
  abstract get idle(): boolean;
  /** How far back the action is, 0 to 1. */
  abstract get slide(): number;
  /** Progress of loading, 0 to 1, or null. */
  abstract get feeding(): number | null;

  /** Whether its magazine is in place, for guns that have one. */
  get magazineIn(): boolean { return true; }

  abstract trigger(): void;
  abstract reload(): void;
  /** Put away or knocked aside: abandon whatever was half done. */
  abstract stop(): void;
  /** A fresh pull of the trigger in the middle of loading. Leaves off if there is something to fire. True when a shot should follow, once the gun is up. */
  abstract breakOff(): boolean;
  abstract update(dt: number): void;
  protected abstract settle(): void;

  /** Fresh from the shelf with this many in it. */
  reset(rounds = this.numbers.foundWith): void {
    this.chambered = rounds > 0;
    this.stored = Math.min(this.numbers.holds, Math.max(0, rounds - 1));
    this.sinceShot = 9;
    this.settle();
  }
  save() { return { stored: this.stored, chambered: this.chambered }; }
  load(s: ReturnType<Firearm['save']>): void {
    if (typeof s.stored !== 'number' || !Number.isFinite(s.stored)) throw new Error('Damaged save');
    this.reset(0);
    this.stored = Math.min(this.numbers.holds, Math.max(0, s.stored));
    this.chambered = s.chambered === true;
  }
}
