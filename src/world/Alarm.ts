import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { CONFIG } from '../config';
import { num } from '../game/Save';
import type { World } from './World';

/** One of the wrecks still has something in its battery. Shot, or barged into, it shouts for half a minute. */
export class Alarm {
  readonly group = new Group();
  readonly position = new Vector3();
  /** Seconds of noise left in the battery, and in this bout. */
  private battery = 0;
  private left = 0;
  private until = 0;
  private amber = new MeshStandardMaterial({ color: 0x7a4a14, roughness: 0.4, emissive: new Color(0xff8a10), emissiveIntensity: 0 });
  private spark = new MeshStandardMaterial({ color: 0x300804, emissive: new Color(0xff1a08), emissiveIntensity: 0 });
  private time = 0;
  private settled = false;
  onBlare: (at: Vector3) => void = () => {};

  constructor() {
    for (const x of [-2.14, 2.06]) for (const z of [-0.72, 0.72]) { const m = new Mesh(new BoxGeometry(0.12, 0.09, 0.2), this.amber); m.position.set(x, 0.72, z); this.group.add(m); }
    // The one thing about it that gives it away beforehand: a red light on the dashboard, winking.
    const m = new Mesh(new BoxGeometry(0.03, 0.03, 0.03), this.spark); m.position.set(0.98, 1.08, 0.3); this.group.add(m);
  }
  enter(world: World): void {
    const w = world.gen.alarm;
    this.battery = w ? CONFIG.road.alarmLasts : 0;
    this.left = this.until = 0;
    this.settled = false;
    this.group.visible = false;
    if (w) { this.position.set(w.x, 0, w.z); this.group.rotation.y = w.rotation; }
  }
  get sounding(): boolean { return this.left > 0; }
  /** Something has hit it, here, give or take `margin`. Returns whether that set it off. */
  knock(x: number, z: number, margin = 0.15): boolean {
    const dx = x - this.position.x, dz = z - this.position.z, turn = this.group.rotation.y, along = dx * Math.cos(turn) - dz * Math.sin(turn), across = dx * Math.sin(turn) + dz * Math.cos(turn);
    if (this.battery <= 0 || this.left > 0 || Math.abs(along) > 2.3 + margin || Math.abs(across) > 0.92 + margin) return false;
    this.left = Math.min(this.battery, CONFIG.road.alarmSeconds);
    this.until = 0;
    return true;
  }
  update(world: World, viewer: Vector3, dt: number): void {
    const d = Math.hypot(viewer.x - this.position.x, viewer.z - this.position.z);
    this.group.visible = this.battery > 0 && d < 200;
    if (!this.settled && d < 120) { this.settled = true; this.position.y = world.heightAt(this.position.x, this.position.z) - 0.12; this.group.position.copy(this.position); }
    this.time += dt;
    this.spark.emissiveIntensity = this.battery > 0 && this.time % 1.6 < 0.09 ? 14 : 0;
    this.amber.emissiveIntensity = this.left > 0 && this.time % 0.9 < 0.45 ? 9 : 0;
    if (this.left <= 0) return;
    this.left -= dt;
    this.battery -= dt;
    if ((this.until -= dt) <= 0) { this.until = 0.9; this.onBlare(this.position); }
  }
  save(): number { return this.battery; }
  load(battery: number | null): void { this.battery = battery === null ? 0 : num(battery); this.left = 0; }
}
