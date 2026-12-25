import type { Parts } from './parts';
import { CONFIG } from '../config';
import { clamp } from '../core/math';

/** Bending low, lying flat, and how well he is hidden there. */
export function createStance(g: Parts) {
  const { player, input, sound, hud } = g;

  const COVER: Record<string, number> = { grass: 0.2, twigs: 0.35 };
  let untilCover = 0;
  /** How well he is hidden where he lies: brush close round him, or snow deep enough to sink in. */
  function lookForCover(dt: number): void {
    if (!player.prone) { player.cover = 0; return; }
    if ((untilCover -= dt) > 0) return;
    untilCover = 0.3;
    const { x, z } = player.position;
    let brush = 0;
    for (const p of g.world.propsNear(x, z, 1.5)) if (Math.hypot(p.x - x, p.z - z) < 1.5) brush += COVER[p.kind] ?? 0;
    player.cover = clamp(brush + 0.6 * clamp((player.snowDepth - 0.12) / 0.4));
  }
  /** C: a tap bends him low or brings him up a step, and holding it puts him flat. */
  let heldC = -1;
  function stance(dt: number): void {
    if (input.wasPressed('KeyC')) {
      if (player.prone) { player.getUp(); heldC = -1; }
      else { heldC = player.sneaking ? 1 : 0; if (!player.sneaking) player.sneaking = true; cHeld = 0; }
    }
    if (heldC >= 0) {
      if (input.isHeld('KeyC')) {
        if ((cHeld += dt) >= CONFIG.player.proneHold) {
          heldC = -1;
          if (player.lieDown()) sound.play('cloth', 0.7); else if (player.carrying) hud.notify('Put it down first'); else if (player.towing) hud.notify('Let go of the sled first');
        }
      } else { if (heldC === 1) player.sneaking = false; heldC = -1; }
    }
    if (player.prone && !input.aiming && (input.wasPressed('ShiftLeft') || input.wasPressed('ShiftRight'))) player.getUp(true);
  }
  let cHeld = 0;

  return { stance, lookForCover };
}
