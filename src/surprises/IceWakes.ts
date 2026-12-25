import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, damp, wrapAngle } from '../core/math';
import type { Rng } from '../core/random';
import type { Parts } from '../game/parts';
import type { NoiseKind } from '../world/Senses';
import type { Surprise } from './types';

/** A body seen through a hand's breadth of ice: dark, soft at the edges, two pale palms flat against the underside. */
function shape(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d')!, limb = (w: number, color: string, ...p: number[]) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  g.lineCap = g.lineJoin = 'round'; g.filter = 'blur(5px)';
  const dark = 'rgba(1,3,7,1)';
  limb(40, dark, 64, 88, 64, 138); limb(17, dark, 56, 140, 50, 190, 54, 238); limb(17, dark, 72, 140, 80, 186, 72, 232);
  limb(12, dark, 48, 80, 30, 58, 34, 26); limb(12, dark, 80, 80, 100, 62, 92, 30);
  g.fillStyle = dark; g.beginPath(); g.ellipse(64, 50, 15, 19, 0, 0, 7); g.fill();
  g.filter = 'blur(2.5px)'; g.fillStyle = 'rgba(196,212,214,0.95)';
  for (const [x, y] of [[34, 22], [92, 26]]) { g.beginPath(); g.ellipse(x, y, 6.5, 7.5, 0, 0, 7); g.fill(); for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(x + i * 3.4, y - 10 + Math.abs(i), 1.7, 5, i * 0.18, 0, 7); g.fill(); } }
  g.fillStyle = 'rgba(150,168,172,0.85)'; g.beginPath(); g.ellipse(64, 47, 8, 11, 0, 0, 7); g.fill();
  return new CanvasTexture(c);
}
interface Below { mesh: Mesh; x: number; z: number; heading: number; out: boolean; drift: number }

/** Those who went through the ice are still under it, and turn to follow him as he crosses. Running or firing brings them up. */
export class IceWakes implements Surprise {
  readonly id = 'ice';
  readonly object = new Group();
  private below: Below[] = [];
  private lake = -1;
  private time = 0;
  private done = false;
  /** How far they have been stirred, 0 to 1. At 1 the ice goes. */
  stir = 0;
  private next = 0;
  private map: CanvasTexture | null = null;

  enter(_: Parts, __: Rng, dealt: boolean): void { this.clear(); this.lake = -1; this.done = !dealt; this.stir = 0; }
  private clear(): void { for (const b of this.below) { b.mesh.removeFromParent(); (b.mesh.material as MeshBasicMaterial).dispose(); } this.below = []; }

  hear(g: Parts, kind: NoiseKind, x: number, z: number): void {
    if (!this.below.length || kind === 'walk' || kind === 'crawl' || kind === 'sneak') return;
    const reach = g.senses.carry(kind, x, z);
    for (const b of this.below) if (Math.hypot(b.x - x, b.z - z) < reach * 0.4) { this.stir += kind === 'run' ? 0.09 : reach > 90 ? 0.6 : 0.2; break; }
  }
  update(g: Parts, free: boolean, dt: number): boolean {
    if (this.done && !this.below.length) return false;
    const p = g.player.position, { gen } = g.world, at = gen.lakes.find((l) => Math.hypot(l.x - p.x, l.z - p.z) < l.radius * 1.2);
    if (!this.below.length) {
      if (!free || !at || this.lake === at.id || at.radius < 32 || Math.hypot(at.x - p.x, at.z - p.z) > at.radius * 0.72 || gen.sample(p.x, p.z).ice < 0.9) return false;
      this.lake = at.id;
      const way = Math.atan2(at.x - p.x, at.z - p.z);
      for (let i = 0; i < CONFIG.surprises.underIce; i++) {
        const a = way + (i / CONFIG.surprises.underIce) * 6.28, d = 6.5 + (i % 3) * 3, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
        if (gen.sample(x, z).ice < 0.9) continue;
        const mesh = new Mesh(new PlaneGeometry(1.2, 2.4).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: (this.map ??= shape()), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
        this.object.add(mesh);
        this.below.push({ mesh, x, z, heading: a, out: false, drift: Math.random() * 6 });
      }
      return this.below.length > 0;
    }
    if (!at) { this.clear(); return false; }
    this.stir = Math.max(0, this.stir - dt * 0.03);
    this.next -= dt;
    this.time += dt;
    for (const b of this.below) {
      const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), m = b.mesh.material as MeshBasicMaterial;
      if (!b.out) {
        // They come no nearer than a few steps, and keep pace.
        const pull = clamp((d - 3.2 - b.drift * 0.35) / 5, -0.4, 1) * (0.55 + this.stir * 1.6), x = b.x + (dx / d) * pull * dt, z = b.z + (dz / d) * pull * dt;
        if (gen.sample(x, z).ice > 0.9 && !this.below.some((o) => o !== b && Math.hypot(o.x - x, o.z - z) < 1.7)) { b.x = x; b.z = z; }
        b.heading = wrapAngle(b.heading + clamp(wrapAngle(Math.atan2(dx, dz) - b.heading), -dt * 0.8, dt * 0.8));
      }
      m.opacity = damp(m.opacity, b.out ? 0 : 0.78 + 0.2 * this.stir, 0.7, dt);
      b.mesh.position.set(b.x, g.world.heightAt(b.x, b.z) + 0.015, b.z);
      b.mesh.rotation.y = b.heading + Math.PI + Math.sin(this.time * 0.7 + b.drift) * 0.12;
    }
    if (this.stir < 0.5) return false;
    if (this.stir < 1) { if (this.next <= 0) { this.next = 1.6; g.playAt('ice', p, 0.8, 12); } return false; }
    const up = this.next <= 0 ? this.below.filter((b) => !b.out).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[1] ?? this.below.find((b) => !b.out) : undefined;
    if (!up) { if (this.below.every((b) => b.out && (b.mesh.material as MeshBasicMaterial).opacity < 0.02)) { this.clear(); this.done = true; } return false; }
    this.next = 2.2;
    up.out = true;
    g.playAt('ice', up, 1.4, 22); g.playAt('glass', up, 0.8, 16);
    const from = new Vector3(up.x, g.world.heightAt(up.x, up.z) + 0.05, up.z);
    for (let i = 0; i < 26; i++) g.puffs.emit(from, new Vector3((Math.random() - 0.5) * 3.4, 1.5 + Math.random() * 2.6, (Math.random() - 0.5) * 3.4), 0.8 + Math.random() * 0.5, 0.05 + Math.random() * 0.05, 0.85, [0.72, 0.84, 0.92], 9);
    g.zombies.rise(up, p);
    return false;
  }
  save() { return { lake: this.lake, done: this.done || this.stir >= 1 }; }
  load(s: { lake: number; done: boolean }): void { this.lake = s.lake; this.done = s.done === true; }
}
