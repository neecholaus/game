import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { CONFIG } from '../config';
import { shared } from './uniforms';

const MOST = 400; // quads in a bolt

/** One bolt at a time, and the flash it throws over everything. */
export class Lightning {
  readonly bolt: Mesh;
  /** 0 when dark, about 1 at the peak of a strike. */
  flash = 0;
  private position = new BufferAttribute(new Float32Array(MOST * 12), 3);
  private material = new MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false });
  private since = 10;
  private strength = 0;
  private quads = 0;

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', this.position);
    g.setIndex(Array.from({ length: MOST }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => k + i * 4)).flat());
    this.bolt = new Mesh(g, this.material);
    this.bolt.frustumCulled = false;
    this.bolt.renderOrder = 12;
    this.bolt.visible = false;
  }

  /** `distance` is how far off it really is. It is drawn nearer and smaller, inside the visible world. */
  strike(viewer: Vector3, heading: number, distance: number): void {
    const near = Math.min(distance, 170), height = Math.min(230, (near * 900) / distance);
    const sin = Math.sin(heading), cos = Math.cos(heading);
    const foot = new Vector3(viewer.x + sin * near, viewer.y - 12, viewer.z + cos * near);
    const across = new Vector3(cos, 0, -sin);
    this.quads = 0;
    const width = near * 0.0042;
    this.fork(foot, across, (Math.random() - 0.5) * height * 0.35, height + 12, 0, -1, width, 26, 0);
    this.position.needsUpdate = true;
    this.bolt.geometry.setDrawRange(0, this.quads * 6);
    this.since = 0;
    this.strength = 0.35 + 0.65 * Math.exp(-distance / 900);
  }

  update(dt: number): void {
    this.since += dt;
    const t = this.since;
    // One hard flash, a dip, then a weaker one that dies away.
    const pulse = t < 0.09 ? 1 : t < 0.17 ? 0.15 : 0.75 * Math.exp(-(t - 0.17) * 6);
    this.flash = t > 1.2 ? 0 : pulse * this.strength;
    shared.uFlash.value = this.flash * CONFIG.weather.flash;
    this.bolt.visible = this.flash > 0.03;
    const glow = pulse * 5;
    this.material.color.setRGB(glow * 0.82, glow * 0.88, glow);
  }

  /** A jagged line from the cloud down, throwing off thinner ones. */
  private fork(foot: Vector3, across: Vector3, x: number, y: number, toX: number, toY: number, width: number, steps: number, depth: number): void {
    const drop = (y - Math.max(0, toY)) / steps;
    for (let i = 0; i < steps && this.quads < MOST; i++) {
      const left = steps - i;
      const nx = x + (toX - x) / left + (Math.random() - 0.5) * drop * 1.7, ny = y - drop * (0.7 + Math.random() * 0.6);
      const w = width * (1 - (0.6 * i) / steps);
      const at = this.quads++ * 4;
      [[x - w, y], [x + w, y], [nx - w, ny], [nx + w, ny]].forEach(([px, py], k) => this.position.setXYZ(at + k, foot.x + across.x * px, foot.y + py, foot.z + across.z * px));
      x = nx;
      y = ny;
      if (depth < 2 && Math.random() < 0.2) {
        const reach = y * (0.2 + Math.random() * 0.35);
        this.fork(foot, across, x, y, x + (Math.random() < 0.5 ? -1 : 1) * reach, y - reach, w * 0.5, Math.ceil(steps * 0.35), depth + 1);
      }
    }
  }
}
