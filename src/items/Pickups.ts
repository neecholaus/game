import { createAxe } from '../gear/axe';
import { createShellBox, createShotgun } from '../gear/shotgunModel';
import type { Shelter } from '../world/shelters/Shelters';
import type { Place } from '../world/shelters/layout';
import { CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, type Object3D } from 'three';
import { createRng } from '../core/random';
import { shared } from '../render/uniforms';
import type { World } from '../world/World';
import { createBackpack } from './backpack';

export type FindId = 'backpack' | 'axe' | 'shotgun' | 'shells';
export interface Pickup { id: FindId; name: string; x: number; z: number; object: Object3D; /** What goes when it is taken. */ taken: Object3D[]; ribbon?: Object3D }

/** Left in the cabin. Add a line, and a place for it in the shelter's layout. */
const SUPPLIES: { id: FindId; name: string; place: 'axe' | 'gun' | 'shells'; create: () => Object3D }[] = [
  { id: 'axe', name: 'axe', place: 'axe', create: createAxe },
  { id: 'shotgun', name: 'shotgun', place: 'gun', create: () => { const gun = createShotgun(); gun.getObjectByName('slack')!.visible = false; return gun; } },
  { id: 'shells', name: 'shotgun shells', place: 'shells', create: createShellBox },
];

const REACH = 1.7;

/** Things lying in the world that can be taken. A new world puts them all back. */
export class Pickups {
  readonly group = new Group();
  private items: Pickup[] = [];

  /** Lay out the items for a fresh start. The surrounding chunks must already be loaded. */
  reset(world: World, spawn: { x: number; z: number }, home: Shelter | null): void {
    this.items.forEach((i) => this.group.remove(i.object));
    this.items = [];
    const spot = findClearing(world, spawn, 45, 75);
    const object = new Group();
    const pack = createBackpack(false);
    pack.rotation.set(-0.16, spot.angle, 0.1, 'YXZ');
    const { pole, ribbon } = createMarker();
    pole.position.set(0.55, 0, 0.1);
    object.add(pack, pole);
    object.position.set(spot.x, world.heightAt(spot.x, spot.z) - 0.05, spot.z);
    this.group.add(object);
    this.items.push({ id: 'backpack', name: 'backpack', x: spot.x, z: spot.z, object, taken: [pack, ribbon], ribbon });
    if (!home) return;
    for (const { id, name, place, create } of SUPPLIES) {
      const thing = create(), at = home.layout.places[place];
      const { x, z } = home.toWorld(at.x, at.z);
      const holder = new Group();
      holder.position.set(x, home.floor + at.y, z);
      holder.rotation.y = home.plan.rotation;
      thing.rotation.set(...((at as Place).turn ?? [0, 0, 0]), 'YXZ');
      holder.add(thing);
      this.group.add(holder);
      this.items.push({ id, name, x, z, object: holder, taken: [thing] });
    }
  }

  /** What has not been taken yet. */
  save(): FindId[] { return this.items.map((i) => i.id); }
  load(left: FindId[]): void { for (const i of [...this.items]) if (!left.includes(i.id)) this.take(i); }

  update(): void {
    const t = shared.uTime.value, wind = shared.uWind.value;
    for (const { ribbon } of this.items) {
      if (!ribbon) continue;
      ribbon.rotation.y = -0.5 + Math.sin(t * 1.3) * 0.3 + Math.sin(t * 6.1) * 0.1 * wind;
      ribbon.rotation.z = -0.35 / (0.5 + wind) + Math.sin(t * 5.3) * 0.12;
    }
  }

  /** The one nearest to hand and most in front. */
  nearest(x: number, z: number, heading: number): Pickup | null {
    let best: Pickup | null = null, bestScore = 2.3;
    for (const i of this.items) {
      const dx = i.x - x, dz = i.z - z, d = Math.hypot(dx, dz);
      if (d > REACH) continue;
      const score = d + (1 - Math.cos(Math.atan2(dx, dz) - heading)) * 0.7;
      if (score < bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  /** The item leaves the world; its marker pole stays behind. */
  take(item: Pickup): void {
    this.items = this.items.filter((i) => i !== item);
    for (const o of item.taken) o.visible = false;
  }

  /** For tests and debugging. */
  get list(): readonly Pickup[] { return this.items; }
}

/** Open, level ground within walking distance, clear of trees. Same seed, same spot. */
function findClearing(world: World, from: { x: number; z: number }, near: number, far: number) {
  const rng = createRng(world.gen.seed ^ 0xbac4);
  let best = { x: from.x + 3, z: from.z, angle: 0 };
  let bestScore = -Infinity;
  for (let i = 0; i < 80; i++) {
    const a = rng() * Math.PI * 2, d = near + rng() * (far - near);
    const x = from.x + Math.cos(a) * d, z = from.z + Math.sin(a) * d;
    const site = world.siteAt(x, z);
    if (site.ice > 0 || site.waterDepth > 0 || site.slope > 0.35) continue;
    if (world.shelters.near(x, z, 9)) continue;
    if (world.propsNear(x, z, 2.5).some((p) => p.radius > 0)) continue;
    const score = -site.slope * 3 - world.gen.clump(x, z);
    if (score > bestScore) { bestScore = score; best = { x, z, angle: rng() * Math.PI * 2 }; }
  }
  return best;
}

/** A trekking pole with a strip of orange cloth, so a find can be spotted from a distance. */
function createMarker() {
  const pole = new Group();
  const stick = new Mesh(new CylinderGeometry(0.013, 0.01, 1.9, 6), new MeshStandardMaterial({ color: 0x4d443c, roughness: 0.8 }));
  stick.position.y = 0.8;
  const cloth = new PlaneGeometry(0.62, 0.17, 8, 1).translate(0.31, 0, 0);
  const p = cloth.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 11) * 0.05 * p.getX(i) * 2);
  cloth.computeVertexNormals();
  const flag = new Mesh(cloth, new MeshStandardMaterial({ color: 0xd2591f, roughness: 0.9, side: DoubleSide }));
  const ribbon = new Group();
  ribbon.position.y = 1.62;
  ribbon.add(flag);
  stick.castShadow = flag.castShadow = true;
  pole.add(stick, ribbon);
  pole.rotation.z = -0.09;
  return { pole, ribbon };
}
