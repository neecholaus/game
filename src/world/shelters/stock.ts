import { CONFIG } from '../../config';
import { createRng } from '../../core/random';
import type { FindId } from '../../items/Pickups';
import type { WorldGen } from '../WorldGen';
import { LAYOUTS, LIVABLE } from './layout';

/** What the radio tower is missing. */
export const PARTS = ['battery', 'fuse', 'handset'] as const;
export type PartId = (typeof PARTS)[number];

/** Who lives in a shelter and what can be found there, all decided by the seed. */
export interface Stock {
  /** How many people live here. None for most. */
  people: number;
  goods: { what: FindId; count: number }[];
  part: PartId | null;
  /** One of them has the hunting rifle and keeps watch with it. */
  lookout: boolean;
  /** Windows long since broken, by number, and a door left standing open. */
  broken: number[];
  ajar: boolean;
}

/** One for each shelter in `gen.shelters`, in the same order. The first is home if there is one. */
export function stockShelters(gen: WorldGen): Stock[] {
  const rng = createRng(gen.seed ^ 0x3c91), c = CONFIG.stock, homes = CONFIG.shelters.nearSpawn > 0 ? 1 : 0;
  const single = gen.shelters.filter((p) => !p.village), all = single.map((p): Stock & { far: number; livable: boolean } => ({
    people: 0, goods: [], part: null, lookout: false, broken: [], ajar: false, far: Math.hypot(p.x - gen.findSpawn().x, p.z - gen.findSpawn().z), livable: LIVABLE.includes(p.kind),
  }));
  const shuffle = <T>(list: T[]): T[] => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  const others = all.slice(homes).sort((a, b) => a.far - b.far), livable = others.filter((s) => s.livable);
  // The one nearest home stands empty, to be found first and easily.
  const lived = shuffle(livable.slice(1)).slice(0, Math.max(4, Math.round(others.length * c.lived))).sort((a, b) => a.far - b.far);
  lived.forEach((s, i) => { s.people = Math.min(3, 1 + Math.floor(rng() * (i === 0 ? 1.4 : 2.4))); });
  // Tower parts go to three different homes, never the nearest one lived in.
  const holders = shuffle(lived.slice(lived.length > 3 ? 1 : 0));
  PARTS.forEach((part, i) => { if (holders[i]) holders[i].part = part; });
  shuffle([...lived]).slice(0, Math.max(2, Math.round(lived.length / 2))).forEach((s) => s.goods.push({ what: 'kit', count: 1 }));
  const some = (low: number, high: number) => low + Math.floor(rng() * (high - low + 1));
  // Every gun is in the trunk of his car. The nearest empty place always has a kit and rounds, so the first walk is worth it.
  const empty = others.filter((s) => !s.people), first = empty[0] ?? others[0];
  first?.goods.unshift({ what: 'kit', count: 1 }, { what: 'bullets', count: CONFIG.pistol.holds * 2 });
  // A little further there is a second kit, in an empty place if one is near enough.
  const near = (list: typeof others) => list.find((s) => s !== first && s.far < c.suppliesWithin), second = near(empty) ?? near(others) ?? first;
  second?.goods.unshift({ what: 'kit', count: 1 }, { what: 'shells', count: some(6, 8) });
  // Rifle rounds are furthest off, and sometimes a lookout with a rifle of their own.
  const watch = [...lived].reverse().find((s) => s !== second);
  if (watch) {
    if (rng() < 0.55) { watch.lookout = true; watch.people = Math.max(2, watch.people); } else watch.goods.unshift({ what: 'kit', count: 1 });
    watch.goods.push({ what: 'cartridges', count: some(6, 9) });
  }
  // The boxes for the machine gun are where the most people are, well away from home: one or two in a world.
  const heavy = lived.filter((s) => s !== watch && s !== second).sort((a, b) => b.people - a.people || b.far - a.far)[0];
  if (heavy) {
    heavy.people = Math.max(2, heavy.people);
    heavy.goods.unshift({ what: 'fuel', count: 1 });
    for (let i = some(1, 2); i > 0; i--) heavy.goods.push({ what: 'belt', count: CONFIG.machinegun.found });
  }
  for (const s of others) {
    // Better further out, and better where somebody guards it.
    const rich = Math.min(1, s.far / 700), kept = s.people ? 0.2 : 0;
    const pool: [FindId, () => number, number][] = [
      ['shells', () => some(2, 3 + Math.round(rich * 2)), 0.4 + rich * 0.25 + kept], ['bullets', () => some(4, 7 + Math.round(rich * 4)), 0.4 + rich * 0.2 + kept],
      ['bandage', () => some(1, 2), 0.5], ['tin', () => some(1, 2), 0.6], ['kindling', () => some(1, 3), 0.45], ['flare', () => some(1, 3), 0.35 + kept],
    ];
    if (s.people) pool.push(['cartridges', () => some(3, 4), 0.3 * rich]);
    for (const [what, count, chance] of shuffle(pool)) if (rng() < chance && s.goods.length < 5 && !s.goods.some((g) => g.what === what)) s.goods.push({ what, count: count() });
    if (!s.goods.length) s.goods.push({ what: 'tin', count: 1 });
  }
  // Fuel and spark plugs, from a stream of their own so nothing else moves when these change.
  const cans = createRng(gen.seed ^ 0x7f21);
  others.forEach((s, i) => {
    if (i === 1 || cans() < c.fuel + (s.people ? 0.15 : 0)) s.goods.push({ what: 'fuel', count: 1 });
    if (i === 2 || cans() < c.plug) s.goods.push({ what: 'plug', count: 1 });
  });
  const quivers = createRng(gen.seed ^ 0x51aa);
  others.forEach((s) => { if (quivers() < c.arrows) s.goods.push({ what: 'arrow', count: 3 + Math.floor(quivers() * 5) }); });
  const cellar = createRng(gen.seed ^ 0x2b07), { inShelters, bottles } = CONFIG.molotov;
  others.forEach((s) => {
    if (cellar() < inShelters + (s.people ? 0.12 : 0)) s.goods.push({ what: 'molotov', count: 1 });
    if (cellar() < bottles) s.goods.push({ what: 'bottle', count: cellar() < 0.4 ? 2 : 1 });
  });
  single.forEach((p, i) => {
    const s = all[i];
    if (i < homes || s.people) return;
    LAYOUTS[p.kind].windows.forEach((_, k) => { if (rng() < 0.3) s.broken.push(k); });
    s.ajar = rng() < 0.4;
  });
  return [...all, ...stockVillage(gen, gen.shelters.length - single.length)];
}

/** The best place for food and rounds. Nobody lives there, and nothing the story needs is there. */
function stockVillage(gen: WorldGen, huts: number): Stock[] {
  const rng = createRng(gen.seed ^ 0x1f15), some = (low: number, high: number) => low + Math.floor(rng() * (high - low + 1));
  const best: Stock['goods'][] = [[{ what: 'shells', count: some(6, 9) }], [{ what: 'bullets', count: some(12, 18) }, { what: 'bandage', count: 1 }], [{ what: 'kit', count: 1 }], [{ what: 'cartridges', count: some(5, 8) }], [{ what: 'fuel', count: 1 }, { what: 'molotov', count: 1 }], [{ what: 'flare', count: 3 }]];
  const turn = Math.floor(rng() * best.length);
  return Array.from({ length: huts }, (_, i) => ({ people: 0, goods: [...best[(i + turn) % best.length], { what: 'tin' as FindId, count: some(1, 3) }], part: null, lookout: false, broken: [0, 1, 2].filter(() => rng() < 0.35), ajar: rng() < 0.5 }));
}
