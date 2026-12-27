import type { Parts } from './parts';
import { CONFIG } from '../config';
import { FIREARMS, isFirearm, type FirearmId } from '../gear/firearms';
import { Vector3 } from 'three';
import { damp } from '../core/math';
import { trace } from '../combat/Ballistics';

/** Where a raised gun points, and the scope brought up to his eye. */
export function createAim(g: Parts, hands: { readonly flareOut: boolean }) {
  const { player, rig, input, foes, loadout, guns } = g;
  const at = new Vector3(), drift = new Vector3(), wound = new Vector3();

  const scopeEye = new Vector3();
  /** Seconds of held breath left, and whether he must get it back before holding it again. */
  let breath = CONFIG.scope.breathSeconds, winded = false;
  /** The gun in hand has a scope and he wants to look through it. */
  function scopeReady(): boolean { const id = loadout.ready; return isFirearm(id) && FIREARMS[id].scope === true && input.aiming && player.lifting && !player.down; }
  /** Bring the scope to his eye, and let him steady it: bent low, or by holding a breath with Shift. */
  function steadyScope(dt: number): void {
    const c = CONFIG.scope, on = scopeReady(), holding = on && input.running && !winded && !input.move.x && !input.move.y;
    rig.scope = on ? 1 : 0;
    rig.eye = damp(rig.eye, player.prone ? c.prone : player.sneaking ? c.crouched : c.eye, 8, dt);
    breath = holding ? breath - dt : Math.min(c.breathSeconds, breath + dt * 0.7);
    if (breath <= 0) winded = true; else if (breath > c.breathSeconds * 0.6) winded = false;
    if (on) rig.unsteady = player.unsteady * (player.prone ? c.proneSteadies : player.sneaking ? c.crouchSteadies : 1) * (holding ? c.breathSteadies : winded ? 1.8 : 1);
  }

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
    if (rig.scoped) { player.eyeline.setFromMatrixPosition(rig.camera.matrixWorld); const e = rig.camera.matrixWorld.elements; mark3.set(-e[8], -e[9], -e[10]).multiplyScalar(range).add(at.setFromMatrixPosition(rig.camera.matrixWorld)); return; }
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

  return { scopeEye, scopeReady, steadyScope, gunReady, takeAim };
}
