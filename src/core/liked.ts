/** What the player likes, kept between runs. */
export interface Liked { volume: number; mouse: number; /** The controller's stick, and whether it shakes. */ stick: number; rumble: boolean; model: string }
const KEY = 'blackfrost.settings';

export const liked: Liked = { volume: 1, mouse: 1, stick: 1, rumble: true, model: '' };
try {
  const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Liked>;
  for (const k of ['volume', 'mouse', 'stick'] as const) if (Number.isFinite(kept[k])) liked[k] = kept[k]!;
  if (typeof kept.rumble === 'boolean') liked.rumble = kept.rumble;
  if (typeof kept.model === 'string') liked.model = kept.model;
} catch { /* as they come */ }

export const keepLiked = (): void => { try { localStorage.setItem(KEY, JSON.stringify(liked)); } catch { /* only for now, then */ } };
