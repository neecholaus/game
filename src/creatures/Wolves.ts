import { Group, Vector3 } from 'three';
import { CONFIG } from '../config';
import { num } from '../game/Save';
import { clamp, damp, wrapAngle } from '../core/math';
import type { Blow, Foe, FoeGroup } from '../combat/Foes';
import type { Fires } from '../world/Fires';
import type { World } from '../world/World';
import { WolfAnimator } from './WolfAnimator';
import { createWolf, type WolfRig } from './wolfModel';

/** What a wolf is doing. The pack circles; one at a time breaks off to charge, leaps, then backs away. */
type Mood = 'circle' | 'charge' | 'leap' | 'retreat' | 'flee' | 'dead';

export type WolfSound = 'howl' | 'growl' | 'snarl' | 'yelp' | 'bite';

/** What the wolves need to know about their quarry. */
export interface Prey { /** Throwing himself out of the way. */ dodges?: boolean; position: Vector3; velocity: Vector3; heading: number; down: boolean }

const REACH = 1.6; // how close jaws must be to land a bite
const LEAP_FROM = 3.1, LEAP_SECONDS = 0.55;

class Wolf implements Foe {
  readonly position = new Vector3();
  readonly rig: WolfRig;
  readonly animator: WolfAnimator;
  heading = 0;
  speed = 0;
  turnRate = 0;
  mood: Mood = 'circle';
  /** Seconds in this mood. */
  time = 0;
  health = CONFIG.wolves.toughness;
  /** Its place on the ring around the prey. */
  slot = 0;
  bitten = false;
  snarl = 0;
  /** Which way it is stepping round something in its path. */
  dodge = 0;
  dodgeTime = 0;
  /** Still being thrown by a blow, metres a second. */
  thrown = new Vector3();
  leapDir = new Vector3();

  onHit: (blow: Blow) => void = () => {};
  readonly middle = 0.62;
  get alive(): boolean { return this.mood !== 'dead'; }
  /** One coming straight in leads with its head, a good way ahead of its middle. */
  get girth(): number { return this.mood === 'charge' || this.mood === 'leap' ? 0.9 : 0.3; }
  holds(p: Vector3): boolean {
    const size = this.rig.object.scale.x, sin = Math.sin(this.heading), cos = Math.cos(this.heading), dx = p.x - this.position.x, dz = p.z - this.position.z;
    const along = clamp(dx * sin + dz * cos, -0.42 * size, 0.62 * size), y = this.position.y + (0.66 + Math.max(0, along - 0.35) * 0.9) * size;
    return Math.hypot(dx - sin * along, p.y - y, dz - cos * along) < 0.23 * size;
  }
  hit(blow: Blow): void { this.onHit(blow); }
  onBurn: (share: number) => void = () => {};
  burn(share: number): void { if (this.alive) this.onBurn(share); }

  constructor(size: number) {
    this.rig = createWolf(size);
    this.animator = new WolfAnimator(this.rig);
  }
  turnTo(mood: Mood): void { this.mood = mood; this.time = 0; }
}

/** Packs that find the player, test them, and lose their nerve around fire or an axe. */
export class Wolves {
  readonly group = new Group();
  readonly list: Wolf[] = [];
  onSound: (kind: WolfSound, at: Vector3, loudness: number) => void = () => {};
  onBite: (from: Vector3) => void = () => {};
  onStep: (x: number, z: number, heading: number) => void = () => {};
  /** Others the pack will fight: the dead, if they come close. */
  rivals: FoeGroup | null = null;
  /** Burning flares, which they keep clear of. */
  flares: readonly { x: number; z: number }[] = [];
  /** How much health whoever they would come for has left. */
  quarryHealth = 1;
  private rival = { position: new Vector3(), velocity: new Vector3(), heading: 0, down: false };
  private untilVisit = CONFIG.wolves.firstVisit;
  /** Too early in the story for them to come. */
  held = false;
  /** He has nothing to shoot with yet. Set each frame. */
  unarmed = false;
  private spared = 0;
  private visits = 0;
  private untilAttack = 0;
  /** Drifts down as the pack closes in. */
  private ring = 20;
  private turn = 0;
  /** Runs out while the prey sits safely by a fire. */
  private interest = 0;
  /** Seconds left before they give up on him altogether. */
  private keen = 0;
  private growlIn = 3;
  private howls: { at: number; from: Wolf }[] = [];
  private want = new Vector3();
  private next = new Vector3();

  constructor(private world: World, private fires: Fires) {}

  enter(world: World): void {
    this.world = world;
    this.clear();
    this.untilVisit = CONFIG.wolves.firstVisit;
    this.spared = this.visits = 0;
  }

  /** Packs do not wait about, only when the next is due. */
  save() { return { untilVisit: this.list.length ? 40 : this.untilVisit, spared: this.spared, visits: this.visits }; }
  load(s: ReturnType<Wolves['save']>): void { this.clear(); this.untilVisit = num(s.untilVisit); this.spared = num(s.spared); this.visits = num(s.visits ?? 1); }

  clear(): void {
    for (const w of this.list) this.group.remove(w.rig.object);
    this.list.length = 0;
    this.howls = [];
    this.untilVisit = this.gap();
  }

  /** Bring a pack in now, out of sight if there is any cover from distance. */
  spawn(prey: Prey, count = CONFIG.wolves.pack, distance = CONFIG.wolves.spawnDistance): void {
    const from = prey.heading + Math.PI + (Math.random() - 0.5) * 2.4;
    this.ring = 20;
    this.interest = 45;
    this.keen = CONFIG.wolves.tires * (0.8 + Math.random() * 0.5);
    this.untilAttack = 9;
    for (let i = 0; i < count; i++) {
      const spot = this.landing(prey.position, from + (i - 1) * 0.12, distance + i * 2);
      if (!spot) continue;
      const w = new Wolf(0.98 + Math.random() * 0.16);
      w.position.set(spot.x, this.world.heightAt(spot.x, spot.z), spot.z);
      w.heading = from + Math.PI;
      w.slot = (i / count) * Math.PI * 2;
      w.animator.onStep = (x, z, h) => this.onStep(x, z, h);
      w.onBurn = (share) => { w.health -= share * CONFIG.wolves.toughness; if (w.health <= 0.02) { this.onSound('yelp', w.position, 1); w.turnTo('dead'); this.scatter(); } else if (w.mood !== 'flee') { this.onSound('yelp', w.position, 1); w.turnTo('flee'); } };
      w.onHit = (blow) => this.strike(w, blow.power, blow.from, blow.way, blow.by === 'shot' ? blow.centre ?? blow.at : undefined);
      this.list.push(w);
      this.group.add(w.rig.object);
      // Each howl is the whole pack giving voice, so there is one, then an answer as it dies away.
      if (this.howls.length < 2) this.howls.push({ at: this.howls.length * 6 + Math.random() * 1.5, from: w });
    }
    this.turn = from;
  }

  /** An axe blow. Any hit breaks an attack; enough of them kill. */
  strike(w: Wolf, power: number, from: Vector3, way?: { x: number; z: number }, at?: Vector3): void {
    w.health -= power;
    const dx = w.position.x - from.x, dz = w.position.z - from.z, d = Math.hypot(dx, dz) || 1;
    const hard = Math.min(1.4, power), sin = Math.sin(w.heading), cos = Math.cos(w.heading), x = way ? way.x : dx / d, z = way ? way.z : dz / d;
    w.thrown.set(x, 0, z).multiplyScalar(2.6 + 4 * hard);
    w.animator.jolt(x * cos - z * sin, x * sin + z * cos, hard * 0.95);
    // An axe meets whichever end is nearest.
    const near = at ?? from, along = (near.x - w.position.x) * sin + (near.z - w.position.z) * cos;
    w.animator.flinch(x * cos - z * sin, x * sin + z * cos, along, hard);
    this.onSound('yelp', w.position, 1);
    if (w.health <= 0.02) {
      w.turnTo('dead');
      // Losing one shakes the rest; losing two always sends them running.
      const dead = this.list.filter((o) => o.mood === 'dead').length;
      if (dead > 1 || Math.random() < 0.5) this.scatter();
      this.untilAttack = Math.max(this.untilAttack, 5);
    } else w.turnTo(w.health < 0.4 ? 'flee' : 'retreat');
  }

  /** A loud bang: some run for it, and nobody presses an attack for a while. */
  startle(from: Vector3, chance: number): void {
    for (const w of this.list) {
      if (w.mood === 'dead' || w.mood === 'flee' || w.position.distanceTo(from) > 70) continue;
      if (Math.random() < chance) w.turnTo('flee');
      else if (w.mood === 'circle') w.turnTo('retreat');
    }
    this.untilAttack = Math.max(this.untilAttack, 3.5);
  }

  /** The whole pack gives up. */
  scatter(): void { for (const w of this.list) if (w.mood !== 'dead') w.turnTo('flee'); }

  update(prey: Prey, dt: number): void {
    const hunting = this.list.filter((w) => w.mood !== 'dead' && w.mood !== 'flee');
    if (!hunting.length && CONFIG.wolves.enabled && !prey.down) {
      if (!this.held) this.untilVisit -= dt;
      if (this.quarryHealth < CONFIG.wolves.sparesHurt) this.untilVisit = Math.max(this.untilVisit, 60);
      if (this.unarmed && (this.spared += dt) < CONFIG.wolves.sparesUnarmed) this.untilVisit = Math.max(this.untilVisit, CONFIG.wolves.afterGun);
      if (this.untilVisit <= 0) { this.untilVisit = this.gap(); this.spawn(prey, this.visits++ ? CONFIG.wolves.pack : CONFIG.wolves.firstPack); }
    }
    for (const h of this.howls) if ((h.at -= dt) <= 0) this.onSound('howl', h.from.position, 1);
    this.howls = this.howls.filter((h) => h.at > 0);
    if (!CONFIG.wolves.enabled || prey.down) this.scatter();
    else if (hunting.length) this.plan(hunting, prey, dt);

    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i];
      const foe = this.nearRival(w, prey);
      if (foe) { this.rival.position.copy(foe.position); if (w.mood === 'circle' && w.time > 1.4) w.turnTo('charge'); }
      this.act(w, foe ? this.rival : prey, dt, foe);
      const far = w.position.distanceTo(prey.position);
      w.rig.detail(far);
      if (far > (w.mood === 'dead' ? 110 : w.mood === 'flee' ? 65 : 130)) {
        this.group.remove(w.rig.object);
        this.list.splice(i, 1);
      }
    }
  }

  /** Decisions made as a pack: how tight the ring is, and whose turn it is. */
  private plan(hunting: Wolf[], prey: Prey, dt: number): void {
    const fire = this.fires.nearest(prey.position.x, prey.position.z, 40);
    // They will not come through a door, but they will wait outside it for a while.
    const housed = this.world.shelters.at(prey.position.x, prey.position.z) !== null;
    const byFire = fire !== null && Math.hypot(fire.x - prey.position.x, fire.z - prey.position.z) < this.fires.fearRadius(fire) - 1.5;
    const safe = housed || byFire;
    const fleeing = Math.hypot(prey.velocity.x, prey.velocity.z) > 2.6;
    this.turn += dt * 0.13;
    this.ring = damp(this.ring, safe ? Math.max(13, (byFire ? this.fires.fearRadius(fire) : 0) + 4) : 7.5, 0.13, dt);
    if (safe) {
      this.interest -= dt;
      if (this.interest <= 0) return this.scatter();
    }
    // Prey that will not go down is not worth the trouble.
    if (hunting.some((w) => w.position.distanceTo(prey.position) < 25) && (this.keen -= dt) <= 0) return this.scatter();
    this.growlIn -= dt;
    if (this.growlIn <= 0) {
      this.growlIn = 3 + Math.random() * 4;
      const w = hunting[Math.floor(Math.random() * hunting.length)];
      if (w.position.distanceTo(prey.position) < 16) { this.onSound('growl', w.position, 0.8); w.snarl = 1.6; }
    }
    // Running invites a chase.
    this.untilAttack -= dt * (fleeing ? 2 : 1);
    if (this.untilAttack > 0 || safe || hunting.some((w) => w.mood === 'charge' || w.mood === 'leap')) return;
    const ready = hunting.filter((w) => w.mood === 'circle' && w.position.distanceTo(prey.position) < 15);
    if (!ready.length) return;
    // They would rather come from behind.
    const unseen = (w: Wolf) => Math.abs(wrapAngle(Math.atan2(w.position.x - prey.position.x, w.position.z - prey.position.z) - prey.heading)) + Math.random();
    const chosen = ready.reduce((a, b) => (unseen(a) > unseen(b) ? a : b));
    chosen.turnTo('charge');
    this.onSound('snarl', chosen.position, 1);
    this.untilAttack = CONFIG.wolves.patience * (0.65 + Math.random() * 0.7);
  }

  /** One of the dead close enough to be the greater worry. */
  private nearRival(w: Wolf, prey: Prey): Foe | null {
    if (!this.rivals || w.mood === 'dead' || w.mood === 'flee') return null;
    let best: Foe | null = null, least = Math.min(10, w.position.distanceTo(prey.position));
    for (const f of this.rivals.list) { const d = f.alive ? w.position.distanceTo(f.position) : 99; if (d < least) { least = d; best = f; } }
    return best;
  }

  private act(w: Wolf, prey: Prey, dt: number, foe: Foe | null = null): void {
    w.time += dt;
    w.snarl = Math.max(0, w.snarl - dt);
    const dx = prey.position.x - w.position.x, dz = prey.position.z - w.position.z;
    const dist = Math.hypot(dx, dz) || 1, toPrey = Math.atan2(dx, dz);
    const top = CONFIG.wolves.speed;
    let want = 0, face = w.heading, agility = 5;

    if ((w.mood === 'charge' || w.mood === 'leap') && this.world.shelters.at(prey.position.x, prey.position.z)) w.turnTo('retreat');
    if (w.mood === 'circle') {
      const a = this.turn + w.slot;
      this.want.set(prey.position.x + Math.sin(a) * this.ring, 0, prey.position.z + Math.cos(a) * this.ring);
      this.avoidFire(this.want);
      const gx = this.want.x - w.position.x, gz = this.want.z - w.position.z, gap = Math.hypot(gx, gz);
      // Keep pace with the prey, lope to catch up, and stand watching once in place.
      want = gap < 0.5 ? 0 : clamp(gap * 0.75, 0.7, gap > 9 ? top * 0.85 : 3.4);
      face = gap < 0.5 ? toPrey : Math.atan2(gx, gz);
    } else if (w.mood === 'charge') {
      // Aim a little ahead of someone on the move.
      const lead = Math.min(0.5, dist / top);
      face = Math.atan2(dx + prey.velocity.x * lead, dz + prey.velocity.z * lead);
      want = top;
      agility = 7;
      if (dist < LEAP_FROM && Math.abs(wrapAngle(face - w.heading)) < 0.5) {
        w.turnTo('leap');
        w.bitten = false;
        w.leapDir.set(Math.sin(face), 0, Math.cos(face));
      } else if (w.time > 5) w.turnTo('retreat');
    } else if (w.mood === 'leap') {
      face = Math.atan2(w.leapDir.x, w.leapDir.z);
      want = w.time < LEAP_SECONDS * 0.7 ? 6 : 3;
      if (!w.bitten && w.time > 0.34 && !prey.dodges && dist < REACH && Math.abs(wrapAngle(toPrey - w.heading)) < 1.2) {
        w.bitten = true;
        this.onSound('bite', w.position, 1);
        if (foe) foe.hit({ power: 0.5, from: w.position, at: new Vector3(foe.position.x, foe.position.y + 1, foe.position.z), by: 'teeth' }); else this.onBite(w.position);
      }
      if (w.time > LEAP_SECONDS) w.turnTo('retreat');
    } else if (w.mood === 'retreat') {
      face = toPrey + Math.PI + (w.slot % 1 - 0.5);
      want = 5.5;
      if (w.time > 1.6 || dist > 11) w.turnTo('circle');
    } else if (w.mood === 'flee') {
      face = toPrey + Math.PI + Math.sin(w.slot) * 0.5;
      want = top;
    }

    // Fire turns back even a charge.
    const fire = w.mood === 'dead' ? null : this.fires.nearest(w.position.x, w.position.z, 40);
    if (fire) {
      const fx = w.position.x - fire.x, fz = w.position.z - fire.z;
      if (Math.hypot(fx, fz) < this.fires.fearRadius(fire)) {
        if (w.mood === 'charge') w.turnTo('retreat');
        if (w.mood !== 'leap') { face = Math.atan2(fx, fz); want = Math.max(want, 4.5); }
      }
    }

    if (w.mood !== 'dead') for (const f of this.flares) {
      const fx = w.position.x - f.x, fz = w.position.z - f.z;
      if (Math.hypot(fx, fz) > CONFIG.flare.wolfFear) continue;
      if (w.mood === 'charge') w.turnTo('retreat');
      if (w.mood !== 'leap') { face = Math.atan2(fx, fz); want = Math.max(want, 4.5); }
    }

    if (w.mood === 'dead') want = 0;
    else {
      // Round the end of a cliff, if one lies between.
      if (want > 0 && w.mood !== 'leap' && this.world.gen.crags) {
        const ahead = { x: w.position.x + Math.sin(face) * Math.min(dist, 24), z: w.position.z + Math.cos(face) * Math.min(dist, 24) }, by = this.world.gen.crags.way(w.position, ahead);
        if (by !== ahead) { face = Math.atan2(by.x - w.position.x, by.z - w.position.z); want = Math.max(want, 4); }
      }
      // Step round whatever stopped it.
      w.dodgeTime -= dt;
      if (w.dodgeTime > 0) face += w.dodge;
      const before = w.heading;
      w.heading = wrapAngle(before + wrapAngle(face - before) * (1 - Math.exp(-agility * dt)));
      w.turnRate = wrapAngle(w.heading - before) / Math.max(dt, 1e-3);
    }
    w.speed = damp(w.speed, want, w.mood === 'dead' ? 6 : 4.5, dt);
    this.move(w, prey, dt);
    if (w.thrown.lengthSq() > 0.01) { this.next.copy(w.position).addScaledVector(w.thrown, dt); this.settle(w); w.thrown.multiplyScalar(Math.exp(-7 * dt)); }

    const close = dist < 16 && w.mood !== 'flee';
    w.rig.object.visible = true;
    w.animator.update({
      position: w.position, heading: w.heading, speed: w.speed, turnRate: w.turnRate,
      gaze: close ? wrapAngle(toPrey - w.heading) : null,
      crouch: w.mood === 'circle' && dist < 14 ? 0.85 : w.mood === 'charge' ? 0.5 : 0,
      snarl: w.mood === 'charge' || w.mood === 'leap' ? 1 : clamp(w.snarl * 2),
      leap: w.mood === 'leap' ? w.time / LEAP_SECONDS : null,
      afraid: w.mood === 'flee', dead: w.mood === 'dead',
      heightAt: (x, z) => this.world.heightAt(x, z),
    }, dt);
  }

  private move(w: Wolf, prey: Prey, dt: number): void {
    const step = w.speed * dt;
    if (step < 1e-5) { w.position.y = this.world.heightAt(w.position.x, w.position.z); return; }
    const x = w.position.x + Math.sin(w.heading) * step, z = w.position.z + Math.cos(w.heading) * step;
    this.next.set(x, 0, z);
    const ground = this.world.gen.sample(x + Math.sin(w.heading) * 0.5, z + Math.cos(w.heading) * 0.5);
    const wet = (ground.waterDepth > 0 && ground.ice === 0) || !!this.world.gen.crags?.bars(w.position.x, w.position.z, x + Math.sin(w.heading) * 0.4, z + Math.cos(w.heading) * 0.4);
    if (wet) this.next.copy(w.position);
    // Never through one another, or through the player.
    for (const o of this.list) if (o !== w && o.mood !== 'dead') this.part(o.position, 0.85);
    if (!prey.down) this.part(prey.position, w.mood === 'leap' ? 1.05 : 1.25);
    const from = { x: w.position.x, z: w.position.z };
    this.settle(w);
    const got = Math.hypot(w.position.x - from.x, w.position.z - from.z);
    if (got < step * 0.45 && w.dodgeTime <= 0 && w.mood !== 'leap') {
      w.dodge = (Math.random() < 0.5 ? -1 : 1) * (wet ? 2.2 : 1.3);
      w.dodgeTime = 0.5 + Math.random() * 0.4;
    }
  }

  private part(other: Vector3, gap: number): void {
    const dx = this.next.x - other.x, dz = this.next.z - other.z, d = Math.hypot(dx, dz);
    if (d >= gap || d < 1e-4) return;
    this.next.x = other.x + (dx / d) * gap;
    this.next.z = other.z + (dz / d) * gap;
  }

  /** Put a wolf at `next`, clear of trees and rocks. */
  private settle(w: Wolf): void {
    this.world.resolveCollisions(this.next, 0.3);
    w.position.set(this.next.x, this.world.heightAt(this.next.x, this.next.z), this.next.z);
  }

  private avoidFire(p: Vector3): void {
    const f = this.fires.nearest(p.x, p.z, 40);
    if (!f) return;
    const r = this.fires.fearRadius(f) + 1.5, dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || 1;
    if (d < r) { p.x = f.x + (dx / d) * r; p.z = f.z + (dz / d) * r; }
  }

  private landing(around: Vector3, angle: number, distance: number): { x: number; z: number } | null {
    const limit = CONFIG.world.size / 2 - 30;
    for (let i = 0; i < 24; i++) {
      const a = angle + (i % 2 ? 1 : -1) * i * 0.13;
      const x = around.x + Math.sin(a) * distance, z = around.z + Math.cos(a) * distance;
      if (Math.abs(x) > limit || Math.abs(z) > limit) continue;
      const s = this.world.gen.sample(x, z);
      if (s.waterDepth > 0 && s.ice === 0) continue;
      return this.world.freeSpot(x, z, 0.4);
    }
    return null;
  }

  private gap(): number { return CONFIG.wolves.between * (0.67 + Math.random() * 0.66); }
}
