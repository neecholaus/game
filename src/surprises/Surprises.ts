import { Group } from 'three';
import { CONFIG } from '../config';
import { createRng } from '../core/random';
import type { Parts } from '../game/parts';
import { num } from '../game/Save';
import type { Does } from '../vehicles/Garage';
import type { Blaze } from '../world/Fires';
import { Avalanche } from './Avalanche';
import { FullBus } from './FullBus';
import { Generator } from './Generator';
import { IceWakes } from './IceWakes';
import { TheirFight } from './TheirFight';
import type { Surprise } from './types';

const LIST: (() => Surprise)[] = [() => new IceWakes(), () => new TheirFight(), () => new FullBus(), () => new Avalanche(), () => new Generator()];

/** Deals a few surprises to each run and keeps them apart. */
export class Surprises {
  readonly group = new Group();
  readonly list = LIST.map((make) => make());
  dealt = new Set<string>();
  private quiet = 0;
  private listening = false;

  constructor(private g: Parts) { for (const s of this.list) if (s.object) this.group.add(s.object); }

  enter(): void {
    const { g } = this, rng = createRng(g.world.gen.seed ^ 0x5a1e), ids = this.list.map((s) => s.id);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    this.deal(ids.slice(0, CONFIG.surprises.each));
    this.quiet = CONFIG.surprises.first;
    if (!this.listening) { this.listening = true; g.senses.listen((n) => { for (const s of this.list) if (this.dealt.has(s.id)) s.hear?.(g, n.kind, n.x, n.z); }); }
  }
  private deal(ids: string[]): void {
    this.dealt = new Set(ids);
    this.list.forEach((s, i) => s.enter(this.g, createRng(this.g.world.gen.seed ^ (0x9e01 + i * 77)), this.dealt.has(s.id)));
  }
  /** For trying one out. */
  only(id: string): Surprise { this.deal([id]); this.quiet = 0; return this.list.find((s) => s.id === id)!; }

  update(dt: number): void {
    this.quiet = Math.max(0, this.quiet - dt);
    for (const s of this.list) if (this.dealt.has(s.id) && s.update(this.g, this.quiet <= 0, dt)) this.quiet = CONFIG.surprises.apart;
  }
  actions(): Does[] { return this.list.flatMap((s) => (this.dealt.has(s.id) && s.actions?.(this.g)) || []); }
  get blazes(): Blaze[] { return this.list.flatMap((s) => (this.dealt.has(s.id) && s.blaze?.()) || []); }

  save() { return { dealt: [...this.dealt], quiet: this.quiet, each: Object.fromEntries(this.list.map((s) => [s.id, s.save()])) }; }
  load(s: ReturnType<Surprises['save']> | null): void {
    if (!s) return;
    this.deal(s.dealt.map(String).filter((id) => this.list.some((o) => o.id === id)));
    this.quiet = num(s.quiet);
    for (const o of this.list) if (this.dealt.has(o.id) && s.each[o.id] !== undefined) o.load(s.each[o.id] as never);
  }
}
