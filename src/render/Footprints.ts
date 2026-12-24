import { CanvasTexture, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, NoColorSpace, PlaneGeometry, Vector3 } from 'three';
import { CONFIG } from '../config';

/** A ring buffer of prints pressed into the snow. Anything that walks can leave them. */
export class Footprints {
  readonly mesh: InstancedMesh;
  private next = 0;
  /** Snow that has fallen, in seconds of a clear day, and how much had when each print was made. */
  private fallen = { value: 0 };
  private born: InstancedBufferAttribute;
  private m = new Matrix4();
  private forward = new Vector3();
  private side = new Vector3();
  private up = new Vector3();

  constructor(private count = CONFIG.render.footprints, shape: Hollow = BOOT) {
    const n = count;
    const { normal, alpha } = textures(shape);
    const material = new MeshStandardMaterial({
      color: 0x9fb0c8, roughness: 1, normalMap: normal, alphaMap: alpha, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    material.normalScale.set(1.6, 1.6);
    // Snow slowly fills them in.
    material.onBeforeCompile = (s) => {
      s.uniforms.uFallen = this.fallen;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float born; uniform float uFallen; varying float vFill;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFill = 1.0 - smoothstep(0.35, 1.0, (uFallen - born) / ${CONFIG.senses.trackLasts.toFixed(1)});`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFill;').replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= vFill;');
    };
    const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.born = new InstancedBufferAttribute(new Float32Array(n), 1);
    flat.setAttribute('born', this.born);
    this.mesh = new InstancedMesh(flat, material, n);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  /** `age` is how much snow has already fallen into it. */
  add(x: number, z: number, heading: number, size: number, heightAt: (x: number, z: number) => number, age = 0): void {
    const e = 0.15;
    this.up.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
    this.forward.set(-Math.sin(heading), 0, -Math.cos(heading)).addScaledVector(this.up, -this.forward.dot(this.up)).normalize();
    this.side.crossVectors(this.up, this.forward).normalize();
    this.forward.crossVectors(this.side, this.up);
    this.m.makeBasis(this.side.multiplyScalar(size * 0.62), this.up, this.forward.multiplyScalar(size));
    this.m.setPosition(x, heightAt(x, z) + 0.012, z);
    this.mesh.setMatrixAt(this.next, this.m);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.born.setX(this.next, this.fallen.value - age);
    this.born.needsUpdate = true;
    this.next = (this.next + 1) % this.count;
    this.mesh.count = Math.max(this.mesh.count, this.next);
  }

  /** `snow` is how hard it is falling. Returns how much fell. */
  update(snow: number, dt: number): number { const fell = dt * (1 + snow * CONFIG.senses.snowFills); this.fallen.value += fell; return fell; }

  clear(): void { this.next = 0; this.mesh.count = 0; }
}

/** Depth and opacity at a point of a print, both coordinates from -1 to 1. */
type Hollow = (x: number, y: number, row: number) => { height: number; alpha: number };

/** A smooth groove, for a sled's runners. It fades at both ends so one print runs into the next. */
export const GROOVE: Hollow = (x, y) => {
  const t = Math.min(1, Math.max(0, (Math.abs(x) - 0.3) / 0.3)), hollow = -(1 - t * t * (3 - 2 * t));
  return { height: hollow + 0.4 * Math.exp(-(((Math.abs(x) - 0.72) / 0.13) ** 2)), alpha: Math.min(1, Math.max(0, 1.25 - Math.abs(x) * 1.3)) * Math.min(1, (1 - Math.abs(y)) * 2.2) * 0.75 };
};

/** What a snowmobile leaves: a wide belt with rungs across it, and a ski line at each side. */
export const TREAD: Hollow = (x, y) => {
  const edge = (from: number, to: number, at: number) => { const t = Math.min(1, Math.max(0, (at - from) / (to - from))); return t * t * (3 - 2 * t); };
  const belt = 1 - edge(0.32, 0.42, Math.abs(x)), ski = Math.exp(-(((Math.abs(x) - 0.8) / 0.08) ** 2)), rungs = 0.4 * belt * Math.sin(y * Math.PI * 13);
  return { height: -belt - ski + rungs * 0.5, alpha: Math.min(1, belt * 0.8 + ski * 0.9) * Math.min(1, (1 - Math.abs(y)) * 3) * 0.75 };
};

/** A boot sole with a pushed-up rim. */
const BOOT: Hollow = (x, y, row) => {
    const oval = (cy: number, rx: number, ry: number) => Math.hypot(x / rx, (y - cy) / ry) - 1;
    const d = Math.min(oval(-0.24, 0.5, 0.46), oval(0.44, 0.4, 0.3), Math.max(Math.abs(x) / 0.33 - 1, Math.abs(y - 0.1) / 0.4 - 1));
    const t = Math.min(1, Math.max(0, (d + 0.18) / 0.3));
    const hollow = -(1 - t * t * (3 - 2 * t));
    const rim = 0.35 * Math.exp(-(((d - 0.28) / 0.16) ** 2));
    const tread = d < -0.2 ? 0.03 * Math.sin(row * 0.9) : 0;
    return { height: hollow + rim + tread, alpha: Math.min(1, Math.max(0, 1 - (d - 0.12) / 0.4)) * (hollow < -0.3 ? 0.85 : 0.6) };
};

/** Draw a hollow and derive its normal map. */
function textures(shape: Hollow) {
  const w = 64, h = 96, depth = (px: number, py: number) => shape((px / w - 0.5) * 2, (py / h - 0.5) * 2, py);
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
