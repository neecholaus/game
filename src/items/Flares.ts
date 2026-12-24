import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, Quaternion, SphereGeometry, CylinderGeometry, Vector3, type Sprite } from 'three';
import { CONFIG } from '../config';
import { smoothstep } from '../core/math';
import { num } from '../game/Save';
import type { Puffs } from '../render/Puffs';
import { shared } from '../render/uniforms';
import { glow } from '../world/Tower';
import { PROPS } from '../world/props/catalog';
import type { World } from '../world/World';

const LENGTH = 0.24, RED = 0xff4a30;
/** Lights are always in the scene, because adding one rebuilds every shader. The newest flares get them. */
const LIGHTS = 2;

/** One in his hand or thrown. */
export interface Flare {
  /** Not until he strikes it. An unlit one gives no light, burns nothing away and is only ever in his hand. */
  lit: boolean;
  x: number; y: number; z: number;
  /** Seconds left. */
  left: number;
  state: 'held' | 'flying' | 'lying';
}
interface Burning extends Flare { model: Group; hot: Mesh; halo: Sprite; v: Vector3; axis: Vector3; spin: number; landed: boolean; smoke: number; seed: number }

const paper = new MeshStandardMaterial({ color: 0xa3281c, roughness: 0.85 }), cap = new MeshStandardMaterial({ color: 0x2a2523, roughness: 0.9 });
const core = new MeshBasicMaterial({ color: 0xffffff });
core.color.setRGB(9, 4.2, 3.2);
const body = new CylinderGeometry(0.0125, 0.0125, LENGTH, 9), end = new CylinderGeometry(0.0135, 0.0135, 0.03, 9), spot = new SphereGeometry(0.017, 8, 6);

/** Road flares: brought out, struck by hand, held up like a torch, and thrown to burn where they land. */
export class Flares {
  readonly group = new Group();
  onOut: (f: Flare) => void = () => {};
  onLand: (f: Flare) => void = () => {};
  private list: Burning[] = [];
  private lights = Array.from({ length: LIGHTS }, () => new PointLight(RED, 0, CONFIG.flare.range, CONFIG.flare.fade));
  private tip = new Vector3(); private drift = new Vector3(); private turn = new Quaternion(); private next = new Vector3();

  constructor() { this.group.add(...this.lights); }

  get held(): Flare | null { return this.list.find((f) => f.state === 'held') ?? null; }
  /** Those that are burning. */
  get all(): readonly Flare[] { return this.list.filter((f) => f.lit); }
  /** Those on the ground, which draw the eye. */
  get lying(): Flare[] { return this.list.filter((f) => f.landed); }
  /** How brightly the nearest shows someone up, 0 to 1. */
  shownAt(x: number, z: number): number { return this.all.reduce((most, f) => Math.max(most, f.state === 'held' ? 1 : 1 - smoothstep(5, 15, Math.hypot(f.x - x, f.z - z))), 0); }

  /** Bring one out, unlit. */
  draw(): void { this.make({ lit: false, x: 0, y: -99, z: 0, left: CONFIG.flare.burnSeconds, state: 'held' }); }
  /** Light the one in hand. */
  strike(): void {
    if (!this.held) this.draw();
    const f = this.list.find((o) => o.state === 'held')!;
    f.lit = f.hot.visible = f.halo.visible = true;
  }
  /** Let a burning one fall where he stands. */
  letFall(): void {
    const f = this.list.find((o) => o.state === 'held' && o.lit);
    if (!f) return;
    f.v.set(0, 0, 0);
    f.axis.set(1, 0, 0);
    f.spin = 3;
    f.state = 'flying';
  }
  /** Put an unlit one away again. */
  pocket(): void { const f = this.list.find((o) => o.state === 'held' && !o.lit); if (f) this.drop(f); }

  /** Let go of the one in hand so that it comes down at `to`. */
  throw(to: Vector3): void {
    const f = this.list.find((o) => o.state === 'held' && o.lit);
    if (!f) return;
    const dx = to.x - f.x, dz = to.z - f.z, d = Math.max(0.6, Math.hypot(dx, dz)), g = 9.8;
    // Lobbed, and flatter when it is not going far. The angle has to clear whatever rise there is.
    const slope = Math.max(0.62, (to.y - f.y) / d + 0.35), across = Math.min(17, Math.sqrt((g * d) / (2 * (slope - (to.y - f.y) / d))));
    f.v.set((dx / d) * across, across * slope, (dz / d) * across);
    f.axis.set(dz / d, 0.15, -dx / d).normalize();
    f.spin = 11;
    f.state = 'flying';
  }

  clear(): void { for (const f of [...this.list]) this.drop(f); }
  save() { return this.list.map(({ lit, x, y, z, left, state }) => ({ lit, x, y, z, left, state })); }
  load(s: ReturnType<Flares['save']>): void {
    this.clear();
    for (const f of s) { const made = this.make({ lit: f.lit !== false, x: num(f.x), y: num(f.y), z: num(f.z), left: num(f.left), state: f.state === 'held' ? 'held' : 'flying' }); made.landed = f.state === 'lying'; }
  }

  private make(f: Flare): Burning {
    const model = new Group(), stick = new Mesh(body, paper), butt = new Mesh(end, cap), hot = new Mesh(spot, core), halo = glow(RED);
    stick.castShadow = true;
    butt.position.y = -LENGTH / 2;
    hot.position.y = LENGTH / 2;
    model.add(stick, butt, hot);
    this.group.add(model, halo);
    model.position.set(f.x, f.y, f.z);
    hot.visible = halo.visible = f.lit;
    const made: Burning = { ...f, model, hot, halo, v: new Vector3(), axis: new Vector3(1, 0, 0), spin: 0, landed: false, smoke: 0, seed: Math.random() * 50 };
    this.list.push(made);
    return made;
  }
  private drop(f: Burning): void {
    this.group.remove(f.model, f.halo);
    f.halo.material.map?.dispose();
    f.halo.material.dispose();
    this.list.splice(this.list.indexOf(f), 1);
  }

  /** Call once the player has been posed. `palm` is where the left hand is. */
  update(palm: Vector3, heading: number, world: World, puffs: Puffs, dt: number): void {
    const time = shared.uTime.value, c = CONFIG.flare;
    for (const f of [...this.list]) {
      if (f.lit && (f.left -= dt) <= 0) { this.drop(f); this.onOut(f); continue; }
      const { model } = f;
      if (f.state === 'held') {
        model.rotation.set(0.45, heading, -0.25, 'YXZ');
        model.position.set(0, LENGTH * 0.3, 0).applyQuaternion(model.quaternion).add(palm);
      } else if (f.state === 'flying') this.fly(f, world, dt);
      if (f.left <= 0) { this.drop(f); this.onOut(f); continue; }
      f.x = model.position.x; f.y = model.position.y; f.z = model.position.z;
      if (!f.lit) continue;
      model.updateMatrixWorld();
      this.tip.set(0, LENGTH / 2 + 0.012, 0).applyMatrix4(model.matrixWorld);
      // Bursts into life, spits, and gutters over its last few seconds.
      const heat = this.heat(f, time), size = 0.95 * (0.55 + 0.45 * heat);
      f.halo.position.copy(this.tip);
      f.halo.scale.setScalar(size);
      f.halo.material.opacity = Math.min(1, heat);
      this.spit(f, puffs, dt);
    }
    const lit = this.all as readonly Burning[];
    for (let i = 0; i < LIGHTS; i++) {
      const light = this.lights[i], f = lit[lit.length - 1 - i];
      if (!f) { light.intensity = 0; continue; }
      const held = f.state === 'held';
      // Up off the snow, so that it spreads and does not burn one white patch.
      light.position.set(f.x + (held ? Math.sin(heading) * 0.55 : 0), f.y + (held ? 0.55 : 1.1), f.z + (held ? Math.cos(heading) * 0.55 : 0));
      light.intensity = c.light * this.heat(f, time);
    }
  }

  private heat(f: Burning, time: number): number {
    const age = CONFIG.flare.burnSeconds - f.left, t = time + f.seed;
    return smoothstep(0, 0.35, age) * (1 + 0.5 * Math.exp(-age * 3)) * (0.2 + 0.8 * smoothstep(0, 9, f.left)) * (0.92 + 0.05 * Math.sin(t * 31) + 0.06 * Math.sin(t * 13.3) * Math.sin(t * 47));
  }

  private fly(f: Burning, world: World, dt: number): void {
    const p = f.model.position;
    f.v.y -= 9.8 * dt;
    this.next.copy(p).addScaledVector(f.v, dt);
    // Off a wall or a trunk it drops back.
    const wall = world.shelters.list.some((s) => Math.hypot(s.plan.x - this.next.x, s.plan.z - this.next.z) < 12 && s.stops(this.next));
    const tree = wall ? null : world.propsNear(this.next.x, this.next.z, 1.2).find((o) => {
      const def = PROPS[o.kind];
      return def.layer === 'large' && def.half === undefined && this.next.y < world.heightAt(o.x, o.z) + (def.vault ?? 6) * o.scale && Math.hypot(o.x - this.next.x, o.z - this.next.z) < o.radius && Math.hypot(o.x - p.x, o.z - p.z) >= o.radius;
    });
    if (wall) { f.v.x *= -0.25; f.v.z *= -0.25; f.v.y = Math.min(f.v.y, 0); f.spin *= -0.5; }
    else if (tree) {
      const nx = p.x - tree.x, nz = p.z - tree.z, d = Math.hypot(nx, nz) || 1, into = (f.v.x * nx + f.v.z * nz) / d;
      f.v.x = (f.v.x - (1.6 * into * nx) / d) * 0.35; f.v.z = (f.v.z - (1.6 * into * nz) / d) * 0.35;
    } else p.copy(this.next);
    f.model.quaternion.premultiply(this.turn.setFromAxisAngle(f.axis, f.spin * dt));
    const floor = world.heightAt(p.x, p.z) + 0.03;
    if (p.y > floor) return;
    p.y = floor;
    const site = world.siteAt(p.x, p.z);
    if (site.waterDepth > 0 && site.ice === 0 && !site.indoors) { f.left = 0; return; }
    if (!f.landed) { f.landed = true; this.onLand(f); }
    // Snow stops it almost at once; ice and boards let it skitter.
    const grip = site.snowDepth > 0.07 ? 0.25 : 0.6;
    f.v.set(f.v.x * grip, f.v.y < -1.5 ? -f.v.y * 0.22 : 0, f.v.z * grip);
    f.spin *= 0.3;
    // It settles on its side with the burning end a little up.
    this.drift.set(0, 1, 0).applyQuaternion(f.model.quaternion).setY(0);
    if (this.drift.lengthSq() < 1e-3) this.drift.set(1, 0, 0);
    const want = this.turn.setFromUnitVectors(new Vector3(0, 1, 0), this.drift.normalize().setY(0.3).normalize());
    f.model.quaternion.slerp(want, 0.5);
    if (f.v.lengthSq() < 0.05) { f.model.quaternion.copy(want); f.state = 'lying'; }
  }

  /** Sparks and red-lit smoke from the burning end. */
  private spit(f: Burning, puffs: Puffs, dt: number): void {
    if ((f.smoke -= dt) > 0) return;
    f.smoke = 0.07 + Math.random() * 0.07;
    const any = () => Math.random() - 0.5;
    this.drift.set(any() * 1.6, 0.6 + Math.random() * 1.3, any() * 1.6);
    puffs.emit(this.tip, this.drift, 0.35 + Math.random() * 0.3, 0.012, 1, [7, 2.6, 1.6], 4);
    if (Math.random() < 0.4) { this.drift.set(any() * 0.3 + shared.uWind.value * 0.12, 0.7 + Math.random() * 0.4, any() * 0.3); puffs.emit(this.tip, this.drift, 1.8, 0.16, 0.16, [0.75, 0.24, 0.18], -0.1); }
  }
}
