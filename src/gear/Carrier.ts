import { Vector3, type Bone, type Object3D } from 'three';
import { damp, lerp, smoothstep } from '../core/math';
import type { AxeSwing } from '../player/AxeSwing';
import { GEAR } from './gear';
import { AxeHold, between, mix, ShotgunHold } from './holds';
import type { Loadout } from './Loadout';
import type { Shotgun } from './Shotgun';
import { createShell, createWornSling, SHOTGUN } from './shotgunModel';
import type { Body, GearId, Hold } from './types';

const IDS = Object.keys(GEAR) as GearId[];
/** How far everything on the back moves out to clear a backpack. */
const OVER_PACK = 0.215;

/** Puts every piece of gear where it belongs on the body: on the back, in the hands, or on its way between. */
export class Carrier {
  readonly shotgun: ShotgunHold;
  private models = {} as Record<GearId, Object3D>;
  private holds: Record<GearId, Hold>;
  private sling = createWornSling();
  private shell = createShell();
  private pack = 0;

  constructor(chest: Bone, swing: AxeSwing, private gun: Shotgun, private loadout: Loadout) {
    this.shotgun = new ShotgunHold(gun);
    this.holds = { axe: new AxeHold(swing), shotgun: this.shotgun };
    for (const id of IDS) {
      this.models[id] = GEAR[id].create();
      this.models[id].visible = false;
      chest.add(this.models[id]);
    }
    chest.add(this.sling, this.shell);
  }

  /** Reaching back for something turns the shoulders: how much, from 0 to 1. */
  get reachBack(): number { return this.loadout.inHand && this.loadout.drawn < 1 ? Math.sin(Math.PI * Math.min(1, this.loadout.drawn / 0.85)) : 0; }

  /** A place on a model, in the world. */
  place(id: GearId, on: Vector3, out = new Vector3()): Vector3 {
    this.models[id].updateWorldMatrix(true, false);
    return this.models[id].localToWorld(out.copy(on));
  }

  update(body: Body, packWorn: boolean): void {
    const { loadout, models } = this, { inHand, drawn } = loadout;
    this.pack = damp(this.pack, packWorn ? 1 : 0, 10, body.dt);
    const onBack = (id: GearId) => {
      const { at, via, turn } = GEAR[id].slung;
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
      model.position.copy(pose.at);
      model.quaternion.copy(pose.turn);
    }
    // Details of the shotgun: sliding forend, slack or tight sling, and the shell in his fingers.
    const gun = models.shotgun, held = inHand === 'shotgun' && drawn > 0.45;
    gun.getObjectByName('forend')!.position.z = held ? -this.gun.slide * SHOTGUN.stroke : 0;
    gun.getObjectByName('slack')!.visible = held;
    this.sling.visible = gun.visible && !held;
    this.sling.scale.z = lerp(1, 1.04, this.pack);
    this.shell.visible = held && this.shotgun.shellShown;
    if (this.shell.visible) { this.shell.position.copy(this.shotgun.shell); this.shell.quaternion.copy(gun.quaternion); }
  }
}
