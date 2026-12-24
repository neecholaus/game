import { CONFIG } from '../config';
import type { FindId } from '../items/Pickups';
import type { Look } from '../people/wardrobe';
import { PARTS, type PartId } from '../world/shelters/stock';

/** One of his own. Everything about them that is not how they behave. */
export interface Kin {
  id: 'partner' | 'elder' | 'younger';
  name: string;
  child: boolean;
  /** Height against his. */
  size: number;
  look: Look;
  /** Held in the shelter that has this part of the radio. */
  with: PartId;
  /** Something of theirs dropped on the way there. */
  token: FindId;
  /** What finding it brings to mind, what their captors' neighbours wrote of them, and what is said. */
  dropped: string; seen: string; knocks: string; freed: string[]; home: string; rests: string[];
}

const { partner, children: [elder, younger] } = CONFIG.family;

export const KIN: Kin[] = [
  {
    id: 'partner', name: partner, child: false, size: 0.95, with: PARTS[0], token: 'scarf',
    look: { build: 'lean', coat: 'wool', legs: 'trousers', boots: 'laced', head: 'beanie', scarf: true, colors: { coat: 0x46585a, coatDark: 0x2b393b, trousers: 0x4a4038, hat: 0x8a7a52, scarf: 0x565c4c } },
    dropped: `${partner}’s scarf. The same wool as yours, off the same needles. It has not been here long.`,
    seen: `They brought somebody in from the cold, in a scarf like a neckerchief. Not a guest, by the way they held the door`,
    knocks: `Three knocks, a gap, then three more. ${partner} has always knocked like that.`,
    freed: ['“You came. I knew you would come.”', '“They split us up on the first night. I heard them say the children were kept warm.”'],
    home: `${partner} puts wood on the stove before taking off a glove.`,
    rests: ['“I told that voice there were four of us. I thought it was kind.”', '“When we have all of them, we go. We do not stay here another night.”'],
  },
  {
    id: 'elder', name: elder, child: true, size: 0.78, with: PARTS[1], token: 'drawing',
    look: { build: 'lean', coat: 'parka', legs: 'trousers', boots: 'felt', head: 'hood', scarf: false, colors: { coat: 0xb07d22, coatDark: 0x6d4c18, trousers: 0x3a4250, fur: 0xb8aa92 } },
    dropped: `A drawing, folded small. Four people and a stove. ${elder} left it where it would be found.`,
    seen: 'They have a child there who draws on the walls with charcoal, and does not speak to them',
    knocks: `Someone is tapping on the wall, very quietly. It is the tune ${elder} hums over a drawing.`,
    freed: ['“I left my drawing so you would know the way.”', '“I counted them. I always count them.”'],
    home: `${elder} pins a new drawing above the bunk. There are still four people in it.`,
    rests: ['“Do the dead ones know they are dead?”', `“${younger} cries if you whistle. But only if you stop.”`],
  },
  {
    id: 'younger', name: younger, child: true, size: 0.66, with: PARTS[2], token: 'mitten',
    look: { build: 'heavy', coat: 'quilted', legs: 'overalls', boots: 'felt', head: 'trapper', scarf: true, colors: { coat: 0x9a3a2c, coatDark: 0x5e261f, trousers: 0x43505c, hat: 0x5a4632, fur: 0xa8957a, scarf: 0xc0b28a } },
    dropped: `One small red mitten. ${younger} loses the left one every time.`,
    seen: 'There is a small one with them now, in a red coat. I heard it ask when its father was coming',
    knocks: `A small voice is counting on the other side of the wall. ${younger} gets as far as eleven and starts again.`,
    freed: ['“You took ages.”', '“Can you carry me? Only for a bit.”'],
    home: `${younger} is asleep before both boots are off.`,
    rests: ['“I was not scared. I was a bit scared.”', '“Is the stove still on at home?”'],
  },
];
export const kinWith = (part: PartId | null): Kin | undefined => KIN.find((k) => k.with === part);
