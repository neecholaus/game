import { Vector3 } from 'three';
import { CONFIG } from '../config';
import { wrapAngle } from '../core/math';
import type { Player } from '../player/Player';
import { makeProp, type PropInstance } from '../world/scatter';
import type { Woodcutting } from '../world/Woodcutting';
import type { World } from '../world/World';
import type { Inventory } from './Inventory';
import { itemFor, ITEMS, type ItemId } from './items';

/** Picking things up off the ground and putting them down again. */
export class Gather {
  constructor(private player: Player, private bag: Inventory, private wood: Woodcutting) {}

  /** The loose item nearest the player's front, if any. */
  nearest(world: World): { prop: PropInstance; id: ItemId } | null {
    const { position: at, heading } = this.player;
    let best: { prop: PropInstance; id: ItemId } | null = null, bestScore = Infinity;
    for (const prop of world.propsNear(at.x, at.z, CONFIG.inventory.reach)) {
      const id = itemFor(prop.kind);
      if (!id) continue;
      const dx = prop.x - at.x, dz = prop.z - at.z;
      const score = Math.hypot(dx, dz) + Math.abs(wrapAngle(Math.atan2(dx, dz) - heading)) * 0.35;
      if (score < bestScore) { bestScore = score; best = { prop, id }; }
    }
    return best;
  }

  /** Why an item cannot be taken right now, or null if it can. */
  obstacle(id: ItemId): string | null {
    if (!ITEMS[id].stows) return this.bag.arms ? 'Your arms are full' : null;
    return this.bag.fits(id) ? null : this.bag.hasPack ? 'Your pack is full' : 'Your pockets are full';
  }

  take(world: World, { prop, id }: { prop: PropInstance; id: ItemId }): boolean {
    if (this.obstacle(id)) return false;
    if (ITEMS[id].stows) this.bag.stow(id);
    else {
      this.bag.hold({ id, scale: prop.scale, variant: prop.variant });
      this.player.carry(world.mover(prop.kind, prop.variant).mesh, prop.scale, ITEMS[id].weight);
    }
    world.remove(prop);
    return true;
  }

  /** Set down whatever is in the player's arms. */
  putDown(world: World): boolean {
    const held = this.bag.arms;
    if (!held) return false;
    this.place(world, held.id, held.scale, held.variant, 0.7, this.player.carriedAt(), 0.02, 0.38);
    this.player.carry(null);
    this.bag.hold(null);
    return true;
  }

  /** Drop one of something stowed. */
  dropStowed(world: World, id: ItemId): boolean {
    if (!this.bag.take(id)) return false;
    const from = this.player.position.clone().add(new Vector3(0, 0.95, 0));
    this.place(world, id, 1, Math.floor(Math.random() * 2), 0.75, from, 0.1, 0.4);
    return true;
  }

  private place(world: World, id: ItemId, scale: number, variant: number, ahead: number, from: Vector3, height: number, seconds: number): void {
    const { position: at, heading, velocity } = this.player;
    // It keeps the speed you had, so it lands ahead of you rather than underfoot.
    const radius = ITEMS[id].stows ? 0.1 : 0.18 * scale;
    // On the move it also goes a step to one side, out of the way of your feet.
    const speed = Math.hypot(velocity.x, velocity.z), aside = Math.min(1, speed / 0.5) * (radius + CONFIG.player.radius + 0.12);
    const x = at.x + Math.sin(heading) * ahead + velocity.x * seconds - (velocity.z / (speed || 1)) * aside;
    const z = at.z + Math.cos(heading) * ahead + velocity.z * seconds + (velocity.x / (speed || 1)) * aside;
    const spot = world.freeSpot(x, z, radius);
    const to = makeProp(ITEMS[id].prop, spot.x, world.heightAt(spot.x, spot.z), spot.z, { scale, variant, rotation: heading + Math.random() * 0.6 });
    this.wood.toss(to, from, height, seconds);
  }
}
