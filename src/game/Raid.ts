import { CONFIG } from '../config';
import type { Survivor } from '../creatures/Survivors';
import type { Survivors } from '../creatures/Survivors';
import type { Family, Member } from '../family/Family';
import type { Shelter } from '../world/shelters/Shelters';
import type { World } from '../world/World';
import { num } from './Save';

/** Nothing yet, he has robbed them and his tracks are fresh, they know where he lives, he has seen the sign, and they are here. */
type Stage = 'quiet' | 'fled' | 'known' | 'warned' | 'here';
const STAGES: Stage[] = ['quiet', 'fled', 'known', 'warned', 'here'];

/** What the band does about being robbed: follows him home, looks the place over, and some hours later comes for what he took. */
export class Raid {
  stage: Stage = 'quiet';
  /** In hours since the first midnight: when he robbed them, and when the next thing happens. */
  private since = 0;
  private due = 0;
  /** How far snow has filled his tracks since, 0 to 1. */
  private covered = 0;
  /** Those who have come, while they are here. */
  private party: Survivor[] = [];
  private seizing = new Map<Survivor, { member: Member; to: Shelter }>();
  private waited = 0;

  /** Prints round the cabin, words, and someone led off. */
  onSign: (home: Shelter) => void = () => {};
  onTaken: (member: Member, to: Shelter) => void = () => {};
  onHeld: () => void = () => {};
  /** Whether a spot is on screen. */
  inView: (x: number, z: number) => boolean = () => false;

  constructor(private world: World, private band: Survivors, private family: Family) {}

  enter(world: World): void { this.world = world; this.stage = 'quiet'; this.since = this.due = this.covered = this.waited = 0; this.party = []; this.seizing.clear(); }
  private get home(): Shelter | null { return CONFIG.shelters.nearSpawn > 0 ? this.world.shelters.list[0] ?? null : null; }
  /** The nearest of their places with anyone left in it. */
  private lair(): Shelter | null {
    const home = this.home!, far = (s: Shelter) => Math.hypot(s.plan.x - home.plan.x, s.plan.z - home.plan.z);
    return this.world.shelters.list.filter((s) => s !== home && s.layout.held && this.band.living(s) > 0).sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  /** He has taken something, or someone, from under their roof. */
  robbed(now: number): void { if (this.stage !== 'quiet' && this.stage !== 'fled') return; this.stage = 'fled'; this.since = now; this.covered = 0; }

  update(at: { x: number; z: number }, now: number, snow: number, dt: number): void {
    const c = CONFIG.band, home = this.home;
    if (!c.raids || !home) return;
    const dist = Math.hypot(at.x - home.plan.x, at.z - home.plan.z);
    if (this.stage === 'quiet') return;
    if (this.stage === 'fled') {
      this.covered += (snow * dt) / c.snowCovers;
      if (now - this.since > c.trailLasts || this.covered >= 1) this.stage = 'quiet';
      else if (home.contains(at.x, at.z) && this.lair()) { this.stage = 'known'; this.due = now + c.waits[0] + Math.random() * (c.waits[1] - c.waits[0]); }
      return;
    }
    if (this.stage !== 'here' && !this.lair()) { this.stage = 'quiet'; return; }
    // Nothing more happens until he has been there to see the sign.
    if (this.stage === 'known') { if (now > this.due && dist < 26) { this.stage = 'warned'; this.due = now + c.signBefore; this.onSign(home); } return; }
    if (this.stage === 'warned') { if (now > this.due) { if (dist < 95) this.come(home); else this.unseen(home); } return; }
    this.lead(home, at, dt);
    if (this.party.every((s) => !s.alive)) { this.end(); this.onHeld(); } else if (dist > 170) { this.unseen(home); }
  }

  private come(home: Shelter): void {
    const from = this.lair()!, way = Math.atan2(from.plan.x - home.plan.x, from.plan.z - home.plan.z);
    this.stage = 'here';
    this.party = Array.from({ length: Math.min(CONFIG.band.party, 1 + this.family.safe.length) }, (_, i) => this.band.send(`raid.${i}`, from, home, way, i));
  }

  /** Those who get in take somebody by the arm and make for home. */
  private lead(home: Shelter, at: { x: number; z: number }, dt: number): void {
    const inside = this.party.find((s) => s.alive && s.mood !== 'fight' && !this.seizing.has(s) && home.contains(s.position.x, s.position.z));
    this.waited = inside ? this.waited + dt : 0;
    if (inside && this.waited > CONFIG.band.seizeSeconds) {
      this.waited = 0;
      const member = this.family.safe.find((m) => ![...this.seizing.values()].some((v) => v.member === m)), to = this.lair();
      if (member && to && !this.seizing.size) { this.seizing.set(inside, { member, to }); inside.leaves = to.plan; this.family.seize(member, inside); }
    }
    for (const [who, { member, to }] of this.seizing) {
      if (!who.alive) { this.seizing.delete(who); this.family.letGo(member); continue; }
      const p = who.position, far = Math.hypot(p.x - at.x, p.z - at.z);
      if (far < 80 || this.inView(p.x, p.z)) continue;
      this.gone(member, to);
      return;
    }
    // With one of them led away, the rest go too.
    if (this.seizing.size) for (const s of this.party) s.leaves ??= [...this.seizing.values()][0].to.plan;
  }

  /** It happened while he was away: good boards keep them out, or somebody is gone. */
  private unseen(home: Shelter): void {
    const boards = home.barriers.reduce((n, b) => n + b.boards, 0), member = [...this.seizing.values()][0]?.member ?? this.family.safe[0], to = this.lair();
    if (!to || (!this.seizing.size && Math.random() > CONFIG.band.takesUnseen * (1 - boards / CONFIG.band.boardsHold))) { this.end(); return; }
    home.door.boards = 0;
    home.open = true;
    if (member) this.gone(member, to); else this.end();
  }
  private gone(member: Member, to: Shelter): void { this.family.take(member, to); this.end(); this.onTaken(member, to); }
  private end(): void { for (const s of this.party) if (s.alive) this.band.dismiss(s); this.party = []; this.seizing.clear(); this.stage = 'quiet'; this.waited = 0; }

  /** A raid under way is saved as one about to begin. */
  save() { return { stage: this.stage === 'here' ? 'warned' : this.stage, since: this.since, due: this.due, covered: this.covered }; }
  load(s: ReturnType<Raid['save']> | null): void {
    if (!s) return;
    this.stage = STAGES.includes(s.stage as Stage) ? s.stage as Stage : 'quiet';
    this.since = num(s.since); this.due = num(s.due); this.covered = num(s.covered);
  }
}
