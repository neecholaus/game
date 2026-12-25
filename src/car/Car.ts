import { Matrix4, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp } from '../core/math';
import type { Mark } from '../game/Charted';
import { num } from '../game/Save';
import type { Player } from '../player/Player';
import type { Mount } from '../player/mount';
import { Barrier, type Den } from '../world/shelters/Shelters';
import type { Opening } from '../world/shelters/layout';
import type { World } from '../world/World';
import type { Does } from '../vehicles/Garage';
import { CAR, createCar, PANES, type Pane } from './carModel';
import { Trunk } from './Trunk';

const REAR = CAR.tail - 0.55;
export type CarSound = 'crank' | 'door' | 'lid' | 'switch' | 'glass';

/** His own car, where the road ran out. It will not start again, but it has a door that shuts, lights, and everything he brought. */
export class Car implements Den {
  readonly model = createCar();
  readonly trunk = new Trunk(this.model.bed);
  readonly position = new Vector3();
  readonly turn = new Quaternion();
  heading = 0;
  /** He is in the driver's seat. */
  seated = false;
  lights = true;
  /** What is left in the battery, 0 to 1. */
  battery = 1;
  /** Seen, so on the map. */
  readonly barriers = PANES.map((name) => Object.assign(new Barrier(OPENINGS[name]), { name }));
  /** For the Den the dead see: it has no door they can use. */
  readonly open = false;
  get door(): Barrier { return this.barriers[0]; }
  get floor(): number { return this.position.y + 0.35; }
  private ajar = 1;
  private swing = 0;
  private lift = 0;
  private cranking = 0;
  private glow = 0;
  private settled = false;
  private seat: Mount;
  private at = new Vector3();
  /** The lamps are lent the light he wears, when he is not wearing it himself. */
  readonly shining = { from: new Vector3(), at: new Vector3() };
  onSound: (what: CarSound, at: Vector3, loudness: number) => void = () => {};
  onNoise: (what: 'crank' | 'lid' | 'door') => void = () => {};
  /** Whatever else can be done from the seat. See Dashboard.ts. */
  extras: () => Does[] = () => [];
  get listener(): Vector3 { return this.player.position; }
  say: (...lines: string[]) => void = () => {};
  notify: (text: string) => void = () => {};
  /** Why he cannot get in, or null. */
  barred: () => string | null = () => null;

  constructor(private world: World, private player: Player) {
    const seat = new Vector3(), still = new Vector3(), car = this;
    this.seat = { get position() { return car.place(CAR.driver, seat); }, velocity: still, get heading() { return car.heading; }, turn: this.turn, rests: CAR.rests, upright: true, hitched: (out) => car.place(CAR.driver, out) };
  }

  /** A fresh run: him at the wheel, or not. */
  enter(world: World, seated: boolean): void {
    this.world = world;
    const { x, z, heading } = world.gen.car;
    this.heading = heading;
    this.position.set(x, 0, z);
    this.settled = false;
    this.lights = true;
    this.battery = 1;
    this.ajar = this.swing = this.lift = this.cranking = 0;
    this.trunk.open = false;
    this.seated = false;
    for (const b of this.barriers) { b.body = 1; this.model.panes[b.name].visible = true; }
    this.settle();
    if (seated) this.sit();
  }
  /** Lie as the ground lies, once there is ground. */
  private settle(): void {
    const { x, z } = this.position, sin = Math.sin(this.heading), cos = Math.cos(this.heading), h = (along: number, aside: number) => this.world.heightAt(x + sin * along + cos * aside, z + cos * along - sin * aside);
    const front = h(1.45, 0), back = h(-1.35, 0), left = h(0, 0.8), right = h(0, -0.8), ahead = new Vector3(sin * 2.8, front - back, cos * 2.8).normalize(), side = new Vector3(cos * 1.6, left - right, -sin * 1.6);
    side.addScaledVector(ahead, -side.dot(ahead)).normalize();
    this.turn.setFromRotationMatrix(new Matrix4().makeBasis(side, ahead.clone().cross(side), ahead));
    this.position.y = (front + back) / 2 - 0.03;
    this.model.object.position.copy(this.position);
    this.model.object.quaternion.copy(this.turn);
    this.model.object.updateMatrixWorld(true);
  }

  place(p: Vector3, out: Vector3): Vector3 { return out.copy(p).applyQuaternion(this.turn).add(this.position); }
  /** A place in the world as the car sees it. */
  within(p: Vector3, out: Vector3): Vector3 { return out.copy(p).sub(this.position).applyQuaternion(BACK.copy(this.turn).invert()); }

  // What the dead need to know of it.
  covers(x: number, z: number): boolean { const p = this.place(CAR.driver, this.at); return this.seated && Math.hypot(p.x - x, p.z - z) < 1; }
  beside(o: Opening, out: number): { x: number; z: number } {
    const s = o.wall === 'left' ? 1 : -1, p = this.place(this.at.set(s * (CAR.halfWidth + out), 0, o.along), this.at);
    return { x: p.x, z: p.z };
  }
  /** Glass gone from beside him: they can get their hands on him. */
  get breached(): boolean { return this.barriers[0].broken; }
  shatter(b: Barrier): void { const own = this.barriers.find((o) => o === b); if (own) this.model.panes[own.name].visible = false; }

  /** May the camera be here? Only inside the cabin. */
  cabin = (spot: Vector3, margin: number): boolean => {
    const p = this.within(spot, this.at), c = CAR.cabin;
    return Math.abs(p.x) < c.x - margin * 0.5 && p.z > c.z0 && p.z < c.z1 - margin && p.y > c.low && p.y < c.high - margin * 0.4;
  };

  private sit(): void { this.seated = true; this.ajar = 0; this.player.getOn(this.seat); }
  getIn(): void {
    const no = this.barred();
    if (no !== null) return no ? this.notify(no) : undefined;
    this.sit();
    this.onSound('door', this.position, 0.8);
    this.onNoise('door');
  }
  getOut(): void {
    const { player, world } = this;
    this.seated = false;
    player.mount = null;
    this.ajar = 1;
    this.onSound('door', this.position, 0.8);
    this.onNoise('door');
    for (const [aside, along] of [[1.45, -0.55], [1.6, -1.2], [-1.5, 0], [0, -3.2]]) {
      const p = this.place(this.at.set(aside, 0, along), this.at), { x, z } = p, free = world.freeSpot(x, z, CONFIG.player.radius);
      if (Math.hypot(free.x - x, free.z - z) > 0.7) continue;
      return player.stand(free.x, free.z);
    }
    player.stand(this.position.x + Math.cos(this.heading) * 1.7, this.position.z - Math.sin(this.heading) * 1.7);
  }

  /** What he can do from the seat. */
  inside(): Does[] {
    const does = (key: string, hint: string, run: () => void): Does => ({ key, code: `Key${key}`, hint, distance: 0, run });
    return [does('G', 'Get out', () => this.getOut()), does('W', 'Try the engine', () => this.crank()), does('L', this.lights ? 'Lights off' : 'Lights on', () => this.toggle()), ...this.extras()];
  }
  toggle(): void { this.lights = !this.lights; this.onSound('switch', this.position, 0.5); }
  private crank(): void {
    if (this.cranking > 0) return;
    if (this.battery < 0.12) { this.onSound('switch', this.position, 0.6); return this.notify('Only a click'); }
    this.cranking = 1;
    this.battery = Math.max(0.1, this.battery - 0.16);
    this.onSound('crank', this.position, 0.35 + 0.65 * this.battery);
    this.onNoise('crank');
  }

  /** How near he is to the back, or null if he is not behind it. */
  behind(): number | null {
    if (this.seated) return null;
    const p = this.within(this.player.position, this.at), d = Math.hypot(Math.max(0, Math.abs(p.x) - 0.7), p.z - REAR);
    return d < 1.05 && Math.cos(this.player.heading - this.heading) > -0.3 ? d : null;
  }
  /** What he can do from outside. The back is the trunk's business. */
  actions(): Does[] {
    if (this.seated || this.behind() !== null) return [];
    const p = this.within(this.player.position, this.at), d = Math.hypot(p.x - (CAR.halfWidth + 0.45), p.z + 0.3);
    return d < 1.15 ? [{ key: 'G', code: 'KeyG', hint: 'Get in the car', distance: d, run: () => this.getIn() }] : [];
  }
  openLid(on: boolean): void { this.trunk.open = on; this.onSound('lid', this.place(CAR.bulb, this.at), 0.7); this.onNoise('lid'); }

  update(dark: number, dt: number): void {
    const { model, player } = this, d = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z);
    model.object.visible = d < 260;
    if (!this.settled && d < 120) { this.settle(); this.settled = true; }
    if (this.seated && player.mount !== this.seat) this.seated = false;
    if (this.seated && player.down) this.getOut();
    model.bed.visible = d < 16; // what lies in the back is too small to see from further
    if (!model.object.visible) return;
    this.cranking = Math.max(0, this.cranking - dt / 1.5);
    this.swing = damp(this.swing, this.ajar, 7, dt);
    this.lift = damp(this.lift, this.trunk.open ? 1 : 0, 5, dt);
    model.door(this.swing);
    model.lid(this.lift);
    model.object.updateMatrixWorld();
    // Everything sags while the starter turns.
    const power = this.battery * (1 - 0.55 * Math.sin(Math.PI * this.cranking) * (0.7 + 0.3 * Math.sin(this.cranking * 40)));
    this.glow = damp(this.glow, this.lights ? power : 0, 14, dt);
    model.lamps(this.glow, 0.012 + 0.055 * dark);
    model.dials(power * (0.35 + 0.65 * dark));
    model.bulb(this.trunk.open ? power * this.lift : 0);
    if (this.glow > 0.02) { this.place(CAR.lamps, this.shining.from); this.place(this.at.set(0, -0.6, 17), this.shining.at); }
    this.trunk.update(dt);
  }
  /** How brightly the lamps burn, for anything else that shines or looks. */
  get brightness(): number { return this.glow; }
  /** The bulb in the back, for the one light all small fires share. */
  get lamp(): { x: number; y: number; z: number; heat: number; power: number; lamp: Vector3 } | null {
    if (!this.trunk.open || this.lift < 0.2) return null;
    const p = this.place(CAR.bulb, BULB);
    return { x: p.x, y: p.y, z: p.z, heat: 0.75 * this.battery, power: 0.32, lamp: p };
  }
  marks(): Mark[] { return [{ x: this.position.x, z: this.position.z, label: 'Your car', kind: 'machine' }]; }

  save() { return { seated: this.seated, lights: this.lights, battery: this.battery, ajar: this.ajar, panes: this.barriers.map((b) => b.body), trunk: this.trunk.save() }; }
  load(s: ReturnType<Car['save']> | null): void {
    // From before there was a car: it stands there still packed, since the guns used to be in the cabin, and he is wherever he was.
    if (!s) { this.seated = false; this.lights = false; return; }
    this.lights = s.lights === true;
    this.battery = clamp(num(s.battery));
    this.ajar = this.swing = clamp(num(s.ajar));
    this.barriers.forEach((b, i) => { b.body = clamp(num(s.panes?.[i])); this.model.panes[b.name].visible = !b.broken; });
    this.trunk.load(s.trunk);
    if (s.seated) this.sit(); else if (this.seated) { this.seated = false; this.player.mount = null; }
  }
}
const BACK = new Quaternion(), BULB = new Vector3();
const OPENINGS: Record<Pane, Opening> = {
  driver: { wall: 'left', along: -0.05, bottom: 1, width: 0.9, height: 0.45 }, passenger: { wall: 'right', along: -0.05, bottom: 1, width: 0.9, height: 0.45 },
  rearLeft: { wall: 'left', along: -0.95, bottom: 1, width: 0.7, height: 0.45 }, rearRight: { wall: 'right', along: -0.95, bottom: 1, width: 0.7, height: 0.45 },
};
