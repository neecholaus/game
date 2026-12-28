import { clamp, lerp, smoothstep } from '../core/math';
import type { Person } from '../people/person';

const SHOULDER = 1.42, ARM = 0.6; // metres from its feet, and from there to its hands

/** One that is partly under the ground, over how it would otherwise stand. `climbs` is 0 holding on to 1 heaving itself out, `slack` 0 alive to 1 slumped where it was. */
export function poseBuried({ bones }: Person, sunk: number, climbs: number, slack: number, time: number): void {
  const deep = smoothstep(0, 0.5, sunk), effort = Math.sin(time * 11) * 0.09 * (1 - slack);
  const bend = deep * (climbs * 0.55 + slack * 1.0);
  bones.spine.rotation.x += bend; bones.chest.rotation.x += deep * (climbs * 0.2 + slack * 0.75) + effort * 0.5;
  bones.chest.rotation.y += effort;
  // Face up at whoever it has hold of.
  bones.head.rotation.x += deep * (-0.75 * (1 - slack) - bend * 0.5 * (1 - slack) + slack * 0.5);
  // Its hands stay where the ground is, or on his leg, wherever the rest of it has got to.
  const want = lerp(0.28, 0.02, Math.max(climbs, slack)) - (SHOULDER - sunk), up = Math.asin(clamp(want / ARM, -1, 1));
  for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
    const arm = bones[`arm${side}`].rotation, fore = bones[`fore${side}`].rotation, hand = bones[`hand${side}`].rotation, own = sign * effort;
    arm.set(lerp(arm.x, -(Math.PI / 2 + up) - bend + own, deep), arm.y * (1 - deep), lerp(arm.z, sign * lerp(0.12, 0.45, climbs), deep));
    fore.set(lerp(fore.x, -0.18 - climbs * 0.5, deep), fore.y * (1 - deep), fore.z * (1 - deep));
    hand.set(lerp(hand.x, 0.75 + own * 2, deep), 0, 0);
  }
}
