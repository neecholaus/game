import { Group, Object3D, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Carrier } from '../gear/Carrier';
import type { FirearmId } from '../gear/firearms';
import type { World } from '../world/World';

interface Thrown { object: Object3D; speed: Vector3; spin: Vector3; rest: boolean }
/** Half its thickness, lying on its side. */
const THICK: Partial<Record<FirearmId, number>> = { pistol: 0.009, ar15: 0.012, machinegun: 0.04 };

/** Old magazines, thrown down where he stood and left lying there. */
export class Magazines {
  readonly group = new Group();
  onLand: (at: Vector3, id: FirearmId, hard: boolean) => void = () => {};
  private thrown: (Thrown & { id: FirearmId })[] = [];
  private turn = new Quaternion();
  private flat = new Quaternion();
  private axis = new Vector3();

  /** Flung down and away to his right, where he is turned. */
  toss(id: FirearmId, from: Carrier, by: { readonly heading: number; readonly velocity?: Vector3 }): void {
    const held = from.magazineOf(id);
    if (!held) return;
    held.updateWorldMatrix(true, false);
    const object = held.clone();
    object.visible = true;
    // The rounds in it are spent.
    for (const part of [...object.children]) if (part.name === 'round') object.remove(part);
    held.matrixWorld.decompose(object.position, object.quaternion, object.scale);
    const { out, on, down } = CONFIG.magazines, h = by.heading, r = () => 0.85 + Math.random() * 0.3, side = -out * r(), ahead = on * r();
    const speed = new Vector3(Math.cos(h) * side + Math.sin(h) * ahead, -down * r(), -Math.sin(h) * side + Math.cos(h) * ahead);
    if (by.velocity) speed.addScaledVector(by.velocity, 0.7);
    this.group.add(object);
    this.thrown.push({ id, object, speed, rest: false, spin: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(9 + Math.random() * 6) });
    if (this.thrown.length > CONFIG.magazines.most) this.group.remove(this.thrown.shift()!.object);
  }

  clear(): void { this.thrown = []; this.group.clear(); }

  update(world: World, dt: number): void {
    for (const m of this.thrown) {
      if (m.rest) continue;
      const { position: at, quaternion } = m.object, spin = m.spin.length();
      m.speed.y -= 9.81 * dt;
      at.addScaledVector(m.speed, dt);
      quaternion.premultiply(this.turn.setFromAxisAngle(this.axis.copy(m.spin).divideScalar(spin), spin * dt));
      const thick = THICK[m.id] ?? 0.012, ground = world.heightAt(at.x, at.z) + thick;
      if (at.y > ground) continue;
      const hard = world.shelters.at(at.x, at.z) !== null, struck = -m.speed.y;
      at.y = ground;
      if (struck > 1.6) this.onLand(at, m.id, hard);
      if (hard && struck > 1) { m.speed.multiplyScalar(0.45); m.speed.y = struck * 0.3; m.spin.multiplyScalar(0.5); continue; }
      // On whichever of its flat sides is nearer the ground.
      m.rest = true;
      this.axis.set(1, 0, 0).applyQuaternion(quaternion);
      quaternion.premultiply(this.flat.setFromUnitVectors(this.axis, new Vector3(0, Math.sign(this.axis.y) || 1, 0)));
      // Snow takes the edge of it.
      if (!hard) at.y -= thick * 0.5;
    }
  }
}
