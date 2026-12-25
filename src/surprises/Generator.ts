import { BoxGeometry, CatmullRomCurve3, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Rng } from '../core/random';
import type { Parts } from '../game/parts';
import type { Does } from '../vehicles/Garage';
import type { Blaze } from '../world/Fires';
import type { Shelter } from '../world/shelters/Shelters';
import type { Surprise } from './types';

const HUES = [0xff3a22, 0xffb02a, 0x38d060, 0x3a8cff, 0xff58b0];

/** An empty cabin with a switch that works: every light comes on, a string of coloured bulbs outside, and a record starts. Lovely, warm, and seen for a kilometre. */
export class Generator implements Surprise {
  readonly id = 'generator';
  readonly object = new Group();
  private home: Shelter | null = null;
  private bulbs: MeshBasicMaterial[] = [];
  private lamp = new Vector3();
  private lever = new Vector3();
  private handle: Mesh | null = null;
  on = false;
  private fuel = 0;
  private begun = false;
  private bar = 0;
  private hum = 0;
  private t = 0;

  enter(g: Parts, rng: Rng, dealt: boolean): void {
    this.object.clear(); this.home = null; this.on = this.begun = false; this.fuel = CONFIG.surprises.generatorLasts; this.bulbs = [];
    if (!dealt) return;
    const start = g.world.gen.findSpawn(), far = (s: Shelter) => Math.hypot(s.plan.x - start.x, s.plan.z - start.z), empty = g.world.shelters.list.slice(1).filter((s) => !s.stock.people && !s.plan.village && !s.layout.doorless && !s.layout.ruined && s.layout.halfX > 2.5).sort((a, b) => far(a) - far(b));
    const s = empty[Math.min(empty.length - 1, Math.floor(rng() * 4))];
    if (!s) return;
    this.home = s;
    const { layout: l, plan } = s, out = (x: number, y: number, z: number) => { const p = s.toWorld(x, z); return new Vector3(p.x, plan.level + l.step + y, p.z); };
    // Bulbs sag from corner to corner along the eaves at the front, and off to a pole.
    const wire = new MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 }), z = l.halfZ + l.eaves * 0.8, top = l.wallTop - 0.1, ends: [Vector3, Vector3][] = [[out(-l.halfX, top, z), out(0, top, z)], [out(0, top, z), out(l.halfX, top, z)], [out(l.halfX, top, z), out(l.halfX + 3.2, top - 0.2, z + 2.2)]];
    this.bulbs = HUES.map((h) => new MeshBasicMaterial({ color: new Color(h).multiplyScalar(0.09) }));
    const ball = new SphereGeometry(0.045, 10, 8);
    ends.forEach(([a, b], e) => {
      const curve = new CatmullRomCurve3(Array.from({ length: 7 }, (_, i) => a.clone().lerp(b, i / 6).setY(a.y + (b.y - a.y) * (i / 6) - Math.sin((i / 6) * Math.PI) * 0.28)));
      this.object.add(new Mesh(new TubeGeometry(curve, 14, 0.008, 4), wire));
      for (let i = 1; i < 7; i++) { const m = new Mesh(ball, this.bulbs[(i + e * 2) % HUES.length]); m.position.copy(curve.getPoint(i / 7)).y -= 0.05; this.object.add(m); }
    });
    const pole = new Mesh(new BoxGeometry(0.08, top + 0.5, 0.08), new MeshStandardMaterial({ color: 0x5a4a3a })); pole.position.copy(ends[2][1]).y -= (top + 0.5) / 2 - 0.05; pole.castShadow = true; this.object.add(pole);
    // The switch: a grey box by the door, its lever down.
    const door = l.door.along + l.door.width / 2 + 0.45, box = new Mesh(new BoxGeometry(0.2, 0.28, 0.1), new MeshStandardMaterial({ color: 0x6d7478, roughness: 0.6, metalness: 0.4 }));
    box.position.copy(out(door, 1.25, l.halfZ - l.wallThick / 2 - 0.06)); box.rotation.y = plan.rotation; this.object.add(box);
    this.handle = new Mesh(new BoxGeometry(0.03, 0.16, 0.05), new MeshStandardMaterial({ color: 0xa32a1c })); this.handle.position.copy(out(door, 1.22, l.halfZ - l.wallThick / 2 - 0.13)); this.handle.rotation.y = plan.rotation; this.object.add(this.handle);
    this.lever.copy(out(door, 1.2, l.halfZ - 0.6)); this.lamp.copy(out(0, l.wallTop - 0.25, 0));
  }
  actions(g: Parts): Does[] {
    const p = g.player.position, distance = Math.hypot(p.x - this.lever.x, p.z - this.lever.z);
    if (!this.home || distance > 1 || this.fuel <= 0 || g.world.shelters.at(p.x, p.z) !== this.home) return [];
    return [{ key: 'G', code: 'KeyG', hint: this.on ? 'Switch it off' : 'Throw the switch', distance, run: () => { this.on = !this.on; this.bar = 0.8; this.hum = 0; g.playAt('clunk', this.lever, 1, 8); if (this.on) g.playAt('cough', this.lever, 0.7, 14); } }];
  }
  update(g: Parts, _: boolean, dt: number): boolean {
    const s = this.home;
    if (!s) return false;
    if (this.on && (this.fuel -= dt) <= 0) { this.on = false; g.playAt('cough', this.lever, 1, 20); }
    this.t += dt;
    const near = Math.hypot(g.player.position.x - s.plan.x, g.player.position.z - s.plan.z);
    this.object.visible = near < 420;
    // It dips as the engine labours.
    const power = this.on ? 0.92 + 0.08 * Math.sin(this.t * 9) * Math.sin(this.t * 1.7) : 0;
    this.bulbs.forEach((m, i) => m.color.set(HUES[i]).multiplyScalar(0.09 + power * 1.5));
    if (this.handle) this.handle.rotation.x = this.on ? -0.5 : 0.5;
    if (!this.on) return false;
    s.warmth = Math.max(s.warmth, 0.8 * power);
    if ((this.bar -= dt) <= 0) { this.bar = 8.4; g.playAt('tune', this.lamp, 1.2, 16); g.senses.make('radio', s.plan.x, s.plan.z); }
    if ((this.hum -= dt) <= 0) { this.hum = 0.7; g.playAt('chug', { x: s.plan.x - Math.sin(s.plan.rotation) * (s.layout.halfZ + 1), z: s.plan.z - Math.cos(s.plan.rotation) * (s.layout.halfZ + 1) }, 0.5, 14); }
    const first = !this.begun; this.begun = true;
    return first;
  }
  /** The dead can see it from a long way off. */
  get lure(): { x: number; y: number; z: number; draws: number } | null { const s = this.home; return s && this.on ? { x: s.plan.x + Math.sin(s.plan.rotation) * (s.layout.halfZ + 1.5), y: s.plan.level + 1.5, z: s.plan.z + Math.cos(s.plan.rotation) * (s.layout.halfZ + 1.5), draws: CONFIG.surprises.lightsDraw } : null; }
  blaze(): Blaze | null { return this.on ? { x: this.lamp.x, y: this.lamp.y, z: this.lamp.z, heat: 0.9, power: 0.8, lamp: this.lamp } : null; }
  save() { return { on: this.on, fuel: this.fuel, begun: this.begun }; }
  load(s: { on: boolean; fuel: number; begun: boolean }): void { this.on = s.on === true; this.fuel = Number(s.fuel) || 0; this.begun = s.begun === true; }
}
