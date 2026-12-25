import { AdditiveBlending, CanvasTexture, Group, Sprite, SpriteMaterial, Vector3 } from 'three';
import type { Blow, Foe, FoeGroup, Foes } from '../combat/Foes';
import { cuts, landing, mark, struck } from '../combat/wounds';
import type { Shooter } from '../combat/Gunfire';
import { CONFIG } from '../config';
import { clamp, damp, DEG, lerp, smoothstep, wrapAngle } from '../core/math';
import { cellSeed, createRng } from '../core/random';
import { FIREARMS, FIREARM_IDS, isFirearm, type FirearmId, type Guns } from '../gear/firearms';
import type { GearId } from '../gear/types';
import type { FindId } from '../items/Pickups';
import { SURVIVORS } from '../people/looks';
import type { Severed } from '../people/limbs';
import { createPerson, type Person } from '../people/person';
import { Animator } from '../player/Animator';
import { PROPS } from '../world/props/catalog';
import type { Noise, Quarry, Senses } from '../world/Senses';
import type { Shelter } from '../world/shelters/Shelters';
import type { World } from '../world/World';
import { Walker, type Spot } from './Walker';
import { ZombieAnimator } from './ZombieAnimator';

export type SurvivorSound = 'mutter' | 'shout' | 'hurt' | 'splat';
/** Each step up shows: going about his day, stopping to look, coming to find you, and fighting. */
export type Mood = 'calm' | 'wary' | 'search' | 'fight' | 'dead';
type Chore = 'post' | 'stove' | 'round' | 'chop' | 'watch';

/** Whoever they are after, as something that can also be shot. */
export interface Hunted extends Quarry { down: boolean; heading: number }

class Survivor extends Walker implements Foe, Shooter {
  mood: Mood = 'calm';
  time = 0;
  health = CONFIG.survivors.toughness;
  /** How sure he is that someone is there, 0 to 1. */
  notice = 0;
  /** Where he last saw or heard something. */
  goal: Spot | null = null;
  /** What he is fighting: the player, or something else that came close. */
  target: Foe | null = null;
  seen = 0;
  /** Seconds since he last had it in sight, and since the fight began. */
  blind = 0;
  fought = 0;
  /** Seconds he must still wait before a first shot, so there is always a warning. */
  hold = 0;
  /** Seconds the aim has had to settle, and until he may pull the trigger again. */
  settled = 0;
  rest = 0;
  raise = 0;
  shots = 0;
  /** Behind something, for this many seconds more. */
  hiding = 0;
  hidden: Spot | null = null;
  /** Robbed, and following whoever did it. */
  angry = false;
  station: Spot | null = null;
  replan = 0;
  /** Off on a trip. */
  out = false;
  /** Which way he faces while he stands about. */
  facing = 0;
  chore: Chore = 'post';
  left = 0;
  spot: Spot | null = null;
  face: number | null = null;
  track = -1;
  think = Math.random() * 0.2;
  kneeling = false;
  asleep = false;
  huddle = 0;
  /** Come to take somebody back: the door he makes for, and where to once it is done. */
  raids: Shelter | null = null;
  leaves: Spot | null = null;
  turnRate = 0;
  frail = 0;
  /** Longest he has ever been held up, for tests. */
  worstStuck = 0;
  rounds = 0;
  readonly mark3 = new Vector3();
  /** Their guns have no silencers. */
  readonly bare = true;
  readonly middle = 1.25;
  readonly girth = 0.25;
  readonly animator: Animator;
  readonly guns: Guns;
  fallen: ZombieAnimator | null = null;
  lying = 1;
  onHit: (blow: Blow) => void = () => {};

  constructor(readonly key: string, readonly rig: Person, readonly home: Shelter, readonly weapon: GearId, readonly lookout: boolean, readonly foes: Foes, readonly order: number) {
    super(0.28);
    this.animator = new Animator(rig);
    this.guns = this.animator.guns;
    this.animator.gear.plain();
  }
  get alive(): boolean { return this.mood !== 'dead'; }
  /** Which way to turn as it falls, so it goes down the way it was struck. */
  falls: number | null = null;
  get wound(): { x: number; z: number } { const a = this.falls ?? this.heading; return { x: this.position.x + Math.sin(a) * this.lying * 0.35, z: this.position.z + Math.cos(a) * this.lying * 0.35 }; }
  get gun(): FirearmId | null { return isFirearm(this.weapon) ? this.weapon : null; }
  holds(p: Vector3): boolean {
    const y = p.y - this.position.y, low = this.kneeling ? 0.55 : 0;
    return y > 0 && y < 1.8 - low && Math.hypot(p.x - this.position.x, p.z - this.position.z) < (y > 1.5 - low ? 0.17 : 0.26);
  }
  get unaware(): boolean { return this.mood === 'calm' || this.mood === 'wary'; }
  hit(blow: Blow): void { this.onHit(blow); }
  /** Seconds since he was last alight. */
  cooled = 9;
  onBurn: (share: number) => void = () => {};
  burn(share: number): void { this.onBurn(share); }
  shoulderPoint(out: Vector3): Vector3 { return out.copy(this.position).setY(this.position.y + 1.42); }
  gunPoint(where: 'muzzle' | 'ejection', out: Vector3): Vector3 { const id = this.gun ?? 'shotgun'; return this.animator.gear.place(id, (where === 'muzzle' && FIREARMS[id].bare?.muzzle) || FIREARMS[id].points[where], out); }
  /** Those of his own he has already found dead. */
  readonly found = new Set<Survivor>();
  turnTo(mood: Mood): void { this.mood = mood; this.time = 0; }
}
export type { Survivor };

/** People living in other shelters. They keep to themselves until they find someone near their door. */
export class Survivors implements FoeGroup {
  readonly group = new Group();
  readonly list: Survivor[] = [];
  onSound: (kind: SurvivorSound, at: Vector3, loudness: number) => void = () => {};
  onStep: (x: number, z: number, heading: number, side: number) => void = () => {};
  onShoot: (who: Survivor, gun: FirearmId) => void = () => {};
  onGun: (who: Survivor, gun: FirearmId, does: 'cycle' | 'insert' | 'eject' | 'unload') => void = () => {};
  onDoor: (at: Vector3, broken: boolean) => void = () => {};
  /** What someone was carrying when they fell. */
  onDrop: (key: string, at: Spot, what: FindId, count: number) => void = () => {};
  /** Everyone they will fight, the player first. Set once in main. */
  foes!: Foes;
  player!: Foe;
  /** Others that will make them forget him: the dead, and wolves. */
  others: FoeGroup[] = [];
  readonly eye = new Vector3();
  night = 0;
  private gone = new Set<string>();
  /** Trips out by day, for each shelter. */
  private trips = new Map<Shelter, { left: number; out: boolean; one: boolean }>();
  /** Robbed while they were out or asleep, and they do not know it yet. */
  private missing = new Set<Shelter>();
  private glint: Sprite;
  /** Their own noise does not alarm them. */
  private own = false;
  private at = new Vector3();
  private to = new Vector3();

  constructor(private world: World, private senses: Senses) {
    senses.listen((n) => { if (!this.own) this.hear(n); });
    this.glint = new Sprite(new SpriteMaterial({ map: star(), blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    // Far brighter than snow, so it blooms even by day.
    this.glint.material.color.setRGB(14, 12.5, 9);
    this.glint.visible = false;
    this.group.add(this.glint);
  }

  enter(world: World): void {
    for (const s of this.list) this.group.remove(s.rig.object);
    this.list.length = 0;
    this.world = world;
    this.gone.clear();
    this.trips.clear();
    this.missing.clear();
  }
  save(): string[] { return [...this.gone]; }
  load(gone: string[]): void { this.enter(this.world); this.gone = new Set(gone); }

  /** How many of a shelter's people are still alive. */
  living(shelter: Shelter): number {
    const n = this.world.shelters.list.indexOf(shelter);
    let count = 0;
    for (let i = 0; i < shelter.stock.people; i++) if (!this.gone.has(`${n}.${i}`)) count++;
    return count;
  }

  /** Something has been taken from here. */
  robbed(shelter: Shelter): void { if (this.living(shelter)) this.missing.add(shelter); }
  /** One of them turns up, bound for his door. */
  send(key: string, from: Shelter, to: Shelter, way: number, i: number): Survivor {
    this.gone.delete(key);
    const s = this.bring(key, from, this.world.shelters.list.indexOf(from), i + 5);
    for (let d = 62; d > 20; d -= 6) {
      const a = way + (i - 1) * 0.12, x = to.plan.x + Math.sin(a) * d, z = to.plan.z + Math.cos(a) * d, site = this.world.gen.sample(x, z);
      if (site.waterDepth > 0 && !site.ice) continue;
      const spot = this.world.freeSpot(x, z, 0.4);
      s.place(this.world, spot.x, spot.z, a + Math.PI);
      break;
    }
    s.raids = to;
    return s;
  }
  /** One of them out in the open somewhere, unless he has fallen already. */
  post(key: string, from: Shelter, at: Spot, i: number): Survivor | null {
    if (this.gone.has(key)) return null;
    const s = this.bring(key, from, this.world.shelters.list.indexOf(from), i + 9), spot = this.world.freeSpot(at.x, at.z, 0.4);
    s.place(this.world, spot.x, spot.z, 0);
    s.raids = from;
    return s;
  }
  dismiss(s: Survivor): void { this.group.remove(s.rig.object); this.list.splice(this.list.indexOf(s), 1); }

  /** Bring in the people of any shelter close enough to matter, and forget those left far behind. */
  private gather(at: Vector3): void {
    const c = CONFIG.survivors;
    this.world.shelters.list.forEach((shelter, n) => {
      if (!shelter.stock.people || Math.hypot(shelter.plan.x - at.x, shelter.plan.z - at.z) > c.appear) return;
      for (let i = 0; i < shelter.stock.people; i++) {
        const key = `${n}.${i}`;
        if (this.gone.has(key) || this.list.some((s) => s.key === key)) continue;
        this.bring(key, shelter, n, i);
        return; // one at a time, so nobody notices the work
      }
    });
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      if (s.raids && s.alive) continue;
      if (Math.hypot(s.position.x - at.x, s.position.z - at.z) < c.appear + 40 || Math.hypot(s.home.plan.x - at.x, s.home.plan.z - at.z) < c.appear + 20) continue;
      this.group.remove(s.rig.object);
      this.list.splice(i, 1);
    }
  }

  private bring(key: string, home: Shelter, n: number, i: number): Survivor {
    const rng = createRng(cellSeed(this.world.gen.seed, n, i, 91)), lookout = home.stock.lookout && i === 0, roll = rng(), c = CONFIG.survivors;
    const weapon: GearId = lookout ? 'rifle' : roll < c.shotguns ? 'shotgun' : roll < c.shotguns + c.pistols ? 'pistol' : 'axe';
    const s = new Survivor(key, createPerson(SURVIVORS[(n + i) % SURVIVORS.length]), home, weapon, lookout, this.foes, i);
    const post = home.layout.posts[i % home.layout.posts.length], at = home.toWorld(post.x, post.z);
    s.place(this.world, at.x, at.z, home.plan.rotation + (rng() - 0.5) * 2);
    s.rounds = lookout ? 8 : 6 + Math.floor(rng() * 6);
    const { loadout } = s.animator;
    loadout.gain(weapon, false);
    if (weapon !== 'axe') loadout.gain('axe', false);
    for (const id of FIREARM_IDS) {
      const gun = s.guns[id], def = FIREARMS[id];
      gun.reset(gun.numbers.holds);
      gun.takeRound = () => s.rounds > 0 && s.rounds-- > 0;
      gun.hasMore = () => s.rounds > 0;
      gun.onFire = () => { this.make(() => this.senses.make(def.bare?.noise ?? def.noise, s.position.x, s.position.z)); this.onShoot(s, id); s.settled *= 0.55; s.shots++; };
      gun.onCycle = () => this.onGun(s, id, 'cycle');
      gun.onInsert = () => this.onGun(s, id, 'insert');
      gun.onEject = () => this.onGun(s, id, 'eject');
      gun.onUnload = () => this.onGun(s, id, 'unload');
    }
    s.animator.onFootstep = (x, z, h, side) => { this.onStep(x, z, h, side); this.make(() => this.senses.make('walk', x, z, 0.7)); };
    s.onHit = (blow) => this.strike(s, blow);
    s.onBurn = (share) => this.burn(s, share);
    this.group.add(s.rig.object);
    this.list.push(s);
    return s;
  }
  private make(noise: () => void): void { this.own = true; noise(); this.own = false; }

  private hear(n: Noise): void {
    for (const s of this.list) {
      if (!s.alive) continue;
      const d = Math.hypot(s.position.x - n.x, s.position.z - n.z), here = this.world.shelters.at(s.position.x, s.position.z);
      // Walls keep sound out as well as in.
      const reach = n.reach * (here && here !== this.world.shelters.at(n.x, n.z) ? lerp(CONFIG.senses.wallsMuffle, 1, here.swing * 0.7) : 1);
      if (d > reach * (s.asleep ? CONFIG.band.sleepers : 1) || s.mood === 'fight') continue;
      const plain = 1 - d / reach, off = d * 0.2;
      s.goal = { x: n.x + (Math.random() - 0.5) * off, z: n.z + (Math.random() - 0.5) * off };
      s.notice = Math.min(0.75, s.notice + 0.15 + plain * 0.5);
      if (s.mood === 'calm') this.alert(s);
      else if (s.mood === 'search') s.time = Math.min(s.time, 8);
    }
  }
  private alert(s: Survivor): void { s.asleep = false; s.turnTo('wary'); this.onSound('mutter', s.position, 0.9); }

  /** From now on it is to the end. The shout brings the rest, and anything else that hears it. */
  private engage(s: Survivor, target: Foe, told = false): void {
    const c = CONFIG.survivors;
    if (s.mood !== 'fight') {
      s.fought = 0;
      s.hold = (s.lookout ? c.lookoutWarns : c.warns) + Math.random() * 0.6;
      s.settled = 0;
      s.replan = 0;
      if (!told) { this.onSound('shout', s.position, 1); this.make(() => this.senses.make('cry', s.position.x, s.position.z)); }
      if (target === this.player && !told) for (const o of this.list) if (o !== s && o.alive && o.mood !== 'fight' && o.position.distanceTo(s.position) < c.calls) { o.goal = { x: target.position.x, z: target.position.z }; o.notice = 0.8; this.engage(o, target, true); }
    }
    s.target = target;
    s.blind = 0;
    s.asleep = false;
    s.turnTo('fight');
  }

  /** Burning ground, which they keep out of. Set once in main. */
  hot: { flee(x: number, z: number, margin: number): Spot | null; bars(from: Spot, to: Spot): boolean } | null = null;
  private burn(s: Survivor, share: number): void {
    if (!s.alive) return;
    if (s.cooled > 1) { this.onSound('hurt', s.position, 1.2); if (s.mood !== 'fight') { s.goal = { x: this.player.position.x, z: this.player.position.z }; this.engage(s, this.player); } }
    s.cooled = 0;
    s.health -= share * CONFIG.survivors.toughness * 0.62;
    s.rig.char.value = Math.min(1, s.rig.char.value + share * 0.8);
    if (s.health <= 0) this.fall(s, 1, s.heading);
  }

  private strike(s: Survivor, blow: Blow): void {
    if (!s.alive) return;
    const c = CONFIG.survivors, head = blow.at.y - s.position.y > (s.kneeling ? 0.95 : 1.48);
    s.health = head && blow.by === 'shot' && c.unawares && s.mood !== 'fight' ? 0 : s.health - blow.power * (head ? c.headWorth : 1);
    const way = landing(s.position, s.heading, blow), low = blow.at.y - s.position.y < 0.7;
    mark(s.rig, blow, way.side, way.front, low, head);
    s.animator.jolt.hit(way.side, way.front, Math.min(1, blow.power) * (blow.by === 'axe' ? 0.75 : 0.4));
    s.animator.flinch.hit(s.rig.object, s.rig.bones, struck(s.rig, blow, way.side, low, head, null), way, blow.centre ?? blow.at, blow.power, s.health > 0);
    s.knock(way.x, way.z, blow.drives !== undefined ? blow.drives * 0.8 : 0.18 + 0.42 * Math.min(1.2, blow.power));
    s.settled = 0;
    s.rest = Math.max(s.rest, 0.7);
    for (const id of FIREARM_IDS) s.guns[id].stop();
    this.onSound('splat', s.position, Math.min(1, 0.4 + blow.power * 0.4));
    if (s.health <= 0) {
      for (const part of cuts(s.rig, blow, way.side, low, head)) { const piece = s.rig.sever(part); if (piece) this.onSever(s, piece, way, blow.power); }
      const lying = way.front > 0 ? 1 : -1;
      this.fall(s, lying, Math.atan2(way.x, way.z) + (lying > 0 ? 0 : Math.PI));
      return;
    }
    this.onSound('hurt', s.position, 1);
    // Whoever did that has all his attention.
    const from = blow.by === 'teeth' || blow.by === 'hands' ? this.nearOther(s, 4) ?? this.player : this.player;
    s.goal = { x: from.position.x, z: from.position.z };
    if (s.mood === 'fight') s.target = from; else this.engage(s, from);
    s.hold = Math.min(s.hold, 0.8);
    if (s.health < c.toughness * c.backsOff && s.hiding <= 0) { s.hiding = 5; s.hidden = this.cover(s, from.position, true); }
  }

  /** Down for good, with whatever he carried beside him. */
  private fall(s: Survivor, lying: number, falls: number): void {
    s.lying = lying;
    s.falls = falls;
    s.turnTo('dead');
    s.fallen = new ZombieAnimator(s.rig, s.animator.jolt, s.animator.flinch);
    const { loadout } = s.animator;
    this.gone.add(s.key);
    const drop = (i: number, what: FindId, count: number) => { const a = s.heading + i * 2.1, p = this.world.freeSpot(s.position.x + Math.sin(a) * 0.75, s.position.z + Math.cos(a) * 0.75, 0.1); this.onDrop(`fell:${s.key}:${what}`, p, what, count); };
    drop(0, s.weapon, 1);
    if (s.gun && s.rounds > 0) drop(1, FIREARMS[s.gun].ammo, Math.min(s.rounds, s.lookout ? 5 : 6));
    if (Number(s.key.split('.')[1]) === 0) drop(2, 'bandage', 1);
    // What he held is on the ground now.
    loadout.clear();
    s.animator.gear.hide();
  }

  /** A piece has come off one of them. */
  onSever: (who: Foe & { rig: Person }, piece: Severed, way: { x: number; z: number }, power: number) => void = () => {};

  private nearOther(s: Survivor, reach: number): Foe | null {
    let best: Foe | null = null, least = reach;
    for (const g of this.others) for (const f of g.list) {
      if (!f.alive || ('stiff' in f && (f as { stiff: number }).stiff > 0.5)) continue;
      const d = s.position.distanceTo(f.position);
      if (d < least) { least = d; best = f; }
    }
    return best;
  }

  update(quarry: Hunted, dt: number): void {
    if (CONFIG.survivors.enabled) this.gather(quarry.position); else if (this.list.length) this.enter(this.world);
    const living = this.list.filter((s) => s.alive);
    this.glint.visible = false;
    for (const s of this.list) this.act(s, quarry, living, dt);
  }

  /** Look about, a few times a second. */
  private look(s: Survivor, quarry: Hunted, dt: number): void {
    const c = CONFIG.survivors, keen = s.lookout && s.mood !== 'search' ? c.lookoutSees : 1, around = s.mood === 'fight' ? null : s.heading;
    s.seen = quarry.down || s.asleep ? 0 : this.senses.sees(s.position, s.kneeling ? 0.95 : 1.55, around, quarry, keen);
    if (s.mood === 'fight') {
      const other = this.nearOther(s, 7), d = s.position.distanceTo(quarry.position);
      if (other && other.position.distanceTo(s.position) < d) s.target = other;
      else if (s.target !== this.player && (!s.target?.alive || s.target.position.distanceTo(s.position) > 14)) {
        if (s.seen > 0.05) s.target = this.player; else if (other) s.target = other; else { s.target = null; s.turnTo('search'); s.goal ??= { x: s.position.x, z: s.position.z }; }
      }
      const { target } = s;
      if (!target) return;
      const seen = target === this.player ? s.seen > 0.02 : this.senses.clear(this.at.copy(s.position).setY(s.position.y + 1.5).clone(), this.to.copy(target.position).setY(target.position.y + target.middle).clone()) > 0.1;
      if (seen) { s.blind = 0; s.goal = { x: target.position.x, z: target.position.z }; } else s.blind += dt;
      return;
    }
    s.notice = clamp(s.notice + (s.seen > 0.04 ? s.seen * dt * c.notices * (quarry.prone ? 0.35 : quarry.sneaking ? 0.55 : 1) * (s.mood === 'calm' ? 1 : 1.6) : -dt * 0.06));
    if (s.seen > 0.04) {
      s.goal = { x: quarry.position.x, z: quarry.position.z };
      if (s.notice >= 0.95) return this.engage(s, this.player);
      if (s.notice > 0.25 && s.mood === 'calm') return this.alert(s);
      if (s.mood === 'search') s.time = Math.min(s.time, 5);
    }
    this.discover(s);
    const other = this.nearOther(s, c.minds);
    if (other && this.senses.clear(this.at.copy(s.position).setY(s.position.y + 1.5).clone(), this.to.copy(other.position).setY(other.position.y + other.middle).clone()) > 0.1) this.engage(s, other);
  }

  /** One of his own lying there, in front of him and in plain sight: he goes to look, and then for whoever did it. */
  private discover(s: Survivor): void {
    if (s.asleep) return;
    for (const o of this.list) {
      if (o.alive || s.found.has(o)) continue;
      const dx = o.position.x - s.position.x, dz = o.position.z - s.position.z, d = Math.hypot(dx, dz);
      if (d > CONFIG.survivors.findsBody * lerp(1, 0.6, this.night) || (d > 1.5 && (Math.sin(s.heading) * dx + Math.cos(s.heading) * dz) / d < 0.25)) continue;
      if (this.senses.clear(this.at.copy(s.position).setY(s.position.y + 1.5).clone(), this.to.copy(o.position).setY(o.position.y + 0.5).clone()) < 0.1) continue;
      s.found.add(o);
      s.goal = { x: o.position.x, z: o.position.z };
      s.notice = 0.75;
      if (s.mood === 'calm') this.alert(s);
      return;
    }
  }

  private act(s: Survivor, quarry: Hunted, living: Survivor[], dt: number): void {
    const { world } = this, c = CONFIG.survivors;
    s.time += dt;
    const far = s.position.distanceTo(this.eye);
    s.rig.detail(far);
    s.slide(world, dt);
    if (!s.alive) {
      if (s.falls !== null) s.heading = wrapAngle(s.heading + wrapAngle(s.falls - s.heading) * (1 - Math.exp(-7 * dt)));
      s.rig.frost.value = Math.min(0.5, s.time * 0.004);
      s.fallen!.update({ x: s.position.x, y: s.position.y, z: s.position.z, heading: s.heading, speed: 0, reach: 0, grab: 0, beat: 0, reel: 0, stiff: 0, lying: s.lying, crawl: 0, heightAt: (x, z) => world.heightAt(x, z) }, dt);
      return;
    }
    if ((s.think -= dt) <= 0) { s.think = 0.2; this.look(s, quarry, 0.2); }
    s.rest -= dt;
    s.kneeling = false;
    s.face = null;
    let goal: Spot | null = null, pace = c.walk, aim = false, fire = false, sneaking = false;
    const armed = s.mood !== 'calm';

    if (s.mood === 'calm' && s.raids) { goal = this.raid(s); pace = s.leaves ? c.walk : c.walk * 1.2; }
    else if (s.mood === 'calm') ({ goal } = this.live(s, dt));
    else if (s.mood === 'wary') {
      // Stands and looks, then goes to see.
      if (s.goal) s.face = Math.atan2(s.goal.x - s.position.x, s.goal.z - s.position.z);
      if (s.time > c.wonders) { if (s.notice > 0.3 && s.goal) { s.turnTo('search'); s.track = -1; } else { s.notice = 0; s.turnTo('calm'); s.left = 0; } }
    } else if (s.mood === 'search') {
      goal = s.goal;
      pace = c.walk * 1.15;
      sneaking = true;
      const there = !goal || Math.hypot(goal.x - s.position.x, goal.z - s.position.z) < 1.3 || s.stuck > 1.5;
      if (there) {
        // Follow his footprints if there are any, but not to the ends of the earth.
        const track = this.senses.trackNear(s.position.x, s.position.z, 5, s.track), roam = Math.hypot(s.position.x - s.home.plan.x, s.position.z - s.home.plan.z);
        const on = track && this.senses.tracks.find((t) => t.order > s.track && t.order >= track.order - 6 && Math.hypot(t.x - s.position.x, t.z - s.position.z) < 9);
        if (on && roam < (s.angry ? CONFIG.band.follows : c.leash)) { s.track = Math.max(on.order, track.order); s.goal = { x: track.x, z: track.z }; s.time = Math.min(s.time, c.searches * 0.5); s.stuck = 0; }
        else if (Math.random() < dt * 0.7) { const a = Math.random() * 6.28; s.goal = world.freeSpot(s.position.x + Math.sin(a) * 5, s.position.z + Math.cos(a) * 5, 0.4); s.stuck = 0; }
        else { goal = null; s.face = s.heading + Math.sin(s.time * 1.1) * 0.9 * dt * 2; }
      }
      if (s.time > (s.raids ? c.searches * 0.3 : c.searches)) { s.angry = false; s.notice = 0; s.goal = null; s.left = 0; s.turnTo('calm'); }
    } else ({ goal, pace, aim, fire } = this.battle(s, quarry, dt));

    // Nobody walks through flames, and someone alight thinks of nothing else.
    s.cooled += dt;
    const from = this.hot?.flee(s.position.x, s.position.z, 0.9) ?? null;
    if (s.cooled < 0.5) { aim = fire = false; pace = c.run; goal = from ?? { x: s.position.x + Math.sin(s.heading + 0.5) * 4, z: s.position.z + Math.cos(s.heading + 0.5) * 4 }; }
    else if (from) { goal = from; pace = c.run; } else if (goal && this.hot?.bars(s.position, goal)) goal = null;
    this.arm(s, armed, aim, fire, dt);
    if (goal) goal = this.throughDoor(s, goal, dt);
    const before = s.heading;
    s.walk(world, goal, pace * (1 - 0.35 * s.raise) * (1 - 0.3 * s.frail), s.mood === 'fight' ? 7 : 4, living, dt, s.face);
    s.turnRate = damp(s.turnRate, wrapAngle(s.heading - before) / Math.max(dt, 1e-3), 12, dt);
    s.worstStuck = Math.max(s.worstStuck, s.stuck);
    // Nobody stands inside the player.
    const dx = s.position.x - quarry.position.x, dz = s.position.z - quarry.position.z, gap = Math.hypot(dx, dz);
    if (gap < 0.6 && !quarry.down) s.push(world, quarry.position, 0.6 - gap);
    s.frail = damp(s.frail, clamp(1 - s.health / c.toughness) * 0.8, 2, dt);

    s.huddle = damp(s.huddle, s.asleep && s.mood === 'calm' && !goal ? 1 : 0, s.asleep ? 3 : 8, dt);
    const { animator } = s, swing = animator.swing;
    if (swing.update(dt, c.swingSeconds) === 'land') this.chop(s);
    const looks = s.mood === 'calm' ? null : s.goal && { turn: clamp(wrapAngle(Math.atan2(s.goal.x - s.position.x, s.goal.z - s.position.z) - s.heading), -1.2, 1.2), pitch: 0 };
    animator.update({
      shiver: 0, frail: s.frail, sneaking: sneaking && s.raise < 0.1, aim: this.at.copy(s.mark3).sub(s.position).setY(s.mark3.y - s.position.y - 1.42).normalize(), raise: s.raise, towing: false,
      position: s.position, velocity: s.velocity, heading: s.heading, turnRate: s.turnRate, snowDepth: this.snow(s, dt), look: looks, carrying: false, kneeling: s.kneeling && s.speed < 0.2, torch: false, pushing: false, leap: null, huddle: s.huddle,
      heightAt: (x, z) => world.heightAt(x, z),
    }, dt);
    if (s.lookout && s.mood === 'fight' && s.target === this.player && s.raise > 0.9 && s.blind < 0.5 && s.position.distanceTo(quarry.position) > 14) {
      // Light off the glass, right in his eyes.
      this.glint.visible = true;
      s.gunPoint('ejection', this.glint.position).y += 0.05;
      const d = this.glint.position.distanceTo(this.eye);
      this.glint.position.addScaledVector(this.to.copy(this.eye).sub(this.glint.position).normalize(), 0.35);
      this.glint.scale.setScalar(d * 0.06 * (0.55 + 0.45 * Math.abs(Math.sin(s.time * 5.3)) + 0.3 * Math.sin(s.time * 13)));
    }
  }
  private depth = new WeakMap<Survivor, number>();
  private snow(s: Survivor, dt: number): number {
    const now = damp(this.depth.get(s) ?? 0, this.world.siteAt(s.position.x, s.position.z).snowDepth, 6, dt);
    this.depth.set(s, now);
    return now;
  }

  /** An ordinary day: the stove, a place to stand, a walk round the house, some wood to split. */
  private live(s: Survivor, dt: number): { goal: Spot | null } {
    const { home } = s, l = home.layout, mine = this.list.filter((o) => o.alive && o.home === home && !o.raids), first = mine[0] === s, trip = this.trip(home, dt / Math.max(1, mine.length));
    // At night all but one sleep, and one alone sleeps too.
    const sleeps = this.night > 0.6 && !s.lookout && (this.living(home) < 2 || !first);
    if (sleeps !== s.asleep && (sleeps || this.night < 0.45)) { s.asleep = sleeps; s.left = 0; }
    if (this.missing.has(home) && !s.asleep && home.contains(s.position.x, s.position.z)) { this.missing.delete(home); this.pursue(mine); return { goal: null }; }
    if (s.asleep) {
      const b = l.bunk, at = b ? home.toWorld(b.x1 < 0 ? b.x1 + 0.36 : b.x0 - 0.36, b.z0 + 0.35 + s.order * 0.62) : home.toWorld(l.posts[0].x, l.posts[0].z);
      if (Math.hypot(at.x - s.position.x, at.z - s.position.z) > 0.4 && s.stuck < 2) return { goal: at };
      s.face = home.plan.rotation;
      return { goal: null };
    }
    const out = trip.out && !(trip.one && first) && !s.lookout;
    if (out !== s.out) { s.out = out; s.left = 0; }
    if (out && (s.left -= dt) <= 0) {
      const [near, far] = CONFIG.band.wanders;
      s.left = 45 + Math.random() * 40; s.facing = Math.random() * 6.28;
      s.chore = 'chop';
      s.spot = this.outside(s, near + Math.random() * (far - near)) ?? s.spot;
    }
    if (!out && (s.left -= dt) <= 0) {
      const dark = this.night > 0.5, r = Math.random();
      s.chore = s.lookout ? (r < 0.85 ? 'watch' : 'stove') : dark ? (r < 0.4 ? 'stove' : 'post') : r < 0.25 ? 'stove' : r < 0.45 ? 'post' : r < 0.75 ? 'round' : 'chop';
      s.left = 12 + Math.random() * 22;
      if (s.chore === 'stove' && l.stove) { const p = home.toWorld(l.stove.x + (s.order - 0.5) * 0.7, l.stove.z + 1.15); s.spot = p; }
      else if (s.chore === 'post' || s.chore === 'stove') { const p = l.posts[Math.floor(Math.random() * l.posts.length)]; s.spot = home.toWorld(p.x, p.z); }
      else s.spot = this.outside(s, s.chore === 'watch' ? 9 : s.chore === 'chop' ? 6.5 : 11);
      s.facing = Math.random() * 6.28;
    }
    if (!s.spot) return { goal: null };
    const there = Math.hypot(s.spot.x - s.position.x, s.spot.z - s.position.z) < 0.45 || s.stuck > 2.5;
    if (!there) return { goal: s.spot };
    if (s.chore === 'round') { s.left = Math.min(s.left, 4); }
    if (s.chore === 'stove' && l.stove) { const p = home.toWorld(l.stove.x, l.stove.z); s.face = Math.atan2(p.x - s.position.x, p.z - s.position.z); s.kneeling = true; }
    else if (s.chore === 'watch') s.face = Math.atan2(s.position.x - home.plan.x, s.position.z - home.plan.z) + Math.sin(s.time * 0.21) * 1.3;
    else if (s.chore === 'chop') {
      s.face = s.facing;
      if (s.animator.loadout.ready === 'axe' && !s.animator.swing.active && Math.random() < dt * 0.8) s.animator.swing.start('down', true, 0, false);
    } else if (s.chore === 'post') s.face = s.facing + Math.sin(s.time * 0.13) * 0.8;
    return { goal: null };
  }
  /** By day they go off for wood and water, now and then all of them. */
  private trip(home: Shelter, dt: number): { left: number; out: boolean; one: boolean } {
    const c = CONFIG.band, some = ([a, b]: number[]) => a + Math.random() * (b - a);
    let t = this.trips.get(home);
    if (!t) this.trips.set(home, (t = { left: Math.random() * c.staysIn[1], out: false, one: false }));
    if (this.night > 0.35 || !c.outings) { t.out = false; t.left = Math.max(t.left, 30); return t; }
    if ((t.left -= dt) <= 0) { t.out = !t.out; t.one = Math.random() < c.leavesOne; t.left = some(t.out ? c.staysOut : c.staysIn); }
    return t;
  }
  /** Home to find things gone: out after the tracks. */
  private pursue(who: Survivor[]): void {
    who.forEach((s, i) => {
      const { x, z } = s.home.plan, near = this.senses.trackNear(x, z, 14), from = near ?? s.home.beside(s.home.layout.door, 2);
      s.asleep = false; s.angry = true; s.track = near ? near.order - 1 : -1; s.notice = 0.5;
      s.goal = { x: from.x + i * 0.8, z: from.z };
      s.turnTo('search');
      s.time = -40;
    });
    this.onSound('shout', who[0].position, 0.8);
  }
  /** To his door, in, and away again with whoever they came for. */
  private raid(s: Survivor): Spot {
    if (s.leaves) return s.leaves;
    const l = s.raids!.layout, p = l.posts[s.order % l.posts.length];
    return s.raids!.toWorld(p.x, p.z);
  }
  /** Somewhere dry and fairly level a few steps from the house. */
  private outside(s: Survivor, reach: number): Spot | null {
    const { plan } = s.home;
    for (let i = 0; i < 14; i++) {
      const a = plan.rotation + (Math.random() - 0.5) * (i < 7 ? 3 : 6.28), d = reach * (0.75 + Math.random() * 0.5), x = plan.x + Math.sin(a) * d, z = plan.z + Math.cos(a) * d, site = this.world.gen.sample(x, z);
      if (site.waterDepth > 0 || Math.abs(site.height - plan.level) > (reach > 20 ? 9 : 2.4)) continue;
      return this.world.freeSpot(x, z, 0.4);
    }
    return null;
  }

  /** Close, or keep off, or get behind something: whatever suits what he holds. */
  private battle(s: Survivor, quarry: Hunted, dt: number): { goal: Spot | null; pace: number; aim: boolean; fire: boolean } {
    const c = CONFIG.survivors, { target } = s, none = { goal: null, pace: 0, aim: false, fire: false };
    s.fought += dt;
    s.hold -= dt;
    if (!target || (target === this.player && quarry.down)) { s.turnTo('search'); s.goal = null; return none; }
    if (!target.alive) { s.target = null; s.turnTo('search'); s.time = c.searches * 0.6; s.goal = null; return none; }
    if (s.blind > c.loses) { s.turnTo('search'); s.track = -1; s.notice = 0.6; return none; }
    const { position: p } = s, dx = target.position.x - p.x, dz = target.position.z - p.z, d = Math.hypot(dx, dz), way = Math.atan2(dx, dz), sees = s.blind < 0.3;
    const gun = s.gun && s.guns[s.gun], spent = !gun || (!gun.loaded && !gun.hasMore());
    s.hiding -= dt;
    if (gun && !gun.loaded && gun.idle && !spent && !(d < 2.2)) { gun.reload(); if (s.hiding <= 0) { s.hiding = 2.5; s.hidden = this.cover(s, target.position); } }
    if (s.hiding > 0 && s.hidden && d > 2.5) {
      if (Math.hypot(s.hidden.x - p.x, s.hidden.z - p.z) < 0.4 || s.stuck > 1.2) { s.face = way; s.kneeling = true; return none; }
      return { goal: s.hidden, pace: c.run, aim: false, fire: false };
    }

    if (spent || s.weapon === 'axe' || (d < 1.7 && s.gun !== 'shotgun')) {
      s.settled = 0;
      s.face = d < 3 ? way : null;
      const swing = s.animator.swing;
      if (d < 1.75 && s.rest <= 0 && s.animator.loadout.ready === 'axe' && !swing.active && s.hold <= 0) { swing.start('side', false, 0, false); s.rest = c.swingEvery * (0.8 + Math.random() * 0.6); }
      // Comes in from his own side, steps back between blows.
      if (d < 3 && s.rest > 0.35 && !swing.active) return { goal: { x: p.x - (dx / d) * 2, z: p.z - (dz / d) * 2 }, pace: c.walk, aim: false, fire: false };
      if (d < 1.35) return none;
      const wide = d > 5 ? (s.order % 2 ? 0.45 : -0.45) * Math.min(1, s.order) : 0, reach = s.goal && !sees ? s.goal : { x: p.x + Math.sin(way + wide) * Math.min(d, 6), z: p.z + Math.cos(way + wide) * Math.min(d, 6) };
      return { goal: d < 5 || !sees ? (sees ? target.position : s.goal) : reach, pace: s.hold > 0.4 ? c.walk * 0.6 : c.run, aim: false, fire: false };
    }

    const best = s.lookout ? c.rifleKeeps : s.gun === 'shotgun' ? c.shotgunKeeps : c.pistolKeeps;
    if (sees) {
      s.face = way;
      s.settled += dt;
      const ready = s.hold <= 0 && s.rest <= 0 && gun!.loaded > 0 && s.raise > 0.97 && d < c.shootsFrom[s.gun!] && s.settled > (s.lookout ? 1.4 : 0.5);
      // Two or three shots, then out of the way for a moment.
      if (s.shots >= (s.lookout ? 1 : s.gun === 'pistol' ? 4 : 2)) { s.shots = 0; s.hiding = 1.6 + Math.random() * 2; s.hidden = this.cover(s, target.position); }
      if ((s.replan -= dt) <= 0) {
        s.replan = 1.6 + Math.random() * 1.8;
        const side = way + Math.PI + (Math.random() - 0.5) * 1.1 + (s.order - 0.5) * 0.7, room = d > best * 1.25 || d < best * 0.55 ? best : d;
        s.station = s.lookout && d > 18 ? null : this.world.freeSpot(target.position.x + Math.sin(side) * room, target.position.z + Math.cos(side) * room, 0.35);
        const site = s.station && this.world.gen.sample(s.station.x, s.station.z);
        if (site && ((site.waterDepth > 0 && !site.ice) || this.world.shelters.at(s.station!.x, s.station!.z) !== this.world.shelters.at(p.x, p.z))) s.station = null;
      }
      return { goal: s.hold > 0.3 ? null : s.station, pace: d > best * 1.6 ? c.run * 0.8 : c.walk, aim: true, fire: ready };
    }
    s.settled = Math.max(0, s.settled - dt);
    // Out of sight: wait a moment with the gun up, then go and look.
    return { goal: s.blind > 1.2 + s.order * 0.8 ? s.goal : null, pace: c.walk * 1.2, aim: s.blind < 5, fire: false };
  }

  /** Behind the nearest trunk or boulder, or the corner of a house. `away` will settle for simply being further off. */
  private cover(s: Survivor, from: Vector3, away = false): Spot | null {
    const { position: p } = s;
    let best: Spot | null = null, least = away ? 22 : 13;
    const consider = (x: number, z: number, gap: number) => {
      const dx = x - from.x, dz = z - from.z, d = Math.hypot(dx, dz) || 1, at = { x: x + (dx / d) * gap, z: z + (dz / d) * gap };
      const walk = Math.hypot(at.x - p.x, at.z - p.z), near = Math.hypot(at.x - from.x, at.z - from.z);
      if (near < 6 || walk + Math.max(0, 9 - near) > least || (walk > 3 && near < Math.hypot(p.x - from.x, p.z - from.z) * 0.5)) return;
      if (this.world.shelters.near(at.x, at.z)?.blocks(at.x, at.z, 0.35)) return;
      least = walk + Math.max(0, 9 - near);
      best = at;
    };
    for (const q of this.world.propsNear(p.x, p.z, 14)) if (PROPS[q.kind].layer === 'large' && q.radius * q.scale > 0.2) consider(q.x, q.z, q.radius + 0.55);
    const house = this.world.shelters.near(p.x, p.z, 16);
    if (house && !house.contains(p.x, p.z)) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = house.toWorld(sx * house.layout.halfX, sz * house.layout.halfZ); consider(w.x, w.z, 0.9); }
    if (!best && away) { const dx = p.x - from.x, dz = p.z - from.z, d = Math.hypot(dx, dz) || 1; best = this.world.freeSpot(p.x + (dx / d) * 9, p.z + (dz / d) * 9, 0.4); }
    return best;
  }

  /** Get out what he fights with, bring it up, and fire it. */
  private arm(s: Survivor, armed: boolean, aim: boolean, fire: boolean, dt: number): void {
    const c = CONFIG.survivors, { loadout, swing } = s.animator, gun = s.gun && s.guns[s.gun], d = s.target ? s.position.distanceTo(s.target.position) : 99;
    const spent = !gun || (!gun.loaded && !gun.hasMore());
    const want: GearId | null = !armed ? (s.chore === 'chop' ? 'axe' : s.lookout ? 'rifle' : null) : spent || (s.mood === 'fight' && d < 1.7 && s.gun !== 'shotgun') ? 'axe' : s.weapon;
    if (!swing.active) loadout.put(want);
    loadout.update(s.kneeling && !gun?.loading && s.mood === 'calm', dt);
    for (const id of FIREARM_IDS) s.guns[id].update(dt);
    const up = aim && gun !== null && loadout.ready === s.gun && !gun.loading;
    s.raise = up ? Math.min(1, s.raise + dt / gun!.numbers.raiseSeconds) : Math.max(0, s.raise - dt / 0.4);
    const { target } = s;
    if (target) {
      // Shaky to begin with, then closer and closer. Someone running is harder to follow.
      const moving = target === this.player ? clamp(Math.hypot(this.playerSpeed.x, this.playerSpeed.z) / 4) : 0.2;
      const off = lerp(c.aimWorst, s.lookout ? c.aimLookout : c.aimBest, smoothstep(0, c.steadies, s.settled)) * (1 + 1.3 * moving + s.frail) * DEG * d, t = s.fought + s.order * 7;
      s.mark3.copy(target.position);
      const way = Math.atan2(target.position.x - s.position.x, target.position.z - s.position.z), side = (Math.sin(t * 1.9) + 0.6 * Math.sin(t * 3.7 + 1)) * 0.7 * off;
      s.mark3.x += Math.cos(way) * side;
      s.mark3.z -= Math.sin(way) * side;
      s.mark3.y += target.middle * (target === this.player && this.playerLow ? 0.72 : 1) + (Math.sin(t * 2.3 + 2) + 0.5 * Math.sin(t * 4.1)) * 0.45 * off;
    }
    if (fire && gun) { gun.trigger(); s.rest = c.firesEvery[s.gun!] * (0.8 + Math.random() * 0.5); }
  }
  /** Set each frame: how he moves and whether he is bent low. */
  playerSpeed = new Vector3();
  playerLow = false;

  /** His axe comes round. */
  private chop(s: Survivor): void {
    const { target } = s;
    if (s.mood !== 'fight' || !target?.alive) return;
    const dx = target.position.x - s.position.x, dz = target.position.z - s.position.z, d = Math.hypot(dx, dz) - target.girth;
    if (d > 1.65 || Math.abs(wrapAngle(Math.atan2(dx, dz) - s.heading)) > 0.9 || Math.abs(target.position.y - s.position.y) > 1.3) return;
    target.hit({ power: 1, from: s.position.clone(), at: new Vector3(target.position.x, target.position.y + target.middle, target.position.z), by: 'axe' });
  }

  /** Open a shut door on the way, or break it down if it will not open, and shut it behind him on a quiet day. */
  private throughDoor(s: Survivor, goal: Spot, dt: number): Spot | null {
    const { position: p } = s, shelter = this.world.shelters.near(p.x, p.z, 9);
    if (!shelter || shelter.layout.doorless) return goal;
    const door = shelter.beside(shelter.door.opening, 0), gap = Math.hypot(door.x - p.x, door.z - p.z), crossing = shelter.contains(p.x, p.z) !== shelter.contains(goal.x, goal.z);
    if (!shelter.open) {
      if (!crossing || gap > 1.35) return goal;
      if (shelter.door.boards > 0) {
        // Boarded: put the axe or a shoulder to it.
        s.face = Math.atan2(door.x - p.x, door.z - p.z);
        if (s.rest <= 0) { s.rest = 1; this.make(() => this.senses.make('beat', p.x, p.z)); this.onDoor(s.position, shelter.door.hit(CONFIG.survivors.breaksDoors)); }
        return null;
      }
      shelter.open = true;
      this.onDoor(s.position, false);
    } else if (!crossing && s.mood === 'calm' && shelter === s.home && gap > 1.3 && gap < 2.6 && !shelter.door.broken && Math.random() < dt * 3 && !this.list.some((o) => shelter.doorwayBlocked(o.position.x, o.position.z)) && !shelter.doorwayBlocked(this.player.position.x, this.player.position.z)) {
      shelter.open = false;
      this.onDoor(s.position, false);
    }
    return goal;
  }
}

/** A four-pointed gleam. */
function star(): CanvasTexture {
  const c = document.createElement('canvas'), n = 64;
  c.width = c.height = n;
  const g = c.getContext('2d')!, image = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = Math.abs((x + 0.5) / n - 0.5) * 2, v = Math.abs((y + 0.5) / n - 0.5) * 2, r = Math.hypot(u, v);
    const k = clamp(Math.exp(-r * r * 60) + 0.9 * Math.exp(-u * 4 - v * 60) + 0.9 * Math.exp(-v * 4 - u * 60)) * smoothstep(1, 0.7, r);
    image.data.set([255, 250, 235, k * 255], (y * n + x) * 4);
  }
  g.putImageData(image, 0, 0);
  return new CanvasTexture(c);
}
