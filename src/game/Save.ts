/** Bump when the shape of anything saved changes. Older saves are then dropped, not guessed at. */
const VERSION = 8;

/** Something that remembers itself. `load` gets back exactly what `save` returned. */
export interface Part<T = unknown> { save(): T; load(data: T): void }
export interface SaveFile { version: number; seed: string; parts: Record<string, unknown> }

/** Keeps the last run in the browser, and only that one: a new game takes its place. `?slot=name` uses a separate one, for trying things out. */
export class Save {
  private key: string;
  private parts = new Map<string, Part<any>>();

  constructor(slot = '') { this.key = `blackfrost.run${slot && `.${slot}`}`; }

  private later = new Set<string>();

  /** Parts load in the order they are added. */
  add<T>(name: string, part: Part<T>): this { this.parts.set(name, part); return this; }
  /** For something added since saves were first kept: older ones still load, and hand it null. */
  addLater<T>(name: string, part: { save(): T; load(data: T | null): void }): this { this.later.add(name); this.parts.set(name, part); return this; }

  write(seed: string): boolean {
    try {
      const file: SaveFile = { version: VERSION, seed, parts: Object.fromEntries([...this.parts].map(([name, p]) => [name, p.save()])) };
      localStorage.setItem(this.key, JSON.stringify(file));
      return true;
    } catch (e) { console.warn('Could not save', e); return false; }
  }

  /** The saved run, or null if there is none worth having. */
  read(): SaveFile | null {
    try {
      const file = JSON.parse(localStorage.getItem(this.key) ?? 'null') as SaveFile | null;
      if (!file) return null;
      if (file.version === VERSION && typeof file.seed === 'string' && file.parts && [...this.parts.keys()].every((k) => k in file.parts || this.later.has(k))) return file;
    } catch { /* damaged */ }
    this.erase();
    return null;
  }

  /** Hand every part its memory back. Throws if one cannot make sense of it. */
  restore(file: SaveFile): void { for (const [name, part] of this.parts) part.load(file.parts[name] ?? null); }

  erase(): void { try { localStorage.removeItem(this.key); } catch { /* nothing to lose */ } }
}

/** A number from a save, or an error if it is anything else. */
export function num(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('Damaged save');
  return v;
}
