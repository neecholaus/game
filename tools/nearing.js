/**
 * Coming up to a tree: the same one from the same place at each distance, so that any jump shows. In the page, after `land`:
 *   const N = await import('/tools/nearing.js'); N.tiers(blackfrost, 'spruce')  // the three models side by side
 */
import { shared } from '/src/render/uniforms.ts';
import { sheet } from './jumps.js';
/** The kinds given, a row each: full, lighter and rough, all from the same place. */
export function tiers(B, kinds, props = B.world.props) {
  const s = sheet(B, 3, kinds.length), p = B.player.position, W = B.world, out = {};
  shared.uPlayerView.value.set(0, 0, 1000);
  const hidden = W.props.group; hidden.visible = false;
  kinds.forEach((kind, r) => ['near', 'mid', 'far'].forEach((tier, i) => {
    const b = props.batches.get(`${kind}:0:${tier}`); if (!b) return;
    const g = b.geometry.clone(), material = props.mover(kind, 0, 0).mesh.material, at = { x: p.x + 9, z: p.z }, y = W.heightAt(at.x, at.z);
    const mesh = new (Object.getPrototypeOf(B.world.props.mover(kind, 0, 0).mesh).constructor)(g, material, 1); mesh.setMatrixAt(0, mesh.matrix.clone().identity().setPosition(at.x, y, at.z)); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    W.group.add(mesh); s(r * 3 + i, [at.x - 13, y + 3, at.z + 4], [at.x, y + 4, at.z], 45); W.group.remove(mesh); out[`${kind} ${tier}`] = g.attributes.position.count / 3;
  }));
  hidden.visible = true;
  return out;
}
/** Stands still while the place that detail is measured from goes `metres` on, so that all that changes is one model giving way to another. How much the picture changes at each step, on the average and at worst. */
export async function jumps(B, from, way, props = B.world.props, metres = 24, step = 0.25) {
  const W = B.world, own = W.props, cam = B.rig.camera, w = 480, h = 300, o = document.createElement('canvas'), c = o.getContext('2d', { willReadFrequently: true }), all = [];
  o.width = w; o.height = h; W.group.remove(own.group); W.group.add(props.group); W.props = props; W.drawn = '';
  shared.uPlayerView.value.set(0, 0, 1000);
  const x = from.x, z = from.z, y = from.y + 2.4;
  cam.position.set(x, y, z); cam.lookAt(x + Math.sin(way) * 30, y + 2, z + Math.cos(way) * 30); cam.fov = 55; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  // New things wait to be drawn until they are ready, so the first way along is only for that.
  for (const real of [false, true]) {
    if (real) await new Promise((r) => setTimeout(r, 1500));
    let last = null; all.length = 0;
    for (let d = 0; d <= metres; d += step) {
      W.sea.position.x = x + Math.sin(way) * (d - metres / 2); W.sea.position.z = z + Math.cos(way) * (d - metres / 2); W.cull(cam); B.render();
      c.drawImage(B.gl.domElement, 0, 0, w, h); const now = c.getImageData(0, 0, w, h).data;
      if (last) { let n = 0; for (let i = 0; i < now.length; i += 4) if (Math.abs(now[i + 1] - last[i + 1]) > 24) n++; all.push((n / (w * h)) * 100); }
      last = now;
    }
  }
  W.group.remove(props.group); W.group.add(own.group); W.props = own; W.drawn = '';
  const r = (v) => +v.toFixed(2);
  return { percentOfPictureChanged: { average: r(all.reduce((a, b) => a + b, 0) / all.length), worst: [...all].sort((a, b) => b - a).slice(0, 4).map(r) } };
}
