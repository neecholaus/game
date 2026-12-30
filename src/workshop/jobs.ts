import { SOUNDS, samples, type FoleySound } from '../audio/Foley';
import { step, type Surface } from '../audio/Footsteps';
import { makeBody } from '../people/body';
import type { FaceName } from '../people/deadFaces';
import { paintSkin } from '../people/deadSkin';
import type { Look } from '../people/wardrobe';

/** A model as plain numbers, which can be handed from one thread to another. */
export interface Shaped { index: Uint32Array; parts: Record<string, { array: Float32Array | Uint16Array; size: number }> }

/** Slow things to make, each from plain data into plain data. Add another here and ask for it by name. */
export const JOBS = {
  sound: ({ name, rate }: { name: FoleySound; rate: number }): Float32Array => samples(SOUNDS[name], rate),
  step: ({ surface, rate }: { surface: Surface; rate: number }): Float32Array => step(surface, rate),
  body: ({ look, cell }: { look: Look; cell: number }): Shaped => {
    const g = makeBody(look, cell), parts: Shaped['parts'] = {};
    for (const [name, a] of Object.entries(g.attributes)) parts[name] = { array: a.array as Float32Array, size: a.itemSize };
    return { index: Uint32Array.from(g.index!.array), parts };
  },
  skin: (name: FaceName): { color: Uint8Array; tilt: Uint8Array } => paintSkin(name),
};
export type Jobs = typeof JOBS;
/** The memory to hand over instead of copying. */
export const handed = (out: ReturnType<Jobs[keyof Jobs]>): ArrayBuffer[] => (out instanceof Float32Array ? [out.buffer] : 'tilt' in out ? [out.color.buffer, out.tilt.buffer] : [out.index.buffer, ...Object.values(out.parts).map((p) => p.array.buffer)]) as ArrayBuffer[];
