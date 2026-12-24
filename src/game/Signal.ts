import { CONFIG } from '../config';
import { compass } from '../core/compass';
import { PARTS, type PartId } from '../world/shelters/stock';
import type { World } from '../world/World';
import type { Mark } from './Charted';
import type { Action } from './Homestead';
import { num } from './Save';

/** Dead until every part is in, warming up under siege, then a voice with a question, a time to be there, the landing, and the plane standing on the ice. */
type Stage = 'dead' | 'warming' | 'asked' | 'answered' | 'landing' | 'waiting' | 'missed' | 'rescued';
const STAGES: Stage[] = ['dead', 'warming', 'asked', 'answered', 'landing', 'waiting', 'missed', 'rescued'];
const NAMES: Record<PartId, string> = { battery: 'battery', fuse: 'fuse', handset: 'handset' };

/** The story of the tower: fitting the parts, holding out while it warms, and being on the ice in time. */
export class Signal {
  stage: Stage = 'dead';
  readonly fitted = new Set<PartId>();
  /** 0 to 1 through the warm up. */
  charge = 0;
  /** When they said they would come, in hours since the first midnight. */
  due = 0;
  /** Seconds since the engine was first heard. */
  landing = 0;
  /** What he said when they asked how many. */
  told: 'truth' | 'lie' | null = null;
  /** They have agreed to wait for the ones he had not mentioned. */
  persuaded = false;
  /** Seconds before it goes without him. */
  stays = 0;
  /** It has come once already and gone. */
  private again = false;
  /** He knows where the tower is. */
  known = false;
  private wave = 0;
  private hum = 0;
  private call = 0;
  private strayed = false;

  has: (part: PartId) => boolean = () => false;
  take: (part: PartId) => void = () => {};
  onFit: () => void = () => {};
  /** The set starts up; each beat of its generator; its noise carrying off over the hills. */
  onStart: () => void = () => {};
  onHum: () => void = () => {};
  onCall: () => void = () => {};
  onWave: (count: number) => void = () => {};
  onStatic: () => void = () => {};
  onVoice: () => void = () => {};
  onEngine: (t: number) => void = () => {};
  onRescued: () => void = () => {};
  /** How many he would have to own up to, himself included. */
  heads: () => number = () => 1;
  now: () => number = () => 0;
  /** Words heard or thought, one after another. */
  say: (...lines: string[]) => void = () => {};
  notify: (text: string) => void = () => {};

  reset(): void { this.stage = 'dead'; this.fitted.clear(); this.charge = this.due = this.landing = this.wave = this.hum = this.call = 0; this.stays = 0; this.known = this.strayed = this.persuaded = this.again = false; this.told = null; }

  get missing(): PartId[] { return PARTS.filter((p) => !this.fitted.has(p)); }
  get running(): boolean { return this.stage === 'warming' || this.stage === 'asked' || this.stage === 'answered'; }

  /** What can be done standing at the set. */
  actions(world: World): Action[] {
    const act = (hint: string, run: () => void): Action[] => [{ key: 'G', code: 'KeyG', hint, run }];
    if (this.stage === 'warming') return [{ key: '', code: '', hint: `Warming up, ${Math.floor(this.charge * 100)}%`, run: () => {} }];
    if (this.stage === 'asked') return [
      { key: 'G', code: 'KeyG', hint: `“${COUNTS[this.heads()] ?? 'Several'} of us”`, run: () => this.reply(world, 'truth') },
      { key: 'X', code: 'KeyX', hint: '“Only me”', run: () => this.reply(world, 'lie') },
    ];
    if (this.stage === 'missed') return act('Call them again', () => { this.again = true; this.onStart(); this.ask(); });
    if (this.stage !== 'dead') return [];
    const ready = this.missing.find((p) => this.has(p));
    if (ready) return act(`Fit ${NAMES[ready]}`, () => {
      this.take(ready);
      this.fitted.add(ready);
      this.onFit();
      this.notify(this.missing.length ? `Still missing: ${this.missing.map((p) => NAMES[p]).join(' and ')}` : 'Everything is in place');
    });
    if (!this.missing.length) return act('Start the radio. It will be loud', () => { this.stage = 'warming'; this.charge = Math.max(this.charge, 0.0001); this.onStart(); this.notify('Stay close until it has warmed up'); });
    const needs = `Needs ${this.missing.map((p) => NAMES[p]).join(', ')}`;
    if (!this.fitted.has('battery')) return [{ key: '', code: '', hint: needs, run: () => {} }];
    return [{ key: '', code: '', hint: needs, run: () => {} }, ...act('Listen', () => {
      this.onStatic();
      const part = this.missing[Math.floor(Math.random() * this.missing.length)], holder = world.shelters.list.find((s) => s.stock.part === part);
      this.say('Static, and under it somebody talking to themselves.', holder ? `It is clearest with the aerial turned ${compass(holder.plan.x - world.tower.at.x, holder.plan.z - world.tower.at.z)}.` : 'Then nothing.');
    })];
  }

  /** `now` is hours since the first midnight. `onIce` is whether he stands out on the lake they named. */
  update(world: World, at: { x: number; z: number }, now: number, onIce: boolean, alive: boolean, dt: number): void {
    const c = CONFIG.tower, r = CONFIG.rescue, d = world.tower.distance(at);
    world.tower.fitted = this.fitted;
    world.tower.power = this.stage === 'warming' ? Math.min(0.99, this.charge) : this.stage === 'answered' ? 1 : 0;
    if (d < 130 && !this.known) { this.known = true; this.notify('A radio tower'); }
    if (this.stage === 'warming') {
      if ((this.hum -= dt) <= 0) { this.hum = 0.46; this.onHum(); }
      if ((this.call -= dt) <= 0) { this.call = 7; this.onCall(); }
      if (!alive) return;
      const near = d < c.stayWithin;
      if (!near) { if (!this.strayed) this.notify('Too far. It needs you beside it'); this.strayed = true; return; }
      this.strayed = false;
      this.charge = Math.min(1, this.charge + dt / c.warmUp);
      // The last of them come with some time still to go.
      if (this.wave < c.waves.length && this.charge > 0.02 + (this.wave / c.waves.length) * 0.86) this.onWave(c.waves[this.wave++]);
      if (this.charge >= 1) this.ask();
    } else if (this.stage === 'asked') {
      if ((this.hum -= dt) <= 0 && d < 60) { this.hum = 0.46; this.onHum(); }
    } else if (this.stage === 'answered') {
      if ((this.hum -= dt) <= 0 && d < 60) { this.hum = 0.46; this.onHum(); }
      if (now > this.due + r.waits) { this.stage = 'missed'; this.say('The morning goes by. Far off an engine circles, and fades.', 'The set at the tower may still have a call left in it.'); }
      else if (now >= this.due && onIce && alive) { this.stage = 'landing'; this.landing = 0; this.say('An engine.'); }
    } else if (this.stage === 'landing' && alive) {
      this.landing += dt;
      if ((this.hum -= dt) <= 0) { this.hum = 0.5; this.onEngine(Math.min(1, this.landing / r.landing)); }
      if (this.landing >= r.landing) { this.stage = 'waiting'; this.stays = this.told === 'truth' ? r.waitsTruth : r.waitsLie; this.persuaded = false; this.say(this.told === 'truth' ? 'The door opens. Nobody gets out.' : 'The door opens. The engine does not slow. “One, you said.”'); }
    } else if (this.stage === 'waiting') {
      this.landing += dt;
      if ((this.hum -= dt) <= 0) { this.hum = 0.5; this.onEngine(0.75); }
      const was = this.stays;
      this.stays -= dt;
      if (was > 20 && this.stays <= 20) this.notify('It will not wait much longer');
      if (this.stays <= 0) { this.stage = 'missed'; this.say('It turns into the wind and goes, with the door still open.', 'The set at the tower may still have a call left in it.'); }
    }
  }

  /** They will wait for the others too. */
  persuade(): void { this.persuaded = true; this.stays = Math.max(this.stays, CONFIG.rescue.persuadedFor); }
  /** The door shuts behind him. */
  leave(): void { this.stage = 'rescued'; this.onRescued(); }

  private ask(): void {
    this.stage = 'asked';
    this.onVoice();
    this.say(this.again ? '“…you were not there. Who is this?”' : '“…hear you. We hear you. Who is this?”', '“How many of you are there?”');
  }
  /** Somebody kind is listening. So is everybody else with a set. */
  private reply(world: World, told: 'truth' | 'lie'): void {
    this.told = told;
    const now = this.now() + (this.again ? CONFIG.rescue.againAfter : 0), { at, notBefore } = CONFIG.rescue, t = world.tower.at, l = world.gen.rescue!;
    this.stage = 'answered';
    this.due = Math.ceil((now + notBefore - at) / 24) * 24 + at;
    this.onVoice();
    this.say(told === 'truth' ? '“We will bring room for all of you.”' : 'A pause. “One. All right.”', `“There is a frozen lake ${compass(l.x - t.x, l.z - t.z)} of you. Be out on the ice at ${clockTime(at)}.”`, told === 'truth' ? 'Before it goes dead, a second click, as though someone else had put down a handset.' : 'Then only the hiss.');
  }

  /** Whether it is worth waking him. */
  soon(now: number): boolean { return this.stage === 'answered' && now > this.due - 1 && now < this.due + CONFIG.rescue.waits; }

  marks(world: World): Mark[] {
    const { x, z } = world.tower.at, l = world.gen.rescue!, out: Mark[] = this.known ? [{ x, z, label: 'radio tower', kind: 'tower' }] : [];
    if (this.stage === 'answered' || this.stage === 'landing' || this.stage === 'waiting') out.push({ x: l.x, z: l.z, label: `Be here ${clockTime(CONFIG.rescue.at)}, day ${Math.floor(this.due / 24) + 1}`, kind: 'rescue' });
    return out;
  }

  save() { return { stage: this.stage, fitted: [...this.fitted], charge: this.charge, due: this.due, known: this.known, wave: this.wave, told: this.told, again: this.again }; }
  load(s: ReturnType<Signal['save']>): void {
    this.reset();
    if (!STAGES.includes(s.stage)) throw new Error('Damaged save');
    // Caught mid-landing, hear it come in again.
    this.stage = s.stage === 'landing' || s.stage === 'waiting' ? 'answered' : s.stage;
    for (const p of PARTS) if (s.fitted.includes(p)) this.fitted.add(p);
    this.charge = num(s.charge); this.due = num(s.due); this.wave = num(s.wave); this.known = s.known === true; this.again = s.again === true;
    this.told = s.told === 'truth' || s.told === 'lie' ? s.told : null;
  }
}

const COUNTS = ['', 'One', 'Two', 'Three', 'Four'];
const clockTime = (hour: number) => `${hour % 12 || 12} in the ${hour < 12 ? 'morning' : 'afternoon'}`;
