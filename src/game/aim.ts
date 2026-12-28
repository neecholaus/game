import type { Parts } from './parts';
import { isFirearm, type FirearmId } from '../gear/firearms';
import { Vector3 } from 'three';
import { trace } from '../combat/Ballistics';

/** Where a raised gun points. */
export function createAim(g: Parts, hands: { readonly flareOut: boolean }) {
  const { player, rig, foes, loadout, guns } = g;
  const at = new Vector3(), drift = new Vector3(), wound = new Vector3();

  /** The gun that would fire this instant if he pulled the trigger, if any. */
  function gunReady(): FirearmId | null {
    const { gun, gunId } = player;
    return !hands.flareOut && gun && loadout.ready === gunId && player.raise > 0.96 && gun.chambered && gun.idle ? gunId : null;
  }

  /** What a raised gun points at: whatever is under the dot. */
  function takeAim(): void {
    const { position, mark3 } = player;
    if (!isFirearm(loadout.inHand)) return;
    const { range } = guns[loadout.inHand].numbers;
    const e = rig.camera.matrixWorld.elements, from = at.setFromMatrixPosition(rig.camera.matrixWorld), dir = drift.set(-e[8], -e[9], -e[10]);
    // Start level with him, so nothing behind his back can be aimed at.
    const skip = Math.max(0, wound.copy(position).setY(position.y + 1.4).sub(from).dot(dir)) + 0.5;
    from.addScaledVector(dir, skip);
    player.eyeline.copy(from);
    const hit = trace(g.world, foes, from, dir, Math.min(range, 60));
    mark3.copy(hit ? hit.at : from.addScaledVector(dir, range));
    // Never back at himself.
    if (mark3.distanceTo(position) < 1.6) mark3.copy(position).addScaledVector(dir, 8).setY(position.y + 1.4 + dir.y * 8);
  }

  return { gunReady, takeAim };
}
