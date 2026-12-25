import { CONFIG } from '../config';
import { Flinch, type Spot } from '../people/Flinch';
import { isLeg, partsBelow, type Part } from '../people/limbs';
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

const ALL: Part[] = ['head', 'armL', 'armR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR'];

/** What a blow takes off, if anything, the first of it from where it landed. `head` when it was the head it found, and it is finished. `down` for a body that is already dead. */
export function cuts(body: Person, blow: Blow, side: number, low: boolean, head: boolean, down = false): Part[] {
  const t = blow.takes, c = CONFIG.gore;
  if (!t) return [];
  const gone = new Set<Part>(body.lost), out: Part[] = [];
  const take = (p: Part | undefined) => { if (!p) return; out.push(p); for (const q of partsBelow(p)) gone.add(q); };
  const chance = (p: number) => Math.random() < p, either = () => (chance(0.5) ? 'L' : 'R');
  if (t.strict) {
    // By the middle of a load of shot, not the highest of it. A head stays on until it is finished.
    const found = Flinch.nearest(body.bones, blow.centre ?? blow.at, blow.from, body.lost);
    if (found !== 'chest' && found !== 'belly' && (found !== 'head' || head || down) && chance((found === 'head' ? t.head : t.limb) * t.each * (down ? c.whenDown : 1))) take(found);
    return out;
  }
  let tries: Part[], odds = head ? t.head : low ? t.limb : t.body;
  if (blow.by === 'axe') {
    const full = blow.power > 0.8;
    if (!full) odds *= c.glancing;
    // It meets the side it came from.
    const near = side < 0 ? 'L' : 'R', far = near === 'L' ? 'R' : 'L';
    tries = head ? ['head'] : low || (full && chance(c.legs)) ? legs(near, far) : chance(0.55) ? [`fore${near}`, `arm${near}`] : [`arm${near}`, `fore${far}`];
  } else if (blow.tears !== undefined) {
    // It has no edge to lead with, so whichever side.
    const s = either(), o = s === 'L' ? 'R' : 'L';
    tries = head ? ['head'] : low || chance(c.legs) ? legs(s, o) : [`${chance(0.6) ? 'arm' : 'fore'}${s}`, `arm${s}`, `arm${o}`];
  } else {
    // A single round takes the limb it finds, or now and then an arm from beside where it went in.
    const found = Flinch.nearest(body.bones, blow.centre ?? blow.at, blow.from, body.lost), s = either(), o = s === 'L' ? 'R' : 'L';
    const limb = found !== 'chest' && found !== 'belly' && found !== 'head';
    if (limb && !head) odds = t.limb;
    tries = head ? ['head'] : limb ? [found] : found === 'belly' ? [`thigh${s}`, `thigh${o}`] : [`arm${s}`, `arm${o}`];
  }
  if (!chance(odds)) return out;
  // Once it is down, whatever is left will do.
  take(tries.find((p) => !gone.has(p)) ?? (down ? ALL.filter((p) => !gone.has(p)).sort(() => Math.random() - 0.5)[0] : undefined));
  while (out.length && out.length < t.most && chance(t.more)) {
    const left = ALL.filter((p) => !gone.has(p) && (p !== 'head' || head || down));
    if (!left.length) break;
    take(left[Math.floor(Math.random() * left.length)]);
  }
  return out;
}

/** Everything still on a body, the big pieces whole. */
export const whatIsLeft = (body: Person): Part[] => {
  const has = (p: Part) => !body.lost.has(p);
  return [...(has('head') ? ['head' as Part] : []), ...(['L', 'R'] as const).flatMap((s): Part[] => [...(has(`arm${s}`) ? [`arm${s}` as Part] : []), ...(has(`thigh${s}`) ? [`thigh${s}` as Part] : [])])];
};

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
