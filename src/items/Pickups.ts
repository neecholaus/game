import { createPistol, createRoundsBox } from '../gear/pistolModel';
import { createAxe } from '../gear/axe';
import { GEAR } from '../gear/gear';
import type { GearId } from '../gear/types';
import { createShellBox, createShotgun } from '../gear/shotgunModel';
import { createCartridgeBox, createRifle } from '../gear/rifleModel';
import { createBow } from '../gear/bowModel';
import { createAmmoCan, createMachinegun } from '../gear/machinegunModel';
import type { Shelter } from '../world/shelters/Shelters';
import type { Place } from '../world/shelters/layout';
import { Group, Mesh, MeshStandardMaterial, type BufferGeometry, type Object3D } from 'three';
import { createRng } from '../core/random';
import type { World } from '../world/World';
import { PROPS } from '../world/props/catalog';
import { createBackpack } from './backpack';
import { ITEMS, type ItemId } from './items';

/** Anything that can be found: something to wield, something to stow, or the backpack. */
export type FindId = 'backpack' | GearId | ItemId;
export interface Pickup {
  /** Unique in this world, so a save knows which are gone. */
  key: string;
  what: FindId; count: number; name: string; x: number; z: number; object: Object3D; /** What goes when it is taken. */ taken: Object3D[]; /** Left there during the run rather than by the seed. */ dropped?: boolean; /** Laid out before the ground under it was built, and still to be set down on it. */ unsettled?: number;
}

/** How things look lying about, when that is not simply their prop. */
const LOOKS: Partial<Record<FindId, () => Object3D>> = {
  backpack: () => createBackpack(false, true),
  axe: createAxe,
  shotgun: () => { const gun = createShotgun(); gun.getObjectByName('slack')!.visible = false; return gun; },
  shells: createShellBox,
  pistol: createPistol,
  bullets: createRoundsBox,
  rifle: () => { const gun = createRifle(); gun.getObjectByName('slack')!.visible = false; return gun; },
  cartridges: createCartridgeBox,
  machinegun: createMachinegun,
  bow: () => createBow(false),
  belt: createAmmoCan,
};
const goods = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const shapes = new Map<ItemId, BufferGeometry>();
/** One of each, made the first time it is wanted and copied from then on. */
const firsts = new Map<FindId, Object3D>();
export function lookOf(what: FindId): Object3D {
  let first = firsts.get(what);
  if (!first) firsts.set(what, (first = make(what)));
  return first.clone();
}
function make(what: FindId): Object3D {
  const made = LOOKS[what]?.();
  if (made) return made;
  const id = what as ItemId;
  if (!shapes.has(id)) shapes.set(id, PROPS[ITEMS[id].prop].build(createRng(7), false));
  const mesh = new Mesh(shapes.get(id)!, goods);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
/** Several sticks lying together, in rows that sit in the gaps of the one below. */
function stack(what: FindId, count: number): Object3D {
  const pile = new Group();
  for (let row = 0, left = count, wide = Math.ceil((Math.sqrt(8 * count + 1) - 1) / 2); left > 0 && wide > 0; row++, wide--) {
    for (let i = 0; i < wide && left > 0; i++, left--) { const one = lookOf(what); one.position.set((((i + row) * 7) % 3) * 0.006 - 0.006, row * 0.0235, (i - (wide - 1) / 2) * 0.0278); pile.add(one); }
  }
  return pile;
}
export const nameOf = (what: FindId, count = 1): string => {
  if (what === 'backpack') return what;
  const name = (what in GEAR ? GEAR[what as GearId].name : ITEMS[what as ItemId].name).toLowerCase();
  return count > 1 ? `${name}s` : name;
};


/** Half the thickness of each long gun, and of the pistol. */
const LONG: Partial<Record<FindId, number>> = { shotgun: 0.023, rifle: 0.025, machinegun: 0.05, bow: 0.02 }, SLIM: Partial<Record<FindId, number>> = { ...LONG, pistol: 0.013 };
/** Guns lie on their side. */
const onSide = (at: Place, what: FindId): Place => (what in SLIM ? { ...at, y: at.y + SLIM[what]!, turn: [0, at.turn?.[1] ?? 0, Math.PI / 2] } : at);

const REACH = 1.7;

/** Things lying in the world that can be taken. A new world puts them all back. */
export class Pickups {
  readonly group = new Group();
  private items: Pickup[] = [];
  /** The key of everything laid out at the start of this run. */
  private laid: string[] = [];

  /** Put a shelter's things in their places. */
  supply(s: Shelter, n: number): void {
    const all = s.stock.goods, long = all.findIndex((g) => g.what in LONG);
    all.forEach(({ what, count }, i) => {
      // One long gun gets a place to itself.
      if (i === long) return this.lay(s, `${n}:${i}`, onSide(s.layout.rack, what), what, count);
      const at = s.layout.spots[i % s.layout.spots.length], shift = Math.floor(i / s.layout.spots.length) * 0.22;
      this.lay(s, `${n}:${i}`, onSide({ ...at, x: at.x + shift }, what), what, count);
    });
  }

  /** Lay out the items for a fresh start. The surrounding chunks must already be loaded. */
  reset(world: World): void {
    this.items.forEach((i) => this.group.remove(i.object));
    this.items = [];
    // Then whatever the seed left everywhere else, the best of it in the best places.
    world.shelters.list.forEach((s, n) => this.supply(s, n));
    world.gen.tents.forEach((t, n) => t.goods.forEach((g, i) => this.strew(world, `tent${n}:${i}`, g.x, g.z, g.what, g.count, t.rotation + i * 2.1)));
    for (const g of world.gen.track.goods) this.strew(world, `track:${g.key}`, g.x, g.z, g.what, g.count, g.turn);
    for (const l of world.gen.landmarks) l.goods.forEach((g, i) => this.strew(world, `${l.id}:${i}`, g.x, g.z, g.what, g.count, g.turn));
    this.laid = this.items.map((i) => i.key);
  }

  /** Something the seed left out of doors, at an exact place. */
  leave(key: string, at: { x: number; y: number; z: number }, what: FindId, count: number): void {
    const thing = lookOf(what), holder = new Group();
    holder.position.set(at.x, at.y, at.z);
    holder.add(thing);
    this.group.add(holder);
    this.items.push({ key, what, count, name: nameOf(what, count), x: at.x, z: at.z, object: holder, taken: [thing] });
  }

  /** Leave something on the ground, such as what the dead were carrying. It keeps its place in a save. */
  drop(world: World, key: string, x: number, z: number, what: FindId, count: number): void { this.strew(world, key, x, z, what, count, Math.random() * 6).dropped = true; }

  /** Something the seed left lying on the ground. */
  strew(world: World, key: string, x: number, z: number, what: FindId, count: number, turn: number): Pickup {
    const thing = lookOf(what), holder = new Group(), flat = what in GEAR;
    const above = flat ? 0.03 : 0.005;
    holder.position.set(x, world.heightAt(x, z) + above, z);
    thing.rotation.set(0, turn, flat ? Math.PI / 2 : 0, 'YXZ');
    holder.add(thing);
    this.group.add(holder);
    const item: Pickup = { key, what, count, name: nameOf(what, count), x, z, object: holder, taken: [thing], unsettled: above };
    this.items.push(item);
    return item;
  }

  /** Put something at a place in a shelter. */
  lay(shelter: Shelter, key: string, at: Place, what: FindId, count: number): void {
    const { x, z } = shelter.toWorld(at.x, at.z), thing = what === 'flare' ? stack(what, count) : lookOf(what), holder = new Group();
    holder.position.set(x, shelter.floor + at.y, z);
    holder.rotation.y = shelter.plan.rotation;
    thing.rotation.set(...(at.turn ?? [0, 0, 0]), 'YXZ');
    holder.add(thing);
    this.group.add(holder);
    this.items.push({ key, what, count, name: nameOf(what, count), x, z, object: holder, taken: [thing] });
  }

  /** What has not been taken yet. */
  save() { return { laid: this.laid, left: this.items.filter((i) => !i.dropped).map((i) => i.key), dropped: this.items.filter((i) => i.dropped).map(({ key, x, z, what, count }) => ({ key, x, z, what, count })) }; }
  load(s: Omit<ReturnType<Pickups['save']>, 'laid'> & { laid?: string[] }, world: World): void {
    // Something put in the game since that save was made is still there to be found.
    const had = (key: string) => !s.laid || s.laid.includes(key);
    for (const i of [...this.items]) if (had(i.key) && !s.left.includes(i.key)) this.take(i);
    for (const d of s.dropped) this.drop(world, d.key, d.x, d.z, d.what, d.count);
  }

  /** Only what is near enough to see is drawn. */
  update(world: World, x: number, z: number): void {
    for (const i of this.items) {
      const d = Math.hypot(i.x - x, i.z - z);
      i.object.visible = d < 70;
      if (i.unsettled !== undefined && d < 40) { i.object.position.y = world.heightAt(i.x, i.z) + i.unsettled; i.unsettled = undefined; }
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

