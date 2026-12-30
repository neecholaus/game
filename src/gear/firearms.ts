import type { Vector3 } from 'three';
import type { NoiseKind } from '../world/Senses';
import type { FoleySound } from '../audio/Foley';
import type { ItemId } from '../items/items';
import { CONFIG } from '../config';
import type { Firearm, Handling } from './Firearm';
import { AR15 } from './ar15Model';
import { MACHINEGUN } from './machinegunModel';
import { PISTOL } from './pistolModel';
import { Repeater } from './Repeater';
import { SelfLoader } from './SelfLoader';
import { SHOTGUN } from './shotgunModel';

export type FirearmId = 'shotgun' | 'pistol' | 'ar15' | 'machinegun';

/** Everything about a gun apart from its model and hold. To add one: an entry here, one in gear.ts, and a hold in Carrier.ts. */
export interface FirearmDef {
  ammo: ItemId;
  workings(): Firearm;
  points: { muzzle: Vector3; ejection: Vector3 };
  /** How loud it is, and what plays for each thing it does. */
  noise: NoiseKind;
  sounds: { shot: FoleySound; cycle?: FoleySound } & Partial<Record<Handling, FoleySound>>;
  /** The spent case: a paper hull or bare brass. Flash and smoke against a shotgun's 1. */
  brass: boolean; flash: number;
  /** Share of the usual smoke, for guns that would soon hide everything in it. */
  smoke?: number;
  /** How much flies up where it misses, if more than usual. */
  chips?: number;
  /** Too soft to make anyone cry out who falls to it. */
  quiet?: boolean;
  /** The same gun as other people carry it, with nothing on the barrel. */
  bare?: { noise: NoiseKind; shot: FoleySound; flash: number; muzzle: Vector3 };
}

export const FIREARMS: Record<FirearmId, FirearmDef> = {
  shotgun: {
    ammo: 'shells', workings: () => new Repeater(CONFIG.shotgun), points: SHOTGUN, noise: 'shot',
    sounds: { shot: 'shot', cycle: 'pump', shift: 'gunShift', pouch: 'shellDig', in: 'shell' }, brass: false, flash: 1,
  },
  ar15: {
    ammo: 'cartridges', workings: () => new SelfLoader(CONFIG.ar15, 'catch'), points: AR15, noise: 'ar15',
    sounds: { shot: 'hushedRifle', shift: 'gunShift', out: 'magazineOut', pouch: 'rummage', in: 'magazineIn', slap: 'slap', home: 'boltHome' }, brass: true, flash: 0.08, smoke: 4,
    quiet: true, bare: { noise: 'ar15Bare', shot: 'rifleShot', flash: 0.9, muzzle: AR15.bareMuzzle },
  },
  pistol: {
    ammo: 'bullets', workings: () => new SelfLoader(CONFIG.pistol, 'slide'), points: PISTOL, noise: 'pistol',
    sounds: { shot: 'hushedShot', shift: 'gunShift', out: 'clipOut', pouch: 'rummage', in: 'clipIn', slap: 'slap', back: 'slideBack', home: 'slideHome' }, brass: true, flash: 0.06, smoke: 5,
    quiet: true, bare: { noise: 'pistolBare', shot: 'pistolShot', flash: 0.55, muzzle: PISTOL.bareMuzzle },
  },
  machinegun: {
    ammo: 'belt', workings: () => new SelfLoader(CONFIG.machinegun, 'handle'), points: MACHINEGUN, noise: 'machinegun',
    sounds: { shot: 'machineShot', shift: 'gunShift', out: 'boxOut', pouch: 'beltRattle', in: 'boxIn', slap: 'slap', back: 'handleBack', home: 'handleHome' }, brass: true, flash: 0.8, smoke: 0.2, chips: 2.4,
  },
};
export const FIREARM_IDS = Object.keys(FIREARMS) as FirearmId[];
export const isFirearm = (id: string | null | undefined): id is FirearmId => id != null && id in FIREARMS;
export type Guns = Record<FirearmId, Firearm>;
export const createGuns = (): Guns => Object.fromEntries(FIREARM_IDS.map((id) => [id, FIREARMS[id].workings()])) as Guns;
