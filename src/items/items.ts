import { CONFIG } from '../config';
import type { PropKind } from '../world/props/catalog';
import type { PartId } from '../world/shelters/stock';

export type ItemId = 'kindling' | 'round' | 'shells' | 'bullets' | 'cartridges' | 'belt' | 'arrow' | 'bandage' | 'kit' | 'tin' | 'flare' | 'molotov' | 'bottle' | 'fuel' | 'plug' | 'coat' | PartId;

export interface ItemDef {
  name: string;
  /** Kilograms, against what pockets or a pack can hold. */
  weight: number;
  /** False for things too big to stow, which are carried in both arms instead. */
  stows: boolean;
  /** How it looks lying in the world. */
  prop: PropKind;
}

const AMMO = CONFIG.inventory.ammoWeighs;
/** Add an item here and it can be picked up, stowed or carried, and dropped. */
export const ITEMS: Record<ItemId, ItemDef> = {
  kindling: { name: 'Kindling', weight: 0.8, stows: true, prop: 'kindling' },
  shells: { name: 'Shotgun shell', weight: 0.05 * AMMO, stows: true, prop: 'shells' },
  bullets: { name: 'Pistol round', weight: 0.02 * AMMO, stows: true, prop: 'bullets' },
  bandage: { name: 'Bandage', weight: 0.1, stows: true, prop: 'bandage' },
  kit: { name: 'First aid kit', weight: 0.9, stows: true, prop: 'kit' },
  tin: { name: 'Tinned food', weight: 0.4, stows: true, prop: 'tin' },
  flare: { name: 'Flare', weight: 0.12, stows: true, prop: 'flare' },
  molotov: { name: 'Molotov', weight: 0.6, stows: true, prop: 'molotov' },
  bottle: { name: 'Empty bottle', weight: 0.3, stows: true, prop: 'bottle' },
  cartridges: { name: 'Rifle round', weight: 0.04 * AMMO, stows: true, prop: 'cartridges' },
  belt: { name: 'Machine gun round', weight: 0.02 * AMMO, stows: true, prop: 'belt' },
  arrow: { name: 'Arrow', weight: 0.05 * AMMO, stows: true, prop: 'arrow' },
  fuel: { name: 'Fuel can', weight: 3.2, stows: true, prop: 'fuel' },
  plug: { name: 'Spark plug', weight: 0.08, stows: true, prop: 'plug' },
  coat: { name: 'Child’s coat', weight: 0.5, stows: true, prop: 'coat' },
  battery: { name: 'Radio battery', weight: 4, stows: true, prop: 'battery' },
  fuse: { name: 'Radio fuse', weight: 0.1, stows: true, prop: 'fuse' },
  handset: { name: 'Radio handset', weight: 0.6, stows: true, prop: 'handset' },
  round: { name: 'Log round', weight: 9, stows: false, prop: 'round' },
};

export const itemFor = (kind: PropKind): ItemId | null =>
  (Object.keys(ITEMS) as ItemId[]).find((id) => ITEMS[id].prop === kind) ?? null;
