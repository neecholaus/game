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
    for (let i = 0; i < 16; i++) {
      drift.set(back.x * (0.8 + Math.random()) + spread(1.5), 1.2 + Math.random() * 2, back.z * (0.8 + Math.random()) + spread(1.5));
      puffs.emit(point, drift, 0.55 + Math.random() * 0.4, 0.028 + Math.random() * 0.03, 1, color, 9);
    }
  }
  for (let i = 0; i < (material === 'snow' ? 12 : 4); i++) {
    drift.set(spread(1.2), 0.5 + Math.random() * 1.1, spread(1.2));
    puffs.emit(point, drift, 0.8, 0.2, 0.35);
  }

  if (target && hit.style === 'side') {
    shared.uHit.value.set(target.x, target.z, shared.uTime.value, 1);
    // Snow knocked loose from the branches sifts down.
    for (let i = 0; i < 26; i++) {
      at.set(target.x + spread(1.1), target.y + 1.6 + Math.random() * 3.2, target.z + spread(1.1));
      drift.set(spread(0.3), -0.3 - Math.random() * 0.5, spread(0.3));
      puffs.emit(at, drift, 1 + Math.random() * 0.7, 0.12 + Math.random() * 0.16, 0.4, undefined, 2.4);
    }
  }
}
