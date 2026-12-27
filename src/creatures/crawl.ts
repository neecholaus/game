import { Vector3, type Object3D } from 'three';
import { damp, lerp, smoothstep } from '../core/math';
import { poseReach } from '../people/arms';
import type { Part } from '../people/limbs';
import type { Bones } from '../people/skeleton';

const TAU = Math.PI * 2, SIDES = ['L', 'R'] as const;
/** The part of a stroke, from 0 to 1, in which a hand holds the snow, and the part of that in which it hauls. */
const HELD = 0.6, FROM = 0.1, LONG = 0.46;
/** How hard a stroke pulls at this point of it: 0 to 1, and back. */
const pulls = (p: number) => { const k = (p - FROM) / LONG; return k > 0 && k < 1 ? (1 - Math.cos(k * TAU)) / 2 : 0; };

/** How one gets along with what it has left. `seconds` for a full round of strokes, and metres won by each. */
const WAYS = {
  both: { seconds: 1.4, stroke: 0.42 },
  one: { seconds: 1.75, stroke: 0.5 },
  legs: { seconds: 1.5, stroke: 0.3 },
  none: { seconds: 2, stroke: 0.17 },
};

export interface CrawlState { x: number; z: number; heading: number; /** It means to get somewhere. */ goes: boolean; heightAt(x: number, z: number): number }

/**
 * Dragging itself over the snow. A hand goes out, takes hold and stays exactly where it is while the body is hauled up
 * to it, so all the ground it wins comes from the arms. One arm does the work of two in longer, slower heaves; with none
 * it shoves with a leg, chin first, and with nothing at all it humps along.
 */
export class Crawl {
  private phase = Math.random();
  private hands = [{ at: new Vector3(), from: new Vector3(), held: false, set: false }, { at: new Vector3(), from: new Vector3(), held: false, set: false }];
  private hipLag = 0; private rollLag = 0;
  /** Metres a second that this moment of the stroke is worth. */
  pace = 0;
  /** How hard each arm hauls now, and how far the leg on each side is drawn up. */
  private pull = [0, 0];
  draw = [0, 0];
  private heave = 0;
  private aim = new Vector3(); private elbow = new Vector3();

  private has(lost: ReadonlySet<Part>, side: 'L' | 'R', what: 'fore' | 'arm' | 'shin' | 'thigh'): boolean { return !lost.has(`${what}${side}`); }

  /** Before the legs are placed: the body, and where the feet should go. */
  body(bones: Bones, lost: ReadonlySet<Part>, s: CrawlState, weight: number, dt: number, feet: { x: number; y: number; z: number; pitch: number }[]): void {
    const arms = SIDES.map((side) => this.has(lost, side, 'fore')), legs = SIDES.map((side) => this.has(lost, side, 'shin')), n = Number(arms[0]) + Number(arms[1]), shoves = legs[0] || legs[1];
    const way = n === 2 ? WAYS.both : n === 1 ? WAYS.one : shoves ? WAYS.legs : WAYS.none;
    if (s.goes) this.phase = (this.phase + dt / way.seconds) % 1;
    const at = (i: number) => (n === 2 && i ? (this.phase + 0.5) % 1 : this.phase);
    this.pull = arms.map((has, i) => (has && s.goes ? pulls(at(i)) : 0));
    this.heave = n ? 0 : s.goes ? pulls(this.phase) : 0;
    const share = n ? this.pull[0] + this.pull[1] : this.heave;
    this.pace = ((share * 2) / LONG) * (way.stroke / way.seconds) * (n && shoves ? 1.08 : 1);
    // Gathering itself just before a heave.
    const gather = n === 2 || !s.goes ? 0 : this.phase > 0.5 ? smoothstep(0.68, 0.98, this.phase) : 1 - smoothstep(0, 0.3, this.phase);
    const roll = this.pull[0] - this.pull[1], effort = Math.max(this.pull[0], this.pull[1], this.heave);
    this.rollLag = damp(this.rollLag, roll, 9, dt);
    this.hipLag = damp(this.hipLag, roll, 4.5, dt);
    const w = weight, one = n === 1 ? (arms[0] ? 1 : -1) : 0;
    // The chest comes up off the snow over the hand that hauls, and drops as it lets go. The hips only follow.
    bones.spine.rotation.x += w * (-0.16 - 0.16 * effort + (n ? 0 : 0.42 * gather));
    bones.chest.rotation.x += w * (-0.2 - 0.15 * effort + (n ? 0 : 0.2 * gather));
    bones.chest.rotation.y += w * (this.rollLag * 0.3 + one * 0.14);
    bones.chest.rotation.z += w * (-this.rollLag * 0.2 + one * 0.08);
    bones.spine.rotation.z += w * -this.rollLag * 0.13;
    bones.hips.rotation.y += w * this.hipLag * -0.24;
    bones.hips.rotation.z += w * this.hipLag * 0.22;
    bones.hips.position.z -= w * (n ? 0.02 : 0.02 + 0.13 * gather);
    bones.hips.position.y += w * 0.035 * effort;
    // Face to what it wants, jerked back by each haul; with no arms the chin digs in.
    bones.head.rotation.x = lerp(bones.head.rotation.x, n ? -0.62 - 0.2 * effort : -0.45 - 0.4 * this.heave + 0.3 * gather, w);
    bones.head.rotation.z += w * this.rollLag * -0.16;
    feet.forEach((f, i) => {
      const side = i ? -1 : 1;
      // A good leg draws up beside it while the arm across from it reaches, and shoves as that arm hauls.
      const p = n === 2 ? at(1 - i) : this.phase, up = legs[i] && s.goes ? smoothstep(0.6, 0.98, p) + (p < FROM + LONG ? 1 - smoothstep(FROM, FROM + LONG, p) : 0) : 0;
      this.draw[i] = damp(this.draw[i], up * (n ? 0.85 : 1), 14, dt);
      const d = this.draw[i];
      f.x = lerp(f.x, side * 0.13 + this.hipLag * 0.1 + side * 0.05 * d, w);
      f.y = lerp(f.y, 0.1 + 0.36 * d, w);
      f.z = lerp(f.z, 0.03 - 0.02 * d, w);
      f.pitch = lerp(f.pitch, 1.15 - 0.6 * d, w);
    });
  }

  /** After the legs are placed: knees out to the side, and stumps working at nothing. */
  legs(bones: Bones, lost: ReadonlySet<Part>, weight: number): void {
    SIDES.forEach((side, i) => {
      const thigh = bones[`thigh${side}`], out = i ? -1 : 1;
      if (this.has(lost, side, 'shin')) { if (this.draw[i] > 0.01) thigh.rotateOnAxis(this.aim.set(0, 1, 0), out * 1.25 * this.draw[i] * weight); }
      else if (this.has(lost, side, 'thigh')) thigh.rotation.x = lerp(thigh.rotation.x, 0.1 - 0.3 * Math.sin(this.phase * TAU * 2 + i * 2.2), weight);
    });
  }

  /** Last: hands out ahead, down, and holding on. `free` is how much of the arms is wanted for something else. */
  arms(bones: Bones, object: Object3D, lost: ReadonlySet<Part>, s: CrawlState, weight: number, free: number): void {
    const n = SIDES.filter((side) => this.has(lost, side, 'fore')).length, sin = Math.sin(s.heading), cos = Math.cos(s.heading), use = weight * (1 - free);
    object.updateWorldMatrix(true, true);
    SIDES.forEach((side, i) => {
      const out = i ? -1 : 1, arm = bones[`arm${side}`];
      if (!this.has(lost, side, 'arm')) return;
      if (!this.has(lost, side, 'fore')) {
        // What is left of it paddles along, reaching for snow it cannot touch.
        arm.rotation.set(lerp(arm.rotation.x, -2 - 0.55 * Math.sin(this.phase * TAU - 1), use), arm.rotation.y * (1 - use), lerp(arm.rotation.z, -out * 0.5, use));
        return;
      }
      const hand = this.hands[i], p = n === 2 && i ? (this.phase + 0.5) % 1 : this.phase;
      // Where the next hold is: well ahead of that shoulder, and with one arm nearly in front of its face.
      const ahead = this.aim.copy(arm.position).applyMatrix4(bones.chest.matrixWorld), wide = n === 1 ? -0.1 : 0.07, far = n === 1 ? 0.5 : 0.45;
      ahead.x += sin * far + cos * out * wide; ahead.z += cos * far - sin * out * wide;
      ahead.y = s.heightAt(ahead.x, ahead.z) + 0.045;
      if (!hand.set) { hand.set = true; hand.at.copy(ahead); }
      const held = p < HELD;
      if (held && !hand.held) hand.at.copy(ahead);
      if (!held && hand.held) hand.from.copy(hand.at);
      hand.held = held;
      let up = 0;
      if (!held) {
        const k = (p - HELD) / (1 - HELD), go = smoothstep(0, 1, Math.min(1, k * 1.15));
        // Flung forward low over the snow, and slapped down.
        hand.at.lerpVectors(hand.from, ahead, go); up = Math.sin(Math.PI * Math.min(1, k * 1.08)) ** 0.8;
        hand.at.y = Math.max(lerp(hand.from.y, ahead.y, go), s.heightAt(hand.at.x, hand.at.z) + 0.045) + up * 0.15;
      } else if (hand.at.distanceToSquared(ahead) > 1.4) hand.at.copy(ahead);
      // Its own chest is flat on the ground, so "up" is away from the way it faces.
      this.elbow.set(out * (0.9 - 0.25 * up), -0.35, -0.55 - 0.4 * up);
      poseReach(bones, side, bones.chest.worldToLocal(this.aim.copy(hand.at)), use, this.elbow);
      // Fingers hooked while it hauls, trailing as it swings.
      const wrist = bones[`hand${side}`].rotation;
      wrist.set(lerp(wrist.x, held ? -0.35 - 0.35 * this.pull[i] : 0.45, use), wrist.y * (1 - use), wrist.z * (1 - use));
    });
  }
  /** Forget where the hands were. */
  reset(): void { for (const h of this.hands) h.set = h.held = false; }
}
