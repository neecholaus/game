import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { damp, lerp, smoothstep } from '../core/math';
import type { AxeSwing } from '../player/AxeSwing';
import { AR15 } from './ar15Model';
import { GEAR } from './gear';
import type { Bones } from '../people/skeleton';
import type { FirearmId, Guns } from './firearms';
import { AxeHold, between, LongGunHold, mix, PistolHold } from './holds';
import type { Loadout } from './Loadout';
import { MACHINEGUN } from './machinegunModel';
import { createHolster, PISTOL, seatMagazine } from './pistolModel';
import type { SelfLoader } from './SelfLoader';
import { createShell, createWornSling, SHOTGUN } from './shotgunModel';
import { pointing, standing } from './frames';
import type { Body, GearId, Hold, Pose } from './types';

const IDS = Object.keys(GEAR) as GearId[];
/** How far everything on the back moves out to clear a backpack. */
const OVER_PACK = 0.215;

/** Puts every piece of gear where it belongs on the body: on the back, in the hands, or on its way between. */
/** Where things go in a roll, in the chest's space. */
const TUCK = { hand: new Vector3(-0.13, -0.17, 0.2), along: new Vector3(0.8, 0.58, 0.1).normalize(), up: new Vector3(-0.1, 0, 1), out: new Vector3(0, 0, 1), elbow: new Vector3(-0.8, -0.7, 0), other: new Vector3(0.8, -0.7, 0.1) };

export class Carrier {
  private shotgun: LongGunHold;
  private ar15: LongGunHold;
  private machinegun: LongGunHold;
  private pistol: PistolHold;
  private holster = createHolster();
  private toChest = new Matrix4();
  private beltTurn = new Quaternion();
  private models = {} as Record<GearId, Object3D>;
  private holds: Record<GearId, Hold>;
  private sling = createWornSling();
  private shell = createShell();
  private pack = 0;

  constructor(private bones: Bones, swing: AxeSwing, private guns: Guns, private loadout: Loadout) {
    const { chest } = bones;
    this.shotgun = new LongGunHold(guns.shotgun, SHOTGUN);
    this.ar15 = new LongGunHold(guns.ar15, AR15, 0.4);
    this.machinegun = new LongGunHold(guns.machinegun, MACHINEGUN, 0.35);
    this.pistol = new PistolHold(guns.pistol as SelfLoader);
    this.holds = { axe: new AxeHold(swing), shotgun: this.shotgun, pistol: this.pistol, ar15: this.ar15, machinegun: this.machinegun };
    for (const id of IDS) {
      this.models[id] = GEAR[id].create();
      this.models[id].visible = false;
      chest.add(this.models[id]);
    }
    chest.add(this.sling, this.shell);
    const { at, turn } = GEAR.pistol.slung;
    this.holster.position.copy(at);
    this.holster.quaternion.copy(turn);
    bones.hips.add(this.holster);
  }

  /** How far whatever gun is out is raised. */
  set raise(raise: number) { for (const id of IDS) if (this.holds[id].raise !== undefined) this.holds[id].raise = id === this.loadout.inHand ? raise : 0; }
  get kick(): number { return (this.loadout.inHand && this.holds[this.loadout.inHand].kick) || 0; }

  /** How far he has turned to loading what he holds, and each knock of it. */
  get loading(): number { return (this.loadout.inHand && this.holds[this.loadout.inHand].loading) || 0; }
  get jolt(): number { return (this.loadout.inHand && this.holds[this.loadout.inHand].jolt) || 0; }
  /** The magazine on a gun of his, if it has one. */
  magazineOf(id: FirearmId): Object3D | undefined { return this.models[id].getObjectByName('magazine'); }

  /** Reaching back for something turns the shoulders: how much, from 0 to 1. */
  get reachBack(): number { return this.loadout.inHand && !GEAR[this.loadout.inHand].slung.belt && this.loadout.drawn < 1 ? Math.sin(Math.PI * Math.min(1, this.loadout.drawn / 0.85)) : 0; }

  /** Take the silencers off: only the player has them. */
  plain(): void { for (const id of ['pistol', 'ar15'] as const) this.models[id].getObjectByName('silencer')!.visible = false; }

  /** Nothing left on him to show. */
  hide(): void { for (const id of IDS) this.models[id].visible = false; this.sling.visible = this.shell.visible = this.holster.visible = false; }

  /** Take what is slung on his back out of the picture, when the camera looks past it along a gun. Lasts until the next `update`. */
  clearBack(): void {
    for (const id of IDS) if (id !== this.loadout.inHand && !GEAR[id].slung.belt) this.models[id].visible = false;
    this.sling.visible = false;
  }

  /** A place on a model, in the world. */
  place(id: GearId, on: Vector3, out = new Vector3()): Vector3 {
    this.models[id].updateWorldMatrix(true, false);
    return this.models[id].localToWorld(out.copy(on));
  }

  /** Hugged slantwise across his chest while he goes over. One pose does for everything, being about where the grip is and which way the thing is long. */
  private clutch(id: GearId, pose: Pose, { arms, tucked, leftBusy }: Body): void {
    const { grip, twoHanded, tall } = GEAR[id], across = TUCK.along;
    const turn = tall ? standing(across, TUCK.out) : pointing(across, TUCK.up), at = TUCK.hand.clone().sub(grip.clone().applyQuaternion(turn));
    pose.at = pose.at.clone().lerp(at, tucked);
    pose.turn = pose.turn.clone().slerp(turn, tucked);
    arms.reach('R', grip.clone().applyQuaternion(pose.turn).add(pose.at), tucked, TUCK.elbow);
    if (twoHanded) arms.reach('L', TUCK.hand.clone().addScaledVector(across, 0.27), tucked * (1 - leftBusy), TUCK.other);
  }

  update(body: Body, packWorn: boolean): void {
    const { loadout, models } = this, { inHand, drawn } = loadout;
    this.pack = damp(this.pack, packWorn ? 1 : 0, 10, body.dt);
    // The belt turns with the hips, while everything here is measured from the chest.
    const { spine, chest } = this.bones;
    spine.updateMatrix(); chest.updateMatrix();
    this.toChest.multiplyMatrices(spine.matrix, chest.matrix).invert();
    this.beltTurn.setFromRotationMatrix(this.toChest);
    const onBack = (id: GearId) => {
      const { at, via, turn, belt } = GEAR[id].slung;
      if (belt) return { at: at.clone().applyMatrix4(this.toChest), via, turn: this.beltTurn.clone().multiply(turn) };
      return { at: at.clone().setZ(at.z - this.pack * OVER_PACK), via, turn };
    };
    for (const id of IDS) {
      const model = models[id];
      model.visible = loadout.has(id);
      if (!model.visible || id === inHand) continue;
      const { at, turn } = onBack(id);
      model.position.copy(at);
      model.quaternion.copy(turn);
    }
    if (inHand) {
      const def = GEAR[inHand], model = models[inHand];
      const pose = this.holds[inHand].pose(body, smoothstep(0.72, 1, drawn));
      if (drawn < 1) {
        const back = onBack(inHand), out = smoothstep(0.4, 1, drawn);
        pose.at = between(back.at, back.via, pose.at, out);
        pose.turn = mix(back.turn, pose.turn, smoothstep(0.42, 0.95, drawn));
        // The hand goes back for it, and it comes away with the hand.
        const hold = def.drawBy.clone().lerp(def.grip, out).applyQuaternion(pose.turn).add(pose.at);
        body.arms.reach('R', hold, smoothstep(0, 0.4, drawn), drawn < 0.9 ? def.drawElbow : 0);
      }
      if (body.tucked > 0.01) this.clutch(inHand, pose, body);
      model.position.copy(pose.at);
      model.quaternion.copy(pose.turn);
    }
    // Details of the shotgun: sliding forend, slack or tight sling, and the shell in his fingers.
    const gun = models.shotgun, held = inHand === 'shotgun' && drawn > 0.45;
    gun.getObjectByName('forend')!.position.z = held ? -this.guns.shotgun.slide * SHOTGUN.stroke : 0;
    gun.getObjectByName('slack')!.visible = held;
    this.sling.visible = gun.visible && !held;
    for (const [id, on, home] of [['machinegun', MACHINEGUN, MACHINEGUN.handle.z], ['ar15', AR15, AR15.ejection.z]] as const) {
      const mine = inHand === id;
      models[id].getObjectByName('slide')!.position.z = home - (mine ? this.guns[id].slide : 0) * on.travel;
      const magazine = models[id].getObjectByName('magazine')!, loose = mine ? this[id].magazine : null;
      magazine.position.copy(loose?.at ?? on.loading);
      magazine.rotation.x = loose?.tilt ?? 0;
      magazine.visible = !loose?.gone;
    }
    this.sling.scale.z = lerp(1, 1.04, this.pack);
    this.shell.visible = held && this.shotgun.shellShown;
    if (this.shell.visible) { this.shell.position.copy(this.shotgun.shell); this.shell.scale.setScalar(1.3); this.shell.quaternion.copy(gun.quaternion); }
    this.holster.visible = models.pistol.visible;
    const slide = models.pistol.getObjectByName('slide')!, magazine = models.pistol.getObjectByName('magazine')!;
    slide.position.z = -this.guns.pistol.slide * PISTOL.stroke;
    seatMagazine(models.pistol);
    const loose = inHand === 'pistol' ? this.pistol.magazine : null;
    if (loose) { magazine.position.copy(loose.at); magazine.rotation.x = loose.tilt; }
    magazine.visible = !loose?.gone;
  }
}
