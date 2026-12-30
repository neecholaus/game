import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FaceName } from './deadFaces';
import { deadHead } from './deadHead';
import { sculpt } from './sculpt';
import { JOINT_NAMES } from './skeleton';
import { dress, type Look } from './wardrobe';

const heads = new Map<string, BufferGeometry>();
/** Several may wear the same face, so each is only cut once. */
function headOf(name: FaceName, fine: number, much: number): BufferGeometry {
  const key = `${name} ${fine}`, had = heads.get(key) ?? deadHead(name, fine, much);
  heads.set(key, had);
  return had;
}

/** A whole person, dressed, in one piece. One of the dead has a head of its own, cut much finer than its clothes. */
export function makeBody(look: Look, cell: number): BufferGeometry {
  const clothes = sculpt(dress(look), JOINT_NAMES.length, cell);
  if (!look.face) return clothes;
  const [fine, much] = cell < 0.02 ? [0.0068, 1] : cell < 0.03 ? [0.0135, 0.5] : [0.023, 0];
  return mergeGeometries([clothes, headOf(look.face, fine, much)]);
}
