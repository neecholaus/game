import { Group, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, lerp, smoothstep, wrapAngle } from '../core/math';
import { HELI } from '../world/helicopterModel';
import { createLab, LAB_SOLIDS, LANTERN, type LabModel } from '../world/labModel';
import { findLabSite } from '../world/labSite';
import type { ShelterPlan } from '../world/shelters/layout';
import type { Shelter } from '../world/shelters/Shelters';
import type { World } from '../world/World';
import { FIRST, type Does } from '../vehicles/Garage';
import type { Mark } from './Charted';
import type { Drop } from './Drop';
import type { Parts } from './parts';
import { num } from './Save';
import { STORIES } from './stories';
import { Team } from './Team';
import { Trail } from './Trail';

/** Not down yet, on his way, with them, waiting for the helicopter, it is on the ground, and on the way home. */
export type MissionPhase = 'none' | 'seek' | 'found' | 'called' | 'board' | 'home';
const ARRIVES = 17; // seconds from coming into sight to standing on its skids
const NEAR = 2.7; // metres from its door

/** The job: a lab a long way off, whoever is left in it, and getting them out. */
export class Mission {
  readonly group = new Group();
  readonly team = new Team();
  /** The way he goes to the lab. */
  readonly trail = new Trail();
  phase: MissionPhase = 'none';
  /** Seconds since he landed. */
  lasted = 0;
  lab: Shelter | null = null;
  private world!: World;
  private search: Generator<void, ShelterPlan> | null = null;
  private model: LabModel | null = null;
  private crowded = false;
  private left = 0;
  private waves = 0;
  private story = STORIES[0];
  private pad = new Vector3();
  private at = new Vector3();
  private drift = new Vector3();
  private time = 0;
  private machine: { x: number; z: number } | null = null;

  constructor(private g: Parts, private drop: Drop) { this.group.add(this.team.group); }

  enter(world: World): void {
    this.world = world;
    this.phase = 'none';
    this.lab = this.search = this.machine = null;
    this.lasted = this.waves = this.left = this.time = 0;
    this.crowded = this.shownWay = false;
    this.team.clear();
    if (this.model) this.group.remove(this.model.object);
    this.model = null;
    this.story = STORIES[Math.floor(Math.random() * STORIES.length)];
  }
  /** He is down, so now there is somewhere to go. */
  begin(at: { x: number; z: number }): void { if (!this.lab) this.trail.begin(at); this.search = findLabSite(this.world.gen, { x: at.x, z: at.z }); }

  /** Where the yellow line points. */
  get goal(): { x: number; z: number } | null { return this.phase === 'board' ? this.pad : this.lab?.plan ?? null; }
  /** What to call it beside a large compass, until he has set off the right way. */
  get pointed(): string | null {
    const { lab, drop } = this, p = this.g.player.position, { teaches } = CONFIG.drop;
    if (!lab || this.shownWay || this.phase !== 'seek' || drop.phase !== 'done') return null;
    if (this.lasted > teaches.most || Math.hypot(lab.plan.x - drop.landed.x, lab.plan.z - drop.landed.z) - Math.hypot(lab.plan.x - p.x, lab.plan.z - p.z) > teaches.until) { this.shownWay = true; return null; }
    return 'Research lab';
  }
  private shownWay = false;
  marks(): Mark[] {
    const own: Mark[] = this.lab ? [{ x: this.lab.plan.x, z: this.lab.plan.z, label: 'Research lab', kind: 'goal' }] : [];
    if (this.machine && !this.g.garage.marks().length && !this.g.garage.ridden) own.push({ ...this.machine, label: 'Snowmobile', kind: 'machine' });
    return own;
  }
  /** What there is to do, beside the map. */
  get notes(): string[] {
    switch (this.phase) {
      case 'seek': return ['Contact with the research lab was lost four days ago. Get there on foot, find the team, and bring them home.', 'Go towards the yellow line on the compass: it points to the lab. The white one is north.'];
      case 'found': return [`${this.names} are alive. Call the helicopter from inside the lab.`];
      case 'called': return ['The helicopter is on its way. Keep the dead out of the lab until it lands.'];
      case 'board': return ['It is down in front of the lab. Get everyone aboard.'];
      default: return [];
    }
  }
  private get names(): string { const n = this.team.names; return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0] ?? ''; }

  /** Build it. For a run picked up again this comes before any land does, so that the ground is level round it. */
  raise(world: World, plan: ShelterPlan): Shelter {
    world.gen.shelters.push(plan);
    return world.shelters.add(plan, { people: 0, goods: [{ what: 'kit', count: 1 }, { what: 'shells', count: 16 }, { what: 'bullets', count: 36 }, { what: 'bandage', count: 3 }, { what: 'cartridges', count: 50 }], lookout: false, broken: [], ajar: false });
  }

  /** Those of the crowd still about it. */
  private crowd(): number { const l = this.lab?.plan; return l ? this.g.zombies.list.filter((z) => z.alive && z.key.startsWith('+') && Math.hypot(z.position.x - l.x, z.position.z - l.z) < 70).length : 0; }
  save() {
    return {
      phase: this.phase, lasted: this.lasted, plan: this.lab?.plan ?? null, story: STORIES.indexOf(this.story), left: this.left, waves: this.waves,
      machine: this.machine, stands: this.g.garage.list.some((m) => m.n === FIRST), crowd: this.crowded ? this.crowd() : null, team: this.team.save(),
    };
  }
  /** Call with him back where he was. Whoever was being fought off comes on again, and a helicopter already down lands afresh. */
  load(s: ReturnType<Mission['save']>): void {
    const { g, world } = this;
    this.lasted = num(s.lasted);
    this.story = STORIES[s.story] ?? STORIES[0];
    if (!s.plan) return this.begin(this.drop.landed);
    this.search = null;
    const lab = (this.lab = world.shelters.list[world.shelters.list.length - 1]);
    g.zombies.spared = { x: lab.plan.x, z: lab.plan.z };
    this.pad.set(...this.out(CONFIG.lab.pad));
    this.machine = s.machine;
    this.phase = s.phase === 'board' ? 'called' : s.phase;
    this.left = s.phase === 'board' ? 0.01 : num(s.left);
    this.waves = s.phase === 'board' ? CONFIG.lab.waves.length : Math.max(0, num(s.waves) - 1);
    this.crowded = s.crowd !== null;
    if (s.crowd) g.zombies.crowd(s.crowd, lab.plan, 11, 34);
    if (s.team.length) this.team.gather(world, lab, s.team);
    if (s.phase !== 'seek') this.team.stand();
    this.told = false;
  }

  private place(plan: ShelterPlan): void {
    const { g, world } = this;
    this.lab = this.raise(world, plan);
    g.pickups.supply(this.lab, world.shelters.list.length - 1);
    g.zombies.spared = { x: plan.x, z: plan.z };
    this.pad.set(...this.out(CONFIG.lab.pad));
    this.phase = 'seek';
    // Something to ride, a little of the way there.
    const { x, z } = this.drop.landed, way = Math.atan2(plan.x - x, plan.z - z), [near, far] = CONFIG.drop.machine;
    for (let i = 0; i < 80; i++) {
      const a = way + (Math.random() - 0.5) * (0.4 + i * 0.03), d = lerp(near, far, Math.random()), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, s = world.gen.sample(px, pz);
      if (s.waterDepth > 0 || s.ice > 0 || world.gen.crags?.near(px, pz, 6) || world.shelters.near(px, pz, 10)) continue;
      g.garage.bring({ x: px, z: pz, heading: a });
      this.machine = { x: px, z: pz };
      break;
    }
    if (this.drop.phase === 'done') this.brief();
  }
  /** What he is here for and which way to go, once he is on his feet and there is somewhere to send him. */
  brief(): void {
    if (!this.lab || this.phase !== 'seek') return;
    const { plan } = this.lab, { x, z } = this.drop.landed;
    const far2 = Math.round(Math.hypot(plan.x - x, plan.z - z) / 50) * 50, side = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(wrapAngle(Math.atan2(plan.x - x, z - plan.z)) / (Math.PI / 4) + 8) % 8];
    this.g.reading.say('Go towards the yellow line on the compass. Turn until it points straight up, then walk.', `It leads to the research lab, ${far2} metres to the ${side}. Nobody there has answered for four days.`, `Take what you need from the crate first. ${this.g.input.label('KeyM')} opens the map.`);
  }
  /** A place in front of the lab's door. */
  private out(d: number): [number, number, number] { const l = this.lab!, p = l.toWorld(l.layout.door.along, l.layout.halfZ + d); return [p.x, this.world.gen.sample(p.x, p.z).height, p.z]; }

  actions(): Does[] {
    const { g, lab } = this, p = g.player.position;
    if (!lab) return [];
    if (this.phase === 'found' && lab.contains(p.x, p.z)) return [{ key: 'G', code: 'KeyG', hint: 'Call the helicopter', distance: 1.2, run: () => this.call() }];
    if (this.phase === 'board') {
      const door = this.drop.heli.place(HELI.door, this.at), distance = Math.hypot(door.x - p.x, door.z - p.z);
      if (distance < NEAR && this.team.aboard) return [{ key: 'G', code: 'KeyG', hint: 'Climb aboard', distance: Math.min(distance, 0.5), run: () => this.leave() }];
    }
    return [];
  }

  private call(): void {
    const { g } = this;
    this.phase = 'called';
    this.left = CONFIG.lab.comes;
    this.waves = 0;
    g.playAt('static', g.player.position, 0.8, 12);
    g.reading.say('“Copy. We see your light. A little over a minute.”', 'The mast carries a long way, and so does the noise. Keep them out until it lands.');
  }

  update(dt: number): void {
    const { g, world } = this, p = g.player.position;
    this.time += dt;
    if (this.search) {
      // A little each frame, while he is still getting his breath back.
      const until = performance.now() + 2.5;
      let step = this.search.next();
      while (!step.done && performance.now() < until) step = this.search.next();
      if (step.done) { this.search = null; this.place(step.value); }
    }
    const { lab } = this;
    if (this.phase === 'none' || this.phase === 'seek') this.trail.add(p.x, p.z);
    if (!lab) return;
    this.lasted += dt;
    const d = Math.hypot(lab.plan.x - p.x, lab.plan.z - p.z);
    this.show(lab, d, dt);
    if (this.machine && Math.hypot(this.machine.x - p.x, this.machine.z - p.z) < 6) this.machine = null;
    if (!this.crowded && d < CONFIG.lab.crowdFrom) { this.crowded = true; g.zombies.crowd(CONFIG.lab.crowd, lab.plan, 11, 34); }
    if (!this.team.list.length && d < 90) { const [least, most] = CONFIG.lab.team; this.team.gather(world, lab, Team.pick(least + Math.floor(Math.random() * (most - least + 1)))); }
    if (this.phase === 'seek' && lab.contains(p.x, p.z)) this.meet();
    const { heli } = this.drop;
    if (this.phase === 'called') this.wait(lab, dt);
    if (this.phase === 'board') { heli.speed = 0; heli.turning = 0; heli.update(dt); this.wash(0.25, dt); }
    if (d < 110) this.team.update(world, p, heli, this.phase === 'board' ? heli.place(HELI.door, this.at) : null, dt);
    if (this.phase === 'board' && this.team.aboard && !this.told) { this.told = true; g.reading.say('“That is all of us. Get in!”'); }
  }
  private told = false;

  private meet(): void {
    this.phase = 'found';
    this.trail.add(this.g.player.position.x, this.g.player.position.z, true);
    this.told = false;
    this.team.stand();
    this.g.playAt('voice', this.team.list[0]?.position ?? this.g.player.position, 0.7, 10);
    const [, second] = this.team.names;
    this.g.reading.say(...this.story.told.map((t) => t.replace('{who}', second ?? 'Everyone')));
  }

  /** Waves of the dead, and then the sound of it coming. */
  private wait(lab: Shelter, dt: number): void {
    const { g } = this, { heli } = this.drop, before = this.left, gone = CONFIG.lab.comes - this.left;
    this.left -= dt;
    const wave = CONFIG.lab.waves[this.waves];
    if (wave && gone >= wave[0]) { this.waves++; g.zombies.summon(wave[1], lab.plan, 58, lab.plan, 120); if (this.waves > 1) g.hud.notify('More of them'); }
    if (before > 30 && this.left <= 30) g.hud.notify('Thirty seconds');
    if (this.left > ARRIVES) return;
    if (!heli.model.object.visible) { this.drop.borrow(); heli.model.object.visible = true; g.hud.notify('That is the helicopter'); }
    // In low from the open side, round, and down.
    const u = clamp(1 - this.left / ARRIVES), r = lab.plan.rotation, away = 340 * (1 - smoothstep(0, 0.8, u)), last = heli.heading;
    const x = this.pad.x + Math.sin(r + 0.35) * away, z = this.pad.z + Math.cos(r + 0.35) * away;
    heli.speed = Math.min(30, Math.hypot(x - heli.position.x, z - heli.position.z) / Math.max(dt, 1e-3));
    heli.position.set(x, this.pad.y + 48 * (1 - smoothstep(0.55, 1, u)), z);
    heli.heading = r + 0.35 + Math.PI + wrapAngle(r + Math.PI / 2 - (r + 0.35 + Math.PI)) * smoothstep(0.6, 0.9, u);
    heli.turning = wrapAngle(heli.heading - last) * 0.5;
    heli.update(dt);
    if (u > 0.6) this.wash(1.4 * smoothstep(0.6, 0.95, u) + 0.2, dt);
    if (this.left > 0) return;
    this.phase = 'board';
    lab.open = true;
    g.rig.kick(0.8);
    g.reading.say('“Go! Go!”');
  }
  /** What the blades throw up from the ground. */
  private wash(much: number, dt: number): void {
    if (Math.random() > much * dt * 26) return;
    const a = Math.random() * 6.28, h = this.drop.heli.position, d = 2 + Math.random() * 3, { air } = this;
    this.g.puffs.emit(this.at.set(h.x + Math.sin(a) * d, this.world.heightAt(h.x + Math.sin(a) * d, h.z + Math.cos(a) * d) + 0.15, h.z + Math.cos(a) * d), this.drift.set(Math.sin(a) * 6, 0.5 + Math.random(), Math.cos(a) * 6), 1.3, 0.5 + Math.random() * 0.6, 0.22, [air.r * 1.4 + 0.03, air.g * 1.4 + 0.03, air.b * 1.4 + 0.03], 0.2);
  }
  /** The colour of the air. Set once in main. */
  air = { r: 1, g: 1, b: 1 };

  private leave(): void {
    this.phase = 'home';
    this.left = CONFIG.lab.leaves;
    this.onLeave();
    this.drop.boarding.onHop = (what) => this.g.playAt(what === 'step' ? 'cloth' : 'thump', this.g.player.position, what === 'step' ? 0.8 : 0.5, 8);
    this.drop.leave(this.trail.route(this.world.gen), this.g.rig.camera);
  }
  onLeave: () => void = () => {};
  /** Getting in, and in the air on the way home. True once, when it is time for the last words. */
  homeward(dt: number): boolean {
    this.team.ride(this.drop.heli, dt);
    if (this.lab) this.show(this.lab, 40, dt);
    if (!this.drop.flies) { this.wash(0.3, dt); return false; }
    const was = this.left;
    this.left -= dt;
    return was > 0 && this.left <= 0;
  }
  get words(): string[] {
    const n = this.team.list.length, minutes = Math.max(1, Math.round(this.lasted / 60));
    return [`${this.names} ${n > 1 ? 'are' : 'is'} going home.`, this.story.ending, `You were on the ground for ${minutes} minute${minutes === 1 ? '' : 's'}.`];
  }

  /** What stands round it, once it is near enough to see; its red light from much further. */
  private show(lab: Shelter, d: number, dt: number): void {
    if (d > 460) { if (this.model) this.model.object.visible = false; return; }
    if (!this.model) {
      this.model = createLab();
      this.model.object.position.set(lab.plan.x, lab.floor, lab.plan.z);
      this.model.object.rotation.y = lab.plan.rotation;
      this.group.add(this.model.object);
    }
    const { object, mast, porch, cups, screens } = this.model, on = this.time % 1.6 < 0.3;
    object.visible = true;
    for (const o of object.children) o.visible = d < CONFIG.shelters.seenFrom || o === mast;
    mast.visible = on;
    mast.scale.setScalar(Math.max(1.2, d * 0.03));
    porch.visible = d < 200;
    cups.rotation.y -= dt * 5;
    screens.emissiveIntensity = 0.8 + 0.15 * Math.sin(this.time * 9) * Math.sin(this.time * 2.3);
  }
  /** The lantern inside, for the one light all small fires share. */
  get shines(): { x: number; y: number; z: number; heat: number; power: number; lamp: Vector3 } | null {
    const { lab, model } = this;
    if (!lab || !model) return null;
    const p = lab.toWorld(LANTERN.x, LANTERN.z);
    this.lamp.set(p.x, lab.floor + LANTERN.y - 0.15, p.z);
    return { ...p, y: this.lamp.y, heat: 0.85, power: 0.5, lamp: this.lamp };
  }
  private lamp = new Vector3();

  /** Keep someone out of the tanks and the mast, and the helicopter while it is down. */
  resolve(p: Vector3, radius: number): void {
    const { lab } = this;
    if (!lab || Math.abs(p.x - lab.plan.x) > 32 || Math.abs(p.z - lab.plan.z) > 32) return;
    for (const [x, z, r] of LAB_SOLIDS) {
      const c = lab.toWorld(x, z), dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), gap = r + radius;
      if (d < gap && d > 1e-5) { p.x = c.x + (dx / d) * gap; p.z = c.z + (dz / d) * gap; }
    }
    if (this.phase === 'board') this.drop.heli.resolve(p, radius);
  }
}
