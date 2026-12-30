import type { PropKind } from '../world/props/catalog';

export type ItemId = 'kindling' | 'round' | 'shells' | 'bullets' | 'cartridges' | 'belt' | 'bandage' | 'kit' | 'tin' | 'flare' | 'molotov' | 'bottle' | 'fuel' | 'plug';

export interface ItemDef {
  name: string;
  /** Kilograms, for things carried in both arms: how much they slow him. */
  weight?: number;
  /** False for things too big to stow, which are carried in both arms instead. */
  stows: boolean;
  /** How it looks lying in the world. */
  prop: PropKind;
}

/** Add an item here and it can be picked up, stowed or carried, and dropped. */
export const ITEMS: Record<ItemId, ItemDef> = {
  kindling: { name: 'Kindling', stows: true, prop: 'kindling' },
  shells: { name: 'Shotgun shell', stows: true, prop: 'shells' },
  bullets: { name: 'Pistol round', stows: true, prop: 'bullets' },
  bandage: { name: 'Bandage', stows: true, prop: 'bandage' },
  kit: { name: 'First aid kit', stows: true, prop: 'kit' },
  tin: { name: 'Tinned food', stows: true, prop: 'tin' },
  flare: { name: 'Flare', stows: true, prop: 'flare' },
  molotov: { name: 'Molotov', stows: true, prop: 'molotov' },
  bottle: { name: 'Empty bottle', stows: true, prop: 'bottle' },
  cartridges: { name: 'AR-15 round', stows: true, prop: 'cartridges' },
  belt: { name: 'Machine gun round', stows: true, prop: 'belt' },
  fuel: { name: 'Fuel can', stows: true, prop: 'fuel' },
  plug: { name: 'Spark plug', stows: true, prop: 'plug' },
  round: { name: 'Log round', weight: 9, stows: false, prop: 'round' },
};

export const itemFor = (kind: PropKind): ItemId | null =>
  (Object.keys(ITEMS) as ItemId[]).find((id) => ITEMS[id].prop === kind) ?? null;
