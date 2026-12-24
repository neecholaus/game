import { CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, type Object3D } from 'three';
import { createRng } from '../core/random';
import { shared } from '../render/uniforms';
import type { World } from '../world/World';
import { createBackpack } from './backpack';

interface Pickup { id: 'backpack'; name: string; x: number; z: number; object: Object3D; ribbon: Object3D }

const REACH = 1.9;

/** Things lying in the world that can be taken. A new world puts them all back. */
export class Pickups {
  readonly group = new Group();
  private items: Pickup[] = [];

  /** Lay out the items for a fresh start. The surrounding chunks must already be loaded. */
  reset(world: World, spawn: { x: number; z: number }): void {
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
    this.items.push({ id: 'backpack', name: 'backpack', x: spot.x, z: spot.z, object, ribbon });
  }

  update(): void {
    const t = shared.uTime.value, wind = shared.uWind.value;
    for (const { ribbon } of this.items) {
      ribbon.rotation.y = -0.5 + Math.sin(t * 1.3) * 0.3 + Math.sin(t * 6.1) * 0.1 * wind;
      ribbon.rotation.z = -0.35 / (0.5 + wind) + Math.sin(t * 5.3) * 0.12;
    }
  }

  nearest(x: number, z: number): Pickup | null {
    return this.items.find((i) => Math.hypot(i.x - x, i.z - z) < REACH) ?? null;
  }

  /** The item leaves the world; its marker pole stays behind. */
  take(item: Pickup): void {
    this.items = this.items.filter((i) => i !== item);
    item.object.children[0].visible = false;
    item.ribbon.visible = false;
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
