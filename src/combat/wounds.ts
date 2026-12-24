import { CONFIG } from '../config';
import { smoothstep } from '../core/math';
import { Flinch, type Spot } from '../people/Flinch';
import { isLeg, type Part } from '../people/limbs';
import type { Person } from '../people/person';
import type { Blow } from './Foes';

/** The way a blow travels, in the world and in the body's own space (+X its left, +Z its front). */
export function landing(at: { x: number; z: number }, heading: number, blow: Blow) {
  let x = blow.way?.x ?? at.x - blow.from.x, z = blow.way?.z ?? at.z - blow.from.z;
  const d = Math.hypot(x, z) || 1, sin = Math.sin(heading), cos = Math.cos(heading);
  x /= d; z /= d;
  return { x, z, side: x * cos - z * sin, front: x * sin + z * cos };
}

/** A leg, off at the hip or at the knee. */
const legs = (one: 'L' | 'R', other: 'L' | 'R'): Part[] => (Math.random() < CONFIG.gore.wholeLegs ? [`thigh${one}`, `shin${other}`, `thigh${other}`] : [`shin${one}`, `thigh${one}`, `shin${other}`]);

/** What an axe or a load of shot takes off, if anything. `head` when it was the head it found, and it is finished. */
export function cuts(body: Person, blow: Blow, side: number, low: boolean, head: boolean): Part | null {
  const c = CONFIG.gore, full = blow.power > 0.8;
  if (blow.tears) {
    const near = 1 - smoothstep(c.shotClose, c.shotFar, Math.hypot(blow.at.x - blow.from.x, blow.at.z - blow.from.z));
    if (Math.random() > near * Math.min(1, blow.tears * 1.4) * (head ? c.shotHeads : c.shotLimbs)) return null;
    // It has no edge to lead with, so whichever side.
    const s = Math.random() < 0.5 ? 'L' : 'R', o = s === 'L' ? 'R' : 'L';
    const tries: Part[] = head ? ['head'] : low || Math.random() < c.legs ? legs(s, o) : [`${Math.random() < 0.6 ? 'arm' : 'fore'}${s}`, `arm${s}`, `arm${o}`];
    return tries.find((p) => !body.lost.has(p)) ?? null;
  }
  if (blow.by !== 'axe') return null;
  if (Math.random() > (head ? c.heads : full ? c.limbs : c.limbsGlancing) * (head && !full ? 0.3 : 1)) return null;
  if (head) return body.lost.has('head') ? null : 'head';
  // It meets the side it came from.
  const near = side < 0 ? 'L' : 'R', far = near === 'L' ? 'R' : 'L';
  const tries: Part[] = low || (full && Math.random() < c.legs) ? legs(near, far) : Math.random() < 0.55 ? [`fore${near}`, `arm${near}`] : [`arm${near}`, `fore${far}`];
  return tries.find((p) => !body.lost.has(p)) ?? null;
}

/** The part of a body a blow should snap back. `part` is what it took off, if it did: then whatever that hung from. */
export function struck(body: Person, blow: Blow, side: number, low: boolean, head: boolean, part: Part | null): Spot {
  if (part === 'head') return 'chest';
  if (part) return isLeg(part) ? (part.startsWith('shin') ? `thigh${part.slice(-1) as 'L' | 'R'}` : 'belly') : 'chest';
  if (blow.by === 'shot') return Flinch.nearest(body.bones, blow.centre ?? blow.at, blow.from, body.lost);
  // A swing is only aimed at the whole of someone, so it finds the side it came from.
  const near = side < 0 ? 'L' : 'R';
  if (low) return body.lost.has(`thigh${near}`) ? 'belly' : body.lost.has(`shin${near}`) ? `thigh${near}` : `shin${near}`;
  if (head && !body.lost.has('head')) return 'head';
  return Math.abs(side) > 0.5 && !body.lost.has(`arm${near}`) ? `arm${near}` : 'chest';
}

/** Open a wound in the cloth where a blow landed. */
export function mark(body: Person, blow: Blow, side: number, front: number, low: boolean, head: boolean): void {
  const s = side < 0 ? 1 : -1, face = front < 0 ? 1 : -1, any = (n: number) => (Math.random() - 0.5) * n, size = blow.by === 'axe' ? 0.13 + 0.09 * Math.min(1, blow.power) : blow.tears ? 0.1 + 0.12 * blow.tears : 0.09;
  if (head) body.gash(s * 0.05, 1.62 + any(0.06), face * 0.1, size * 0.9);
  else if (low) body.gash(s * 0.1, 0.55 + any(0.2), face * 0.06, size * 0.9);
  else body.gash(s * (0.05 + Math.random() * 0.1), 1.27 + any(0.2), face * 0.12, size);
}
