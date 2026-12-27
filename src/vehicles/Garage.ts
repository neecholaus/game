import { Group, Vector3 } from 'three';
import type { Foe, Foes } from '../combat/Foes';
import { takes } from '../combat/impact';
import { CONFIG } from '../config';
import { scrap } from '../render/scrap';
import { clamp, lerp } from '../core/math';
import { createRng } from '../core/random';
import type { Mark } from '../game/Charted';
import { num } from '../game/Save';
import { Footprints, TREAD } from '../render/Footprints';
import type { Puffs } from '../render/Puffs';
import type { Player } from '../player/Player';
import type { World } from '../world/World';
import { Snowmobile, RIDE, type Drive } from './Snowmobile';
import { PAINTS } from './snowmobileModel';

const C = CONFIG.snowmobile;
/** The number of the one by the track. The others go by their shelter's. */
export const FIRST = -1;
export interface Does { key: string; code: string; hint: string; distance: number; run: () => void }
export type EngineSound = 'cord' | 'cough' | 'crash' | 'land' | 'pour' | 'fit' | 'stall';

/** Every snowmobile in the world, and the one he is on. */
export class Garage {
  readonly group = new Group();
  readonly tracks = new Footprints(C.marks, TREAD);
  list: Snowmobile[] = [];
  /** The one he is riding. */
  ridden: Snowmobile | null = null;
  /** Seconds into a pull at the cord, or null. */
  private pulling: number | null = null;
  private pulls = 0;
  private needs = 1;
  private sinceMark = 0;
  private warned = false;
  private untilNoise = 0;
  /** Seconds left for a second tap to make it a shift down, and whether it has been moving. */
  private tapped = 0;
  private moved = false;
  private lately = new WeakMap<Foe, number>();
  private clock = 0;
  private at = new Vector3();
  private p = new Vector3();
  /** How cold it is, 0 to 1, which makes for more pulls. */
  chill = 0;
  /** Dark enough for its lamp to come on. */
  dark = 0;
  onSound: (what: EngineSound, at: Vector3, loudness: number) => void = () => {};
  onNoise: (x: number, z: number, scale: number) => void = () => {};
  onHit: (foe: Foe, speed: number) => void = () => {};
  onCrash: (speed: number, thrown: boolean) => void = () => {};
  /** He has jumped off while it was moving. */
  onJump: (speed: number) => void = () => {};
  say: (text: string) => void = () => {};
  /** What he has in his pack. */
  count: (what: 'fuel' | 'plug') => number = () => 0;
  use: (what: 'fuel' | 'plug') => void = () => {};
  /** Why he cannot get on, or null. */
  barred: () => string | null = () => null;

  constructor(private world: World, private player: Player, private foes: Foes, private puffs: Puffs) { this.group.add(this.tracks.mesh); }

  /** Stand them where the seed says. */
  enter(world: World): void {
    this.world = world;
    for (const m of this.list) scrap(m.model.object);
    this.list = [];
    this.ridden = null;
    this.player.mount = null;
    this.pulling = null;
    this.tracks.clear();
    const homes = CONFIG.shelters.nearSpawn > 0 ? 1 : 0, rng = createRng(world.gen.seed ^ 0x51ed), start = world.gen.findSpawn();
    const places = world.shelters.list.slice(homes).filter((s) => !s.plan.village).map((s, i) => ({ s, n: i + homes, far: Math.hypot(s.plan.x - start.x, s.plan.z - start.z), luck: rng(), paint: PAINTS[Math.floor(rng() * PAINTS.length)], tank: rng(), full: rng(), plug: rng(), turn: rng() }));
    const t = world.gen.track.machine;
    // One beside the old track that will go, for a while. The rest stand by shelters.
    this.stand(new Snowmobile(FIRST, world, { x: t.x, z: t.z, heading: t.heading, paint: PAINTS[0], fuel: C.firstTank, plug: true }));
    const rest = [...places].sort((a, b) => a.luck - b.luck).slice(0, Math.max(C.least, Math.round(places.length * C.share)) - 1);
    for (const p of rest) {
      const l = p.s.layout, side = p.turn < 0.5 ? -1 : 1, spot = p.s.toWorld(side * (l.halfX + 1.9), l.halfZ * 0.4);
      this.stand(new Snowmobile(p.n, world, {
        ...spot, heading: p.s.plan.rotation + (p.turn - 0.5) * 0.7, paint: p.paint,
        fuel: p.tank < C.startsEmpty ? 0 : 0.15 + 0.5 * p.full, plug: p.plug > C.startsDead,
      }));
    }
  }
  /** Leave one that will go somewhere he can find it, in place of the one by the old track. */
  bring(at: { x: number; z: number; heading: number }): void {
    const old = this.list.find((m) => m.n === FIRST);
    if (old) { scrap(old.model.object); this.list.splice(this.list.indexOf(old), 1); }
    this.stand(new Snowmobile(FIRST, this.world, { ...at, paint: PAINTS[0], fuel: C.firstTank, plug: true }));
  }
  private stand(m: Snowmobile): void {
    m.onLand = (hard) => { if (hard > 2.2) { this.onSound('land', m.position, Math.min(1, hard / 7)); this.spray(m, 1); } };
    this.list.push(m);
    this.group.add(m.model.object);
  }

  /** What can be done to the nearest one from here. */
  actions(): Does[] {
    if (this.ridden) return [];
    const { x, z } = this.player.position;
    for (const m of this.list) {
      const distance = this.gap(m, x, z);
      if (distance > 1 || !m.model.object.visible) continue;
      const out: Does[] = [{ key: 'G', code: 'KeyG', hint: 'Get on the snowmobile', distance, run: () => this.getOn(m) }];
      if ((!m.plug || m.life < 0.5) && this.count('plug')) out.push({ key: 'E', code: 'KeyE', hint: 'Fit the spark plug', distance, run: () => this.tend(m, 'plug') });
      else if (m.fuel < 1 - C.canHolds * 0.5 && this.count('fuel')) out.push({ key: 'E', code: 'KeyE', hint: `Fill the tank (${Math.round(m.fuel * 100)}% now)`, distance, run: () => this.tend(m, 'fuel') });
      return out;
    }
    return [];
  }
  private gap(m: Snowmobile, x: number, z: number): number {
    const dx = x - m.position.x, dz = z - m.position.z, sin = Math.sin(m.heading), cos = Math.cos(m.heading), along = dx * sin + dz * cos, across = dx * cos - dz * sin;
    return Math.hypot(across, along - clamp(along, RIDE.back, RIDE.nose)) - RIDE.halfWidth;
  }
  private tend(m: Snowmobile, what: 'fuel' | 'plug'): void {
    this.player.kneelFor(what === 'fuel' ? 2 : 1.6, () => {
      if (!this.count(what)) return;
      this.use(what);
      m.buried = false;
      if (what === 'fuel') { m.fuel = Math.min(1, m.fuel + C.canHolds); this.onSound('pour', m.position, 1); this.say(`Tank ${Math.round(m.fuel * 100)}% full`); }
      else { m.plug = true; m.life = Math.max(m.life, 0.7); this.onSound('fit', m.position, 1); this.say('That should spark'); }
    });
  }

  getOn(m: Snowmobile): void {
    const no = this.barred();
    if (no) return this.say(no);
    m.settle();
    this.ridden = m;
    m.buried = false;
    m.found = true;
    this.pulls = 0;
    this.needs = 1 + Math.floor(Math.random() * (1.7 + 1.3 * this.chill));
    if (m.n === FIRST) this.needs = Math.min(2, this.needs);
    this.pulling = null;
    this.player.getOn(m);
    this.onSound('fit', m.position, 0.5);
    const t = m.trouble;
    this.say(t ?? 'W pulls the cord. G gets off');
  }
  /** Step off, or be thrown the way it was going. */
  getOff(thrown = 0): void {
    const m = this.ridden;
    if (!m) return;
    this.ridden = null;
    this.pulling = null;
    m.running = false;
    m.load = 0;
    const { player } = this, sin = Math.sin(m.heading), cos = Math.cos(m.heading);
    player.mount = null;
    // Off the side of it while it is moving, he lands rolling.
    const pace = Math.hypot(m.velocity.x, m.velocity.z);
    if (!thrown && pace > C.rollsFrom && !player.down) { this.onJump(pace); const out = 3.4, vx = m.velocity.x * 0.85 + cos * out, vz = m.velocity.z * 0.85 - sin * out; return player.fling(Math.atan2(vx, vz), Math.hypot(vx, vz), 2.3); }
    if (thrown > 0) return player.fling(m.heading + (Math.random() - 0.5) * 0.5, thrown * 0.56, 2.4);
    // To whichever side has room, left first.
    for (const [aside, along] of [[1.05, -0.3], [-1.05, -0.3], [0, -1.8], [0, 2.1]]) {
      const x = m.position.x + cos * aside + sin * along, z = m.position.z - sin * aside + cos * along, free = this.world.freeSpot(x, z, CONFIG.player.radius), s = this.world.gen.sample(free.x, free.z);
      if (Math.hypot(free.x - x, free.z - z) > 0.6 || (s.waterDepth > 0 && s.ice === 0) || Math.abs(this.world.heightAt(free.x, free.z) - m.position.y) > 1) continue;
      player.stand(free.x, free.z);
      return;
    }
    player.stand(m.position.x, m.position.z);
  }

  /** Space: once for the next gear up, twice for the one below. It waits a moment to see which. */
  private shifting(m: Snowmobile, tapped: boolean, dt: number): void {
    const waiting = this.tapped > 0, change = (by: number) => { this.tapped = 0; if (m.shift(by)) this.onSound('fit', m.position, 0.45); };
    if (!m.running) this.tapped = 0;
    else if (tapped && waiting) change(-1);
    else if (tapped) this.tapped = C.clutch;
    else if (waiting && (this.tapped -= dt) <= 0) change(1);
    // Come to a stop, it is back in first and ready to pull away.
    const pace = Math.abs(m.speed);
    if (pace > 2) this.moved = true;
    else if (pace < 0.3 && this.moved) { this.moved = false; m.gear = 0; }
  }

  /** `keys` is what the movement keys ask for: x to the right, y ahead. `shift` is a tap of Space. */
  update(keys: { x: number; y: number }, tapped: boolean, shift: boolean, dt: number): void {
    this.clock += dt;
    const { player, ridden } = this, { position } = player;
    for (const m of this.list) {
      const d = Math.hypot(m.position.x - position.x, m.position.z - position.z);
      m.model.object.visible = d < 170;
      if (d < 90) m.settle();
      if (d < 45 && !m.found) { m.found = true; }
      if (m === ridden) continue;
      m.shine(false, dt);
      if (d < 90 && (Math.hypot(m.velocity.x, m.velocity.z) > 0.02 || m.airborne)) m.update(null, dt);
      this.keepOff(m);
    }
    if (!ridden) return;
    if (player.down) return this.getOff();
    const m = ridden;
    m.load = player.drag * 0.9;
    const drive: Drive = { throttle: keys.y * (player.grabbed ? 0.25 : 1), steer: -keys.x };
    this.start(m, tapped, dt);
    this.shifting(m, shift, dt);
    const before = Math.hypot(m.velocity.x, m.velocity.z), struck = m.update(drive, dt);
    if (m.running && m.fuel <= 0) { m.running = false; this.onSound('stall', m.position, 1); this.say('Out of fuel'); }
    m.shine(m.running && this.dark > 0.25, dt);
    if (!m.balks) this.warned = false; else if (!this.warned && drive.throttle > 0) { this.warned = true; this.say('Open water. It will not cross that'); }
    if (struck > 2) this.crash(m, struck);
    if (this.ridden !== m) return;
    this.runDown(m);
    this.mark(m, before * dt);
    if (m.running && (this.untilNoise -= dt) <= 0) { this.untilNoise = 0.7; this.onNoise(m.position.x, m.position.z, lerp(0.35, 1, m.revs) * C.noise); }
  }

  /** Brace, and haul on the cord until it catches. */
  private start(m: Snowmobile, tapped: boolean, dt: number): void {
    if (m.running) return;
    if (this.pulling === null) {
      if (!tapped) return;
      if (m.trouble) { this.say(m.trouble); this.onSound('cord', m.position, 0.6); }
      this.pulling = 0;
      if (!m.trouble) this.onSound('cord', m.position, 1);
      return;
    }
    if ((this.pulling += dt / C.pullSeconds) < 1) return;
    this.pulling = null;
    if (m.trouble) return;
    if (++this.pulls >= this.needs) { m.running = true; m.gear = 0; this.tapped = 0; this.pulls = 0; this.say('Space shifts up. Twice shifts down'); this.needs = 1; this.onSound('fit', m.position, 0.3); for (let i = 0; i < 9; i++) this.smoke(m, 0.5); } else this.onSound('cough', m.position, 1);
    this.onNoise(m.position.x, m.position.z, 0.25);
  }
  /** How far through a pull he is, 0 to 1, for his arm. */
  get pull(): number { return this.pulling ?? 0; }

  private crash(m: Snowmobile, struck: number): void {
    const hard = clamp((struck - 2) / (C.topSpeed - 2));
    m.life = Math.max(0, m.life - hard * C.wears);
    this.onSound('crash', m.position, 0.3 + hard);
    this.onNoise(m.position.x, m.position.z, 0.3);
    this.spray(m, 1 + hard * 2);
    const thrown = struck > C.crashFrom;
    this.onCrash(struck, thrown);
    if (thrown) this.getOff(struck);
    else if (m.life <= 0) { m.running = false; this.say(m.trouble!); }
  }

  /** Whoever is in front of it goes down, or to pieces. */
  private runDown(m: Snowmobile): void {
    const speed = m.speed;
    if (Math.abs(speed) < 3) return;
    const sin = Math.sin(m.heading), cos = Math.cos(m.heading), { x, y, z } = m.position;
    for (const f of this.foes.near((fx, fz) => Math.hypot(fx - x, fz - z) < 3)) {
      if (!f.alive || Math.abs(f.position.y - y) > 1.6 || this.clock - (this.lately.get(f) ?? -9) < 0.6) continue;
      const dx = f.position.x - x, dz = f.position.z - z, along = (dx * sin + dz * cos) * Math.sign(speed), across = dx * cos - dz * sin;
      if (along < -0.5 || along > RIDE.nose + 0.35 || Math.abs(across) > RIDE.halfWidth + 0.35) continue;
      this.lately.set(f, this.clock);
      const share = clamp(Math.abs(speed) / C.topSpeed), apart = Math.abs(speed) >= C.tearsFrom, out = Math.sign(across || 1) * 0.55, l = Math.hypot(1, out);
      const way = { x: ((sin * Math.sign(speed)) + cos * out) / l, z: ((cos * Math.sign(speed)) - sin * out) / l };
      f.hit({ power: lerp(0.15, 2.3, share), from: this.at.set(x, y + 0.6, z).clone(), at: this.p.copy(f.position).setY(f.position.y + 0.75).clone(), by: 'axe', way, takes: apart ? takes('snowmobile', share, 0) : undefined, drives: CONFIG.impact.snowmobile.drives * share });
      const bulk = f.bulk ?? 1;
      m.velocity.multiplyScalar(1 - Math.min(0.7, C.bodySlows * bulk));
      m.life = Math.max(0, m.life - C.bodyWears * bulk);
      this.onHit(f, Math.abs(speed));
      if (m.life <= 0) { m.running = false; this.say(m.trouble!); }
    }
  }

  private mark(m: Snowmobile, moved: number): void {
    const { world } = this, sin = Math.sin(m.heading), cos = Math.cos(m.heading), deep = world.siteAt(m.position.x, m.position.z).snowDepth;
    if ((this.sinceMark += moved) > 1.05 && !m.airborne) {
      this.sinceMark = 0;
      if (deep > 0.05) this.tracks.add(m.position.x - sin * 0.7, m.position.z - cos * 0.7, m.heading, 1.75, (x, z) => world.heightAt(x, z));
    }
    if (m.airborne || !m.running) return;
    const pace = Math.hypot(m.velocity.x, m.velocity.z);
    if (deep > 0.06 && Math.random() < pace * 0.09) this.spray(m, 0.12 + pace * 0.03);
    if (Math.random() < 0.12 + m.revs * 0.2) this.smoke(m, 0.16);
  }
  /** Snow off the track and the skis. */
  private spray(m: Snowmobile, much: number): void {
    const back = m.speed > 1 ? -1.6 : 0;
    for (let i = 0; i < Math.max(1, much * 8); i++) {
      const side = Math.random() < 0.5 ? -1 : 1, rear = Math.random() < 0.6;
      m.place(this.p.set(side * (rear ? 0.15 : 0.46), 0.08, rear ? -1.15 : 1), this.at);
      const out = side * (0.4 + Math.random() * 1.2), up = 0.5 + Math.random() * (1 + much), away = back - Math.random() * 2, sin = Math.sin(m.heading), cos = Math.cos(m.heading);
      this.puffs.emit(this.at, this.p.set(m.velocity.x * 0.5 + sin * away + cos * out, up, m.velocity.z * 0.5 + cos * away - sin * out), 0.9 + Math.random() * 0.5, 0.35 + Math.random() * 0.35, 0.34, undefined, 2.2);
    }
  }
  private smoke(m: Snowmobile, thick: number): void {
    m.place(RIDE.exhaust, this.at);
    this.puffs.emit(this.at, this.p.set(m.velocity.x * 0.5 + (Math.random() - 0.5) * 0.6, 0.35 + Math.random() * 0.3, m.velocity.z * 0.5 + (Math.random() - 0.5) * 0.6), 1.3, 0.3, thick, [0.42, 0.45, 0.5]);
  }

  /** He walks round them, not through them. */
  private keepOff(m: Snowmobile): void {
    const { player } = this;
    if (player.airborne || player.mount) return;
    const dx = player.position.x - m.position.x, dz = player.position.z - m.position.z;
    if (Math.hypot(dx, dz) > 2.6) return;
    const sin = Math.sin(m.heading), cos = Math.cos(m.heading), along = dx * sin + dz * cos, across = dx * cos - dz * sin, r = CONFIG.player.radius;
    let ox = across - clamp(across, -RIDE.halfWidth, RIDE.halfWidth), oz = along - clamp(along, RIDE.back, RIDE.nose);
    const d = Math.hypot(ox, oz);
    if (d >= r) return;
    if (d < 1e-4) { ox = Math.sign(across || 1) * (RIDE.halfWidth - Math.abs(across) + r); oz = 0; } else { ox *= (r - d) / d; oz *= (r - d) / d; }
    player.nudge(ox * cos + oz * sin, -ox * sin + oz * cos);
  }

  marks(): Mark[] { return this.list.filter((m) => m.found && m !== this.ridden).map((m) => ({ x: m.position.x, z: m.position.z, label: 'Snowmobile', kind: 'machine' })); }

  save() { return { ridden: this.ridden?.n ?? null, list: this.list.map((m) => m.save()) }; }
  /** Call once he has been put where he was. */
  load(s: ReturnType<Garage['save']> | null): void {
    if (!s) return;
    for (const one of s.list) {
      const m = this.list.find((q) => q.n === one.n);
      if (!m) continue;
      m.position.set(num(one.x), 0, num(one.z)); m.heading = num(one.heading); m.fuel = clamp(num(one.fuel)); m.plug = one.plug === true; m.life = clamp(num(one.life)); m.buried = one.buried === true; m.found = one.found === true;
    }
    const on = this.list.find((m) => m.n === s.ridden);
    if (on) { on.settle(); this.ridden = on; this.needs = 1; this.pulls = 0; this.player.getOn(on); }
  }
}
