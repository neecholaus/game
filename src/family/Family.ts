import { DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3, CanvasTexture, SRGBColorSpace } from 'three';
import type { Blow, Foe, FoeGroup } from '../combat/Foes';
import { CONFIG } from '../config';
import { clamp, damp, wrapAngle } from '../core/math';
import { Walker, type Spot } from '../creatures/Walker';
import type { Chest } from '../items/Chest';
import { createPerson, type Person } from '../people/person';
import { FIREARMS, FIREARM_IDS } from '../gear/firearms';
import { Animator } from '../player/Animator';
import type { Player } from '../player/Player';
import { RIDE } from '../vehicles/snowmobileModel';
import type { Snowmobile } from '../vehicles/Snowmobile';
import type { Fires } from '../world/Fires';
import type { Senses } from '../world/Senses';
import type { Shelter } from '../world/shelters/Shelters';
import type { World } from '../world/World';
import type { Mark } from '../game/Charted';
import { num } from '../game/Save';
import { KIN, type Kin } from './people';

const C = CONFIG.family;
const GUNS = new Set<string>(FIREARM_IDS.map((id) => FIREARMS[id].noise));
/** Still held, coming along, told to wait, run off to hide, in his arms, on the machine, knocked down, safe at home, and being led away again. */
export type Whereabouts = 'held' | 'follow' | 'stay' | 'hide' | 'arms' | 'ride' | 'down' | 'home' | 'led';
const PLACES: Whereabouts[] = ['held', 'follow', 'stay', 'hide', 'arms', 'ride', 'down', 'home'];
type Crumb = { x: number; z: number; order: number };
export interface Offer { key: string; code: string; hint: string; run: () => void }

class Member extends Walker implements Foe {
  where: Whereabouts = 'held';
  /** On the way out of the cabin, so not to be taken for coming home. */
  leaving = false;
  /** Pushed to the back when the shooting started. */
  pushed = false;
  /** How warm, 0 to 1. */
  heat = 1;
  /** Has the coat from the trunk on. */
  coated = false;
  /** Holds what he brought from the car, and is the calmer for it. */
  brave = false;
  health = 1;
  /** The last of his steps this one has reached. */
  crumb = -1;
  /** Seconds left behind with no headway. */
  lost = 0;
  spot: Spot | null = null;
  left = 0;
  face: number | null = null;
  seat: 'front' | 'back' | 'sled' = 'back';
  /** Sat up on the bunk. */
  perched = 0;
  rest = 0;
  huddle = 0;
  turnRate = 0;
  snow = 0;
  untilKnock = 2;
  heard = false;
  told = 0;
  knocks = 0;
  /** At home: about the room, by the stove, or on the bunk. */
  chore: 'room' | 'stove' | 'bunk' = 'room';
  rig: Person | null = null;
  animator: Animator | null = null;
  readonly middle = 1.1;
  readonly girth = 0.22;
  worst = 0;
  moved = 0;

  /** Whoever has them by the arm. */
  leader: Walker | null = null;

  constructor(readonly kin: Kin, public holder: Shelter | null) { super(0.26 * (kin.child ? 0.8 : 1)); }
  get alive(): boolean { return !this.kin.child && (this.where === 'follow' || this.where === 'stay'); }
  get free(): boolean { return this.where !== 'held'; }
  holds(p: Vector3): boolean { const y = p.y - this.position.y; return y > 0 && y < 1.7 && Math.hypot(p.x - this.position.x, p.z - this.position.z) < 0.24; }
  onHit: (blow: Blow) => void = () => {};
  hit(blow: Blow): void { this.onHit(blow); }
}
export type { Member };

/** His partner and the children: where each is held, how they follow, hide, ride and settle in at home. */
export class Family implements FoeGroup {
  readonly group = new Group();
  readonly members: Member[] = [];
  /** Things of theirs he has picked up. */
  private found = new Set<string>();
  private crumbs: Crumb[] = [];
  private order = 0;
  private riding: Snowmobile | null = null;
  private barred = false;
  private untilWood = 5;
  private untilTalk = 40;
  private at = new Vector3();
  private own = new Vector3();
  private to = new Vector3();
  private drawing: Mesh | null = null;

  say: (...lines: string[]) => void = () => {};
  notify: (text: string) => void = () => {};
  onStep: (x: number, z: number, heading: number, size: number) => void = () => {};
  onSound: (what: 'knock' | 'cloth' | 'door' | 'shove' | 'hurt', at: Vector3, loudness: number) => void = () => {};
  /** Whether somewhere can be seen on screen now. */
  inView: (x: number, z: number) => boolean = () => false;
  /** Anything that would hurt them, near a spot. */
  danger: (at: Vector3, reach: number) => (Foe & { position: Vector3 }) | null = () => null;
  /** Someone is free, from here, or has just come home. */
  onFreed: (from: Shelter | null) => void = () => {};
  /** There is somewhere to go, together. */
  timeToGo: () => boolean = () => false;
  /** Whether anyone is left to guard them there. */
  guarded: (at: Shelter) => boolean = () => false;
  /** The sled behind the machine, if there is room on it. */
  sledNow: () => { position: Vector3; heading: number } | null = () => null;
  riddenNow: () => Snowmobile | null = () => null;
  handsFull: () => boolean = () => false;

  constructor(private world: World, private player: Player, private senses: Senses, private fires: Fires, private chest: Chest) { senses.listen((n) => { if (GUNS.has(n.kind)) this.shooting(n.x, n.z); }); }

  /** With shots close by, whoever guards them shoves them into the back corner, out of the way. */
  private shooting(x: number, z: number): void {
    for (const m of this.members) {
      const h = m.holder;
      if (m.where !== 'held' || m.pushed || !h?.layout.held || Math.hypot(h.plan.x - x, h.plan.z - z) > C.pushedWithin || !this.guarded(h)) continue;
      m.pushed = true;
      m.spot = h.toWorld(h.layout.held.x, h.layout.held.z);
      if (m.position.distanceTo(this.player.position) < 40) this.say('Somebody inside shouts: “Get in the back, and stay down.”');
    }
  }

  /** The dead may turn on his partner, but not while creeping along behind him. */
  get list(): Foe[] { return this.player.sneaking ? [] : this.members.filter((m) => m.alive); }
  private get home(): Shelter | null { return CONFIG.shelters.nearSpawn > 0 ? this.world.shelters.list[0] ?? null : null; }
  get safe(): Member[] { return this.members.filter((m) => m.where === 'home'); }
  get inArms(): Member | null { return this.members.find((m) => m.where === 'arms') ?? null; }

  enter(world: World): void {
    for (const m of this.members) if (m.rig) this.group.remove(m.rig.object);
    if (this.drawing) { this.group.remove(this.drawing); this.drawing = null; }
    this.members.length = 0;
    this.world = world;
    this.found.clear();
    this.crumbs.length = 0;
    this.riding = null;
    this.barred = false;
    this.player.cradle(0);
    if (!C.enabled) return;
    for (const kin of KIN) {
      const holder = world.shelters.list.find((s) => s.stock.part === kin.with) ?? null;
      if (!holder) continue;
      const m = new Member(kin, holder), l = holder.layout, spot = l.held ? { x: l.held.x * 0.72, z: l.held.z * 0.72 } : l.posts[l.posts.length - 1], at = holder.toWorld(spot.x, spot.z);
      m.place(world, at.x, at.z, holder.plan.rotation + Math.atan2(-spot.x, -spot.z));
      m.onHit = (blow) => this.struck(m, blow);
      this.members.push(m);
    }
  }

  /** Where each one's dropped thing lies: a good way out from where they are held, on the side towards home. */
  tokens(): { key: string; kin: Kin; x: number; z: number }[] {
    const home = this.home;
    if (!home) return [];
    return this.members.flatMap(({ kin, holder }) => {
      const h = holder!.plan, a = Math.atan2(home.plan.x - h.x, home.plan.z - h.z);
      for (let i = 0; i < 40; i++) {
        const d = C.tokenOut + i * 1.7, b = a + Math.sin(i * 2.4) * 0.2, x = h.x + Math.sin(b) * d, z = h.z + Math.cos(b) * d, site = this.world.gen.sample(x, z);
        if (site.waterDepth > 0 || this.world.shelters.near(x, z, 8)) continue;
        return [{ key: `token:${kin.id}`, kin, x, z }];
      }
      return [];
    });
  }
  /** What he makes of something of theirs. */
  pickUp(key: string): string { this.found.add(key); return KIN.find((k) => key === `token:${k.id}`)?.dropped ?? ''; }
  /** To look back on beside the map. */
  get known(): string[] { return KIN.filter((k) => this.found.has(`token:${k.id}`)).map((k) => k.dropped); }

  /** Anyone waiting or hiding, so he can find them again. */
  marks(): Mark[] { return this.members.filter((m) => m.where === 'stay' || m.where === 'hide' || m.where === 'down').map((m) => ({ x: m.position.x, z: m.position.z, label: m.kin.name, kind: 'kin' as const })); }

  /** What G would do for whoever is closest. `urgent` ones come before anything else about. */
  actions(): (Offer & { urgent: boolean })[] {
    const { position: p, heading } = this.player;
    let best: Member | null = null, least = 1.45;
    for (const m of this.members) {
      if (m.where === 'ride' || m.where === 'arms' || m.where === 'led') continue;
      const dx = m.position.x - p.x, dz = m.position.z - p.z, d = Math.hypot(dx, dz), off = Math.abs(wrapAngle(Math.atan2(dx, dz) - heading));
      if (d < least && (d < 0.6 || off < 1.2)) { least = d; best = m; }
    }
    if (!best || this.player.busy) return [];
    const m = best, act = (hint: string, urgent: boolean, run: () => void) => [{ key: 'G', code: 'KeyG', hint, urgent, run }];
    if (m.where === 'home') return this.timeToGo() ? [{ key: 'Y', code: '', hint: 'Set out together', urgent: false, run: () => {} }] : [];
    if (m.where === 'held') return act(`Untie ${m.kin.name}`, true, () => { this.onSound('cloth', m.position, 1); this.player.kneelFor(C.freeSeconds, () => this.release(m)); });
    if (m.where === 'down') return act(`Help ${m.kin.name} up`, true, () => this.player.kneelFor(C.helpSeconds, () => { m.where = 'follow'; m.health = 0.6; m.crumb = -1; }));
    if (m.kin.child && !this.player.towing && !this.player.mount && Math.hypot(this.player.velocity.x, this.player.velocity.z) < 0.6) return act(`Carry ${m.kin.name}`, false, () => this.lift(m));
    return [];
  }
  private lift(m: Member): void {
    if (this.handsFull()) return this.notify('Not with your hands full');
    m.where = 'arms';
    this.player.cradle(C.childWeight * m.kin.size);
    this.onSound('cloth', m.position, 0.8);
    this.notify(`X puts ${m.kin.name} down`);
  }
  /** Set down whoever is in his arms. */
  /** Whether he has the picture and the bear with him. */
  hasThings: () => boolean = () => false;
  /** Takes the child's coat out of his pack, if it is there. */
  takeCoat: () => boolean = () => false;
  putDown(): void {
    const m = this.inArms;
    if (!m) return;
    const { position: p, heading: h } = this.player, spot = this.world.freeSpot(p.x + Math.sin(h) * 0.75, p.z + Math.cos(h) * 0.75, m.radius);
    m.place(this.world, spot.x, spot.z, h);
    m.where = 'follow';
    m.crumb = this.order;
    this.player.cradle(0);
  }

  private release(m: Member): void {
    m.where = 'follow';
    m.crumb = -1;
    m.heat = 0.9;
    this.say(...m.kin.freed);
    const first = this.members.filter((o) => o.free).length === 1;
    this.notify(first ? 'Y tells them to wait, or to come' : `${m.kin.name} is with you`);
    this.onFreed(m.holder);
  }

  /** One key: it calls out anyone hiding, or else has those with him wait, or else calls those who are waiting. */
  call(): void {
    const { position: p } = this.player, near = (m: Member, r: number) => m.position.distanceTo(p) < r, home = this.home;
    if (home && Math.hypot(home.plan.x - p.x, home.plan.z - p.z) < 9 && !this.members.some((m) => m.where === 'hide' && near(m, C.hears))) {
      const out = this.members.filter((m) => m.where === 'follow' && m.leaving), safe = this.safe;
      if (safe.length) { for (const m of safe) { m.where = 'follow'; m.leaving = true; m.crumb = -1; m.lost = m.stuck = 0; m.spot = null; } return this.notify(`${names(safe)} ${safe.length > 1 ? 'are' : 'is'} coming with you`); }
      if (out.length && home.contains(p.x, p.z)) { for (const m of out) { m.leaving = false; if (home.contains(m.position.x, m.position.z)) { m.where = 'home'; m.left = 0; } } return this.notify(`${names(out)} will stay here`); }
    }
    const coming = this.members.filter((m) => m.where === 'follow' && near(m, 30));
    this.senses.make(this.player.sneaking ? 'sneak' : 'walk', p.x, p.z);
    // Anyone in hiding is called first.
    if (coming.length && !this.members.some((m) => m.where === 'hide' && near(m, C.hears))) { for (const m of coming) { m.where = 'stay'; m.spot = null; } return this.notify(`${names(coming)} will wait here`); }
    const waiting = this.members.filter((m) => (m.where === 'stay' || m.where === 'hide') && near(m, C.hears));
    if (!waiting.length) return this.notify(this.members.some((m) => m.where === 'stay' || m.where === 'hide') ? 'Too far off to hear you' : 'Nobody is with you');
    const scared = waiting.filter((m) => m.where === 'hide' && this.danger(m.position, C.scaredWithin * 0.7));
    const able = waiting.filter((m) => !scared.includes(m));
    for (const m of able) { m.where = 'follow'; m.crumb = -1; m.lost = 0; }
    this.notify(able.length ? `${names(able)} ${able.length > 1 ? 'are' : 'is'} coming` : `${names(scared)} will not come out yet`);
  }

  private struck(m: Member, blow: Blow): void {
    m.health -= blow.power * C.harm;
    const dx = m.position.x - blow.from.x, dz = m.position.z - blow.from.z, d = Math.hypot(dx, dz) || 1;
    m.knock(dx / d, dz / d, 0.3);
    this.onSound('hurt', m.position, 0.7);
    if (m.health > 0) return;
    m.where = 'down';
    this.notify(`${m.kin.name} is down`);
  }

  /** Taken by the arm. */
  seize(m: Member, by: Walker): void { m.where = 'led'; m.leader = by; this.notify(`They have ${m.kin.name}`); }
  /** Whoever had them has fallen. */
  letGo(m: Member): void { m.where = 'hide'; m.leader = null; m.spot = null; }
  /** Back where they do not want to be. */
  take(m: Member, to: Shelter): void {
    const spot = to.layout.held ?? to.layout.posts[0], at = to.toWorld(spot.x, spot.z);
    m.holder = to; m.where = 'held'; m.leaving = m.pushed = false; m.spot = null; m.leader = null; m.heard = false; m.heat = 1; m.health = 1;
    m.place(this.world, at.x, at.z, to.plan.rotation + Math.atan2(-spot.x, -spot.z));
    if (m.rig) m.rig.object.visible = false;
  }

  update(dt: number): void {
    this.track();
    this.board();
    const { position: p } = this.player;
    let order = 0;
    const near = this.members.filter((m) => m.where !== 'ride' && m.where !== 'arms' && m.position.distanceTo(p) < 90);
    for (const m of this.members) {
      const d = m.position.distanceTo(p);
      if (m.where === 'held' || m.where === 'home') { if (d > C.appear) { if (m.rig) m.rig.object.visible = false; continue; } }
      if (!m.rig) this.bring(m);
      m.rig!.object.visible = d < 120;
      this.feel(m, dt);
      if (m.where === 'arms') { this.held(m, dt); continue; }
      if (m.where === 'ride') { this.passenger(m, dt); continue; }
      this.live(m, m.where === 'follow' ? order++ : 0, near, dt);
    }
    this.keepHouse(dt);
    this.talk(dt);
  }

  private bring(m: Member): void {
    m.rig = createPerson(m.kin.look);
    m.animator = new Animator(m.rig);
    const { size } = m.kin;
    m.rig.object.scale.setScalar(size);
    m.animator.onFootstep = (x, z, h) => {
      this.onStep(x * size, z * size, h, size);
      if (m.where !== 'home' && m.where !== 'led') this.senses.make(!this.player.sneaking ? 'walk' : 'sneak', x * size, z * size, C.stepsCarry);
    };
    this.group.add(m.rig.object);
  }

  /** Remember the way he came, so they can come the same way. */
  private track(): void {
    const { x, z } = this.player.position, last = this.crumbs[this.crumbs.length - 1];
    if (last && Math.hypot(last.x - x, last.z - z) < 0.8) return;
    // A leap across the map is not a way anyone could walk.
    if (last && Math.hypot(last.x - x, last.z - z) > 12) this.crumbs.length = 0;
    this.crumbs.push({ x, z, order: ++this.order });
    if (this.crumbs.length > 500) this.crumbs.shift();
  }

  /** On and off the snowmobile with him: one behind and one small one in front. */
  private board(): void {
    const now = this.riddenNow(), { position: p } = this.player;
    if (now === this.riding) return;
    const was = this.riding;
    this.riding = now;
    if (was) {
      let i = 0;
      for (const m of this.members) if (m.where === 'ride') {
        const side = i++ % 2 ? -1.3 : 1.3, spot = this.world.freeSpot(was.position.x + Math.cos(was.heading) * side - Math.sin(was.heading) * 0.9, was.position.z - Math.sin(was.heading) * side - Math.cos(was.heading) * 0.9, m.radius);
        m.place(this.world, spot.x, spot.z, was.heading);
        m.where = 'follow';
        m.crumb = this.order;
      }
    }
    if (!now) return;
    const ready = this.members.filter((m) => m.where === 'arms' || (m.where === 'follow' && m.position.distanceTo(p) < C.boardsWithin));
    // Grown ones ride behind. A small one can go in front, and another behind if there is room.
    ready.sort((a, b) => Number(a.kin.child) - Number(b.kin.child) || a.kin.size - b.kin.size);
    const taken = new Set<string>();
    for (const m of ready) {
      const seat = !taken.has('front') && m.kin.child ? 'front' : !taken.has('back') ? 'back' : !taken.has('sled') && this.sledNow() ? 'sled' : null;
      if (m.where === 'arms') this.player.cradle(0);
      if (!seat) {
        const spot = this.world.freeSpot(p.x + Math.cos(now.heading) * 1.6, p.z - Math.sin(now.heading) * 1.6, m.radius);
        m.place(this.world, spot.x, spot.z, m.heading);
        m.where = 'stay';
        this.notify(`No room for ${m.kin.name}, who will wait here`);
        continue;
      }
      taken.add(seat);
      m.seat = seat;
      m.where = 'ride';
    }
  }

  /** The cold gets into them faster than into him. */
  private feel(m: Member, dt: number): void {
    if (m.where === 'held' || m.where === 'home') { m.heat = Math.min(1, m.heat + dt / 60); return; }
    if (m.kin.child && !m.brave && this.hasThings() && (m.where === 'arms' || (m.where === 'follow' && m.position.distanceTo(this.player.position) < 2.5 && !this.danger(m.position, C.scaredWithin)))) {
      m.brave = true;
      m.heat = Math.min(1, m.heat + 0.2);
      this.say(m.kin.id === 'elder' ? `${m.kin.name} looks at the picture for a long time. “You kept it dry.”` : `${m.kin.name} puts the bear inside the coat, head out, so it can see.`);
    } else if (m.kin.child && !m.coated && (m.where === 'arms' || (m.where === 'follow' && m.position.distanceTo(this.player.position) < 3)) && this.takeCoat()) {
      m.coated = true;
      m.heat = Math.max(m.heat, 0.8);
      this.say(`You do up every button. ${m.kin.name} had forgotten about that coat.`);
    }
    const { x, z } = m.position, room = this.world.shelters.at(x, z), warm = Math.max(this.fires.warmthAt(x, z), room ? room.warmth : 0);
    const loses = (1 + 0.6 * this.senses.night + 0.8 * this.senses.storm) * (room ? 0.35 : 1) * (m.where === 'arms' ? 0.4 : m.where === 'ride' ? 1.25 : 1) * (m.coated ? C.coatKeeps : 1);
    m.heat = clamp(m.heat + dt * (warm > 0.2 ? warm / C.warmsSeconds : -loses / (C.coldMinutes * 60)));
    if (m.health < 1 && m.where !== 'down') m.health = Math.min(1, m.health + dt / 90);
    const { name, child } = m.kin;
    for (const [i, below, words] of [[1, 0.35, `${name} is getting cold`], [2, 0.02, child ? `${name} is too cold to walk. Light a fire, or carry ${name}` : `${name} is freezing. Light a fire`]] as const) {
      if (m.heat < below && m.told < i) { m.told = i; this.notify(words); }
    }
    if (m.heat > 0.6) m.told = 0;
  }

  private live(m: Member, order: number, near: Member[], dt: number): void {
    const { world, player } = this, { position: p } = m, dist = p.distanceTo(player.position), spent = m.kin.child && m.heat <= 0.02;
    m.rest -= dt;
    m.left -= dt;
    m.face = null;
    m.slide(world, dt);
    let goal: Spot | null = null, pace = C.walk, huddle = 0, kneeling = false, lift = 0;
    const slow = (m.heat < 0.35 ? 0.72 : 1) * (0.7 + 0.3 * m.health);

    if (m.where === 'held') { huddle = 1; if (m.pushed && m.spot) { goal = m.spot; huddle = 0; if (Math.hypot(goal.x - p.x, goal.z - p.z) < 0.3 || m.stuck > 1.5) m.spot = goal = null; } this.knock(m, dist, dt); }
    else if (m.where === 'down') huddle = 1;
    else if (m.where === 'led') { const l = m.leader!; goal = l.position.distanceTo(p) > 0.9 ? l.position : null; pace = C.walk * 1.1; }
    else if (m.where === 'home') ({ goal, huddle, kneeling, lift } = this.idle(m));
    else {
      const threat = this.danger(p, m.kin.child ? C.scaredWithin * (m.brave ? C.braveWith : 1) : 2);
      if (m.kin.child && threat && m.where !== 'hide' && !(m.where === 'follow' && this.player.sneaking && !this.roused(threat))) this.hide(m, threat);
      if (!m.kin.child && threat && m.rest <= 0 && threat.position.distanceTo(p) < 1.7) this.shove(m, threat);
      if (m.where === 'hide') {
        goal = m.spot;
        pace = C.childRun;
        if (!goal || Math.hypot(goal.x - p.x, goal.z - p.z) < 0.5 || m.stuck > 1.5) { goal = null; m.spot = null; huddle = 1; }
        // He came and found them, and it is quiet.
        if (dist < 2.4 && !this.danger(p, C.scaredWithin)) { m.where = 'follow'; m.crumb = this.order; }
      } else if (m.where === 'stay') { huddle = m.kin.child ? 1 : 0; m.face = Math.atan2(player.position.x - p.x, player.position.z - p.z); }
      else if (spent) huddle = 1;
      else {
        ({ goal, pace } = this.follow(m, order, dist, dt));
        if (!goal) m.face = Math.atan2(player.position.x - p.x, player.position.z - p.z);
      }
      const home = this.home;
      if (m.leaving && home && Math.hypot(home.plan.x - p.x, home.plan.z - p.z) > 14) m.leaving = false;
      if (home && m.where === 'follow' && !m.leaving && home.contains(p.x, p.z)) this.arrive(m);
    }
    // They keep out of burning ground by themselves, and wait for it to die down.
    if (m.where !== 'held' && m.where !== 'down') {
      const away = this.hot?.flee(p.x, p.z, 1.4) ?? null;
      if (away) { goal = away; huddle = 0; pace = m.kin.child ? C.childRun : C.run; } else if (goal && this.hot?.bars(p, goal)) goal = null;
    }
    if (goal) this.openDoor(m, goal);
    const sneaking = m.where === 'follow' && player.sneaking, before = m.heading, x = p.x, z = p.z;
    m.walk(world, goal, pace * slow, 6, near, dt, goal ? null : m.face);
    m.worst = Math.max(m.worst, m.stuck);
    m.moved += Math.hypot(p.x - x, p.z - z);
    m.turnRate = damp(m.turnRate, wrapAngle(m.heading - before) / Math.max(dt, 1e-3), 12, dt);
    // They make room for him.
    const gap = Math.hypot(p.x - player.position.x, p.z - player.position.z);
    if (gap < 0.5 && m.where !== 'held' && !player.mount) m.push(world, player.position, (0.5 - gap) * Math.min(1, dt * 12));
    this.pose(m, { huddle, kneeling, sneaking, lift }, dist, dt);
  }

  private pose(m: Member, how: { huddle: number; kneeling?: boolean; sneaking?: boolean; lift?: number; ride?: { position: Vector3; turn: Snowmobile['turn'] } }, dist: number, dt: number): void {
    const { world } = this, s = m.kin.size, rig = m.rig!, turn = clamp(wrapAngle(Math.atan2(this.player.position.x - m.position.x, this.player.position.z - m.position.z) - m.heading), -1.2, 1.2);
    m.huddle = damp(m.huddle, how.huddle, 6, dt);
    m.perched = damp(m.perched, how.lift ?? 0, 7, dt);
    m.snow = damp(m.snow, world.siteAt(m.position.x, m.position.z).snowDepth, 6, dt);
    rig.detail(m.position.distanceTo(this.eye));
    // Posed as if full grown in a world made larger, then shrunk to fit.
    m.animator!.update({
      shiver: clamp((0.45 - m.heat) * 1.8), frail: clamp(1 - m.health) * 0.7, sneaking: how.sneaking ?? false, aim: this.to.set(0, 0, 1), raise: 0, towing: false,
      position: this.own.copy(m.position).divideScalar(s), velocity: this.at.copy(m.velocity).divideScalar(s), heading: m.heading, turnRate: m.turnRate, snowDepth: m.snow / s,
      look: dist < 7 && m.where !== 'held' ? { turn, pitch: 0.12 } : null, carrying: false, kneeling: how.kneeling ?? false, torch: false, pushing: false, leap: null, huddle: m.huddle,
      ride: how.ride ? { position: how.ride.position.divideScalar(s), turn: how.ride.turn, lean: this.player.leaning, pull: 0, off: 0, rests: RIDE } : null,
      heightAt: (x, z) => world.heightAt(x * s, z * s) / s,
    }, dt);
    rig.object.position.multiplyScalar(s);
    rig.object.position.y += m.perched;
  }
  /** Burning ground. Set once in main. */
  hot: { flee(x: number, z: number, margin: number): Spot | null; bars(from: Spot, to: Spot): boolean } | null = null;
  /** Where the camera is. */
  readonly eye = new Vector3();

  /** Curled up across his chest. */
  private held(m: Member, dt: number): void {
    const { player } = this;
    m.position.copy(player.position);
    m.velocity.set(0, 0, 0);
    m.heading = wrapAngle(player.heading + Math.PI / 2);
    if (this.home?.contains(player.position.x, player.position.z)) { this.putDown(); return this.pose(m, { huddle: 0 }, 0, dt); }
    this.pose(m, { huddle: 1 }, 9, dt);
    const at = player.carriedAt(), hips = 0.3 * m.kin.size, o = m.rig!.object;
    o.position.set(at.x, at.y - hips, at.z);
  }
  private passenger(m: Member, dt: number): void {
    const ride = this.riding;
    if (!ride) return;
    if (m.seat === 'sled') {
      const sled = this.sledNow() ?? ride;
      m.position.copy(sled.position);
      m.heading = wrapAngle(sled.heading);
      m.velocity.set(0, 0, 0);
      this.pose(m, { huddle: 1 }, 9, dt);
      m.rig!.object.position.y = sled.position.y + 0.12;
      return;
    }
    const s = m.kin.size, z = m.seat === 'front' ? RIDE.child.z : RIDE.pillion.z;
    m.position.copy(ride.position);
    m.heading = wrapAngle(ride.heading);
    m.velocity.set(0, 0, 0);
    this.pose(m, { huddle: 0, ride: { position: ride.place(new Vector3(0, RIDE.seat.y * (1 - s) + (m.seat === 'back' ? 0.05 : 0), z - RIDE.seat.z * s), new Vector3()), turn: ride.turn } }, 9, dt);
  }

  /** Straight to his side when he is near and in the open, or else along the way he came. */
  private follow(m: Member, order: number, dist: number, dt: number): { goal: Spot | null; pace: number } {
    const { player, world } = this, p = m.position, him = player.position, speed = Math.hypot(player.velocity.x, player.velocity.z), room = 1.5 + order * 0.75;
    const top = m.kin.child ? C.childRun : C.run, sameRoof = world.shelters.at(p.x, p.z) === world.shelters.at(him.x, him.z);
    m.lost = m.stuck > 0.8 ? m.lost + dt : Math.max(0, m.lost - dt * 0.5);
    if (dist > C.leash || m.lost > 6) { if (this.catchUp(m, dist)) return { goal: null, pace: 0 }; }
    if (dist < room && sameRoof) return { goal: null, pace: 0 };
    // Hurry in proportion to how far behind they have fallen.
    const pace = player.sneaking && dist < 9 ? C.sneak : clamp(speed + (dist - room) * 0.5, C.walk, top);
    if (dist < 6 && sameRoof && m.stuck < 1) {
      const a = player.heading + Math.PI + (order % 2 ? 0.55 : -0.55), spot = { x: him.x + Math.sin(a) * room * 0.8, z: him.z + Math.cos(a) * room * 0.8 };
      m.crumb = this.order;
      if (speed < 0.3 && Math.hypot(spot.x - p.x, spot.z - p.z) < 0.6) return { goal: null, pace: 0 };
      return { goal: speed > 0.3 && dist > room * 1.2 ? him : spot, pace };
    }
    if (m.crumb < 0) {
      let best = Infinity;
      for (const c of this.crumbs) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < best) { best = d; m.crumb = c.order; } }
    }
    let next = this.crumbs.find((c) => c.order >= m.crumb) ?? this.crumbs[this.crumbs.length - 1];
    while (next && Math.hypot(next.x - p.x, next.z - p.z) < 1.1) { m.crumb = next.order + 1; const after = this.crumbs.find((c) => c.order >= m.crumb); if (!after) break; next = after; }
    // Something in the way: aim for a little further along it.
    if (m.stuck > 1.6) { m.crumb += 3; m.stuck = 0.8; }
    return { goal: next ?? him, pace };
  }

  /** Nobody is lost for good: out of his sight, they come up behind him. */
  private catchUp(m: Member, dist: number): boolean {
    const him = this.player.position, seen = dist < 60 && this.inView(m.position.x, m.position.z);
    if (seen && m.lost < 14) return false;
    for (let i = this.crumbs.length - 1; i >= 0; i--) {
      const c = this.crumbs[i], d = Math.hypot(c.x - him.x, c.z - him.z);
      if (d < 7 || (d < 40 && this.inView(c.x, c.z))) continue;
      if (d > dist) return false;
      const spot = this.world.freeSpot(c.x, c.z, m.radius + 0.05);
      m.place(this.world, spot.x, spot.z, Math.atan2(him.x - spot.x, him.z - spot.z));
      m.crumb = c.order;
      m.lost = 0;
      return true;
    }
    return false;
  }

  private roused(f: Foe): boolean { const mood = (f as { mood?: string }).mood; return mood === 'chase' || mood === 'fight' || mood === 'charge' || mood === 'leap' || mood === 'circle' || mood === 'beat' || mood === 'grab'; }

  /** Behind the nearest thing big enough, on the far side from whatever it is. */
  private hide(m: Member, from: Foe): void {
    const p = m.position, f = from.position, room = this.world.shelters.at(p.x, p.z);
    m.where = 'hide';
    m.spot = null;
    this.notify(`${m.kin.name} has run to hide`);
    if (room) { const l = room.layout, at = l.held ?? l.posts[0]; m.spot = room.toWorld(at.x, at.z); return; }
    let best = Infinity;
    for (const o of this.world.propsNear(p.x, p.z, 16)) {
      if (o.radius < 0.16) continue;
      const a = Math.atan2(o.x - f.x, o.z - f.z), x = o.x + Math.sin(a) * (o.radius + 0.45), z = o.z + Math.cos(a) * (o.radius + 0.45), d = Math.hypot(x - p.x, z - p.z), away = Math.hypot(x - f.x, z - f.z), s = this.world.gen.sample(x, z);
      if (away < 6 || (s.waterDepth > 0 && !s.ice)) continue;
      const score = d + Math.max(0, 14 - away) * 1.2;
      if (score < best) { best = score; m.spot = this.world.freeSpot(x, z, m.radius); }
    }
    if (!m.spot) { const a = Math.atan2(p.x - f.x, p.z - f.z); m.spot = this.world.freeSpot(p.x + Math.sin(a) * 9, p.z + Math.cos(a) * 9, m.radius); }
  }
  /** Not much, but it buys a moment. */
  private shove(m: Member, foe: Foe): void {
    m.rest = C.shoveEvery;
    m.heading = Math.atan2(foe.position.x - m.position.x, foe.position.z - m.position.z);
    foe.hit({ power: C.shove, from: m.position, at: this.at.copy(foe.position).setY(foe.position.y + 1.1).clone(), by: 'hands', drives: 0.8 });
    this.onSound('shove', m.position, 0.7);
  }

  private knock(m: Member, dist: number, dt: number): void {
    if (dist > C.knocksCarry || m.holder!.contains(this.player.position.x, this.player.position.z)) return;
    if ((m.untilKnock -= dt) > 0) return;
    // Three, a gap, three more, then a long wait.
    const n = (m.knocks = (m.knocks + 1) % 6);
    this.onSound('knock', m.position, 0.55);
    m.untilKnock = n === 0 ? 7 + Math.random() * 6 : n === 3 ? 1.1 : 0.34;
    if (!m.heard && dist < C.knocksCarry * 0.75 && n === 3) { m.heard = true; this.say(m.kin.knocks); }
  }

  /** The door on the way: opened, never broken. */
  private openDoor(m: Member, goal: Spot): void {
    const p = m.position, shelter = this.world.shelters.near(p.x, p.z, 9);
    if (!shelter || shelter.layout.doorless || shelter.open || shelter.contains(p.x, p.z) === shelter.contains(goal.x, goal.z)) return;
    const door = shelter.beside(shelter.door.opening, 0);
    if (Math.hypot(door.x - p.x, door.z - p.z) > 1.35 || shelter.door.boards > 0) return;
    // He is at the door himself, so it is his to open.
    const him = this.player.position;
    if (m.where === 'follow' && Math.hypot(door.x - him.x, door.z - him.z) < 2.2 && !shelter.contains(him.x, him.z)) return;
    shelter.open = true;
    this.onSound('door', m.position, 0.8);
  }

  private arrive(m: Member): void {
    m.where = 'home';
    m.left = 0;
    m.spot = null;
    const left = this.members.filter((o) => o.where !== 'home');
    this.say(m.kin.home, left.length ? `${names(left)} ${left.length > 1 ? 'are' : 'is'} still out there.` : 'All four of you, under one roof.');
    if (m.kin.id === 'elder') this.pin();
    this.onFreed(null);
  }
  /** Four people and a stove, over the bunk. */
  private pin(): void {
    const home = this.home, b = home?.layout.bunk;
    if (!home || !b || this.drawing) return;
    this.drawing = new Mesh(new PlaneGeometry(0.3, 0.22), new MeshStandardMaterial({ map: sketch(), roughness: 1, side: DoubleSide }));
    const { x, z } = home.toWorld(-home.layout.halfX + home.layout.wallThick / 2 + 0.06, (b.z0 + b.z1) / 2);
    this.drawing.position.set(x, home.floor + 1.35, z);
    this.drawing.rotation.set(0, home.plan.rotation + Math.PI / 2, 0.05, 'YXZ');
    this.group.add(this.drawing);
  }

  /** By the stove, on the bunk, about the room. Asleep at night, and in a corner if something gets in. */
  private idle(m: Member): { goal: Spot | null; huddle: number; kneeling: boolean; lift: number } {
    const home = this.home!, l = home.layout, p = m.position, k = this.members.indexOf(m), none = { goal: null, huddle: 0, kneeling: false, lift: 0 };
    const scared = this.danger(p, 7);
    if (scared && l.held) { const at = home.toWorld(l.held.x - (k % 3) * 0.4, l.held.z); m.spot = at; m.left = 6; m.chore = 'room'; }
    else if (m.left <= 0) {
      const night = this.senses.night > 0.5 && k > 0, roll = Math.random();
      m.chore = night ? 'bunk' : roll < 0.45 ? 'stove' : roll < 0.65 ? 'bunk' : 'room';
      m.left = 18 + Math.random() * 30;
      const post = l.posts[Math.floor(Math.random() * l.posts.length)], b = l.bunk!, s = l.stove!;
      const at = m.chore === 'stove' ? { x: s.x + (k - 1) * 0.62, z: s.z + 1.15 } : m.chore === 'bunk' ? { x: b.x1 + 0.3, z: b.z0 + 0.5 + k * 0.55 } : post;
      m.spot = home.toWorld(at.x, at.z);
    }
    if (!m.spot) return none;
    if (Math.hypot(m.spot.x - p.x, m.spot.z - p.z) > 0.35 && m.stuck < 2) return { ...none, goal: m.spot };
    m.stuck = 0;
    const face = m.chore === 'stove' ? l.stove! : { x: 0, z: 0 }, f = home.toWorld(face.x, face.z);
    m.face = Math.atan2(f.x - p.x, f.z - p.z);
    if (scared) return { ...none, huddle: 1 };
    return m.chore === 'stove' ? { ...none, huddle: m.kin.child ? 1 : 0, kneeling: !m.kin.child } : m.chore === 'bunk' ? { ...none, huddle: 1 } : none;
  }

  /** Those at home burn what is in the chest, shut the door behind him, and bar it while he is away. */
  private keepHouse(dt: number): void {
    const home = this.home, safe = this.safe;
    if (!home || !safe.length) return;
    const { position: p } = this.player, dist = Math.hypot(p.x - home.plan.x, p.z - home.plan.z), coming = this.members.some((m) => m.where === 'follow' && m.position.distanceTo(this.at.set(home.beside(home.layout.door, 0).x, p.y, home.beside(home.layout.door, 0).z)) < 12);
    if ((this.untilWood -= dt) <= 0) {
      this.untilWood = 20;
      const stove = this.fires.list.find((f) => f.stove?.shelter === home);
      if (stove && stove.fuel < CONFIG.stove.mostSeconds * 0.12 && this.chest.spend('kindling')) this.fires.feed(stove, 'kindling');
    }
    if (!safe.some((m) => !m.kin.child)) return;
    // Everyone well inside before it is shut.
    const out = safe.some((m) => { const q = home.toLocal(m.position.x, m.position.z); return !home.contains(m.position.x, m.position.z) || q.z > home.layout.halfZ - 0.55; });
    const away = dist > C.barsBeyond && !coming && !(out && !this.barred);
    if (away && !home.door.broken) {
      if (home.open && dist < 60 && !home.doorwayBlocked(p.x, p.z) && !this.members.some((m) => home.doorwayBlocked(m.position.x, m.position.z))) { home.open = false; this.onSound('door', safe[0].position, 0.6); }
      if (!home.open && !this.barred && home.door.boards < 1) { home.door.boards = 1; this.barred = true; }
    } else if (!away && this.barred && dist < C.barsBeyond * 0.8) { this.barred = false; home.door.boards = Math.max(0, home.door.boards - 1); if (dist < 12) this.onSound('door', safe[0].position, 0.4); }
  }

  /** Sitting by a fire together is when things get said. */
  private talk(dt: number): void {
    const { player } = this;
    if (Math.hypot(player.velocity.x, player.velocity.z) > 0.3 || this.fires.warmthAt(player.position.x, player.position.z) < 0.35) return;
    if ((this.untilTalk -= dt) > 0) return;
    const by = this.members.filter((m) => (m.where === 'follow' || m.where === 'home') && m.position.distanceTo(player.position) < 6);
    const m = by[Math.floor(Math.random() * by.length)];
    this.untilTalk = 45 + Math.random() * 50;
    if (!m || this.danger(player.position, 25)) return;
    this.say(m.kin.rests[this.spokenBy(m)]);
  }
  private spoken = new Map<string, number>();
  private spokenBy(m: Member): number { const n = this.spoken.get(m.kin.id) ?? 0; this.spoken.set(m.kin.id, n + 1); return n % m.kin.rests.length; }

  save() {
    return { found: [...this.found], barred: this.barred, members: this.members.map((m) => {
      const with_ = m.where === 'arms' || m.where === 'ride', hold = m.holder ? this.world.shelters.list.indexOf(m.holder) : -1, p = with_ ? this.player.position : m.position;
      return { id: m.kin.id, holder: hold, where: with_ ? 'follow' : m.where === 'led' ? 'home' : m.where, x: p.x, z: p.z, heat: m.heat, health: Math.max(0, m.health), heard: m.heard, leaving: m.leaving, coated: m.coated, brave: m.brave };
    }) };
  }
  load(s: ReturnType<Family['save']> | null): void {
    if (!s) return;
    this.found = new Set(s.found.map(String));
    this.barred = s.barred === true;
    for (const d of s.members) {
      const m = this.members.find((o) => o.kin.id === d.id);
      if (!m || !PLACES.includes(d.where as Whereabouts)) continue;
      m.where = d.where as Whereabouts;
      const holder = this.world.shelters.list[d.holder];
      if (m.where === 'held' && holder && holder !== m.holder) this.take(m, holder);
      m.heat = num(d.heat); m.health = num(d.health); m.heard = d.heard === true; m.leaving = d.leaving === true; m.coated = d.coated === true; m.brave = d.brave === true;
      if (m.where !== 'held') { const spot = this.world.freeSpot(num(d.x), num(d.z), m.radius); m.place(this.world, spot.x, spot.z, 0); }
      if (m.where === 'home' && m.kin.id === 'elder') this.pin();
    }
  }
}

const names = (list: Member[]): string => { const n = list.map((m) => m.kin.name); return n.length < 2 ? n[0] ?? '' : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`; };

/** Charcoal on the back of a label. */
function sketch(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = 192; c.height = 140;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d8cfb8'; g.fillRect(0, 0, 192, 140);
  g.strokeStyle = '#2c2724'; g.lineWidth = 3; g.lineCap = 'round';
  const person = (x: number, tall: number) => { const y = 118, t = y - tall; g.beginPath(); g.arc(x, t, tall * 0.16, 0, 7); g.moveTo(x, t + tall * 0.16); g.lineTo(x, y - tall * 0.36); g.lineTo(x - tall * 0.14, y); g.moveTo(x, y - tall * 0.36); g.lineTo(x + tall * 0.14, y); g.moveTo(x - tall * 0.24, t + tall * 0.42); g.lineTo(x + tall * 0.24, t + tall * 0.34); g.stroke(); };
  person(34, 80); person(68, 74); person(98, 54); person(122, 42);
  g.strokeRect(146, 80, 30, 36); g.beginPath(); g.moveTo(161, 80); g.lineTo(161, 26); g.stroke();
  g.fillStyle = '#b4552a'; g.fillRect(153, 94, 16, 12);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace;
  return map;
}
