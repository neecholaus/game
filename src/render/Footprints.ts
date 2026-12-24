import { CanvasTexture, InstancedMesh, Matrix4, MeshStandardMaterial, NoColorSpace, PlaneGeometry, Vector3 } from 'three';
import { CONFIG } from '../config';

/** A ring buffer of prints pressed into the snow. Anything that walks can leave them. */
export class Footprints {
  readonly mesh: InstancedMesh;
  private next = 0;
  private m = new Matrix4();
  private forward = new Vector3();
  private side = new Vector3();
  private up = new Vector3();

  constructor() {
    const n = CONFIG.render.footprints;
    const { normal, alpha } = bootTextures();
    const material = new MeshStandardMaterial({
      color: 0x9fb0c8, roughness: 1, normalMap: normal, alphaMap: alpha, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    material.normalScale.set(1.6, 1.6);
    this.mesh = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, n);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  add(x: number, z: number, heading: number, size: number, heightAt: (x: number, z: number) => number): void {
    const e = 0.15;
    this.up.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
    this.forward.set(-Math.sin(heading), 0, -Math.cos(heading)).addScaledVector(this.up, -this.forward.dot(this.up)).normalize();
    this.side.crossVectors(this.up, this.forward).normalize();
    this.forward.crossVectors(this.side, this.up);
    this.m.makeBasis(this.side.multiplyScalar(size * 0.62), this.up, this.forward.multiplyScalar(size));
    this.m.setPosition(x, heightAt(x, z) + 0.012, z);
    this.mesh.setMatrixAt(this.next, this.m);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.next = (this.next + 1) % CONFIG.render.footprints;
    this.mesh.count = Math.max(this.mesh.count, this.next);
  }

  clear(): void { this.next = 0; this.mesh.count = 0; }
}

/** Draw a boot-shaped hollow with a pushed-up rim, then derive its normal map. */
function bootTextures() {
  const w = 64, h = 96;
  const depth = (px: number, py: number) => {
    const x = (px / w - 0.5) * 2, y = (py / h - 0.5) * 2;
    const oval = (cy: number, rx: number, ry: number) => Math.hypot(x / rx, (y - cy) / ry) - 1;
    const d = Math.min(oval(-0.24, 0.5, 0.46), oval(0.44, 0.4, 0.3), Math.max(Math.abs(x) / 0.33 - 1, Math.abs(y - 0.1) / 0.4 - 1));
    const t = Math.min(1, Math.max(0, (d + 0.18) / 0.3));
    const hollow = -(1 - t * t * (3 - 2 * t));
    const rim = 0.35 * Math.exp(-(((d - 0.28) / 0.16) ** 2));
    const tread = d < -0.2 ? 0.03 * Math.sin(py * 0.9) : 0;
    return { height: hollow + rim + tread, alpha: Math.min(1, Math.max(0, 1 - (d - 0.12) / 0.4)) * (hollow < -0.3 ? 0.85 : 0.6) };
  };
  const draw = (pixel: (x: number, y: number) => [number, number, number]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) img.data.set([...pixel(x, y), 255], (y * w + x) * 4);
    ctx.putImageData(img, 0, 0);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = NoColorSpace;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    return tex;
  };
  const normal = draw((x, y) => {
    const dx = (depth(x + 1, y).height - depth(x - 1, y).height) * 3.2;
    const dy = (depth(x, y + 1).height - depth(x, y - 1).height) * 3.2;
    const l = Math.hypot(dx, dy, 1);
    return [(-dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
  });
  const alpha = draw((x, y) => { const a = depth(x, y).alpha * 255; return [a, a, a]; });
  return { normal, alpha };
}
