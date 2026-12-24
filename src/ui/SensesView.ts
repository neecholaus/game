import { BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, LineLoop, Vector3 } from 'three';
import type { Noise, Senses } from '../world/Senses';

/** Debug drawing: a ring where each noise reaches, and a line from everything that looks for him, red when it sees. */
export class SensesView {
  readonly group = new Group();
  private rings: { line: LineLoop<BufferGeometry, LineBasicMaterial>; left: number }[] = [];
  private looks = new Map<Vector3, { line: Line<BufferGeometry, LineBasicMaterial>; left: number }>();

  constructor(private senses: Senses, private heightAt: (x: number, z: number) => number) { this.group.visible = false; }

  get on(): boolean { return this.group.visible; }
  set on(on: boolean) {
    this.group.visible = on;
    this.senses.watch = on ? { noise: (n) => this.ring(n), look: (a, b, s) => this.look(a, b, s) } : null;
    if (!on) { for (const o of [...this.rings, ...this.looks.values()]) this.drop(o.line); this.rings = []; this.looks.clear(); }
  }

  private ring(n: Noise): void {
    const points = new Float32Array(97 * 3);
    for (let i = 0; i < 97; i++) { const a = (i / 96) * Math.PI * 2, x = n.x + Math.sin(a) * n.reach, z = n.z + Math.cos(a) * n.reach; points.set([x, this.heightAt(x, z) + 0.25, z], i * 3); }
    const line = new LineLoop(new BufferGeometry().setAttribute('position', new BufferAttribute(points, 3)), new LineBasicMaterial({ color: 0xffc14d, transparent: true, depthTest: false }));
    line.frustumCulled = false;
    this.group.add(line);
    this.rings.push({ line, left: 1.6 });
  }

  private look(from: Vector3, to: Vector3, seen: number): void {
    let l = this.looks.get(from);
    if (!l) {
      const line = new Line(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(6), 3)), new LineBasicMaterial({ transparent: true, depthTest: false }));
      line.frustumCulled = false;
      this.group.add(line);
      this.looks.set(from, (l = { line, left: 0 }));
    }
    l.left = 1;
    l.line.material.color.setRGB(1, 1 - seen, 1 - seen);
    l.line.material.opacity = 0.25 + 0.75 * seen;
    const at = l.line.geometry.getAttribute('position') as BufferAttribute;
    at.setXYZ(0, from.x, from.y + 1.4, from.z); at.setXYZ(1, to.x, to.y + 1.2, to.z);
    at.needsUpdate = true;
  }

  update(dt: number): void {
    if (!this.on) return;
    this.rings = this.rings.filter((r) => { r.left -= dt; r.line.material.opacity = Math.max(0, r.left / 1.6); if (r.left <= 0) this.drop(r.line); return r.left > 0; });
    for (const [key, l] of this.looks) if ((l.left -= dt) <= 0) { this.drop(l.line); this.looks.delete(key); }
  }

  private drop(line: Line<BufferGeometry, LineBasicMaterial>): void { this.group.remove(line); line.geometry.dispose(); line.material.dispose(); }
}
