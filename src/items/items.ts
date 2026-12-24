import type { PropKind } from '../world/props/catalog';

export type ItemId = 'kindling' | 'round' | 'shells' | 'bullets' | 'bandage' | 'kit';

export interface ItemDef {
  name: string;
  /** Kilograms, against what pockets or a pack can hold. */
  weight: number;
  /** False for things too big to stow, which are carried in both arms instead. */
  stows: boolean;
  /** How it looks lying in the world. */
  prop: PropKind;
}

/** Add an item here and it can be picked up, stowed or carried, and dropped. */
export const ITEMS: Record<ItemId, ItemDef> = {
  kindling: { name: 'Kindling', weight: 0.8, stows: true, prop: 'kindling' },
  shells: { name: 'Shotgun shell', weight: 0.05, stows: true, prop: 'shells' },
  bullets: { name: 'Pistol round', weight: 0.02, stows: true, prop: 'bullets' },
  bandage: { name: 'Bandage', weight: 0.1, stows: true, prop: 'bandage' },
  kit: { name: 'First aid kit', weight: 0.9, stows: true, prop: 'kit' },
  round: { name: 'Log round', weight: 9, stows: false, prop: 'round' },
};

export const itemFor = (kind: PropKind): ItemId | null =>
  (Object.keys(ITEMS) as ItemId[]).find((id) => ITEMS[id].prop === kind) ?? null;
