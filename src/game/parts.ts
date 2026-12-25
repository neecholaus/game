import type { Keys } from '../gear/Keys';
import type { Landmarks } from './Landmarks';
import type { Surprises } from '../surprises/Surprises';
import type { Dashboard } from '../car/Dashboard';
import type { Alarm } from '../world/Alarm';
import type { Foe, Foes } from '../combat/Foes';
import type { Arrows } from '../combat/Arrows';
import type { Gunfire } from '../combat/Gunfire';
import type { Input } from '../core/input';
import type { Sound } from '../audio/Sound';
import type { Guns } from '../gear/firearms';
import type { Loadout } from '../gear/Loadout';
import type { Birds } from '../creatures/Birds';
import type { Survivors } from '../creatures/Survivors';
import type { Zombies } from '../creatures/Zombies';
import type { Flares } from '../items/Flares';
import type { Molotovs } from '../items/Molotovs';
import type { Gather } from '../items/Gather';
import type { Inventory } from '../items/Inventory';
import type { Pickups } from '../items/Pickups';
import type { Torch } from '../items/Torch';
import type { Player } from '../player/Player';
import type { Blood } from '../render/Blood';
import type { CameraRig } from '../render/CameraRig';
import type { Limbs } from '../render/Limbs';
import type { Puffs } from '../render/Puffs';
import type { Hud } from '../ui/Hud';
import type { InventoryView } from '../ui/InventoryView';
import type { Prompt } from '../ui/Prompt';
import type { ShellCount } from '../ui/ShellCount';
import type { WeaponBar } from '../ui/WeaponBar';
import type { Fires } from '../world/Fires';
import type { Senses } from '../world/Senses';
import type { Sled } from '../world/Sled';
import type { Shelter } from '../world/shelters/Shelters';
import type { Family } from '../family/Family';
import type { Car } from '../car/Car';
import type { Garage } from '../vehicles/Garage';
import type { Wildfire } from '../world/Wildfire';
import type { Woodcutting } from '../world/Woodcutting';
import type { World } from '../world/World';
import type { Chest } from '../items/Chest';
import type { Alight } from '../combat/Alight';
import type { Condition } from '../player/Condition';
import type { Wolves } from '../creatures/Wolves';
import type { Grazers } from '../creatures/Grazers';
import type { Footprints } from '../render/Footprints';
import type { Lightning } from '../render/Lightning';
import type { Weather } from '../render/Weather';
import type { Rolling } from '../world/Rolling';
import type { Spills } from '../world/Spills';
import type { Cold } from '../player/Cold';
import type { Food } from '../items/Food';
import type { Homestead } from './Homestead';
import type { Notes } from './Notes';
import type { Reading } from '../ui/Reading';
import type { Signal } from './Signal';
import type { Leaving } from './Leaving';

/** Everything a piece of the game may lean on. Made once in main.ts; only the world is ever swapped for another. */
export interface Parts {
  readonly world: World;
  player: Player; rig: CameraRig; input: Input; sound: Sound; hud: Hud; prompt: Prompt;
  /** A sound at a place, quieter with distance. */
  playAt(name: Parameters<Sound['play']>[0], where: { x: number; y?: number; z: number }, loudness: number, carry: number, follow?: boolean): void;
  /** How loud something is from here, when at `carry` metres it has halved. */
  hear(where: { x: number; z: number }, carry: number): number;
  /** Something has been taken from under this roof. */
  robbed(from: Shelter): void;
  /** The player as others see him. */
  self: Foe;
  foes: Foes; zombies: Zombies; survivors: Survivors; birds: Birds; senses: Senses;
  gunfire: Gunfire; arrows: Arrows; puffs: Puffs; blood: Blood; limbs: Limbs;
  wood: Woodcutting; fires: Fires; wildfire: Wildfire; torch: Torch; flares: Flares; molotovs: Molotovs; sled: Sled; garage: Garage; family: Family;
  /** Set once everything it leans on is there. */ surprises: Surprises; landmarks: Landmarks; alarm: Alarm; dash: Dashboard; car: Car; /** What he has put in the back of it himself. */ boot: Chest;
  keys: Keys; bag: Inventory; bagView: InventoryView; gather: Gather; pickups: Pickups; chest: Chest; food: Food; cold: Cold;
  loadout: Loadout; guns: Guns; homestead: Homestead; signal: Signal; leaving: Leaving; notes: Notes; reading: Reading;
  shellCount: ShellCount; weaponBar: WeaponBar;
  condition: Condition; weather: Weather; wolves: Wolves; grazers: Grazers; spills: Spills; alight: Alight; rolling: Rolling; footprints: Footprints; lightning: Lightning;
}
