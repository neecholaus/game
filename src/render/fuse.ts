import { BufferAttribute, Matrix4, Mesh, type BufferGeometry, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Bake everything under `root` that never moves against it into one mesh per material, so a model made of
 * hundreds of pieces is only a few to draw. Whatever is in `keep`, and all below it, is left as it is.
 */
export function fuse(root: Object3D, keep: Object3D[]): void {
  root.updateMatrixWorld(true);
  const home = new Matrix4().copy(root.matrixWorld).invert(), lots = new Map<string, { material: Material; from: Mesh; pieces: BufferGeometry[] }>(), used: Mesh[] = [], kept: readonly Object3D[] = keep;
  const gather = (o: Object3D): void => {
    if (kept.includes(o)) return;
    if (o instanceof Mesh && !Array.isArray(o.material)) {
      const geometry: BufferGeometry = o.geometry;
      const key = `${o.material.uuid} ${o.castShadow} ${o.receiveShadow} ${o.renderOrder}`, lot = lots.get(key) ?? { material: o.material as Material, from: o as Mesh, pieces: [] as BufferGeometry[] };
      lots.set(key, lot);
      lot.pieces.push(plain(geometry).applyMatrix4(new Matrix4().multiplyMatrices(home, o.matrixWorld)));
      used.push(o);
    }
    o.children.forEach(gather);
  };
  root.children.forEach(gather);
  for (const m of used) {
    // Something kept may hang from a piece that is going: leave it where it was.
    for (const c of [...m.children]) if (kept.includes(c)) root.attach(c);
    m.removeFromParent();
    (m.geometry as BufferGeometry).dispose();
  }
  for (const { material, from, pieces } of lots.values()) {
    const mesh = new Mesh(mergeGeometries(pieces), material);
    mesh.castShadow = from.castShadow; mesh.receiveShadow = from.receiveShadow; mesh.renderOrder = from.renderOrder;
    root.add(mesh);
    for (const p of pieces) p.dispose();
  }
}

/** Only place, facing and texture, all in the same form, so any two can be joined. */
function plain(g: BufferGeometry): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
  if (!out.getAttribute('uv')) out.setAttribute('uv', new BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2));
  return out;
}
