import { BoxGeometry, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { createDeer } from '../creatures/deerModel';
import { createWolf } from '../creatures/wolfModel';
import { ITEMS, type ItemId } from '../items/items';
import { lookOf } from '../items/Pickups';
import { createPerson } from '../people/person';
import type { Look } from '../people/wardrobe';
import { createEmbers } from '../render/embers';
import { createFlame } from '../render/flame';
import { RouteLine } from '../render/RouteLine';
import { glow } from '../world/Tower';
import type { Fires } from '../world/Fires';
import { brokenGround } from '../surprises/Underfoot';
import type { World } from '../world/World';

/**
 * One of everything that may turn up later in a run, for `renderer.prepare`. Never put in the world. If something new is
 * drawn in a way nothing else is, add it here: `blackfrost.renderer.readied.late` lists whatever was missed.
 */
export function samples(world: World, fires: Fires, look: Look): Object3D[] {
  const someone = createPerson(look), arm = someone.sever('foreL');
  return [
    ...world.samples(), someone.object, ...(arm ? [arm.object] : []), createWolf(1), createDeer('deer', 1, true),
    createFlame(1, 1), createEmbers(1), fires.scorch(0, 0), new RouteLine().mesh,
    brokenGround(), glow(0xffffff), new Mesh(new BoxGeometry(), new MeshBasicMaterial()), ...(Object.keys(ITEMS) as ItemId[]).map(lookOf),
  ].map((s) => ('object' in s ? s.object : s) as Object3D);
}
