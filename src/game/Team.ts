import { Group, Quaternion, Vector3 } from 'three';
import { clamp, damp, wrapAngle } from '../core/math';
import { Walker, type Spot } from '../creatures/Walker';
import { RESEARCHERS } from '../people/looks';
import { createPerson, type Person } from '../people/person';
import { Animator } from '../player/Animator';
import type { Rests } from '../player/mount';
import { HELI } from '../world/helicopterModel';
import type { Helicopter } from '../world/Helicopter';
import type { Shelter } from '../world/shelters/Shelters';
import type { World } from '../world/World';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const NAMES = ['Okafor', 'Lindqvist', 'Tran', 'Marsh', 'Petrov', 'Ellery', 'Nakai', 'Sorensen', 'Reyes', 'Whitlock', 'Adeyemi', 'Castellan'];
/** Three on the bench facing forward. The fourth sits in the far door, as he does in the near one. */
const BENCH: Rests[] = [0.55, 0, -0.55].map((x) => ({ seat: v(x, 1.27, -0.6), board: { L: v(x + 0.13, HELI.floor + 0.04, -0.1), R: v(x - 0.13, HELI.floor + 0.04, -0.1) }, grip: { L: v(x + 0.15, 1.36, -0.26), R: v(x - 0.15, 1.36, -0.26) } }));
const FAR_DOOR = new Quaternion().setFromAxisAngle(v(0, 1, 0), -Math.PI / 2);

export interface Who { name: string; look: number }

class Member extends Walker {
  aboard = false;
  crouch = true;
  turnRate = 0;
  snow = 0;
  readonly rig: Person;
  readonly animator: Animator;
  constructor(readonly name: string, readonly n: number, readonly look: number) { super(0.27); this.rig = createPerson(RESEARCHERS[look]); this.animator = new Animator(this.rig); }
}

/** Whoever is left of the research team: they keep down until someone comes, then run for the helicopter. */
export class Team {
  readonly group = new Group();
  readonly list: Member[] = [];
  private to = new Vector3();
  private far = new Vector3();
  private turn = new Quaternion();

  save(): Who[] { return this.list.map(({ name, look }) => ({ name, look })); }
  clear(): void { for (const m of this.list) this.group.remove(m.rig.object); this.list.length = 0; }

  static pick(count: number): Who[] {
    const names = [...NAMES].sort(() => Math.random() - 0.5), looks = RESEARCHERS.map((_, i) => i).sort(() => Math.random() - 0.5);
    return Array.from({ length: count }, (_, i) => ({ name: names[i], look: looks[i % looks.length] }));
  }
  /** Put these in the lab, each in a place of their own. */
  gather(world: World, lab: Shelter, who: Who[]): void {
    this.clear();
    for (let i = 0; i < who.length; i++) {
      const post = lab.layout.posts[i % lab.layout.posts.length], at = lab.toWorld(post.x, post.z), m = new Member(String(who[i].name), i, who[i].look % RESEARCHERS.length);
      m.place(world, at.x, at.z, lab.plan.rotation + Math.atan2(lab.layout.door.along - post.x, lab.layout.halfZ - post.z));
      this.list.push(m);
      this.group.add(m.rig.object);
    }
  }
  get names(): string[] { return this.list.map((m) => m.name); }
  get aboard(): boolean { return this.list.length > 0 && this.list.every((m) => m.aboard); }
  stand(): void { for (const m of this.list) m.crouch = false; }

  /** `goal` is the helicopter's door, once there is one to run for. */
  update(world: World, him: Vector3, heli: Helicopter, goal: Spot | null, dt: number): void {
    for (const m of this.list) {
      if (m.aboard) { this.sit(m, heli, dt); continue; }
      const before = m.heading, x = him.x - m.position.x, z = him.z - m.position.z, d = Math.hypot(x, z), toHim = Math.atan2(x, z);
      const left = m.walk(world, goal, 3.4 + m.n * 0.22, 7, this.list.filter((o) => !o.aboard), dt, goal ? null : m.crouch || d > 7 ? null : toHim);
      m.turnRate = damp(m.turnRate, wrapAngle(m.heading - before) / Math.max(dt, 1e-3), 12, dt);
      m.snow = damp(m.snow, world.siteAt(m.position.x, m.position.z).snowDepth, 6, dt);
      // They make room for him.
      if (d < 0.5 && !goal) m.push(world, him, (0.5 - d) * Math.min(1, dt * 12));
      if (goal && (left < 0.75 || m.stuck > 6)) { m.aboard = true; continue; }
      this.pose(m, d < 9 ? { turn: clamp(wrapAngle(toHim - m.heading), -1.2, 1.2), pitch: 0 } : null, world, dt);
    }
  }
  /** Only those already in their seats, for the flight home. */
  ride(heli: Helicopter, dt: number): void { for (const m of this.list) this.sit(m, heli, dt); }

  private pose(m: Member, look: { turn: number; pitch: number } | null, world: World, dt: number): void {
    m.animator.update({
      shiver: 0.25, frail: 0.15, sneaking: false, aim: this.to.set(0, 0, 1), raise: 0, towing: false, position: m.position, velocity: m.velocity, heading: m.heading, turnRate: m.turnRate, snowDepth: m.snow,
      look, carrying: false, kneeling: m.crouch, torch: false, pushing: false, leap: null, ride: null, heightAt: (x, z) => world.heightAt(x, z),
    }, dt);
  }
  private sit(m: Member, heli: Helicopter, dt: number): void {
    const bench = BENCH[m.n];
    if (bench) { m.position.copy(heli.position); this.turn.copy(heli.turn); m.heading = heli.heading; }
    else { heli.place(this.far.copy(HELI.sill).setX(-HELI.sill.x), m.position); this.turn.copy(heli.turn).multiply(FAR_DOOR); m.heading = heli.heading - Math.PI / 2; }
    m.animator.update({
      shiver: 0.1, frail: 0, sneaking: false, aim: this.to.set(0, 0, 1), raise: 0, towing: false, position: m.position, velocity: m.velocity.set(0, 0, 0), heading: m.heading, turnRate: 0, snowDepth: 0,
      look: null, carrying: false, kneeling: false, torch: false, pushing: false, leap: null, heightAt: () => m.position.y,
      ride: { position: m.position, turn: this.turn, rests: bench ?? heli.seat.rests, upright: true, lean: 0, pull: 0, off: 0 },
    }, dt);
  }
}
