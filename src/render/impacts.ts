import { Vector3 } from 'three';
import type { SwingImpact } from '../player/Player';
import type { Puffs } from './Puffs';
import { shared } from './uniforms';

const at = new Vector3(), drift = new Vector3();
const spread = (n: number) => (Math.random() - 0.5) * 2 * n;

/** Chips, dust and a shaken tree where an axe lands. */
export function showImpact(hit: SwingImpact, puffs: Puffs): void {
  const { point, target, heading } = hit;
  const material = target ? hit.material : 'snow';
  const back = { x: -Math.sin(heading), z: -Math.cos(heading) };

  if (material !== 'snow') {
    const color: [number, number, number] = material === 'wood' ? [0.72, 0.5, 0.29] : [0.5, 0.51, 0.54];
    for (let i = 0; i < 4 + 12 * hit.power; i++) {
      drift.set(back.x * (0.8 + Math.random()) + spread(1.5), 1.2 + Math.random() * 2, back.z * (0.8 + Math.random()) + spread(1.5));
      puffs.emit(point, drift, 0.55 + Math.random() * 0.4, 0.028 + Math.random() * 0.03, 1, color, 9);
    }
  }
  for (let i = 0; i < (material === 'snow' ? 12 : 4); i++) {
    drift.set(spread(1.2), 0.5 + Math.random() * 1.1, spread(1.2));
    puffs.emit(point, drift, 0.8, 0.2, 0.35);
  }

  if (target && hit.style === 'side') {
    shared.uHit.value.set(target.x, target.z, shared.uTime.value, hit.power);
    // Snow knocked loose from the branches sifts down.
    for (let i = 0; i < 26 * hit.power; i++) {
      at.set(target.x + spread(1.1), target.y + 1.6 + Math.random() * 3.2, target.z + spread(1.1));
      drift.set(spread(0.3), -0.3 - Math.random() * 0.5, spread(0.3));
      puffs.emit(at, drift, 1 + Math.random() * 0.7, 0.12 + Math.random() * 0.16, 0.4, undefined, 2.4);
    }
  }
}

/** Snow thrown up along the whole length of a fallen tree. */
export function showCrash(base: Vector3, dir: Vector3, length: number, heightAt: (x: number, z: number) => number, puffs: Puffs): void {
  const count = Math.min(150, 30 + length * 11);
  for (let i = 0; i < count; i++) {
    const along = (0.1 + 0.9 * Math.random()) * length, side = spread(1);
    const x = base.x + dir.x * along + dir.z * side, z = base.z + dir.z * along - dir.x * side;
    at.set(x, heightAt(x, z) + 0.1, z);
    drift.set(dir.z * side * 2.4 + spread(0.5), 0.6 + Math.random() * 2.2, -dir.x * side * 2.4 + spread(0.5));
    puffs.emit(at, drift, 1.1 + Math.random() * 1.3, 0.4 + Math.random() * 0.6, 0.34, undefined, 1.1);
  }
}

/** A blow landing on an animal: a puff of fur and snow. */
export function showStrike(point: Vector3, power: number, puffs: Puffs): void {
  for (let i = 0; i < 6 + 10 * power; i++) {
    drift.set(spread(1.6), 0.6 + Math.random() * 1.4, spread(1.6));
    puffs.emit(point, drift, 0.6 + Math.random() * 0.5, 0.05 + Math.random() * 0.06, 0.8, i % 3 ? [0.3, 0.28, 0.26] : [0.33, 0.05, 0.04], 5);
  }
}
