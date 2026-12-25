import type { Vector3 } from 'three';
import type { NoiseKind } from '../world/Senses';
import type { FoleySound } from '../audio/Foley';
import type { ItemId } from '../items/items';
import { CONFIG } from '../config';
import type { Firearm } from './Firearm';
import { Bow } from './Bow';
import { BOW } from './bowModel';
import { MACHINEGUN } from './machinegunModel';
import { PISTOL } from './pistolModel';
import { Repeater } from './Repeater';
import { RIFLE } from './rifleModel';
import { SelfLoader } from './SelfLoader';
import { SHOTGUN } from './shotgunModel';

export type FirearmId = 'shotgun' | 'pistol' | 'rifle' | 'machinegun' | 'bow';

/** Everything about a gun apart from its model and hold. To add one: an entry here, one in gear.ts, and a hold in Carrier.ts. */
export interface FirearmDef {
  ammo: ItemId;
  workings(): Firearm;
  points: { muzzle: Vector3; ejection: Vector3 };
  /** How loud it is, and what plays for each thing it does. */
  noise: NoiseKind;
  sounds: { shot: FoleySound; cycle: FoleySound; unload?: FoleySound; insert: FoleySound };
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
  /** Looked through, not along. */
  scope?: boolean;
  /** Metres a second, and the distance the sights are set for. Without it a shot lands at once. */
  flight?: { speed: number; zero: number };
}

export const FIREARMS: Record<FirearmId, FirearmDef> = {
  shotgun: {
    ammo: 'shells', workings: () => new Repeater(CONFIG.shotgun), points: SHOTGUN, noise: 'shot',
    sounds: { shot: 'shot', cycle: 'pump', insert: 'shell' }, brass: false, flash: 1,
  },
  rifle: {
    ammo: 'cartridges', workings: () => new Repeater(CONFIG.rifle, CONFIG.rifle.settleSeconds), points: RIFLE, noise: 'rifle',
    sounds: { shot: 'rifleShot', cycle: 'bolt', insert: 'shell' }, brass: true, flash: 1.15, scope: true, flight: CONFIG.rifle.flight,
  },
  pistol: {
    ammo: 'bullets', workings: () => new SelfLoader(CONFIG.pistol), points: PISTOL, noise: 'pistol',
    sounds: { shot: 'hushedShot', cycle: 'slide', unload: 'magazineOut', insert: 'magazineIn' }, brass: true, flash: 0.06, smoke: 5,
    quiet: true, bare: { noise: 'pistolBare', shot: 'pistolShot', flash: 0.55, muzzle: PISTOL.bareMuzzle },
  },
  machinegun: {
    ammo: 'belt', workings: () => new SelfLoader(CONFIG.machinegun), points: MACHINEGUN, noise: 'machinegun',
    sounds: { shot: 'machineShot', cycle: 'bolt', unload: 'magazineOut', insert: 'clunk' }, brass: true, flash: 0.8, smoke: 0.2, chips: 2.4,
  },
  // Not a gun at all, but raised, aimed and fed like one. Its arrows are looked after in combat/Arrows.ts.
  bow: {
    ammo: 'arrow', workings: () => new Bow(CONFIG.bow), points: BOW, noise: 'bow',
    sounds: { shot: 'twang', cycle: 'bend', insert: 'nock' }, brass: false, flash: 0, quiet: true,
  },
};
export const FIREARM_IDS = Object.keys(FIREARMS) as FirearmId[];
export const isFirearm = (id: string | null | undefined): id is FirearmId => id != null && id in FIREARMS;
export type Guns = Record<FirearmId, Firearm>;
export const createGuns = (): Guns => Object.fromEntries(FIREARM_IDS.map((id) => [id, FIREARMS[id].workings()])) as Guns;
