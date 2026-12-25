import type { Mesh, Object3D } from 'three';

/** Take a model off the graphics card for good. Anything it shared with another is simply sent there again when next drawn. */
export function scrap(object: Object3D): void {
  object.removeFromParent();
  object.traverse((o) => {
    const { geometry, material } = o as Partial<Mesh>;
    geometry?.dispose();
    for (const m of Array.isArray(material) ? material : material ? [material] : []) m.dispose();
  });
}
