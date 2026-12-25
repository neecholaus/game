import { CONFIG } from '../config';
import { createPistol, createRoundsBox } from '../gear/pistolModel';
import { createAxe } from '../gear/axe';
import { GEAR } from '../gear/gear';
import type { GearId } from '../gear/types';
import { createShellBox, createShotgun } from '../gear/shotgunModel';
import { createCartridgeBox, createRifle } from '../gear/rifleModel';
import { createAmmoCan, createMachinegun } from '../gear/machinegunModel';
import type { Shelter } from '../world/shelters/Shelters';
import type { Place, PlaceId } from '../world/shelters/layout';
import { CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, type BufferGeometry, type Object3D } from 'three';
import { createRng } from '../core/random';
import { shared } from '../render/uniforms';
import type { World } from '../world/World';
import { PROPS } from '../world/props/catalog';
import { createBackpack } from './backpack';
import { ITEMS, type ItemId } from './items';

/** Anything that can be found: something to wield, something to stow, or the backpack. */
export type KeepsakeId = 'scarf' | 'drawing' | 'mitten';
export const isKeepsake = (what: string): what is KeepsakeId => what === 'scarf' || what === 'drawing' || what === 'mitten';
export type FindId = 'backpack' | 'note' | KeepsakeId | GearId | ItemId;
export interface Pickup {
  /** Unique in this world, so a save knows which are gone. */
  key: string;
  what: FindId; count: number; name: string; x: number; z: number; object: Object3D; /** What goes when it is taken. */ taken: Object3D[]; ribbon?: Object3D; /** Left there during the run rather than by the seed. */ dropped?: boolean; /** Laid out before the ground under it was built, and still to be set down on it. */ unsettled?: number;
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
  belt: createAmmoCan,
  note: () => { const m = new Mesh(new PlaneGeometry(0.15, 0.2, 3, 3).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0xd8cfb8, roughness: 1, side: DoubleSide })), p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setY(i, 0.006 + 0.012 * ((i * 7) % 5) / 5); m.geometry.computeVertexNormals(); const g = new Group(); g.add(m); return g; },
};
const wool = (color: number) => new MeshStandardMaterial({ color, roughness: 1 });
const lump = (material: MeshStandardMaterial, parts: [x: number, y: number, z: number, r: number, sx: number, sy: number, sz: number][]): Object3D => {
  const g = new Group();
  for (const [x, y, z, r, sx, sy, sz] of parts) { const m = new Mesh(new SphereGeometry(r, 14, 10), material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; g.add(m); }
  return g;
};
LOOKS.scarf = () => lump(wool(0x6f7a52), Array.from({ length: 15 }, (_, i): [number, number, number, number, number, number, number] => [i * 0.055 - 0.38, 0.03 + 0.012 * Math.sin(i * 2.1), 0.11 * Math.sin(i * 0.62), 0.055, 1.15, 0.42, 1.25]));
LOOKS.mitten = () => lump(wool(0xb03a2c), [[0, 0.028, 0.02, 0.05, 0.9, 0.5, 1.25], [0.045, 0.026, -0.005, 0.022, 1.5, 0.8, 0.9], [0, 0.028, -0.055, 0.04, 0.95, 0.6, 0.7]]);
LOOKS.drawing = () => LOOKS.note!();
const goods = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const shapes = new Map<ItemId, BufferGeometry>();
/** One of each, made the first time it is wanted and copied from then on. */
const firsts = new Map<FindId, Object3D>();
function lookOf(what: FindId): Object3D {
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
  if (what === 'backpack' || what === 'note') return what;
  if (isKeepsake(what)) return { scarf: 'scarf', drawing: 'folded drawing', mitten: 'small mitten' }[what];
  const name = (what in GEAR ? GEAR[what as GearId].name : ITEMS[what as ItemId].name).toLowerCase();
  return count > 1 ? `${name}s` : name;
};

/** Left in the cabin; those marked `armed` only when he starts armed, and `full` is how many there are then. Add a line, and a place for it in the shelter's layout. */
const SUPPLIES: { what: FindId; count: number; full?: number; armed?: true; place: Exclude<PlaceId, 'start' | 'sled' | 'chest'> }[] = [
  { what: 'axe', count: 1, place: 'axe' },
  { what: 'shotgun', count: 1, place: 'gun' },
  { what: 'shells', count: CONFIG.start.shells, full: CONFIG.shotgun.boxOf, place: 'shells' },
  { what: 'machinegun', count: 1, armed: true, place: 'heavy' },
  { what: 'belt', count: CONFIG.machinegun.boxOf, armed: true, place: 'belts' },
  { what: 'rifle', count: 1, armed: true, place: 'long' },
  { what: 'pistol', count: 1, place: 'pistol' },
  { what: 'bullets', count: CONFIG.start.bullets, full: CONFIG.pistol.boxOf, place: 'bullets' },
  { what: 'flare', count: CONFIG.flare.inCabin, armed: true, place: 'flares' },
  { what: 'kit', count: 1, armed: true, place: 'kit' },
  { what: 'bandage', count: 2, place: 'cloth' },
  { what: 'kindling', count: 3, place: 'kindling' },
];

/** Half the thickness of each long gun, and of the pistol. */
const LONG: Partial<Record<FindId, number>> = { shotgun: 0.023, rifle: 0.025, machinegun: 0.05 }, SLIM: Partial<Record<FindId, number>> = { ...LONG, pistol: 0.013 };
/** Guns lie on their side. */
const onSide = (at: Place, what: FindId): Place => (what in SLIM ? { ...at, y: at.y + SLIM[what]!, turn: [0, at.turn?.[1] ?? 0, Math.PI / 2] } : at);

const REACH = 1.7;

/** Things lying in the world that can be taken. A new world puts them all back. */
export class Pickups {
  readonly group = new Group();
  private items: Pickup[] = [];
  /** The key of everything laid out at the start of this run. */
  private laid: string[] = [];

  /** Lay out the items for a fresh start. The surrounding chunks must already be loaded. */
  reset(world: World, spawn: { x: number; z: number }, home: Shelter | null, armed: boolean): void {
    this.items.forEach((i) => this.group.remove(i.object));
    this.items = [];
    // The same key wherever it lies, so older saves still know it.
    const corner = home?.layout.places.pack;
    if (home && corner) this.lay(home, 'backpack', corner, 'backpack', 1); else this.leavePack(world, spawn);
    if (home) for (const { what, count, full, place, armed: extra } of SUPPLIES) { if (extra && !armed) continue; const at = home.layout.places[place]; if (at) this.lay(home, `home:${place}`, at, what, armed ? full ?? count : count); }
    // Then whatever the seed left everywhere else, the best of it in the best places.
    world.shelters.list.forEach((s, n) => {
      if (s === home) return;
      const { goods, part } = s.stock, all = part ? [{ what: part as FindId, count: 1 }, ...goods] : goods, long = all.findIndex((g) => g.what in LONG);
      all.forEach(({ what, count }, i) => {
        // One long gun gets a place to itself.
        if (i === long) return this.lay(s, `${n}:${i}`, onSide(s.layout.rack, what), what, count);
        const at = s.layout.spots[i % s.layout.spots.length], shift = Math.floor(i / s.layout.spots.length) * 0.22;
        this.lay(s, `${n}:${i}`, onSide({ ...at, x: at.x + shift }, what), what, count);
      });
    });
    world.gen.tents.forEach((t, n) => t.goods.forEach((g, i) => this.strew(world, `tent${n}:${i}`, g.x, g.z, g.what, g.count, t.rotation + i * 2.1)));
    this.laid = this.items.map((i) => i.key);
  }

  /** With no cabin to leave it in, the backpack waits in a clearing, flagged so it can be seen. */
  private leavePack(world: World, spawn: { x: number; z: number }): void {
    const spot = findClearing(world, spawn, 45, 75), object = new Group(), pack = lookOf('backpack'), { pole, ribbon } = createMarker();
    pack.rotation.set(-0.16, spot.angle, 0.1, 'YXZ');
    pole.position.set(0.55, 0, 0.1);
    object.add(pack, pole);
    object.position.set(spot.x, world.heightAt(spot.x, spot.z) - 0.05, spot.z);
    this.group.add(object);
    this.items.push({ key: 'backpack', what: 'backpack', count: 1, name: 'backpack', x: spot.x, z: spot.z, object, taken: [pack, ribbon], ribbon });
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
