import { Group, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Severed } from '../people/limbs';
import type { World } from '../world/World';
import type { Blood } from './Blood';

const UP = new Vector3(0, 1, 0);
interface Piece extends Severed { v: Vector3; axis: Vector3; spin: number; resting: boolean; drip: number }

/** Pieces cut from bodies: thrown, tumbling, and left lying where they stop. */
export class Limbs {
  readonly group = new Group();
  private list: Piece[] = [];
  private turn = new Quaternion();
  private way = new Vector3();
  private flat = new Vector3();

  toss(piece: Severed, way: { x: number; z: number }, power: number): void {
    const any = () => Math.random() - 0.5, go = 1.6 + power * (1.2 + Math.random() * 1.2);
    this.list.push({ ...piece, v: new Vector3(way.x * go + any(), 1.7 + Math.random() * 1.5, way.z * go + any()), axis: new Vector3(any(), any(), any()).normalize(), spin: 6 + Math.random() * 9, resting: false, drip: 0 });
    this.group.add(piece.object);
    if (this.list.length > CONFIG.gore.pieces) this.group.remove(this.list.shift()!.object);
  }

  update(dt: number, world: World, blood: Blood): void {
    for (const p of this.list) {
      if (p.resting) continue;
      const { position, quaternion } = p.object;
      p.v.y -= 9.8 * dt;
      position.addScaledVector(p.v, dt);
      quaternion.premultiply(this.turn.setFromAxisAngle(p.axis, p.spin * dt));
      const floor = world.heightAt(position.x, position.z) + p.thick * 0.75;
      if ((p.drip -= dt) <= 0) { p.drip = 0.07; blood.stain(position.x, position.z, 0.05 + Math.random() * 0.09, world); }
      if (position.y > floor) continue;
      position.y = floor;
      if (p.v.y < -1.2) blood.stain(position.x, position.z, 0.2 + Math.random() * 0.12, world);
      // Snow takes most of it.
      p.v.set(p.v.x * 0.5, p.v.y < -1.2 ? -p.v.y * 0.26 : 0, p.v.z * 0.5);
      p.spin *= 0.35;
      this.way.copy(p.along).applyQuaternion(quaternion);
      this.flat.copy(this.way).addScaledVector(UP, -this.way.y);
      if (this.flat.lengthSq() < 1e-3) this.flat.set(1, 0, 0);
      this.turn.setFromUnitVectors(this.way, this.flat.normalize());
      quaternion.premultiply(this.turn.slerp(new Quaternion(), Math.exp(-14 * dt)));
      if (Math.hypot(p.v.x, p.v.y, p.v.z) < 0.12 && Math.abs(this.way.y) < 0.12) {
        p.resting = true;
        for (let i = 0; i < 4; i++) blood.stain(position.x + (Math.random() - 0.5) * 0.25, position.z + (Math.random() - 0.5) * 0.25, 0.14 + Math.random() * 0.2, world);
      }
    }
  }

  clear(): void { this.list = []; this.group.clear(); }
}
