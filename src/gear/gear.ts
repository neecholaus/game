import { Vector3 } from 'three';
import { createAxe } from './axe';
import { pointing, standing } from './frames';
import { BOW, createBow } from './bowModel';
import { AXE_CARRY } from './holds';
import { createMachinegun, MACHINEGUN } from './machinegunModel';
import { createPistol, PISTOL } from './pistolModel';
import { createRifle, RIFLE } from './rifleModel';
import { createShotgun, SHOTGUN } from './shotgunModel';
import type { GearDef, GearId } from './types';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/**
 * Everything that can be carried ready to use. To add something: give it an entry here with a model and its places,
 * and a hold in Carrier.ts. Its number is set in Keys.ts, and its picture in ui/WeaponBar.ts.
 */
export const GEAR: Record<GearId, GearDef> = {
  axe: {
    name: 'Axe', use: 'swing', twoHanded: false, tall: true, create: createAxe,
    // Head up behind the left shoulder, handle down to the right hip where the hand can find it.
    slung: { at: v(-0.23, -0.44, -0.235), turn: standing(v(0.5, 0.86, 0), v(0.86, -0.5, 0)), via: v(-0.5, -0.36, 0.02) },
    drawBy: v(0, 0.12, 0), grip: v(0, AXE_CARRY, 0), drawElbow: v(-0.8, 0, -0.9), drawSeconds: 0.75, bladed: 0,
  },
  shotgun: {
    name: 'Shotgun', use: 'shoot', twoHanded: true, create: createShotgun,
    // Stock up behind the right shoulder, muzzle down to the left hip.
    slung: { at: v(-0.165, 0.16, -0.205), turn: pointing(v(0.46, -0.89, 0), v(0.89, 0.46, 0)), via: v(-0.42, 0.42, 0.1) },
    drawBy: SHOTGUN.grip, grip: SHOTGUN.grip, drawElbow: v(-0.75, 0.7, 0.35), drawSeconds: 0.95, bladed: 0.72,
  },
  rifle: {
    name: 'Hunting rifle', use: 'shoot', twoHanded: true, create: createRifle,
    // Outside the shotgun, a little further round and lying steeper.
    slung: { at: v(-0.09, 0.2, -0.262), turn: pointing(v(0.22, -0.97, 0), v(0.97, 0.22, 0)), via: v(-0.42, 0.42, 0.1) },
    drawBy: RIFLE.grip, grip: RIFLE.grip, drawElbow: v(-0.75, 0.7, 0.35), drawSeconds: 1.15, bladed: 0.72,
  },
  machinegun: {
    name: 'Machine gun', use: 'shoot', twoHanded: true, create: createMachinegun,
    // Outermost, crossing the others: stock behind the right shoulder, muzzle well out past the left hip.
    slung: { at: v(-0.13, 0.13, -0.33), turn: pointing(v(0.68, -0.73, 0), v(0.73, 0.68, 0)), via: v(-0.44, 0.4, 0.08) },
    drawBy: MACHINEGUN.grip, grip: MACHINEGUN.grip, drawElbow: v(-0.75, 0.7, 0.35), drawSeconds: 1.3, bladed: 0.62,
  },
  pistol: {
    name: 'Pistol', use: 'shoot', twoHanded: false, create: createPistol,
    // In a holster on the right hip, muzzle down.
    slung: { at: v(-0.205, 0.045, 0.02), turn: pointing(v(-0.12, -1, -0.12), v(0, -0.12, 1)), via: v(-0.34, -0.2, 0.12), belt: true },
    drawBy: PISTOL.grip, grip: PISTOL.grip, drawElbow: v(-0.6, 0, -1), drawSeconds: 0.5, bladed: 0.2,
  },
  bow: {
    name: 'Bow', use: 'shoot', twoHanded: true, tall: true, create: createBow,
    // Over the left shoulder with the string against his back, crossing the guns.
    slung: { at: v(0.02, 0.0, -0.3), turn: pointing(v(0, 0, -1), v(0.5, 0.86, 0)), via: v(-0.45, 0.32, 0.05) },
    drawBy: BOW.grip, grip: BOW.grip, drawElbow: v(-0.75, 0.7, 0.35), drawSeconds: 0.9, bladed: 0.85,
  },
};
