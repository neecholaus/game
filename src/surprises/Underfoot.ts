import { Color, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, BufferAttribute, CircleGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config';
import { smoothstep } from '../core/math';
import type { Zombie } from '../creatures/Zombies';
import type { Parts } from '../game/parts';

const MOST = 4; // broken places kept at once

/** Where the ground has been broken from below: a dark hole with clods of frozen earth and snow thrown up round it. */
export function brokenGround(): Mesh {
  const paint = (g: CircleGeometry | IcosahedronGeometry, c: Color) => { const flat = g.index ? g.toNonIndexed() : g, n = flat.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); flat.setAttribute('color', new BufferAttribute(a, 3)); return flat; };
  const parts = [paint(new CircleGeometry(0.31, 14).rotateX(-Math.PI / 2).translate(0, 0.03, 0), new Color(0x0d0a08))];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * 6.28 + Math.random() * 0.2, d = 0.27 + Math.random() * 0.16 + (i % 5 === 0 ? 0.22 : 0), r = 0.022 + Math.random() ** 2 * 0.055;
    parts.push(paint(new IcosahedronGeometry(r, 0).scale(1.2, 0.75, 1).rotateY(a * 3).translate(Math.sin(a) * d, 0.02 + Math.random() * 0.05, Math.cos(a) * d), new Color(i % 5 ? 0x4a3b2e : 0x8d949c).multiplyScalar(0.8 + Math.random() * 0.4)));
  }
  const mesh = new Mesh(mergeGeometries(parts)!, new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  mesh.receiveShadow = true;
  return mesh;
}

/** Now and then, out in the open, hands come up out of the ground and catch his foot, and while he gets his balance back the rest of it follows. */
export class Underfoot {
  readonly group = new Group();
  private holes: { mesh: Mesh; age: number }[] = [];
  private wait = 0;
  private walked = 0;
  private from = new Vector3();
  private way = new Vector3();
  private last: Zombie | null = null;
  private crumbs = 0;

  constructor(private g: Parts) {}

  enter(): void { for (const h of this.holes) { h.mesh.removeFromParent(); h.mesh.geometry.dispose(); (h.mesh.material as MeshStandardMaterial).dispose(); } this.holes = []; this.wait = CONFIG.underfoot.first; this.walked = 0; this.last = null; }

  /** Open ground, with nothing built, wet, steep or growing close by. */
  private open(x: number, z: number): boolean {
    const { world } = this.g, { gen } = world, s = gen.sample(x, z), { clear, steep } = CONFIG.underfoot;
    if (s.waterDepth > 0 || s.ice > 0 || s.road > 0.05 || gen.crags?.near(x, z, 6) || world.shelters.near(x, z, 14)) return false;
    if (Math.max(Math.abs(gen.sample(x + 1.5, z).height - gen.sample(x - 1.5, z).height), Math.abs(gen.sample(x, z + 1.5).height - gen.sample(x, z - 1.5).height)) / 3 > steep) return false;
    return !world.propsNear(x, z, clear).some((p) => p.radius > 0);
  }

  update(dt: number): void {
    const { player: p, zombies } = this.g, c = CONFIG.underfoot;
    for (const h of this.holes) { h.age += dt; h.mesh.scale.setScalar(Math.max(0.01, smoothstep(0, 0.16, h.age))); }
    this.follow(dt);
    this.wait = Math.max(0, this.wait - dt);
    if (!c.enabled) return;
    const pace = Math.hypot(p.velocity.x, p.velocity.z);
    if (this.wait > 0 || pace < 0.7 || p.mount || p.prone || p.airborne || p.busy || p.grabbed || p.down || p.carrying) return;
    // The dice are thrown once every few steps.
    if ((this.walked += pace * dt) < 10) return;
    this.walked = 0;
    if (Math.random() > c.chance / 10) return;
    const holds = Math.random() < c.holds, ahead = holds ? 0.5 : -0.1, x = p.position.x + (p.velocity.x / pace) * ahead, z = p.position.z + (p.velocity.z / pace) * ahead;
    if (!this.open(x, z) || zombies.near(p.position, 14, 14)) return;
    this.grab(x, z, holds);
  }

  /** Up they come, just here. */
  grab(x: number, z: number, holds = false): Zombie | null {
    const { g } = this, up = g.zombies.unearth({ x, z }, g.player.position, holds);
    if (!up) return null;
    this.wait = CONFIG.underfoot.apart;
    this.last = up;
    const mesh = this.holes.length >= MOST ? this.holes.shift()!.mesh : brokenGround(), y = g.world.heightAt(x, z), e = 0.4;
    mesh.position.set(x, y, z);
    mesh.quaternion.setFromUnitVectors(this.way.set(0, 1, 0), this.from.set(g.world.heightAt(x - e, z) - g.world.heightAt(x + e, z), 2 * e, g.world.heightAt(x, z - e) - g.world.heightAt(x, z + e)).normalize());
    this.group.add(mesh);
    this.holes.push({ mesh, age: 0 });
    this.burst(up, 30, 1);
    g.playAt('thump', up.position, 1.2, 14); g.playAt('thud', up.position, 1, 12);
    g.sound.play('effort', CONFIG.grunts.loud * 1.2);
    if (!holds) g.player.stagger();
    g.rig.kick(holds ? 1.6 : 0.9);
    return up;
  }
  /** More comes loose as it works its way out. */
  private follow(dt: number): void {
    const z = this.last;
    if (!z) return;
    if (!z.alive || z.sunk <= 0) { this.last = null; return; }
    if ((this.crumbs -= dt) > 0) return;
    this.crumbs = 0.22 + Math.random() * 0.2;
    this.burst(z, z.grips ? 3 : 8, 0.5);
    if (!z.grips) this.g.playAt('thud', z.position, 0.35, 8);
  }
  private burst(z: Zombie, count: number, hard: number): void {
    // Dust where there is grass, snow where there is snow.
    const bare = this.g.world.gen.sample(z.position.x, z.position.z).bare > 0.4;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.28, d = 0.15 + Math.random() * 0.25, earth = Math.random() < 0.6, v = hard * (0.6 + Math.random() * 1.6);
      this.g.puffs.emit(this.from.set(z.position.x + Math.sin(a) * d, z.position.y + 0.06, z.position.z + Math.cos(a) * d), this.way.set(Math.sin(a) * v, hard * (1.4 + Math.random() * 2.6), Math.cos(a) * v), 0.7 + Math.random() * 0.5, earth ? 0.05 + Math.random() * 0.06 : 0.22, earth ? 0.95 : 0.4, earth ? [0.09, 0.065, 0.045] : bare ? [0.2, 0.17, 0.13] : undefined, earth ? 9 : 4);
    }
  }
}
