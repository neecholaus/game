import { Flinch } from '../people/Flinch';
import { Ragdoll } from '../people/Ragdoll';
import { Group, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Blow, Foe, FoeGroup } from '../combat/Foes';
import type { Throw } from '../combat/Throw';
import { cuts, landing, mark, struck, whatIsLeft } from '../combat/wounds';
import { cellSeed, createRng } from '../core/random';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../core/math';
import { num } from '../game/Save';
import { DEAD, JACKETS, TURNED } from '../people/looks';
import { isLeg, type Part, type Severed } from '../people/limbs';
import { createPerson, type Person } from '../people/person';
import type { Fires } from '../world/Fires';
import type { Noise, Quarry, Senses } from '../world/Senses';
import type { Barrier, Den } from '../world/shelters/Shelters';
import type { World } from '../world/World';
import { FIT, HEAVES } from './cough';
import { beyond, haulOn, planHaul, underfoot, type Haul } from './haul';
import { poseBuried } from './buried';
import { Walker, type Spot } from './Walker';
import { ZombieAnimator } from './ZombieAnimator';

export type ZombieSound = 'groan' | 'rasp' | 'pained' | 'dying' | 'retch' | 'scream' | 'bite' | 'beat' | 'glass' | 'ice' | 'splat' | 'thud';
type Mood = 'idle' | 'follow' | 'check' | 'lured' | 'chase' | 'search' | 'lunge' | 'grab' | 'flung' | 'beat' | 'climb' | 'reel' | 'buried' | 'dead';

/** What they need from whoever they are after. */
export interface Victim extends Quarry { /** Too fast to be taken hold of. */ hurtles?: boolean; down: boolean; heading: number; grabbed: boolean; struggle: number; /** Held by the leg: he goes nowhere at all. */ rooted: boolean }

/** Bodies by a tent died in what they came in. */
const LOOKS = [...DEAD, ...TURNED];

class Zombie extends Walker implements Foe {
  mood: Mood = 'idle';
  time = 0;
  /** Only with something to go after does it walk off cliffs. */
  protected heedless = false;
  /** How high it stood before it went over a cliff, until it lands. */
  plunge: number | null = null;
  health = CONFIG.zombies.toughness;
  /** 0 frozen solid to 1 as quick as it gets. */
  thaw = 1;
  /** Seconds it stays loose whatever the weather, after a blow or a loud fright. */
  roused = 0;
  /** How cold it must be before this one seizes up. */
  hardy: number;
  fast: boolean;
  /** How fast it comes on when it cannot run, or is spent. */
  chase: number;
  /** Where it was put, which it never strays far from by itself, and the way it is drifting. */
  readonly post = new Vector3();
  private drift = Math.random() * 6.28;
  /** Seconds it stands about before it sets off again. */
  private stands = Math.random() * 3;
  /** Builds as it makes someone out. */
  notice = 0;
  goal: Spot | null = null;
  /** The one it goes after, while it has not found out for itself what that one is after. */
  leader: Zombie | null = null;
  /** The way he was going when it last saw him, until it has gone on after him. */
  went: Spot | null = null;
  /** Seconds it will not be taken in by a flare, having found something better. */
  wise = 0;
  lying = 0;
  bites = 0;
  think = Math.random() * 0.3;
  /** Seconds into clawing at him, or null, and seconds before it will again. */
  claws: number | null = null;
  clawsIn = 0;
  mumble = 2 + Math.random() * 12;
  /** Seconds into a coughing fit, or null, and seconds to its next. */
  cough: number | null = null;
  coughsIn = 4 + Math.random() * CONFIG.zombies.coughs[1];
  way: Barrier | null = null;
  shelter: Den | null = null;
  from = new Vector3();
  /** Lies still, whatever the weather, until its time comes or something rouses it. */
  waits = false;
  /** Caught fast where it stands, by a wire or a rail. */
  snagged = false;
  /** A leg gone: it comes on along the ground. */
  crawls = false;
  /** How long one that runs has been at it, in seconds, and whether it is spent and has to slow for a while. */
  ran = 0;
  spent = false;
  /** Arms it can still hold on with. */
  get arms(): number { return 2 - (this.rig.lost.has('foreL') ? 1 : 0) - (this.rig.lost.has('foreR') ? 1 : 0); }
  /** How much of it is still under the ground, in metres, and whether it has him by the leg. */
  sunk = 0;
  grips = false;
  /** How it is posed there: heaving itself out, or slumped. */
  climbs = 0;
  slack = 0;
  /** Down where he has to reach for it. */
  get below(): boolean { return this.crawls || this.sunk > 0; }
  get middle(): number { return this.lying ? 0.25 : Math.max(0.2, 1.2 - this.sunk); }
  readonly animator: ZombieAnimator;
  onHit: (blow: Blow) => void = () => {};

  constructor(readonly key: string, readonly rig: Person, rng: () => number) {
    super(0.27);
    this.hardy = 0.08 + rng() * 0.5;
    const c = CONFIG.zombies, roll = rng();
    this.fast = roll < c.fast;
    this.chase = roll < c.fast + c.quick ? lerp(c.quickPace[0], c.quickPace[1], rng()) : c.chase * (0.85 + rng() * 0.3);
    this.animator = new ZombieAnimator(rig);
  }
  /** Weather milder than this leaves it on its feet: only a storm by night stops most of them. */
  get numbs(): number { return this.hardy * 0.7; }
  get alive(): boolean { return this.mood !== 'dead'; }
  get unaware(): boolean { return this.mood === 'idle' || this.mood === 'follow' || this.mood === 'check' || this.mood === 'lured'; }
  /** Which way to turn as it falls, so it goes down the way it was struck. */
  falls: number | null = null;
  get wound(): { x: number; z: number } { const a = this.falls ?? this.heading; return { x: this.position.x + Math.sin(a) * this.lying * 0.35, z: this.position.z + Math.cos(a) * this.lying * 0.35 }; }
  get girth(): number { return 0.25; }
  /** Off its feet and falling, or getting up again. */
  rag: Ragdoll | null = null;
  /** Getting past something in its way, and the last thing it tipped over the top of, until it is up again. */
  haul: Haul | null = null;
  past: Haul | null = null;
  /** Seconds before it looks again for a way over. */
  looks = 0;
  /** Seconds it will lie there, and then how far it has got up, 0 to 1. */
  lieFor = 0;
  rising = 0;
  /** Shot to pieces: nothing left worth hitting. */
  wrecked = false;
  get remains(): boolean { return !this.alive && !this.wrecked; }
  get stiff(): number { return 1 - smoothstep(0.06, 0.24, this.thaw); }
  private crown = new Vector3();
  holds(p: Vector3): boolean {
    // Its head is wherever it is seen to be: well out in front, on one that runs bent over.
    if (!this.rig.lost.has('head') && this.crown.set(0, 0.13, 0.02).applyMatrix4(this.rig.bones.head.matrixWorld).distanceToSquared(p) < 0.0196) return true;
    const dx = p.x - this.position.x, dz = p.z - this.position.z, y = p.y - this.position.y;
    // It takes a moment to go down, and can be hit all the way.
    if (!this.alive && this.time < 0.75 && y > 0 && y < 1.75 * (1 - smoothstep(0.2, 0.75, this.time)) && Math.hypot(dx, dz) < 0.3) return true;
    if (this.lying) { const along = -(dx * Math.sin(this.heading) + dz * Math.cos(this.heading)) * this.lying; return y > 0 && y < 0.42 && Math.abs(along) < 0.95 && Math.abs(dx * Math.cos(this.heading) - dz * Math.sin(this.heading)) < 0.3; }
    if (this.sunk) return y > 0 && y < Math.max(0.35, 1.7 - this.sunk) && Math.hypot(dx, dz) < 0.3;
    return y > 0 && y < 1.82 && Math.hypot(dx, dz) < (y > 1.5 ? 0.19 : 0.27);
  }
  hit(blow: Blow): void { this.onHit(blow); }
  /** With nothing on its mind: on a little way, bearing round as it goes, and now and then a stop to stare at nothing. */
  roam(dt: number): Spot | null {
    const { position: p, post } = this;
    if (this.goal && (Math.hypot(this.goal.x - p.x, this.goal.z - p.z) < 0.7 || this.stuck > 0.9)) {
      if (this.stuck > 0.9) this.drift += 1.6 + Math.random() * 3;
      this.goal = null; this.stuck = 0;
      this.stands = Math.random() < CONFIG.zombies.pauses ? 1 + Math.random() * 4 : 0;
    }
    if (this.goal || (this.stands -= dt) > 0) return this.goal;
    this.drift += (Math.random() - 0.5) * 1.7;
    if (Math.hypot(p.x - post.x, p.z - post.z) > CONFIG.zombies.strays) this.drift = Math.atan2(post.x - p.x, post.z - p.z) + (Math.random() - 0.5);
    const far = 3 + Math.random() * 6;
    return (this.goal = { x: p.x + Math.sin(this.drift) * far, z: p.z + Math.cos(this.drift) * far });
  }
  onBurn: (share: number) => void = () => {};
  burn(share: number): void { this.onBurn(share); }
  turnTo(mood: Mood): void { this.mood = mood; this.time = 0; this.heedless = mood !== 'idle'; if (mood !== 'follow') this.leader = null; }
  /** Being thrown, while he has hold of it. */
  flight: Throw | null = null;
  /** Staggered by a blow, from 1 down to 0. It comes on all the same. */
  reeling = 0;
}
export type { Zombie };

/** The dead: dealt out over the land by the seed, woken by noise, light and warmth, and stopped by the cold. */
export class Zombies implements FoeGroup {
  readonly group = new Group();
  readonly list: Zombie[] = [];
  /** One has heaved up blood: from its mouth, the way it faces, 0 to 1. */
  onCough: (from: Vector3, way: { x: number; z: number }, hard: number) => void = () => {};
  onSound: (kind: ZombieSound, at: Vector3, loudness: number) => void = () => {};
  onBite: (from: Vector3) => void = () => {};
  /** One of them has raked him with its hands. */
  onClaw: (from: Vector3) => void = () => {};
  /** He has fought loose of this one. True if he does something about it himself. */
  onFree: (z: Zombie) => boolean = () => false;
  /** One he threw has hit the ground. */
  onSlam: (where: Vector3, hard: number) => void = () => {};
  /** Seconds before any of them can bite again. */
  private biteIn = 0;
  /** And before any may claw him. */
  private clawIn = 0;
  /** Seconds before any can take hold again, once he has pulled free. */
  private slipping = 0;
  /** Seconds before any can scream again. */
  private hush = 0;
  onStep: (x: number, z: number, heading: number, dragged: boolean) => void = () => {};
  /** A car he may be sitting in, with windows for them to beat on. */
  cab: (Den & { covers(x: number, z: number): boolean; readonly breached: boolean }) | null = null;
  onBreak: (shelter: Den, barrier: Barrier) => void = () => {};
  /** Others the dead will go for: wolves, and people in other shelters. */
  prey: FoeGroup[] = [];
  /** Asks whether a place could be seen on screen just now. */
  inView: (x: number, z: number) => boolean = () => false;
  /** 0 bitter to 1 mild, set each frame. */
  mildness = 1;
  /** How far winter has come, in steps. More of them drift in round the cabin. */
  winter = 0;
  /** Any crowd not placed by the land, such as those a noise calls up. */
  private extra = 0;
  private gone = new Set<string>();
  private moved = new Map<string, { x: number; z: number; heading: number }>();
  private spare: Person[][] = LOOKS.map(() => []);
  private home: Spot = { x: 0, z: 0 };
  private cellAt = '';
  private untilScan = 0;

  constructor(private world: World, private fires: Fires, private senses: Senses) { senses.listen((n) => this.hear(n)); }

  enter(world: World): void {
    for (const z of [...this.list]) this.remove(z);
    this.world = world;
    this.gone.clear();
    this.moved.clear();
    this.dozing.clear();
    this.spared = null;
    this.home = world.gen.findSpawn();
    this.cellAt = '';
    this.extra = 0;
  }
  /** Somewhere the land itself brings few of them. */
  spared: Spot | null = null;
  /** Where he starts from. It is quiet round there to begin with, and there are more of them the further he goes. */
  begin(at: Spot): void { for (const z of [...this.list]) this.remove(z); this.home = { x: at.x, z: at.z }; this.cellAt = ''; }

  save() {
    for (const z of this.list) if (z.alive && !z.key.startsWith('+')) this.moved.set(z.key, { x: z.position.x, z: z.position.z, heading: z.heading });
    return { gone: [...this.gone], moved: [...this.moved].map(([key, m]) => [key, m.x, m.z, m.heading] as [string, number, number, number]), extra: this.extra };
  }
  load(s: ReturnType<Zombies['save']>): void {
    for (const z of [...this.list]) this.remove(z);
    this.gone = new Set(s.gone);
    this.extra = num(s.extra);
    this.moved = new Map(s.moved.map(([key, x, z, heading]) => [key, { x: num(x), z: num(z), heading: num(heading) }]));
    this.cellAt = '';
  }

  /** Who the seed puts in one square of land. */
  private dealt(cx: number, cz: number): { key: string; x: number; z: number; heading: number; look: number; lying: number; rng: () => number }[] {
    const c = CONFIG.zombies, rng = createRng(cellSeed(this.world.gen.seed, cx, cz, 77)), size = c.cell, mx = (cx + 0.5) * size, mz = (cz + 0.5) * size;
    const w = Math.min(1, this.winter), far = Math.min(Math.hypot(mx - this.home.x, mz - this.home.z), Math.hypot(mx - this.world.gen.car.x, mz - this.world.gen.car.z), this.world.gen.track.near(mx, mz, 200)?.off ?? 999), half = CONFIG.world.size / 2 - 20;
    const by = this.world.shelters.list.find((s) => Math.hypot(s.plan.x - mx, s.plan.z - mz) < size * 0.9);
    let wanted = lerp(lerp(c.nearHome, CONFIG.winter.nearHome, w), c.farOut, smoothstep(lerp(c.gentleTo, CONFIG.winter.gentleTo, w), c.farFrom, far)) + (by && !by.stock.people ? c.byShelters : 0);
    if (!by && this.world.shelters.list.some((s) => s.stock.people && Math.hypot(s.plan.x - mx, s.plan.z - mz) < size * 2.1)) wanted += c.roundPeople;
    // People keep the ground around them clear.
    if (by?.stock.people) wanted *= 0.25;
    // Whoever is about the lab has been put there, and the rest come when they are called.
    if (this.spared && Math.hypot(this.spared.x - mx, this.spared.z - mz) < 150) wanted *= 0.2;
    wanted *= 0.4 + rng() * 1.2;
    // Now and then a whole knot of them.
    if (far > c.knotsFrom && !by?.stock.people && rng() < 0.06) wanted += c.knot + rng() * c.knot;
    const n = Math.floor(wanted + rng()), out = [], hub = { x: rng(), z: rng() };
    for (let i = 0; i < n; i++) {
      const loose = n > 3 ? 0.3 : 1, x = (cx + clamp(hub.x + (rng() - 0.5) * loose, 0.02, 0.98)) * size, z = (cz + clamp(hub.z + (rng() - 0.5) * loose, 0.02, 0.98)) * size;
      const heading = rng() * 6.28, look = Math.floor(rng() * DEAD.length), lying = rng() < c.lying ? (rng() < 0.7 ? 1 : -1) : 0, own = createRng(Math.floor(rng() * 1e9));
      if (Math.abs(x) > half || Math.abs(z) > half || Math.hypot(x - this.home.x, z - this.home.z) < CONFIG.drop.clear || Math.hypot(x - this.world.gen.car.x, z - this.world.gen.car.z) < CONFIG.road.clearFor) continue;
      const s = this.world.gen.sample(x, z);
      if ((s.waterDepth > 0 && s.ice === 0) || this.world.shelters.near(x, z, 6)) continue;
      out.push({ key: `${cx},${cz},${i}`, x, z, heading, look, lying, rng: own });
    }
    return out;
  }

  private bring(key: string, x: number, z: number, heading: number, look: number, lying: number, rng: () => number): Zombie {
    const rig = this.spare[look].pop() ?? createPerson(LOOKS[look]), zed = new Zombie(key, rig, rng);
    const spot = this.world.freeSpot(x, z, 0.35);
    zed.place(this.world, spot.x, spot.z, heading);
    zed.post.copy(zed.position);
    if (look < DEAD.length) rig.dye(JACKETS[Math.floor(rng() * JACKETS.length)], 0.75 + rng() * 0.5);
    zed.lying = lying;
    zed.thaw = this.mildness > zed.numbs ? 1 : 0;
    // Only the still ones lie about in fair weather.
    if (lying && zed.thaw > 0.5) zed.thaw = 0.02;
    zed.animator.settle(lying);
    zed.animator.onStep = (sx, sz, h, dragged) => this.onStep(sx, sz, h, dragged);
    zed.onHit = (blow) => this.strike(zed, blow);
    zed.onBurn = (share) => this.burn(zed, share);
    rig.object.visible = true;
    this.group.add(rig.object);
    this.list.push(zed);
    zed.animator.update({ x: spot.x, y: 0, z: spot.z, heading, speed: 0, reach: 0, grab: 0, beat: 0, reel: 0, stiff: 0, lying, crawl: 0, heightAt: (a, b) => this.world.heightAt(a, b) }, 0.3);
    return zed;
  }

  /** Bring some in from out of sight, already coming. Used for anything that calls them from far off. */
  summon(count: number, around: Spot, distance: number, towards: Spot, awake = 90): Zombie[] {
    const made: Zombie[] = [], start = Math.random() * 6.28;
    // Bodies lying about do not keep others from coming.
    for (let i = 0; i < count && this.list.length < CONFIG.zombies.most * 2 && this.list.filter((z) => z.alive).length < CONFIG.zombies.most; i++) {
      for (let tries = 0; tries < 12; tries++) {
        const a = start + i * 0.5 + tries * 0.7, d = distance * (0.85 + Math.random() * 0.4), x = around.x + Math.sin(a) * d, z = around.z + Math.cos(a) * d, s = this.world.gen.sample(x, z);
        if ((s.waterDepth > 0 && s.ice === 0) || this.world.shelters.near(x, z, 6) || (d < 70 && this.inView(x, z))) continue;
        const zed = this.bring(`+${this.extra++}`, x, z, a + Math.PI, Math.floor(Math.random() * DEAD.length), 0, Math.random);
        zed.thaw = 1; zed.roused = awake; zed.goal = { x: towards.x, z: towards.z };
        zed.turnTo('check');
        made.push(zed);
        break;
      }
    }
    return made;
  }

  /** Some standing about round a place, none the wiser. */
  crowd(count: number, around: Spot, from: number, to: number): void {
    for (let i = 0; i < count; i++) for (let tries = 0; tries < 12; tries++) {
      const a = Math.random() * 6.28, d = from + Math.random() * (to - from), x = around.x + Math.sin(a) * d, z = around.z + Math.cos(a) * d, s = this.world.gen.sample(x, z);
      if ((s.waterDepth > 0 && s.ice === 0) || this.world.shelters.near(x, z, 6)) continue;
      this.bring(`+${this.extra++}`, x, z, Math.random() * 6.28, Math.floor(Math.random() * DEAD.length), 0, Math.random);
      break;
    }
  }

  /** A piece has come off one. `way` is where the blow was going. */
  onSever: (who: Foe & { rig: Person }, piece: Severed, way: { x: number; z: number }, power: number) => void = () => {};

  /** One of them has just died, and not by anyone else's hand. */
  onKill: () => void = () => {};
  private forget(z: Zombie, his = true): void { if (his) this.onKill(); if (!z.key.startsWith('+')) this.gone.add(z.key); }

  /** Whether any that are awake stand this close. Those that have noticed nothing may be let come nearer. */
  near(at: { x: number; z: number }, reach: number, unaware = reach): boolean { return this.list.some((z) => z.alive && z.stiff < 0.5 && Math.hypot(z.position.x - at.x, z.position.z - at.z) < (z.mood === 'idle' ? unaware : reach)); }

  private remove(z: Zombie): void {
    this.group.remove(z.rig.object);
    this.list.splice(this.list.indexOf(z), 1);
    this.spare[LOOKS.indexOf(z.rig.look)].push(z.rig);
    z.rig.frost.value = 0;
    z.rig.mend();
  }

  /** Wake land that has come close, and forget what is far behind. */
  private scan(at: Vector3): void {
    const { cell, appear, most } = CONFIG.zombies, cx = Math.floor(at.x / cell), cz = Math.floor(at.z / cell), first = this.cellAt === '';
    this.cellAt = `${cx},${cz}`;
    for (const z of [...this.list]) {
      const d = Math.hypot(z.position.x - at.x, z.position.z - at.z);
      if (d < appear + 14) continue;
      if (z.alive && !z.key.startsWith('+')) this.moved.set(z.key, { x: z.position.x, z: z.position.z, heading: z.heading });
      this.remove(z);
    }
    const here = new Set(this.list.map((z) => z.key)), reach = Math.ceil(appear / cell);
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) for (const d of this.dealt(cx + i, cz + j)) {
      if (this.list.length >= most || here.has(d.key) || this.gone.has(d.key)) continue;
      const was = this.moved.get(d.key), x = was?.x ?? d.x, z = was?.z ?? d.z, far = Math.hypot(x - at.x, z - at.z);
      if (far > appear || (!first && far < appear - 14 && this.inView(x, z))) continue;
      this.bring(d.key, x, z, was?.heading ?? d.heading, d.look, was ? 0 : d.lying, d.rng);
    }
    this.campers(at, here, first);
    this.placed(at, here, first);
  }

  /** Those lying beside tents. Most are only bodies; the rest are frozen where they fell. */
  private campers(at: Vector3, here: Set<string>, first: boolean): void {
    this.world.gen.tents.forEach(({ body: b }, n) => {
      const key = `tent${n}`, was = this.moved.get(key), x = was?.x ?? b?.x ?? 0, z = was?.z ?? b?.z ?? 0, far = Math.hypot(x - at.x, z - at.z);
      if (!b || far > CONFIG.zombies.appear || here.has(key) || this.gone.has(key) || (was && !first && this.inView(x, z))) return;
      const zed = this.bring(key, x, z, was?.heading ?? b.heading, DEAD.length + (b.look % TURNED.length), was ? 0 : b.lying, createRng(this.world.gen.seed + n));
      if (b.stirs) return;
      zed.turnTo('dead');
      zed.time = 120;
      zed.rig.frost.value = 0.45;
    });
  }

  /** Those the seed has put at one spot, by the road or along the track. */
  private placed(at: Vector3, here: Set<string>, first: boolean): void {
    for (const f of this.world.gen.fallen) {
      const was = f.stuck ? undefined : this.moved.get(f.key), x = was?.x ?? f.x, z = was?.z ?? f.z;
      if (Math.hypot(x - at.x, z - at.z) > CONFIG.zombies.appear || here.has(f.key) || this.gone.has(f.key) || (was && !first && this.inView(x, z))) continue;
      const zed = this.bring(f.key, x, z, was?.heading ?? f.heading, f.stirs ? f.look % DEAD.length : DEAD.length + (f.look % TURNED.length), was && !this.dozing.has(f.key) ? 0 : f.lying, createRng(this.world.gen.seed + f.key.length * 31 + f.look));
      if (!f.stirs) { zed.turnTo('dead'); zed.time = 120; zed.rig.frost.value = 0.45; continue; }
      if (f.stuck) { zed.position.x = f.x; zed.position.z = f.z; zed.snagged = true; zed.fast = false; }
      if (f.waits && (!was || this.dozing.has(f.key))) { zed.waits = true; zed.lying = f.lying; zed.thaw = 0; zed.roused = 0; this.dozing.add(f.key); }
    }
  }
  /** Which of them have not been up yet. */
  private dozing = new Set<string>();
  /** One comes up out of the ice, or from inside something, at exactly this place. `lying` is how it starts. */
  rise(at: Spot, towards: Spot, lying = 1): Zombie | null {
    if (this.list.length >= CONFIG.zombies.most + 6) return null;
    const z = this.bring(`+${this.extra++}`, at.x, at.z, Math.atan2(towards.x - at.x, towards.z - at.z), Math.floor(Math.random() * DEAD.length), 0, Math.random);
    z.lying = lying; z.animator.settle(lying); z.thaw = lying ? 0.4 : 1; z.roused = 120; z.notice = 0.5;
    z.goal = { x: towards.x, z: towards.z };
    z.turnTo('check');
    return z;
  }
  /** One of a herd, already on its feet and walking. */
  join(key: string, at: Spot, heading: number, look: number): Zombie {
    const z = this.bring(key, at.x, at.z, heading, look % DEAD.length, 0, createRng(this.world.gen.seed + look * 13));
    z.thaw = 1; z.roused = 20;
    return z;
  }
  /** One of those waiting on the road gets to its feet, and goes to see what is `there`. */
  wake(key: string, there: Spot): boolean {
    this.dozing.delete(key);
    const z = this.list.find((o) => o.key === key);
    if (!z?.alive || !z.waits) return false;
    z.waits = false; z.roused = 90; z.fast = false;
    z.goal = { x: there.x, z: there.z };
    z.turnTo('check');
    this.onSound('groan', z.position, 1.2);
    return true;
  }

  /** Whoever is at the front of the line this one is in, or itself. Null if the line leads round to `not`. */
  private front(z: Zombie, not: Zombie | null = null): Zombie | null {
    let at = z;
    for (let i = 0; i <= this.list.length; i++) { if (at === not) return null; if (at.mood !== 'follow' || !at.leader) return at; at = at.leader; }
    return null;
  }
  /** Is it after something it has seen, heard or been drawn to itself? */
  private after(z: Zombie | null): boolean { return z !== null && z.alive && z.mood !== 'idle' && z.mood !== 'search' && z.mood !== 'follow'; }
  /** Fall in behind another that is onto something, or behind one that is itself following: so it passes from each to the next. */
  private fallIn(z: Zombie, dt: number): void {
    const c = CONFIG.zombies;
    if (z.waits || z.snagged || z.stiff > 0.5 || z.rag || Math.random() > dt / c.followsAfter) return;
    let best: Zombie | null = null, least = c.follows;
    for (const o of this.list) {
      if (o === z || !o.alive || o.mood === 'idle' || o.mood === 'search') continue;
      const d = Math.hypot(o.position.x - z.position.x, o.position.z - z.position.z);
      if (d < least && this.after(this.front(o, z)) && !this.apart(z, o)) { least = d; best = o; }
    }
    if (best) this.follow(z, best);
  }
  private follow(z: Zombie, leader: Zombie): void {
    z.leader = leader;
    z.turnTo('follow');
    z.goal = { x: leader.position.x, z: leader.position.z };
    z.roused = Math.max(z.roused, 10);
    if (Math.random() < 0.4) this.onSound('groan', z.position, 0.8);
  }
  /** One of them shut in where the other could not see it go. */
  private apart(a: Zombie, b: Zombie): boolean {
    const { shelters } = this.world, p = shelters.at(a.position.x, a.position.z), q = shelters.at(b.position.x, b.position.z);
    return p !== q && !(p ?? q)!.open;
  }

  /** The one screaming, while the others hear it. */
  private crier: Zombie | null = null;

  private hear(n: Noise): void {
    for (const z of this.list) {
      if (!z.alive || z.mood === 'grab' || z.mood === 'climb' || z.mood === 'buried') continue;
      const d = Math.hypot(z.position.x - n.x, z.position.z - n.z), reach = n.reach * CONFIG.zombies.ears;
      if (d > reach || n.kind === 'beat' && d < 1.5) continue;
      const plain = 1 - d / reach;
      // Ice holds them until something is loud and near.
      if (z.stiff > 0.5) { if (plain < 0.55) continue; if (z.roused <= 0) this.onSound('ice', z.position, 0.9); z.roused = 30 + plain * 30; continue; }
      z.roused = Math.max(z.roused, plain * 25);
      // One already at him, or in the air, has no ears for his footsteps.
      if (z.mood === 'chase' || z.mood === 'lunge' || z.mood === 'flung' || z.mood === 'beat' || z.mood === 'reel') continue;
      // One of their own has found something. They go where it goes, not to where it cried out.
      if (this.crier) { if (z !== this.crier && z.mood !== 'lured' && z.mood !== 'follow' && !z.waits) this.follow(z, this.crier); continue; }
      if (z.mood === 'lured') { if (n.kind === 'flare' || plain < 0.35) continue; z.wise = 10; }
      // They go to where they think it was, better the closer it was.
      const off = d * 0.16 * Math.random(), a = Math.random() * 6.28;
      z.goal = { x: n.x + Math.sin(a) * off, z: n.z + Math.cos(a) * off };
      if (z.mood !== 'check') { z.turnTo('check'); if (Math.random() < 0.5) this.onSound('groan', z.position, 0.8); }
      z.time = 0;
    }
    // Loud enough, and more come from beyond what is awake.
    if (n.reach > 120) this.untilScan = 0;
  }

  /** A scream if it is due one, and a growl otherwise. The whole body goes into it. Those that run scream louder, and wait for nobody. */
  private cry(z: Zombie, chance: number): void {
    if (z.cough !== null) return;
    if (this.hush > (z.fast ? CONFIG.zombies.screamGap * 0.75 : 0) || Math.random() > chance) { this.onSound('rasp', z.position, 1); return; }
    this.hush = CONFIG.zombies.screamGap * (0.7 + Math.random() * 0.6);
    z.animator.scream();
    this.onSound('scream', z.position, z.fast ? CONFIG.zombies.runnersLoud : 1);
  }

  /** Any blow staggers one. A full swing takes the head; bullets need to find it. */
  /** Something already dead, hit again. */
  private mangle(z: Zombie, blow: Blow): void {
    const way = landing(z.position, z.heading, blow), i = way.side;
    z.health -= blow.power;
    mark(z.rig, blow, way.side, way.front, false, false);
    const parts = cuts(z.rig, blow, i, false, false, true);
    z.animator.flinch.hit(z.rig.object, z.rig.bones, struck(z.rig, blow, i, false, false, parts[0] ?? null), way, blow.centre ?? blow.at, blow.power);
    this.takeOff(z, blow, parts, way);
    if (z.rag) this.shove(z, blow, way); else z.knock(way.x, way.z, (blow.drives ?? 0.3) * 0.5);
    this.onSound('splat', z.position, Math.min(1, 0.4 + blow.power * 0.5));
  }

  /** Throw off what a blow has cut loose, and everything else once a body is past holding together. */
  private takeOff(z: Zombie, blow: Blow, parts: Part[], way: { x: number; z: number }): boolean {
    let any = false;
    const off = (part: Part) => { const piece = z.rig.sever(part); if (piece) { any = true; this.onSever(z, piece, way, blow.power); } };
    parts.forEach(off);
    if (blow.takes?.wrecks && z.health < -CONFIG.gore.wreckedAt) { whatIsLeft(z.rig).forEach(off); z.wrecked = true; }
    return any;
  }

  private strike(z: Zombie, blow: Blow): void {
    if (!z.alive) { if (z.remains) this.mangle(z, blow); return; }
    const theirs = blow.theirs || blow.by === 'teeth';
    // One of a burst: it is reeling already.
    const again = z.reeling > 0.68;
    const top = blow.at.y - z.position.y > 1.46 && !z.lying, shot = blow.by === 'shot' && !z.rig.lost.has('head') && (top || Flinch.nearest(z.rig.bones, blow.at, blow.from, z.rig.lost) === 'head');
    const head = blow.by === 'axe' ? z.lying !== 0 || (blow.power > 0.8 && Math.random() > CONFIG.zombies.glances) : shot;
    const way = landing(z.position, z.heading, blow), low = !z.lying && !z.sunk && !shot && blow.at.y - z.position.y < 0.7;
    z.health -= blow.power * (head && !low ? CONFIG.zombies.headWorth : 1);
    // One round to the head is enough, whatever fired it.
    if (shot) z.health = Math.min(z.health, 0);
    const heavy = blow.takes?.heads ?? 0;
    const parts = head && !low && z.health > 0.02 ? [] : cuts(z.rig, blow, way.side, low, head && !low).filter((p) => !z.sunk || !isLeg(p)), part = parts[0] ?? null;
    z.health -= CONFIG.gore.limbHarm * parts.filter((p) => p !== 'head').length;
    if (z.health <= 0.02 && !blow.takes?.strict && !z.rig.lost.has('head') && !parts.includes('head') && Math.random() < heavy) parts.push('head');
    mark(z.rig, blow, way.side, way.front, low || (part !== null && isLeg(part)), head && !low);
    z.animator.jolt.hit(way.side, way.front, Math.min(1, blow.power) * (blow.by === 'axe' ? 0.75 : 0.4));
    z.animator.given = -way.front;
    const spot = struck(z.rig, blow, way.side, low, head && !low, part);
    z.animator.flinch.hit(z.rig.object, z.rig.bones, spot, way, blow.centre ?? blow.at, blow.power);
    const piece = this.takeOff(z, blow, parts, way);
    if (parts.some(isLeg)) z.crawls = true;
    z.roused = 45;
    z.wise = 15;
    z.thaw = Math.max(z.thaw, 0.4);
    if (blow.power > 0.4) z.grips = false;
    if (blow.power > 0.15 && z.mood !== 'climb' && !z.sunk) {
      // A burst drives it back a little with each round; anything else in one go.
      z.knock(way.x, way.z, (blow.drives ?? 0.24 + 0.5 * Math.min(1.4, blow.power)) * (z.health <= 0.02 ? 1 : z.crawls ? CONFIG.falls.crawlerGives : CONFIG.falls.gives));
    }
    this.onSound('splat', z.position, Math.min(1, 0.4 + blow.power * 0.5));
    const down = z.rag !== null && z.rising === 0;
    if (z.health <= 0.02 && z.sunk > 0.35) {
      z.turnTo('dead');
      this.forget(z, !theirs);
      if (!z.rig.lost.has('head') && !blow.quiet) this.onSound('dying', z.position, 1);
    } else if (z.health <= 0.02) {
      const was = z.lying;
      z.sunk = 0;
      z.turnTo('dead');
      z.lying = was || (way.front > 0 ? 1 : -1);
      if (!was) z.falls = Math.atan2(way.x, way.z) + (z.lying > 0 ? 0 : Math.PI);
      if (down) this.shove(z, blow, way); else if (!was) this.fell(z, blow, way);
      this.forget(z, !theirs);
      this.moved.delete(z.key);
      if (!z.rig.lost.has('head') && !blow.quiet) this.onSound('dying', z.position, 1);
    } else {
      z.reeling = 1;
      // It loses its hold on him, or its way through a window, but nothing else it had in mind.
      if (z.mood === 'grab' || z.mood === 'lunge' || z.mood === 'climb') z.turnTo('reel');
      else if (z.mood !== 'chase' && z.mood !== 'beat' && z.mood !== 'flung' && z.mood !== 'buried') { z.goal = { x: blow.from.x, z: blow.from.z }; z.turnTo('chase'); }
      if (down) this.shove(z, blow, way); else { z.lying = z.crawls ? 1 : 0; if (Math.random() < this.topples(z, blow, low)) this.fell(z, blow, way); } if (piece) this.cry(z, 0.7); else if (!again) this.onSound('pained', z.position, 1); }
  }

  /** How likely a blow it lives through is to put it on the ground. */
  private topples(z: Zombie, blow: Blow, lower: boolean): number {
    const c = CONFIG.falls;
    if (z.lying || z.crawls || z.sunk || z.stiff > 0.5 || z.snagged || z.mood === 'climb' || z.mood === 'flung') return 0;
    // Half over a fence, it has nothing to hold itself up with.
    if (z.haul?.how === 'over' && blow.power > 0.15) return 1;
    const low = lower || blow.at.y - z.position.y < c.legsBelow, drives = blow.drives ?? 0;
    const plain = blow.by === 'axe' ? ((blow.drives ?? 0) > 1.4 ? 1 : blow.power > 0.8 ? c.axe : c.light) : blow.by === 'shot' ? c.shot * Math.min(1, drives / 0.46) + Math.max(0, drives - 0.5) * c.guns : 0;
    return plain && plain + ((this.pace.get(z) ?? 0) > 2 ? c.running : 0) + (low ? c.legs * Math.min(1, 0.45 + drives) : 0);
  }
  /** How fast each was going before it was struck. */
  private pace = new WeakMap<Zombie, number>();
  private struckAt = new Vector3();
  /** Let go of it, the way it was going and the way it was struck. */
  private fell(z: Zombie, blow: Blow | null, way: { x: number; z: number }): void {
    const { haul } = z; z.haul = null; z.past = haul?.how === 'over' ? haul : null;
    if (z.rag || z.snagged || !z.past && this.list.filter((o) => o.rag && o.rag.still < 0.6).length >= CONFIG.falls.most) return;
    const v = this.pace.get(z) ?? 0, going = new Vector3(Math.sin(z.heading) * v, 0.4, Math.cos(z.heading) * v), hard = blow ? Math.min(3.2, 0.7 + (blow.drives ?? 0.3 + blow.power * 0.6)) : 0.5;
    z.rag = new Ragdoll(z.rig.object, z.rig.bones, going.add(new Vector3(way.x, 0, way.z).multiplyScalar(hard * 0.9)), new Vector3(way.z, 0, -way.x).multiplyScalar(hard * 0.9));
    z.rag.onThump = (n) => this.onSound('thud', z.position, Math.min(1, n / 5));
    z.rising = 0; z.speed = 0; z.lieFor = lerp(CONFIG.falls.lieFor[0], CONFIG.falls.lieFor[1], Math.random());
    if (z.alive) z.lying = 1;
    if (blow) this.shove(z, blow, way);
  }
  /** Up against something it could get past, with what it wants beyond: start on it. */
  private climbs(z: Zombie, goal: Spot | null, dt: number): void {
    if (!goal || !CONFIG.zombies.climbs || z.stuck < 0.12 || (z.looks -= dt) > 0 || z.rag || z.snagged || (z.lying && !z.crawls) || z.stiff > 0.5) return;
    z.looks = 0.35;
    z.haul = planHaul(this.world, z.position, goal, z.stuck, z.fast && !z.spent ? 1 : 0, z.crawls);
    if (!z.haul) return;
    z.stuck = 0;
    if (z.haul.how === 'over') { z.speed = 0; this.onSound('thud', z.position, 0.5); }
  }
  /** On with it. Over a fence, it ends by going down on its face on the far side. */
  private haulOn(z: Zombie, pace: number, dt: number): void {
    const h = z.haul!, { way } = h.plan;
    z.heading = wrapAngle(z.heading + wrapAngle(way - z.heading) * (1 - Math.exp(-9 * dt)));
    if (h.how !== 'over') z.speed = damp(z.speed, Math.max(0.5, Math.min(pace, 2.4)), 5, dt);
    if (!haulOn(h, this.world, z.position, z.speed, dt)) return;
    if (h.how !== 'over') z.haul = null;
  }
  /** Walked off a cliff, or knocked off one. */
  private overEdge(z: Zombie): void {
    if (!z.alive || z.rag || z.snagged || z.haul || z.mood === 'climb') return;
    const f = this.world.gen.crags?.face(z.position.x, z.position.z);
    if (!f || f.off < 0) return;
    const down = { x: -f.ux, z: -f.uz };
    z.heading = Math.atan2(down.x, down.z);
    this.pace.set(z, Math.max(2.8, z.speed));
    this.fell(z, null, down);
    if (z.rag) z.plunge ??= z.position.y;
  }
  private shove(z: Zombie, blow: Blow, way: { x: number; z: number }): void {
    const low = z.rising === 0 && z.rag!.age > 0.4;
    z.rag!.shove(this.struckAt.copy(blow.centre ?? blow.at), new Vector3(way.x, low ? 0.7 : 0.15, way.z).multiplyScalar(Math.min(6, (blow.by === 'axe' ? 2.6 : 1.8) * (0.5 + (blow.drives ?? blow.power)))));
  }
  /** One that is down: it falls, lies there a moment, and if it is able starts to get up. */
  private sprawl(z: Zombie, victim: Victim, dt: number): void {
    const rag = z.rag!, { object, bones } = z.rig;
    if (z.alive || rag.still < 1.2) {
      rag.update(dt, z.past ? beyond(this.world, z.past, rag.age < 0.8) : this.world);
      rag.middle(z.position);
      z.position.y = this.world.heightAt(z.position.x, z.position.z);
      if (z.plunge !== null && (z.plunge - z.position.y > 1 || rag.still > 0.4) && !this.world.gen.crags?.face(z.position.x, z.position.z, 0.3)) {
        if (z.alive) z.health -= Math.max(0, z.plunge - z.position.y) * CONFIG.crags.theirs * CONFIG.zombies.toughness;
        z.plunge = null;
        if (z.alive && z.health <= 0) { z.turnTo('dead'); this.forget(z); }
      }
      const how = rag.lies();
      z.lying = how.front; z.heading = how.front > 0 ? how.heading : wrapAngle(how.heading + Math.PI); z.falls = null;
      object.position.copy(z.position);
      rag.apply(object, bones);
    }
    z.rig.detail(object.position.distanceTo(this.eye));
    z.rig.frost.value = damp(z.rig.frost.value, z.alive ? 0 : Math.min(0.45, z.time * 0.004), 1.4, dt);
    if (!z.alive || rag.age < 0.5 || (rag.still < 0.08 && rag.age < (z.plunge === null ? CONFIG.falls.settles : 4)) || (z.lieFor -= dt) > 0) return;
    // Up it comes, from however it landed.
    z.animator.settle(z.lying);
    z.rising = 0.001; z.animator.rises = 3;
    z.thaw = Math.max(z.thaw, 0.7); z.roused = Math.max(z.roused, 20);
    if (z.past) {
      // Never left on the side it came from.
      const { from, way, end } = z.past.plan, on = end - ((z.position.x - from.x) * Math.sin(way) + (z.position.z - from.z) * Math.cos(way));
      if (on > 0) { z.position.x += Math.sin(way) * on; z.position.z += Math.cos(way) * on; }
      z.past = null;
      // It fell by itself, and knows no more than it did.
      if (z.mood !== 'chase') return;
    }
    z.goal = { x: victim.position.x, z: victim.position.z };
    z.turnTo('chase');
  }

  /** It takes no notice, and comes on until it drops. */
  private burn(z: Zombie, share: number): void {
    if (!z.alive) return;
    z.health -= share * CONFIG.zombies.toughness;
    z.thaw = 1;
    z.roused = Math.max(z.roused, 20);
    // Fire on itself is nothing to stop and stare at.
    z.wise = Math.max(z.wise, 6);
    if (z.mood === 'lured') z.turnTo(z.goal ? 'check' : 'idle');
    z.rig.char.value = Math.min(1, z.rig.char.value + share * 0.9);
    if (z.health > 0.02) return;
    z.turnTo('dead');
    if (z.sunk < 0.35) { z.sunk = 0; z.lying ||= 1; }
    this.forget(z);
    this.moved.delete(z.key);
    if (!z.rig.lost.has('head')) this.onSound('dying', z.position, 1);
  }

  update(victim: Victim, dt: number): void {
    if ((this.untilScan -= dt) <= 0) { this.untilScan = 0.7; if (CONFIG.zombies.enabled) this.scan(victim.position); else for (const z of [...this.list]) this.remove(z); }
    victim.grabbed = victim.rooted = false;
    this.biteIn -= dt;
    this.clawIn -= dt;
    this.slipping -= dt;
    this.hush -= dt;
    const living = this.list.filter((z) => z.alive);
    for (const z of [...this.list]) this.act(z, victim, living, dt);
    if (!victim.grabbed) victim.struggle = 0;
  }

  /** The nearest thing worth biting that is not the player. */
  private other(z: Zombie, reach: number): Foe | null {
    let best: Foe | null = null, least = reach;
    for (const g of this.prey) for (const f of g.list) { const d = f.alive ? z.position.distanceTo(f.position) : 99; if (d < least) { least = d; best = f; } }
    return best;
  }

  private act(z: Zombie, victim: Victim, living: Zombie[], dt: number): void {
    if (z.rag && z.rising === 0) { z.time += dt; z.roused = Math.max(0, z.roused - dt); return this.sprawl(z, victim, dt); }
    if (z.mood === 'flung') return this.fling(z, dt);
    if (z.sunk > 0) return this.emerge(z, victim, living, dt);
    this.pace.set(z, z.speed);
    const c = CONFIG.zombies, { world } = this, at = z.position, dx = victim.position.x - at.x, dz = victim.position.z - at.z, d = Math.hypot(dx, dz), toHim = Math.atan2(dx, dz);
    z.time += dt;
    z.roused = Math.max(0, z.roused - dt);
    let goal: Spot | null = null, pace = 0, goes = false, agility = 2.2, face: number | null = null, reach = 0, grab = 0, beat = 0;
    if (z.alive) {
      // Cold stiffens them over a minute or so. Fire and blows loosen them fast.
      const heat = this.fires.warmthAt(at.x, at.z), warm = z.roused > 0 || heat > 0.12 || (!z.waits && this.mildness > z.numbs);
      if (z.waits && z.roused > 0) z.waits = false;
      z.thaw = clamp(z.thaw + (warm ? dt / (z.roused > 0 || heat > 0.12 ? 3.2 : 25) : -dt / 45), 0, z.lying && !warm ? 0.02 : 1);
      if (heat > 0.75 && !world.shelters.at(at.x, at.z)) { z.health -= c.fireHurts * dt; if (z.health <= 0) { z.turnTo('dead'); z.lying = 1; this.forget(z); return; } }
      if (z.lying && z.thaw > 0.5 && !z.crawls) z.lying = 0;
      if ((z.think -= dt) <= 0) { this.look(z, victim, 0.25); z.think = 0.25; }
      if ((z.mumble -= dt) <= 0 && z.stiff < 0.5) { z.mumble = (z.mood === 'chase' || z.mood === 'beat' ? 3 : 11) * (0.6 + Math.random()); if (z.mood === 'chase') this.cry(z, z.fast ? 0.7 : 0.1); else this.onSound('groan', at, z.mood === 'idle' ? 0.55 : 0.9); }

      const pushOn = lerp(0.5, 1, z.thaw), hurry = z.fast && !z.spent ? c.run : z.chase;
      if (z.fast) {
        z.ran = Math.max(0, z.ran + (z.spent || (z.speed < c.chase * 1.15 && z.mood !== 'chase' && z.mood !== 'grab') ? -dt * (c.sprints / c.recovers) : dt));
        if (z.ran > c.sprints * (0.75 + z.hardy)) z.spent = true; else if (z.ran <= 0) z.spent = false;
      }
      if (z.mood === 'idle') {
        goal = z.lying ? null : z.roam(dt); pace = c.walk;
      } else if (z.mood === 'follow') {
        const { leader } = z, front = this.front(z);
        const gap = leader ? Math.hypot(leader.position.x - at.x, leader.position.z - at.z) : 0;
        // Left behind, or the one in front has lost it too: on to where it last was, and look round there.
        if (!leader || !this.list.includes(leader) || !this.after(front) || gap > c.follows * 2.5) z.turnTo('search');
        else {
          // Just behind, each a little to its own side.
          const side = (z.hardy - 0.33) * 5, h = leader.heading;
          z.goal = { x: leader.position.x - Math.sin(h) * 1.4 + Math.cos(h) * side, z: leader.position.z - Math.cos(h) * 1.4 - Math.sin(h) * side };
          goal = z.goal; pace = gap > 6 ? hurry : Math.max(c.walk, Math.min(hurry, leader.speed * 1.12));
          if (Math.hypot(goal.x - at.x, goal.z - at.z) < 0.7) { goal = null; face = Math.atan2(front!.position.x - at.x, front!.position.z - at.z); }
          this.blocked(z, goal);
        }
      } else if (z.mood === 'check') {
        goal = z.goal; pace = z.chase * 0.85;
        if (!z.goal || Math.hypot(z.goal.x - at.x, z.goal.z - at.z) < 1.2 || z.time > 60) { z.goal = null; z.turnTo('search'); }
        this.blocked(z, goal);
      } else if (z.mood === 'lured') {
        // They gather round it and stand staring until it dies.
        const off = z.goal ? Math.hypot(z.goal.x - at.x, z.goal.z - at.z) : 0;
        if (z.goal && off > 1.1 + z.hardy * 2) { goal = z.goal; pace = z.fast && !z.spent ? c.run * 0.75 : z.chase * 0.95; } else if (z.goal) face = Math.atan2(z.goal.x - at.x, z.goal.z - at.z);
        this.blocked(z, goal);
      } else if (z.mood === 'search') {
        // Casting about, or following tracks in the snow if it finds them.
        const track = this.senses.trackNear(at.x, at.z, 3.2);
        if (track && !z.goal) z.goal = { x: track.x, z: track.z };
        else if (!z.goal && Math.random() < dt * 0.5) { const a = z.heading + (Math.random() - 0.5) * 3; z.goal = { x: at.x + Math.sin(a) * 5, z: at.z + Math.cos(a) * 5 }; }
        goal = z.goal; pace = z.went ? c.chase : c.walk * 1.25;
        if (z.goal && (Math.hypot(z.goal.x - at.x, z.goal.z - at.z) < 0.8 || z.stuck > 1.2)) z.goal = z.went = null;
        if (z.time > c.forgets) { z.notice = 0; z.went = z.goal = null; z.post.copy(at); z.turnTo('idle'); }
      } else if (z.mood === 'chase') {
        const rival = d > 4 ? this.other(z, 6) : null;
        if (rival) {
          goal = rival.position; pace = hurry; reach = 1;
          if (at.distanceTo(rival.position) < 1 + rival.girth && z.time > 1.2) { z.time = 0; rival.hit({ power: 0.3, from: at, at: new Vector3(rival.position.x, rival.position.y + rival.middle, rival.position.z), by: 'teeth' }); this.onSound('bite', at, 0.7); }
        } else {
          goal = z.goal; pace = hurry; agility = 3.4; reach = smoothstep(7, 2.5, d);
          if (d > 1.4 && (z.goal ? Math.hypot(z.goal.x - at.x, z.goal.z - at.z) < 0.9 : z.time > 1)) {
            // Not there: on the way he was going, then.
            z.goal = z.went ? { x: at.x + z.went.x * c.presses, z: at.z + z.went.z * c.presses } : null;
            z.turnTo('search');
          }
          // Through a car window, or with another holding him already, there is no need to spring.
          const easy = victim.grabbed || living.some((o) => o.mood === 'grab') || this.cab?.covers(victim.position.x, victim.position.z);
          if (this.slipping <= 0 && !z.haul && !victim.hurtles && (easy || !this.lunging) && d < (easy ? c.grabs : z.crawls ? c.lunges * 0.75 : c.lunges) && !victim.down && Math.abs(victim.position.y - at.y) < 1.2 && Math.abs(wrapAngle(toHim - z.heading)) < 0.9 && !this.walled(z, victim)) { z.turnTo(easy ? 'grab' : 'lunge'); z.bites = 0; this.onSound('rasp', at, 1.4); }
          else this.blocked(z, goal);
          if (z.mood === 'chase' && this.claw(z, victim, d, toHim, dt)) { face = toHim; agility = 6; pace *= 0.75; }
        }
      } else if (z.mood === 'lunge') {
        // Throws itself at him, arms out. There is just time to do something about it.
        reach = 1; grab = 0.55; face = toHim; agility = 7;
        const left = CONFIG.grapple.lungeSeconds - z.time;
        if (d > 0.72) { goal = victim.position; pace = clamp((d - 0.6) / Math.max(left, 0.1), c.chase, c.lungePace); }
        if (victim.down) z.turnTo('search');
        else if (victim.hurtles || left <= 0) {
          if (!victim.hurtles && d < c.grabs && !this.walled(z, victim)) z.turnTo('grab');
          else { this.slipping = Math.max(this.slipping, c.lungeAgain); z.reeling = 0.7; z.turnTo('chase'); }
        }
      } else if (z.mood === 'grab') {
        grab = 1; face = toHim; agility = 9;
        if (victim.down) z.turnTo('search');
        else if (victim.hurtles) z.turnTo('chase');
        else if (victim.struggle > this.hold(z)) {
          victim.struggle = 0;
          this.slipping = c.slips; this.clawIn = Math.max(this.clawIn, c.breath);
          this.onFree(z);
          for (const o of living) if (o.mood === 'grab') this.shake(o, victim);
        }
        else if (d > c.grabs + 0.4) z.turnTo('chase');
        // Pulls itself in close.
        else if (d > (this.cab?.covers(victim.position.x, victim.position.z) ? 1.15 : 0.75)) { goal = victim.position; pace = 2.2; }
        else {
          victim.grabbed = true;
          if (this.biteIn <= 0 && z.time > c.firstBite + z.bites * c.biteEvery) { z.bites = Math.floor((z.time - c.firstBite) / c.biteEvery) + 1; this.biteIn = c.biteGap; this.onSound('bite', at, 1); this.onBite(at); }
        }
      } else if (z.mood === 'beat') {
        const { way, shelter } = z;
        if (!way || !shelter || (way.isDoor && shelter.open)) z.turnTo('chase');
        else {
          const stand = shelter.beside(way.opening, 0.5), side = Math.atan2(shelter.beside(way.opening, 0).x - at.x, shelter.beside(way.opening, 0).z - at.z);
          goal = stand; pace = 0.7; face = side; beat = 1;
          if (way.broken) { if (way.isDoor || shelter === this.cab) z.turnTo('chase'); else { z.turnTo('climb'); z.from.copy(at); } }
          else if (z.time > 0.84) {
            z.time = 0;
            this.onSound('beat', at, way.boards > 0 ? 0.8 : 1);
            this.senses.make('beat', at.x, at.z);
            if (way.hit(1)) { this.onSound(way.isDoor ? 'beat' : 'glass', at, 1.3); this.onBreak(shelter, way); }
          }
          // It loses heart if nothing has stirred for a long while.
          if ((z.notice -= dt * 0.012) <= 0) { z.goal = null; z.turnTo('search'); }
        }
      } else if (z.mood === 'climb') {
        // Over the sill and down inside.
        const way = z.way!, shelter = z.shelter!, inside = shelter.beside(way.opening, -0.75), t = clamp(z.time / 2.4);
        at.x = lerp(z.from.x, inside.x, smoothstep(0.1, 0.9, t)); at.z = lerp(z.from.z, inside.z, smoothstep(0.1, 0.9, t));
        at.y = lerp(world.heightAt(z.from.x, z.from.z), shelter.floor, smoothstep(0.3, 0.8, t)) + Math.sin(Math.PI * t) * 0.55;
        z.heading = Math.atan2(inside.x - z.from.x, inside.z - z.from.z);
        z.speed = 0;
        reach = 1;
        if (t >= 1) z.turnTo('chase');
      } else if (z.mood === 'reel') { if (z.time > 1.1) z.turnTo('chase'); if (!z.goal) z.goal = { x: victim.position.x, z: victim.position.z }; }
      pace *= pushOn * (1 - z.stiff);
      agility *= 1 - z.stiff * 0.98;
      z.brisk = z.crawls ? 22 : z.mood === 'lunge' ? 13 : 5;
      // It gets no further than its arms have just pulled it.
      if (z.mood !== 'chase') z.claws = null;
      if (z.crawls) { goes = pace > 0.02 && goal !== null; pace = goes ? z.animator.drags.pace * CONFIG.gore.crawl * pushOn : 0; agility = Math.min(agility, 1.6); }
      else if (z.lying) pace = agility = 0;
      // Struck, it staggers a step and keeps coming.
      z.reeling = Math.max(0, z.reeling - dt / 1.1);
      if (!z.crawls) pace *= 1 - CONFIG.falls.checks * z.reeling;
      if (z.rag) pace *= z.rising;
      if (z.snagged) pace = 0;
    } else { z.haul = null; if (z.falls !== null) z.heading = wrapAngle(z.heading + wrapAngle(z.falls - z.heading) * (1 - Math.exp(-7 * dt))); }
    if (z.mood === 'climb' || z.mood === 'beat') z.haul = null;
    if (this.coughing(z, d, dt)) { goal = null; pace = 0; face = null; agility = 0; reach = 0; }
    if (z.mood === 'climb') { /* moved above */ }
    else if (z.haul) this.haulOn(z, pace, dt);
    else { z.slide(world, dt); if (z.alive) { z.walk(world, goal, pace, agility, living, dt, face); this.climbs(z, goal, dt); } }
    if (z.alive && !z.haul && !z.rag && z.mood !== 'grab' && z.mood !== 'climb' && d < 0.56 && !victim.down) z.push(world, victim.position, 0.56 - d);

    const far = z.rig.object.position.distanceTo(this.eye);
    z.rig.detail(far);
    z.rig.frost.value = damp(z.rig.frost.value, z.alive ? z.stiff * 0.62 + (z.lying ? 0.12 : 0) : Math.min(0.45, z.time * 0.004), z.stiff > 0.5 ? 0.6 : 1.4, dt);
    z.animator.update({
      x: at.x, y: at.y, z: at.z, heading: z.heading, speed: z.alive ? z.speed : 0, stagger: z.alive && !z.lying ? z.stagger : 0, reach, grab, beat, claw: z.claws === null ? 0 : Math.max(0.001, Math.min(1, z.claws / c.clawSeconds)), reel: Math.max(z.reeling, z.mood === 'reel' ? 1 - z.time / 1.1 : 0),
      stiff: z.alive ? z.stiff : 0, lying: z.lying, crawl: z.alive && z.crawls ? 1 : 0, goes, cough: z.cough, haul: z.haul?.how === 'over' ? z.haul : null, heightAt: (x, y) => z.mood === 'climb' ? at.y : z.haul ? underfoot(z.haul, world, x, y) : world.heightAt(x, y),
    }, dt);
    if (z.rag && z.alive) { z.rising += dt / CONFIG.falls.risesIn; if (z.rising >= 1) { z.rag = null; z.rising = 0; } else z.rag.apply(z.rig.object, z.rig.bones, 1 - smoothstep(0, 1, z.rising)); }
    if (z.animator.tripped) { z.animator.tripped = false; if (z.alive && !z.lying && z.speed > 2.2 && Math.random() < CONFIG.falls.theirTrips) { this.fell(z, null, { x: Math.sin(z.heading), z: Math.cos(z.heading) }); } }
    // Last, so that a fall begun here is not taken for one it is getting up from.
    if (z.alive && z.haul?.how === 'over' && z.haul.t >= 1) { const { way } = z.haul.plan; this.pace.set(z, 1.3); this.fell(z, null, { x: Math.sin(way) * 3, z: Math.cos(way) * 3 }); }
    this.overEdge(z);
  }
  private mouth = new Vector3();
  /** Now and then one stops, doubles over and brings up blood. A blow, or him close by, puts an end to it. True while it is at it. */
  private coughing(z: Zombie, d: number, dt: number): boolean {
    const c = CONFIG.zombies, calm = z.mood === 'idle' || z.mood === 'follow' || z.mood === 'check' || z.mood === 'search' || z.mood === 'lured' || (z.mood === 'chase' && d > c.coughClear);
    const able = calm && z.alive && !z.lying && !z.crawls && !z.rag && !z.haul && !z.snagged && !z.waits && z.reeling <= 0 && z.stiff < 0.3 && !z.rig.lost.has('head');
    if (z.cough === null) {
      if ((z.coughsIn -= dt) > 0 || !able || c.coughsAtOnce <= 0) return false;
      z.coughsIn = lerp(c.coughs[0], c.coughs[1], Math.random());
      if (this.list.filter((o) => o.cough !== null).length >= c.coughsAtOnce) return false;
      z.cough = 0;
    }
    const was = z.cough;
    z.cough += dt;
    // Cut short, it straightens up from however far over it is.
    if (!able && z.cough < FIT - 0.95) z.cough = z.cough < 0.7 ? FIT - (0.95 * z.cough) / 0.7 : FIT - 0.95;
    else for (const [at, hard] of HEAVES) if (was < at && z.cough >= at) {
      z.rig.bones.head.localToWorld(this.mouth.set(0, -0.02, 0.11));
      this.onSound('retch', z.position, 0.6 + 0.5 * hard);
      this.onCough(this.mouth, { x: Math.sin(z.heading), z: Math.cos(z.heading) }, hard);
    }
    if (z.cough >= FIT || !z.alive || z.rag) { z.cough = null; return false; }
    return able;
  }
  /** One comes up under his feet and catches him by the leg. `holds` if it does not let go. */
  unearth(at: Spot, him: Spot, holds: boolean): Zombie | null {
    if (this.slipping > 0 || this.list.length >= CONFIG.zombies.most + 6) return null;
    const z = this.bring(`+${this.extra++}`, at.x, at.z, Math.atan2(him.x - at.x, him.z - at.z), Math.floor(Math.random() * DEAD.length), 0, Math.random);
    z.thaw = 1; z.roused = 120; z.notice = 1; z.fast = false;
    z.sunk = CONFIG.underfoot.deep; z.grips = holds;
    z.turnTo('buried');
    this.onSound('rasp', z.position, 1.4);
    return z;
  }
  /** Holding on, and dragging itself up by him; then out by itself, once he is loose. Killed first, it stays where it is. */
  private emerge(z: Zombie, victim: Victim, living: Zombie[], dt: number): void {
    const c = CONFIG.zombies, b = CONFIG.underfoot, { world } = this, at = z.position, dx = victim.position.x - at.x, dz = victim.position.z - at.z, d = Math.hypot(dx, dz);
    z.time += dt; z.speed = 0;
    z.reeling = Math.max(0, z.reeling - dt / 1.1);
    if (z.alive) {
      z.heading = wrapAngle(z.heading + wrapAngle(Math.atan2(dx, dz) - z.heading) * (1 - Math.exp(-5 * dt)));
      if (z.grips && (victim.down || victim.hurtles || d > b.reach)) z.grips = false;
      if (z.grips && victim.struggle > this.hold(z)) {
        z.grips = false; victim.struggle = 0; this.slipping = b.lets;
        this.onKick(z);
        for (const o of living) if (o.mood === 'grab') this.shake(o, victim);
      }
      if (z.grips) {
        victim.grabbed = victim.rooted = true;
        z.sunk = damp(z.sunk, lerp(b.hands, b.waist, smoothstep(b.waits, b.waits + b.rises, z.time)), 9, dt);
        if (this.biteIn <= 0 && z.time > b.firstBite + z.bites * c.biteEvery) { z.bites = Math.floor((z.time - b.firstBite) / c.biteEvery) + 1; this.biteIn = c.biteGap; this.onSound('bite', at, 1); this.onBite(at); }
      } else if (z.time < b.waits) z.sunk = damp(z.sunk, b.hands, 14, dt);
      else {
        // In heaves, and not while it is still reeling.
        z.sunk -= dt * b.climbs * (0.55 + 0.9 * Math.max(0, Math.sin(z.time * 5))) * (1 - 0.7 * z.reeling);
        if (z.sunk <= 0) { z.sunk = 0; z.goal = { x: victim.position.x, z: victim.position.z }; z.turnTo('chase'); this.cry(z, 0.6); }
      }
    } else if (z.sunk > 1.3) z.sunk = Math.min(2.4, z.sunk + dt * 0.5);
    z.rig.detail(z.rig.object.position.distanceTo(this.eye));
    z.rig.frost.value = z.alive ? 0.25 : Math.min(0.45, 0.25 + z.time * 0.004);
    z.animator.update({ x: at.x, y: at.y, z: at.z, heading: z.heading, speed: 0, reach: 0, grab: 0, beat: 0, reel: z.reeling, stiff: 0, lying: 0, crawl: 0, heightAt: (x, y) => world.heightAt(x, y) - z.sunk }, dt);
    z.climbs = damp(z.climbs, z.alive && !z.grips && z.time > b.waits ? 1 : 0, 6, dt); z.slack = damp(z.slack, z.alive ? 0 : 1, 5, dt);
    if (z.sunk > 0) poseBuried(z.rig, z.sunk, z.climbs, z.slack, z.time);
  }
  /** He has kicked his leg loose. */
  onKick: (z: Zombie) => void = () => {};
  /** Where the camera is, for how much detail to draw. */
  readonly eye = new Vector3();

  /** Where to make for so as to meet him: ahead of him if he is on the move, and each a little to its own side, closing in as it gets near. */
  private meet(z: Zombie, victim: Victim): Spot {
    const c = CONFIG.zombies, { position: p, velocity: v } = victim, dx = p.x - z.position.x, dz = p.z - z.position.z, d = Math.hypot(dx, dz), pace = Math.hypot(v.x, v.z);
    z.went = pace > 0.8 ? { x: v.x / pace, z: v.z / pace } : null;
    // In a building or a car there is only the one way to him.
    if (d < 4 || this.world.shelters.at(p.x, p.z) || this.cab?.covers(p.x, p.z)) return { x: p.x, z: p.z };
    const near = smoothstep(4, 10, d), lead = Math.min(c.cutsOff * pace, d * 0.4) * near, side = (z.hardy - 0.33) * 4 * c.fansOut * Math.min(d, 20) * near;
    const to = { x: p.x + (pace > 0.1 ? (v.x / pace) * lead : 0) + (dz / d) * side, z: p.z + (pace > 0.1 ? (v.z / pace) * lead : 0) - (dx / d) * side };
    const s = this.world.gen.sample(to.x, to.z);
    return (s.waterDepth > 0 && s.ice === 0) || this.world.shelters.near(to.x, to.z, 2) ? { x: p.x, z: p.z } : to;
  }

  private look(z: Zombie, victim: Victim, dt: number): void {
    if (z.stiff > 0.6 || z.mood === 'lunge' || z.mood === 'grab' || z.mood === 'climb' || z.mood === 'flung') return;
    const c = CONFIG.zombies;
    const near = Math.hypot(victim.position.x - z.position.x, victim.position.z - z.position.z);
    this.lure(z, near < CONFIG.flare.minds && !victim.down, dt);
    const seen = victim.down ? 0 : (z.mood === 'lured' && near > CONFIG.flare.minds ? CONFIG.flare.dulls : 1) * this.senses.sees(z.position, 1.5, z.mood === 'chase' ? null : z.heading, victim, c.eyes);
    z.notice = clamp(z.notice + (seen > 0.05 ? seen * dt * (victim.prone ? 0.35 : victim.sneaking ? 0.4 : 1.7) * c.spots : -dt * 0.12), 0, 1);
    if (z.mood === 'chase' || z.mood === 'beat') { if (seen > 0.05) { z.goal = this.meet(z, victim); z.notice = 1; } return; }
    if (z.notice >= 0.55 && seen > 0.05) {
      z.goal = { x: victim.position.x, z: victim.position.z };
      if (z.mood === 'lured') z.wise = 8;
      if (z.mood !== 'reel') { z.turnTo('chase'); this.cry(z, z.fast ? 1 : c.screams); this.crier = z; this.senses.make('cry', z.position.x, z.position.z, 0.7); this.crier = null; }
    } else if (z.notice > 0.2 && z.mood === 'idle' && seen > 0.05) { z.goal = { x: victim.position.x, z: victim.position.z }; z.turnTo('check'); }
    else if (z.mood === 'idle' || z.mood === 'search') {
      const prey = z.mood === 'idle' ? this.other(z, 9) : null;
      if (prey) { z.goal = { x: prey.position.x, z: prey.position.z }; z.turnTo('chase'); } else this.fallIn(z, dt);
    }
  }

  /** A flare on the ground takes their mind off anything that is not right in front of them. */
  private lure(z: Zombie, close: boolean, dt: number): void {
    z.wise = Math.max(0, z.wise - dt);
    const to = z.wise > 0 || close || z.mood === 'reel' ? null : this.senses.lureFrom(z.position, 1.5);
    if (z.mood === 'lured') {
      if (to) z.goal = { x: to.x, z: to.z }; else { z.goal = null; z.notice = Math.min(z.notice, 0.3); z.turnTo('search'); }
    } else if (to && Math.random() < (z.mood === 'chase' || z.mood === 'beat' ? 0.3 : 0.6)) {
      // Not all at once: heads turn one after another.
      if (Math.random() < 0.5) this.onSound('groan', z.position, 0.9);
      z.goal = { x: to.x, z: to.z };
      z.notice = 0;
      z.turnTo('lured');
    }
  }

  /** Is there a wall or shut door between them? */
  private walled(z: Zombie, victim: Victim): boolean {
    const a = this.world.shelters.at(z.position.x, z.position.z), b = this.world.shelters.at(victim.position.x, victim.position.z);
    if (this.cab?.covers(victim.position.x, victim.position.z)) return !this.cab.breached;
    return a !== b && !(a ?? b)!.open;
  }

  /** Near enough to touch, it need not have hold of him: it draws an arm back and rakes him, and any number can. True while it is about it. */
  private claw(z: Zombie, victim: Victim, d: number, toHim: number, dt: number): boolean {
    const c = CONFIG.zombies, lands = c.clawSeconds * c.clawLands;
    z.clawsIn -= dt;
    const able = !z.crawls && !z.lying && !z.rag && !z.haul && z.arms > 0 && z.reeling < 0.3 && !victim.down && Math.abs(victim.position.y - z.position.y) < 1.2;
    if (z.claws === null) {
      if (!able || z.clawsIn > 0 || d > c.clawsFrom || Math.abs(wrapAngle(toHim - z.heading)) > 0.9 || this.walled(z, victim)) return false;
      z.claws = 0;
      if (Math.random() < 0.5) this.onSound('rasp', z.position, 0.8);
    }
    const was = z.claws;
    z.claws += dt;
    if (!able) { z.claws = null; return false; }
    if (was < lands && z.claws >= lands) {
      // It misses anyone who has got out of reach, or is throwing himself out of the way.
      if (d < c.clawReach && !victim.hurtles && this.clawIn <= 0 && !this.walled(z, victim)) { this.clawIn = c.clawGap; this.onSound('bite', z.position, 0.55); this.onClaw(z.position); }
    }
    if (z.claws >= c.clawSeconds) { z.claws = null; z.clawsIn = c.clawEvery * (0.6 + Math.random() * 0.8); }
    return true;
  }

  /** Up against a shut building with what it wants inside: pick a way in and start on it. */
  private blocked(z: Zombie, goal: Spot | null): void {
    if (!goal) return;
    const inside = this.world.shelters.at(goal.x, goal.z), here = this.world.shelters.at(z.position.x, z.position.z);
    const cab = !here && this.cab?.covers(goal.x, goal.z) ? this.cab : null, shelter: Den | null = cab ?? (inside && inside !== here ? inside : here && here !== inside ? here : null);
    // Through the hole beside him, if there is one.
    if (cab?.breached) { z.goal = cab.beside(cab.door.opening, 0.1); return; }
    if (!shelter || shelter.open) return;
    const reach = (b: Barrier) => { const s = shelter.beside(b.opening, 0.5); return Math.hypot(s.x - z.position.x, s.z - z.position.z); };
    // Within arm's length of a window it will do, unless others have it already; most end up at the door.
    const taken = (b: Barrier) => this.list.filter((o) => o !== z && o.way === b && (o.mood === 'beat' || o.mood === 'climb')).length;
    const ways: readonly Barrier[] = here ? [shelter.door] : shelter.barriers.filter((b) => taken(b) < 2);
    const best = [...ways].sort((a, b) => reach(a) - reach(b))[0];
    if (best && reach(best) < 1.3) { z.way = best; z.shelter = shelter; z.notice = 1; z.turnTo('beat'); }
    else if (best && !best.isDoor && z.stuck > 0.5) z.goal = shelter.beside(best.opening, 0.4);
  }

  /** The one springing at him, and the first of those that have hold of him. */
  get lunging(): Zombie | null { return this.list.find((z) => z.mood === 'lunge') ?? null; }
  get holder(): Zombie | null { return this.list.find((z) => z.mood === 'grab' || (z.alive && z.grips)) ?? null; }
  /** How much pulling it takes to get loose of one. */
  hold(z: Zombie): number { return CONFIG.zombies.breakFree * (z.arms === 2 ? 1 : z.arms ? 0.55 : 0.2); }
  /** The nearest that is after him, on its feet, close enough to lay hands on and not behind him. */
  within(at: Vector3, heading: number, reach: number): Zombie | null {
    let best: Zombie | null = null, least = reach;
    for (const z of this.list) {
      const dx = z.position.x - at.x, dz = z.position.z - at.z, d = Math.hypot(dx, dz);
      if (d < least && (z.mood === 'chase' || z.mood === 'reel') && !z.rag && !z.haul && !z.snagged && Math.abs(wrapAngle(Math.atan2(dx, dz) - heading)) < 1.3) { least = d; best = z; }
    }
    return best;
  }
  /** He has it off its feet: it goes where the throw does until he lets go. */
  hurl(z: Zombie, t: Throw): void {
    z.turnTo('flung');
    z.flight = t; z.rag = null; z.rising = 0; z.haul = null; z.speed = 0;
    this.slipping = Math.max(this.slipping, CONFIG.zombies.lungeAgain);
    this.onSound('rasp', z.position, 1.2);
  }
  /** A boot in the face for one on its belly. */
  kickOff(z: Zombie, t: Throw): void {
    const x = Math.sin(t.from), y = Math.cos(t.from);
    z.turnTo('reel'); z.reeling = 1; z.knock(x, y, 1.1);
    z.animator.jolt.hit(0, -1, 0.8);
    this.slipping = Math.max(this.slipping, CONFIG.zombies.lungeAgain);
    this.onSound('pained', z.position, 1);
  }
  private fling(z: Zombie, dt: number): void {
    const t = z.flight!, c = CONFIG.grapple, { object, bones } = z.rig;
    z.time += dt;
    z.animator.update({ x: t.middle.x, y: 0, z: t.middle.z, heading: z.heading, speed: 0, reach: 1, grab: 0.8, beat: 0, reel: 0.5, stiff: 0, lying: 0, crawl: 0, heightAt: () => t.him.y }, dt);
    // Doubled up over his hip, then stretched out as it comes off, with its legs and head trailing after the rest.
    const k = t.t / c.letsGo, fold = smoothstep(0.25, 0.6, k) * (1 - 0.75 * smoothstep(0.7, 1.05, k)), whip = smoothstep(0.45, 0.8, k), late = smoothstep(0.3, 0.75, k), kick = Math.sin(k * 7) * late;
    bones.hips.rotation.x += fold * 0.2; bones.spine.rotation.x += fold * 0.5 - whip * 0.18; bones.chest.rotation.x += fold * 0.35 - whip * 0.16; bones.chest.rotation.z += t.side * fold * 0.25; bones.head.rotation.x += fold * 0.35 - whip * 0.45;
    bones.thighL.rotation.x += -0.5 * fold + 0.6 * late + 0.22 * kick; bones.thighR.rotation.x += -0.2 * fold + 0.15 * late - 0.2 * kick; bones.thighL.rotation.z += 0.24 * late; bones.thighR.rotation.z -= 0.3 * late;
    bones.shinL.rotation.x += 0.45 * fold + 0.35 * late; bones.shinR.rotation.x += 0.25 * fold + 0.8 * late - 0.3 * whip;
    // It lets go of him and flails.
    bones.armL.rotation.x -= whip * 0.7; bones.armR.rotation.x += whip * 0.5; bones.armL.rotation.z -= whip * 0.5; bones.armR.rotation.z += whip * 0.65;
    t.root(object.position); object.quaternion.copy(t.turn);
    z.position.set(t.middle.x, this.world.heightAt(t.middle.x, t.middle.z), t.middle.z);
    z.heading = t.way;
    z.rig.detail(object.position.distanceTo(this.eye));
    if (t.t < c.letsGo) return;
    t.gone = true; z.flight = null;
    const { velocity, spin } = t.flight(), x = Math.sin(t.way), y = Math.cos(t.way);
    z.rag = new Ragdoll(object, bones, velocity, spin);
    let down = false;
    z.rag.onThump = (n) => { if (!down) { down = true; this.onSlam(z.position, Math.min(1, 0.5 + n / 8)); } else this.onSound('thud', z.position, Math.min(1, n / 6)); };
    z.lying = 1; z.lieFor = lerp(c.stuns[0], c.stuns[1], Math.random());
    z.roused = 45;
    z.health -= c.harms;
    if (z.health <= 0.02) { z.turnTo('dead'); this.forget(z); this.moved.delete(z.key); if (!z.rig.lost.has('head')) this.onSound('dying', z.position, 1); } else { z.goal = { x: t.him.x, z: t.him.z }; z.turnTo('chase'); this.onSound('pained', z.position, 1); }
    // Anything in the way of it goes over as well, or is knocked back.
    for (const o of this.list) {
      const dx = o.position.x - t.him.x - x * 1.1, dz = o.position.z - t.him.z - y * 1.1;
      if (o === z || !o.alive || o.rag || o.snagged || o.crawls || o.lying || o.mood === 'climb' || Math.hypot(dx, dz) > c.bowls) continue;
      if (o.mood === 'grab' || o.mood === 'lunge') o.turnTo('chase');
      o.reeling = 1; o.knock(x, y, 0.5);
      if (Math.random() < c.bowledOver) this.fell(o, null, { x: x * 3, z: y * 3 });
    }
  }

  /** He has pulled free. */
  private shake(z: Zombie, victim: Victim): void {
    z.push(this.world, victim.position, 0.7);
    z.turnTo('reel');
    if (!z.crawls && Math.random() < CONFIG.falls.shaken) { const dx = z.position.x - victim.position.x, dz = z.position.z - victim.position.z, d = Math.hypot(dx, dz) || 1; this.fell(z, null, { x: (dx / d) * 2.5, z: (dz / d) * 2.5 }); }
  }
}
