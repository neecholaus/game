import { Vector3 } from 'three';
import { CONFIG } from '../config';
import { FIREARMS, isFirearm } from '../gear/firearms';
import type { GearId } from '../gear/types';
import { GEAR } from '../gear/gear';
import type { Parts } from '../game/parts';
import type { ItemId } from '../items/items';
import { Trunk } from './Trunk';

/** Standing at the back of the car, or over the crate: the lid, taking one thing, and taking all of it. `store` opens the pack beside whatever he has put back in. */
/** Anything he can stand at, open, and take things out of. */
export interface Holder { trunk: Trunk; name: string; /** How near he is to where it opens, or null. */ near(): number | null; openLid(on: boolean): void; /** Whether he can leave things in it. */ keeps: boolean }

export function createUnpacking(g: Parts, holders: Holder[], store: (open: boolean) => void) {
  const { input, prompt, hud, sound, bag, loadout, guns, player, rig } = g;
  const eye = new Vector3(), way = new Vector3(), chest = () => eye.copy(player.position).setY(player.position.y + 1.2);
  /** Seconds until holding the key brings the next thing, or null while it is not held for that. */
  let until: number | null = null, before = false;

  function take(trunk: Trunk, lot: Trunk['list'][number]): void {
    const { what, count } = lot;
    if (what === 'backpack') { player.rig.backpack.visible = true; bag.wearPack(true); }
    else if (what in GEAR) {
      const id = what as GearId;
      if (isFirearm(id)) {
        const { holds } = guns[id].numbers;
        // One like it already on his back: only what is in this one is any use.
        if (loadout.has(id)) bag.stow(FIREARMS[id].ammo, holds, true); else guns[id].reset(holds);
      }
      loadout.gain(id, false);
    } else bag.stow(what as ItemId, count, true);
    trunk.take(lot, chest);
    sound.play(lot.sound, 0.7);
    hud.notify(Trunk.nameOf(lot).replace(/^./, (c) => c.toUpperCase()));
  }

  /** Returns true if he is there, and the keys have been seen to. */
  return function unpack(dt: number): boolean {
    const at = player.busy || bag.arms || g.sled.towed || player.tumbling ? undefined : holders.find((h) => h.near() !== null);
    for (const h of holders) if (h !== at && h.trunk.open) h.trunk.lift(null);
    if (!at) { until = null; if (before) store(false); return (before = false); }
    const { trunk } = at, shut = `Shut the ${at.name}`;
    if (!trunk.open) {
      until = null;
      prompt.show(['G', `Open the ${at.name}`]);
      if (input.wasPressed('KeyG')) at.openLid(true);
      return true;
    }
    const e = rig.camera.matrixWorld.elements, looking = trunk.facing(eye.setFromMatrixPosition(rig.camera.matrixWorld), way.set(-e[8], -e[9], -e[10])) ?? trunk.list[0] ?? null;
    trunk.lift(looking);
    if (looking) prompt.show(['G', `Take ${Trunk.nameOf(looking)}`], ['Hold G', 'Take everything'], ['X', shut]);
    else if (at.keeps) prompt.show(['G', 'Put things in, or take them out'], ['X', shut]);
    else { prompt.hide(); return false; }
    if (input.wasPressed('KeyX')) { store(false); before = false; at.openLid(false); return true; }
    if (input.wasPressed('KeyG')) {
      if (looking) { take(trunk, looking); until = CONFIG.car.holdAfter; } else store((before = !before));
    } else if (until !== null && input.isHeld('KeyG')) {
      const next = trunk.list[0];
      if (next && (until -= dt) <= 0) { until += CONFIG.car.allSeconds / 15; take(trunk, next); }
    } else until = null;
    return true;
  };
}
