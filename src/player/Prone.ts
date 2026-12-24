import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { LEG, type Rig } from '../people/skeleton';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), TURN = Math.PI * 2;
/** Metres per two pulls. Each leg pushes for half of it, so a planted foot stays where it is. */
export const CRAWL_CYCLE = 0.8;
/** How far behind the hip a foot is as it starts to push. */
const DRAWN = 0.4;
/** The hips' place behind the middle of him. */
const HIPS_BACK = -0.12;
/** Height of the hips lying flat, how much higher they ride crawling, and the further rise as each knee comes under. */
const HIPS = 0.135, RIDE = 0.06, HEAVE = 0.1;

export interface ProneState {
  /** 0 up to 1 flat down. */
  flat: number;
  speed: number; phase: number; breath: number;
  /** Where he looks from where his body points, in radians: left is positive, and pitch is up. */
  look: number; pitch: number;
  /** Hands taken up with a gun. */
  armed: boolean;
  /** Turned side-on behind a long gun, 0 to 1, which brings the left shoulder forward to reach along it. */
  bladed: number;
  torch: number;
  heightAt(x: number, z: number): number;
}

type Reach = (side: 'L' | 'R', target: Vector3, amount: number, elbow: Vector3) => void;

/**
 * Everything he does lying down. Crawling, one knee comes up beside him while the other leg pushes, and his body bends
 * from side to side with it. Lying still, his legs stay where they are and he follows his eyes round: first bending and
 * twisting, then over on to a hip, and at last on his back looking out past his boots.
 */
export class Prone {
  private move = 0;
  /** The look carried on past half a turn rather than jumping, and the chest and hips coming after it. */
  private eyes = 0; private ribs = 0; private pelvis = 0;
  private pitch = 0;
  private armed = 0; private bladed = 0;
  private hipsAt = new Quaternion(); private spineAt = new Quaternion(); private chestAt = new Quaternion();
  private a = new Quaternion(); private b = new Quaternion();
  private euler = new Euler();
  private foot = new Vector3(); private joint = new Vector3(); private axis = new Vector3();
  private hand = new Vector3(); private pole = new Vector3();

  constructor(private rig: Rig) {}

  /** 1 face down to -1 on his back. */
  get faceDown(): number { return Math.cos(roll(this.pelvis, 0.9, 2.9)); }

  /** An attitude in the body's own space: `bend` swings it left, `raise` lifts the head end, `over` rolls it to its left. */
  private lie(out: Quaternion, bend: number, raise: number, over: number): Quaternion {
    return out.setFromAxisAngle(Y, bend).multiply(this.a.setFromAxisAngle(X, -raise)).multiply(this.a.setFromAxisAngle(Z, over)).multiply(this.a.setFromAxisAngle(X, Math.PI / 2));
  }

  /** Hips, back and head. Goes before the legs and arms. */
  body(s: ProneState, dt: number): void {
    const { bones } = this.rig, { flat } = s;
    if (flat < 0.02) { this.eyes = this.ribs = this.pelvis = s.look; }
    this.move = damp(this.move, smoothstep(0.03, 0.3, s.speed), 7, dt);
    this.armed = damp(this.armed, s.armed ? 1 : 0, 8, dt);
    this.bladed = damp(this.bladed, s.armed ? s.bladed : 0, 7, dt);
    const gap = Math.atan2(Math.sin(s.look - this.eyes), Math.cos(s.look - this.eyes));
    const wanted = this.eyes + gap;
    this.eyes = damp(this.eyes, wanted, 16, dt);
    this.ribs = damp(this.ribs, wanted, 6.5, dt);
    this.pelvis = damp(this.pelvis, wanted, 3.8, dt);
    if (Math.abs(this.pelvis) > TURN && Math.abs(this.eyes) > TURN) { const back = Math.sign(this.eyes) * TURN; this.eyes -= back; this.ribs -= back; this.pelvis -= back; }
    this.pitch = damp(this.pitch, clamp(s.pitch, -0.7, 0.95), 14, dt);

    const { move, armed, ribs, pelvis } = this, beat = s.phase * TURN, wave = Math.cos(beat) * move, late = Math.cos(beat - 0.7) * move;
    const chestOver = roll(ribs, 0.45, 2.55), hipsOver = roll(pelvis, 0.9, 2.9), down = Math.cos(chestOver), side = Math.sin(chestOver) ** 2;
    // Propped up to look about, low on the move, half sitting on his back.
    const up = side * 0.55 + (down > 0 ? lerp(0.68, 0.42, move * (1 - armed)) : lerp(0.78, 0.92, armed)) * (1 - side) + Math.max(0, this.pitch) * 0.18 * down + s.breath * 0.012 + Math.abs(Math.sin(beat)) * 0.07 * move;
    // The knee that is up shortens that side: ribs bend towards it, and that hip comes off the snow.
    const bend = 0.6 * Math.sin(ribs) + 0.14 * Math.sin(2 * ribs) - late * 0.2 - this.bladed * 0.42 * Math.max(0, down);
    const hipBend = -0.1 * Math.sin(pelvis) + wave * 0.2;
    // His backside comes up as a knee slides in under it, tipping towards the other hip, and sinks as that leg pushes out.
    const heave = move * Math.max(0, Math.cos(hipsOver)) * (0.5 + 0.5 * Math.cos(2 * beat + 0.55)), ride = move * Math.max(0, Math.cos(hipsOver));
    const shoulders = chestOver + late * 0.3, seat = hipsOver - Math.cos(beat + 0.25) * move * 0.24;
    this.lie(this.hipsAt, hipBend, 0.04 - ride * 0.06 - heave * 0.24, seat);
    this.lie(this.spineAt, lerp(hipBend, bend, 0.5), up * 0.42 - ride * 0.08 - heave * 0.2, lerp(seat, shoulders, 0.5));
    this.lie(this.chestAt, bend, up, shoulders);

    const { hips, spine, chest, head } = bones, sink = Math.sin(Math.PI * flat) * 0.1;
    hips.position.set(
      lerp(hips.position.x, wave * 0.045, flat),
      lerp(hips.position.y, HIPS + ride * RIDE + heave * HEAVE + 0.05 * Math.sin(hipsOver) ** 2 + 0.025 * Math.max(0, -Math.cos(hipsOver)) , flat) - sink,
      lerp(hips.position.z, HIPS_BACK - Math.sin(beat * 2 + 0.55) * 0.03 * move, flat),
    );
    hips.quaternion.slerp(this.hipsAt, flat);
    spine.quaternion.slerp(this.b.copy(this.hipsAt).invert().multiply(this.spineAt), flat);
    chest.quaternion.slerp(this.b.copy(this.spineAt).invert().multiply(this.chestAt), flat);
    // His eyes stay on what he is looking at, as far as a neck will go.
    this.b.setFromAxisAngle(Y, this.eyes).multiply(this.a.setFromAxisAngle(X, -this.pitch * 0.85 + 0.06)).multiply(this.a.setFromAxisAngle(Z, -late * 0.05));
    this.b.premultiply(this.a.copy(this.chestAt).invert());
    const far = 2 * Math.acos(clamp(Math.abs(this.b.w)));
    if (far > 1.3) this.b.slerp(this.a.identity(), 1 - 1.3 / far);
    head.quaternion.slerp(this.b, flat);
  }

  legs(s: ProneState): void {
    const { bones } = this.rig, { move } = this, over = roll(this.pelvis, 0.9, 2.9), c = Math.cos(over), lean = Math.sin(over);
    const front = Math.max(0, c) ** 2, back = Math.max(0, -c) ** 2, side = lean * lean;
    for (const [name, sign, offset] of [['L', 1, 0.5], ['R', -1, 0]] as const) {
      // Left trailing a moment, drawn up quickly beside him, then straightened against the snow at just the speed he moves.
      const p = (s.phase + offset) % 1, pushing = p < 0.5, t = pushing ? p * 2 : smoothstep(0.3, 1, (p - 0.5) * 2), stroke = CRAWL_CYCLE / 2;
      const lift = pushing ? 0 : Math.sin(Math.PI * t) * move;
      const behind = lerp(sign > 0 ? 0.76 : 0.6, pushing ? DRAWN + stroke * t : DRAWN + stroke * (1 - t), move);
      const knee = this.kneel(bones[`thigh${name}`].position, sign, this.foot.set(sign * lerp(0.13, 0.15, move), 0.075 + lift * 0.04, HIPS_BACK - behind));
      // On his side the upper leg folds over in front to steady him; on his back his knees come up, one more than the other.
      const upper = sign * lean > 0, sideX = upper ? -0.95 : -0.22, sideKnee = upper ? 1.35 : 0.5, sideOut = upper ? -0.3 : 0.05, backX = sign > 0 ? -0.86 : -0.42, backKnee = sign > 0 ? 1.6 : 0.8;
      const rest = 1 - front, u = side / (rest || 1), v = back / (rest || 1);
      const set = (bone: 'thigh' | 'shin' | 'foot', to: Quaternion, x: number, y: number, z: number) => {
        // `to` is face down; the angles are for his side and his back.
        this.b.copy(to).slerp(this.a.setFromEuler(this.euler.set(x, y, z, 'ZYX')), rest);
        bones[`${bone}${name}`].quaternion.slerp(this.b, s.flat);
      };
      set('thigh', this.thighTo, u * sideX + v * backX, sign * v * 0.12, sign * (u * sideOut + v * 0.13));
      set('shin', this.bent.setFromAxisAngle(X, knee), u * sideKnee + v * backKnee, 0, 0);
      set('foot', this.bent.setFromAxisAngle(X, lerp(1, pushing ? lerp(0.35, 1, t) : 1, move)), u * 0.35 + v * (sign > 0 ? 0.55 : 0.15), sign * 0.15, 0);
      this.settle(name, s, 0.075 + lift * 0.05 * front + back * 0.02);
    }
  }

  private thighTo = new Quaternion(); private bent = new Quaternion();
  private basis = new Matrix4(); private long = new Vector3(); private fold = new Vector3(); private wide = new Vector3();
  /** Aim a thigh, face down, so the ankle reaches `ankle` with the knee out to the side and resting on the snow. Returns the bend of the knee. */
  private kneel(joint: Vector3, sign: number, ankle: Vector3): number {
    const { thigh, shin } = LEG, { hips } = this.rig.bones, hip = this.joint.copy(joint).applyQuaternion(this.hipsAt).add(hips.position), line = this.axis.copy(ankle).sub(hip);
    const dist = clamp(line.length(), 0.2, thigh + shin - 0.004);
    line.normalize();
    const along = (thigh ** 2 + dist ** 2 - shin ** 2) / (2 * dist), off = Math.sqrt(Math.max(0, thigh ** 2 - along ** 2));
    // Out and down from the line of the leg, by however much puts it on the ground.
    const over = hip.y + line.y * along - 0.085, dip = clamp(over / Math.max(off, 0.05), -0.4, 0.85);
    const out = this.wide.set(sign * Math.sqrt(1 - dip * dip), -dip, 0);
    out.addScaledVector(line, -out.dot(line)).normalize();
    const upper = this.long.copy(line).multiplyScalar(along).addScaledVector(out, off).normalize();
    const lower = this.fold.copy(line).multiplyScalar(dist).addScaledVector(upper, -thigh).normalize(), bend = Math.acos(clamp(upper.dot(lower), -1, 1));
    // The shin folds towards the back of the thigh.
    lower.addScaledVector(upper, -lower.dot(upper));
    if (lower.lengthSq() < 1e-6) lower.copy(out).negate();
    lower.normalize().negate();
    upper.negate();
    this.wide.crossVectors(upper, lower);
    this.thighTo.setFromRotationMatrix(this.basis.makeBasis(this.wide, upper, lower)).premultiply(this.a.copy(this.hipsAt).invert());
    return bend;
  }

  /** Swing a whole leg up or down from the hip until its ankle rests `clear` above the ground there. */
  private settle(name: 'L' | 'R', s: ProneState, clear: number): void {
    const { bones, object } = this.rig, thigh = bones[`thigh${name}`];
    object.updateWorldMatrix(true, false);
    bones.hips.updateWorldMatrix(false, true);
    for (let i = 0; i < 2; i++) {
      this.joint.setFromMatrixPosition(thigh.matrixWorld);
      this.foot.setFromMatrixPosition(bones[`foot${name}`].matrixWorld);
      const off = s.heightAt(this.foot.x, this.foot.z) + clear - this.foot.y, reach = this.foot.sub(this.joint);
      this.axis.crossVectors(reach, Y);
      if (this.axis.lengthSq() < 1e-4) return;
      const turn = clamp(off / Math.max(0.2, Math.hypot(reach.x, reach.z)), -0.45, 0.45) * s.flat;
      this.axis.normalize().applyQuaternion(this.a.setFromRotationMatrix(bones.hips.matrixWorld).invert());
      thigh.quaternion.premultiply(this.a.setFromAxisAngle(this.axis, turn));
      thigh.updateWorldMatrix(false, true);
    }
  }

  /** Forearms on the snow: hauling in turn, or propping him up whichever way he has rolled. */
  arms(s: ProneState, reach: Reach): void {
    const { bones, object } = this.rig, { move } = this, over = roll(this.ribs, 0.45, 2.55), c = Math.cos(over), lean = Math.sin(over), beat = s.phase * TURN;
    const front = Math.max(0, c) ** 2, back = Math.max(0, -c) ** 2, side = lean * lean, bend = 0.75 * Math.sin(this.ribs), way = Math.sign(lean) || 1;
    object.updateWorldMatrix(true, true);
    this.b.copy(this.chestAt).invert();
    for (const [name, sign, offset] of [['L', 1, 0], ['R', -1, Math.PI]] as const) {
      const a = beat + offset, lift = Math.max(0, -Math.sin(a)) * move, lit = name === 'L' ? s.torch : 0, upper = sign * lean > 0;
      // Face down, turned with the shoulders.
      const px = sign * lerp(0.14, 0.23, move), pz = 0.78 + saw(a) * (CRAWL_CYCLE / 4) * move, sin = Math.sin(bend), cos = Math.cos(bend);
      this.hand.set(px * cos + pz * sin, 0.055 + lift * 0.12, pz * cos - px * sin - 0.12).multiplyScalar(front);
      // On one side: the lower forearm props him and the upper hand is planted in front of his chest. On his back: both elbows under him.
      this.hand.x += side * way * (upper ? 0.4 : 0.3) - back * sign * 0.36;
      this.hand.y += side * 0.05 + back * 0.05;
      this.hand.z += side * (upper ? 0.2 : 0.44) + back * 0.12;
      this.hand.x += lit * sign * 0.14; this.hand.y += lit * 0.3;
      this.pole.set(0, -1, 0.15).multiplyScalar(back + (upper ? 0 : side));
      if (upper) this.pole.y += side * 0.4, this.pole.z -= side * 0.7;
      this.pole.applyQuaternion(this.b);
      this.pole.x += front * sign * 0.85; this.pole.y -= front * 0.45; this.pole.z += front * 0.35;
      reach(name, bones.chest.worldToLocal(object.localToWorld(this.hand)), s.flat, this.pole.normalize());
    }
  }
}

/** How far over he has rolled to look this far round: none until `from`, right on to his back by `to`, and on round the same way. */
function roll(look: number, from: number, to: number): number {
  const turns = Math.round(look / TURN) * TURN, rest = look - turns;
  return turns + Math.sign(rest) * Math.PI * smoothstep(from, to, Math.abs(rest));
}

/** 1 to -1 steadily through the first half of a turn, while a hand is down and hauling, and back quickly in the air. */
function saw(angle: number): number {
  const p = (((angle / TURN) % 1) + 1) % 1;
  return p < 0.5 ? 1 - 4 * p : lerp(-1, 1, smoothstep(0, 1, (p - 0.5) * 2));
}
