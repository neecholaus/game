import type { Look } from './wardrobe';

/** The one you play: a waxed canvas work jacket, a knitted beanie and a neckerchief over the nose. */
export const PLAYER: Look = {
  build: 'broad', coat: 'canvas', legs: 'trousers', boots: 'laced', head: 'beanie', scarf: false,
  colors: { coat: 0x946c3c, coatDark: 0x4a3220, hat: 0x7d4a35, scarf: 0x565c4c, trousers: 0x3f454d, patch: 0x4b525b, belt: 0x33251b },
};

/** The same man in a coat that hangs below the waist. */
const COAT: Look = { ...PLAYER, coat: 'work', colors: { ...PLAYER.colors, coat: 0x8a6438 } };

/** The models to choose from for the one you play, in the pause menu. Add one by adding an entry; the first is the one a new player gets. */
export const MODELS: Record<string, { name: string; look: Look }> = {
  coat: { name: 'Work coat', look: COAT },
  jacket: { name: 'Short jacket', look: PLAYER },
};
export const modelLook = (id: string): Look => (MODELS[id] ?? Object.values(MODELS)[0]).look;

/** People living in other shelters. Told apart by outline first, then colour. */
export const SURVIVORS: Look[] = [
  { build: 'heavy', coat: 'wool', legs: 'overalls', boots: 'felt', head: 'trapper', scarf: true, colors: { coat: 0x6b3029, coatDark: 0x33201d, trousers: 0x3c4248, scarf: 0x4d4a45, hat: 0x4a3a2c, fur: 0x7d6a55 } },
  { build: 'lean', coat: 'parka', legs: 'trousers', boots: 'laced', head: 'hood', scarf: true, colors: { coat: 0x4a5648, coatDark: 0x2f382f, trousers: 0x3f3a35, scarf: 0x7c4b38, fur: 0x8c8271 } },
  { build: 'broad', coat: 'quilted', legs: 'overalls', boots: 'laced', head: 'balaclava', scarf: false, colors: { coat: 0x39505f, coatDark: 0x22313b, trousers: 0x4a443c, hat: 0x33363a } },
];

/** The team from the lab, in the bright coats people wear to be found in. */
export const RESEARCHERS: Look[] = [
  { build: 'lean', coat: 'parka', legs: 'trousers', boots: 'felt', head: 'hood', scarf: true, colors: { coat: 0xb4521d, coatDark: 0x5c2c16, trousers: 0x2f353b, scarf: 0x3d5560, fur: 0xb8aa92 } },
  { build: 'broad', coat: 'quilted', legs: 'trousers', boots: 'laced', head: 'beanie', scarf: true, colors: { coat: 0x27567a, coatDark: 0x17344a, trousers: 0x43403a, scarf: 0x8c3a28, hat: 0xb08a2e } },
  { build: 'heavy', coat: 'parka', legs: 'overalls', boots: 'felt', head: 'trapper', scarf: false, colors: { coat: 0xa87d1c, coatDark: 0x5e4714, trousers: 0x34393d, hat: 0x57473a, fur: 0x8f8069 } },
  { build: 'lean', coat: 'quilted', legs: 'overalls', boots: 'laced', head: 'beanie', scarf: true, colors: { coat: 0x8c2a26, coatDark: 0x4c1a19, trousers: 0x3a4250, scarf: 0xc0b28a, hat: 0x3b4a40 } },
];

/** The dead. Torn clothes, in the last colours they wore, and a ruined face each: see deadFaces.ts. */
export const DEAD: Look[] = [
  { build: 'lean', coat: 'torn', legs: 'torn', boots: 'laced', head: 'bare', face: 'torn', scarf: false, colors: { coat: 0x565a55, coatDark: 0x33363a, trousers: 0x3b3a3a, under: 0x5a5148, gloves: 0x4a4e50 } },
  { build: 'broad', coat: 'torn', legs: 'trousers', boots: 'felt', head: 'cap', face: 'gnawed', scarf: false, colors: { coat: 0x5d4a40, coatDark: 0x382c27, trousers: 0x44474a, hat: 0x3e4447, under: 0x4d5156, gloves: 0x43474a, patch: 0x3a3d40 } },
  { build: 'heavy', coat: 'parka', legs: 'torn', boots: 'laced', head: 'cowl', face: 'swollen', scarf: false, colors: { coat: 0x4d555b, coatDark: 0x30363a, trousers: 0x393632, fur: 0x77797a, scarf: 0x1a1816, under: 0x4c4540, gloves: 0x3f4346, lining: 0x6f7274 } },
  { build: 'broad', coat: 'wool', legs: 'torn', boots: 'laced', head: 'bare', face: 'cleft', scarf: false, colors: { coat: 0x4f4a45, coatDark: 0x2e2a28, trousers: 0x3a3c41, under: 0x574b42, gloves: 0x45423e, lining: 0x5b564b } },
  { build: 'lean', coat: 'torn', legs: 'overalls', boots: 'felt', head: 'bands', face: 'flayed', scarf: false, colors: { coat: 0x5a5a4c, coatDark: 0x35352c, trousers: 0x3e3a37, under: 0x524a45, gloves: 0x46484a, wrap: 0x7d7059, patch: 0x33302e } },
];

/** The people of the other shelters, once they have died and got up again, in the same order. */
export const TURNED: Look[] = SURVIVORS.map((look, i) => ({ ...look, scarf: false, head: (['flaps', 'cowl', 'bare'] as const)[i % 3], face: (['cleft', 'torn', 'flayed'] as const)[i % 3] }));

/** What the dead's jackets may once have been, before the weather got at them. Each fades a little differently. */
export const JACKETS = [0x565a55, 0x5d4a40, 0x4d555b, 0x6b3a30, 0x35465c, 0x4c5638, 0x7a6233, 0x5a3440, 0x3a5450, 0x2f3134, 0x7a6a52, 0x74482a];
