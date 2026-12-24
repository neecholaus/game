import { Quaternion, Vector3, type Object3D } from 'three';
import { CONFIG } from '../config';
import type { Bones, JointName } from './skeleton';

/** Where on a body a blow can be felt. */
export type Spot = 'head' | 'chest' | 'belly' | `${'arm' | 'fore' | 'thigh' | 'shin'}${'L' | 'R'}`;

/** Each spot runs from one joint to another, so thick. The head runs up from the neck. */
const RUNS: Record<Spot, [JointName, JointName | null, number]> = {
  head: ['head', null, 0.12], chest: ['chest', 'head', 0.17], belly: ['hips', 'chest', 0.16],
  armL: ['armL', 'foreL', 0.065], armR: ['armR', 'foreR', 0.065], foreL: ['foreL', 'handL', 0.06], foreR: ['foreR', 'handR', 0.06],
  thighL: ['thighL', 'shinL', 0.09], thighR: ['thighR', 'shinR', 0.09], shinL: ['shinL', 'footL', 0.07], shinR: ['shinR', 'footR', 0.07],
};
const SPOTS = Object.keys(RUNS) as Spot[];
const TORSO: JointName[] = ['spine', 'chest', 'head'];
const LIMBS: JointName[] = ['armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR'];
/** Slack enough to swing past and back again before it settles. */
const STIFF = 170, LOOSE = 9.5;
/** As far as each joint will go, in radians. */
const FURTHEST: Partial<Record<JointName, number>> = { head: 0.9, chest: 0.6, spine: 0.36 };

class Spring {
  constructor(private most = 1.3) {}
  readonly at = new Vector3();
  readonly speed = new Vector3();
  update(h: number): void {
    this.speed.addScaledVector(this.at, -STIFF * h).multiplyScalar(Math.max(0, 1 - LOOSE * h));
    this.at.addScaledVector(this.speed, h).clampLength(0, this.most);
  }
}

/** The part of a body that was struck, snapped the way the blow was going and springing back. Add it on top of any pose. */
export class Flinch {
  private joints = new Map<JointName, Spring>();
  /** The hips, driven back or dropping as a leg goes from under them. */
  private hips = new Spring(0.24);
  private a = new Vector3(); private b = new Vector3(); private turn = new Quaternion(); private over = new Quaternion();

  /** The spot on a body nearest to the line a shot took. All in the world. */
  static nearest(bones: Bones, at: Vector3, from: Vector3, lost: ReadonlySet<string>): Spot {
    const line = at.clone().sub(from).normalize(), p = new Vector3(), q = new Vector3();
    let best: Spot = 'chest', least = Infinity;
    for (const spot of SPOTS) {
      if (lost.has(spot)) continue;
      const [start, end, thick] = RUNS[spot];
      bones[start].getWorldPosition(p);
      if (end) bones[end].getWorldPosition(q); else bones.head.localToWorld(q.set(0, 0.2, 0.02));
      for (let i = 0; i <= 6; i++) {
        const c = p.clone().lerp(q, i / 6).sub(at), off = c.addScaledVector(line, -c.dot(line)).length() - thick;
        if (off < least) { least = off; best = spot; }
      }
    }
    return best;
  }

  /** `way` is the blow's direction and `at` where it landed, in the world. `holding` keeps the hands on what is in them. */
  hit(object: Object3D, bones: Bones, spot: Spot, way: { x: number; z: number }, at: Vector3, power: number, holding = false): void {
    object.updateWorldMatrix(true, true);
    const back = object.getWorldQuaternion(new Quaternion()).invert(), push = new Vector3(way.x, 0, way.z).normalize();
    // Lying down, a blow mostly comes along the body, so it lifts whatever it hits.
    if (new Vector3(0, 1, 0).applyQuaternion(back).y < 0.5) push.setY(0.8).normalize();
    push.applyQuaternion(back);
    const force = CONFIG.gore.flinch * Math.min(1.35, 0.5 + 0.55 * power) * 28;
    const place = (name: JointName) => object.worldToLocal(bones[name].getWorldPosition(new Vector3()));
    /** Turn a joint so that whatever lies `out` from it goes with the blow. */
    const swing = (name: JointName, out: Vector3, much: number) => {
      let s = this.joints.get(name);
      if (!s) this.joints.set(name, (s = new Spring(FURTHEST[name])));
      s.speed.addScaledVector(out.clone().normalize().cross(push), much * force);
    };
    // Whatever hits him, his knees give a little.
    this.hips.speed.y -= 0.05 * force;
    const run = (name: Spot) => { const [start, end] = RUNS[name]; return end ? place(end).sub(place(start)) : new Vector3(0, 1, 0); };
    const side = spot.slice(-1) as 'L' | 'R', struck = object.worldToLocal(at.clone());
    if (spot === 'head') { swing('head', run('head'), 1.15); swing('chest', run('chest'), 0.34); this.flail(swing, run, holding, 0.45); }
    else if (spot === 'chest') {
      // Off to one side, it turns him as well as driving him back.
      const chest = place('chest'), out = run('chest').normalize().multiplyScalar(0.2), aside = struck.sub(chest);
      aside.addScaledVector(out, -aside.dot(out) / out.lengthSq());
      out.addScaledVector(aside, 1.7);
      swing('chest', out, 0.62); swing('spine', out, 0.3); swing('head', run('chest'), -0.5);
      this.flail(swing, run, holding, 0.7);
    } else if (spot === 'belly') {
      // He folds over it.
      swing('spine', run('belly'), -0.5); swing('chest', run('chest'), -0.3); swing('head', run('chest'), -0.25);
      this.hips.speed.addScaledVector(push, 0.13 * force);
    } else if (spot.startsWith('arm') || spot.startsWith('fore')) {
      swing('chest', place(`arm${side}`).sub(place('chest')), holding ? 0.75 : 0.42);
      if (holding) swing('head', run('chest'), -0.3);
      else if (spot.startsWith('fore')) { swing(`fore${side}`, run(`fore${side}`), 1); swing(`arm${side}`, run(`arm${side}`), 0.75); }
      else { swing(`arm${side}`, run(`arm${side}`), 1.15); swing(`fore${side}`, run(`fore${side}`), -0.45); }
    } else {
      const thigh = spot.startsWith('thigh');
      swing(`thigh${side}`, run(`thigh${side}`), thigh ? 0.8 : 0.5); swing(`shin${side}`, run(`shin${side}`), thigh ? 0.25 : 0.8);
      // The leg goes and the rest of him pitches over it.
      swing('spine', run('belly'), -0.35);
      this.hips.speed.addScaledVector(new Vector3(0, -1, 0), 0.12 * force);
    }
  }

  /** Loose arms are left behind as the body goes, then swing through after it. */
  private flail(swing: (name: JointName, out: Vector3, much: number) => void, run: (name: Spot) => Vector3, holding: boolean, much: number): void {
    if (!holding) for (const s of ['L', 'R'] as const) { swing(`arm${s}`, run(`arm${s}`), -much * (0.7 + Math.random() * 0.6)); swing(`fore${s}`, run(`fore${s}`), -much * 0.6 * Math.random()); }
  }

  update(dt: number): void {
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.hips.update(h);
      for (const s of this.joints.values()) s.update(h);
    }
  }

  /** Before the legs are placed. */
  body(bones: Bones): void { bones.hips.position.add(this.hips.at); this.add(bones, TORSO); }
  /** After everything else has been. */
  limbs(bones: Bones): void { this.add(bones, LIMBS); }

  private add(bones: Bones, names: JointName[]): void {
    for (const name of names) {
      const s = this.joints.get(name), much = s?.at.length() ?? 0;
      if (!s || much < 0.004) continue;
      // Kept in the body's own space, so brought into that of whatever the joint hangs from.
      this.turn.identity();
      for (let up = bones[name].parent; up && (up as { isBone?: boolean }).isBone; up = up.parent) this.turn.premultiply(up.quaternion);
      this.a.copy(s.at).divideScalar(much); this.b.copy(this.a).applyQuaternion(this.turn.invert());
      bones[name].quaternion.premultiply(this.over.setFromAxisAngle(this.b, much));
    }
  }
}
