import { Group, Matrix4, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, lerp, smoothstep } from '../core/math';
import { createFlame, dropFlame, setFlame, type Flame } from '../render/flame';
import type { Puffs } from '../render/Puffs';
import { shared } from '../render/uniforms';
import type { Blaze, Fire } from './Fires';
import { PROPS } from './props/catalog';
import type { Mover } from './props/PropRenderer';
import { makeProp, type PropInstance } from './scatter';
import { TREES } from './Woodcutting';
import type { World } from './World';

interface Burning extends Blaze {
  tree: PropInstance;
  height: number;
  mover: Mover;
  flames: { mesh: Flame; from: number }[];
  /** 0 when it catches, 1 when it is out. */
  t: number;
  spread: boolean;
  smoke: number;
}

const UP = new Vector3(0, 1, 0);

/** Trees that a campfire has set alight. They burn from the bottom up and leave charcoal behind. */
export class Wildfire {
  readonly group = new Group();
  readonly list: Burning[] = [];
  onCatch: (at: Blaze) => void = () => {};
  private tick = 0;
  private at = new Vector3();
  private drift = new Vector3();

  constructor(private world: World) {}

  enter(world: World): void {
    for (const b of this.list) this.finish(b);
    this.list.length = 0;
    this.world = world;
  }

  /** How exposed a tree is to a fire of this heat, 0 to 1. Boughs count, not just the trunk. */
  private exposure(tree: PropInstance, x: number, z: number, heat: number, bulk: number): number {
    const boughs = (PROPS[tree.kind].canopy ?? 0) * 0.7 * tree.scale;
    const gap = Math.hypot(tree.x - x, tree.z - z) - boughs;
    return clamp(1 - Math.max(0, gap) / (0.4 + CONFIG.wildfire.reach * heat * bulk)) * heat;
  }

  private treesNear(x: number, z: number, reach: number): PropInstance[] {
    return this.world.propsNear(x, z, reach).filter((p) => TREES[p.kind]);
  }

  /** Whether a roaring fire here could light a tree. */
  risky(x: number, z: number, bulk = 1): boolean { return this.treesNear(x, z, 4 + 2.5 * bulk).some((t) => this.exposure(t, x, z, 1, bulk) > 0.05); }

  /** Burning fuel right against a tree lights it far more readily than a campfire near by. */
  lick(x: number, z: number, chance: number): void { for (const t of this.treesNear(x, z, 4.5)) if (this.exposure(t, x, z, 1, 0.35) > 0.3 && Math.random() < chance) this.ignite(t); }

  /** How far out from the trunk a burning tree will burn whoever stands there. */
  private reach(b: Burning): number { return b.tree.radius + 0.7 + (PROPS[b.tree.kind].canopy ?? 0) * b.tree.scale * 0.55; }
  /** How hard a burning tree bites here, 0 to 1. */
  burnsAt(x: number, z: number): number {
    return this.list.reduce((most, b) => Math.max(most, b.heat * smoothstep(1, 0.7, Math.hypot(b.x - x, b.z - z) / this.reach(b))), 0);
  }
  /** Those wolves can see burning, with the flames standing well out from the trunk. */
  get frightening(): readonly { x: number; z: number }[] { return this.list.filter((b) => b.heat > 0.15); }

  ignite(tree: PropInstance): void {
    if (this.list.length >= CONFIG.wildfire.mostAtOnce) return;
    const shape = TREES[tree.kind]!, height = shape.height * tree.scale;
    const mover = this.world.mover(tree.kind, tree.variant);
    mover.thaw.value = tree.bare ?? 0;
    mover.mesh.setMatrixAt(0, new Matrix4().compose(this.at.set(tree.x, tree.y, tree.z), new Quaternion().setFromAxisAngle(UP, tree.rotation), this.drift.setScalar(tree.scale)));
    this.group.add(mover.mesh);
    // The charred trunk waits inside the tree, and shows as the rest burns away.
    this.world.remove(tree);
    const thick = (shape.trunk / 0.15) * tree.scale * 0.8;
    this.world.add(makeProp('charred', tree.x, tree.y, tree.z, { rotation: tree.rotation, variant: tree.variant % 2, radius: tree.radius, stretch: [thick, height * 0.34, thick] }));

    const boughs = (PROPS[tree.kind].canopy ?? 1) * tree.scale;
    // Separate licks wind up round the tree, narrowing with it.
    const count = height > 4 ? 9 : 5;
    const flames = Array.from({ length: count }, (_, i) => {
      const k = i / (count - 1), up = k * 0.8, out = boughs * (1 - k) * 0.55, a = i * 2.4 + tree.rotation;
      const mesh = createFlame(lerp(0.95, 0.5, k) * boughs + 0.5, height * 0.2 + 0.9, boughs * lerp(0.6, 0.15, k), 1);
      mesh.position.set(tree.x + Math.cos(a) * out, tree.y + height * up, tree.z + Math.sin(a) * out);
      this.group.add(mesh);
      return { mesh, from: 0.02 + k * 0.17 };
    });
    const b: Burning = { x: tree.x, y: tree.y, z: tree.z, heat: 0, power: clamp(0.8 + height * 0.17, 1, 2.6), tree, height, mover, flames, t: 0, spread: false, smoke: 0 };
    this.list.push(b);
    this.onCatch(b);
  }

  update(fires: Fire[], puffs: Puffs, dt: number): void {
    this.tick += dt;
    if (this.tick > 0.5) {
      for (const f of fires) {
        if (f.stove) continue;
        if (f.heat < 0.2) continue;
        for (const tree of this.treesNear(f.x, f.z, 4 + 2.5 * f.bulk)) {
          if (Math.random() < this.exposure(tree, f.x, f.z, f.heat, f.bulk) ** 2 * CONFIG.wildfire.catching * this.tick) this.ignite(tree);
        }
      }
      this.tick = 0;
    }

    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.t += dt / (CONFIG.wildfire.burnSeconds * lerp(0.6, 1.1, clamp(b.height / 12)));
      b.heat = smoothstep(0, 0.2, b.t) * (1 - smoothstep(0.65, 1, b.t));
      for (const { mesh, from } of b.flames) setFlame(mesh, smoothstep(from, from + 0.14, b.t) * (1 - smoothstep(0.55 + (0.2 - from), 0.98, b.t)));
      b.mover.char.value = smoothstep(0.06, 0.42, b.t);
      b.mover.wither.value = smoothstep(0.3, 0.92, b.t);
      this.smoke(b, puffs, dt);
      if (!b.spread && b.t > 0.35) {
        b.spread = true;
        const reach = (PROPS[b.tree.kind].canopy ?? 0) * b.tree.scale;
        for (const near of this.treesNear(b.x, b.z, reach + 3.5)) {
          const gap = Math.hypot(near.x - b.x, near.z - b.z) - (reach + (PROPS[near.kind].canopy ?? 0) * near.scale) * 0.8;
          if (gap < 0.4 && Math.random() < CONFIG.wildfire.spread) this.ignite(near);
        }
      }
      if (b.t < 1) continue;
      this.list.splice(i, 1);
      this.finish(b);
    }
  }

  private smoke(b: Burning, puffs: Puffs, dt: number): void {
    b.smoke -= dt;
    if (b.smoke > 0) return;
    b.smoke = 0.13;
    const top = b.height * lerp(0.5, 1, Math.min(b.heat * 1.3, 1 - b.mover.wither.value * 0.6));
    this.at.set(b.x + (Math.random() - 0.5) * 0.8, b.y + top, b.z + (Math.random() - 0.5) * 0.8);
    this.drift.set(shared.uWind.value * 0.8 + Math.random() * 0.5, 2.4 + Math.random() * 1.6, 0.4);
    puffs.emit(this.at, this.drift, 3.6, 1.1, 0.2, [0.09, 0.085, 0.085], -0.1);
    if (Math.random() > b.heat) return;
    this.at.y = b.y + Math.random() * top;
    this.drift.set((Math.random() - 0.3) * 2.4, 2.5 + Math.random() * 3, (Math.random() - 0.5) * 2.4);
    puffs.emit(this.at, this.drift, 1.6, 0.03, 1, [5, 1.7, 0.35], 0.5);
  }

  /** Clear the flames and leave charcoal round the trunk. */
  private finish(b: Burning): void {
    this.group.remove(b.mover.mesh);
    b.mover.mesh.dispose();
    for (const { mesh } of b.flames) dropFlame(mesh);
    const lumps = clamp(Math.round(b.height / 3), 1, 4);
    for (let i = 0; i < lumps; i++) {
      const a = (i / lumps) * 6.28 + Math.random(), r = b.tree.radius + 0.35 + Math.random() * 0.5;
      const x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r;
      this.world.add(makeProp('charcoal', x, this.world.heightAt(x, z), z, { rotation: Math.random() * 6, variant: i % 2, scale: 0.9 + Math.random() * 0.5 }));
    }
  }
}
