import { CONFIG } from '../config';
import { compass, howFar } from '../core/compass';
import { PARTS } from '../world/shelters/stock';
import type { Place } from '../world/shelters/layout';
import type { Shelter } from '../world/shelters/Shelters';
import { kinWith } from '../family/people';
import type { World } from '../world/World';

interface Note { key: string; shelter: Shelter; place: Place; text: string }

const HELD = {
  battery: 'took the battery out of the radio for their lamps',
  fuse: 'have the fuse from the radio. They would not say why they wanted it',
  handset: 'keep the radio’s handset on a nail by the door and listen to it, though it is not joined to anything',
};
/** Left in places that hold no clue. */
const LAST = [
  'We called for a week and somebody answered every time. It was never the same person, and they always asked how many of us there were.',
  'Do not light the stove with the door open. They come to it like moths.',
  'If you hear the plane, count the engines. Ours had one.',
];

/** Scraps of paper left in empty shelters. They say roughly where to look, never exactly. */
export class Notes {
  private list: Note[] = [];
  private seen = new Set<string>();

  /** Work out what was written where in this world. */
  enter(world: World, home: Shelter | null): readonly Note[] {
    this.seen.clear();
    this.list = [];
    const { at } = world.tower, away = (s: Shelter) => home ? Math.hypot(s.plan.x - home.plan.x, s.plan.z - home.plan.z) : 0;
    if (home) this.list.push({
      key: 'note:home', shelter: home, place: { x: 2.72, y: 0.79, z: 0.04, turn: [0, 0.5, 0] },
      text: `Somebody answered the hand radio at last. A kind voice. They asked how many of us there are, and I told them: four, and two of them small. They are sending someone before the weather turns. You had been up two nights, so I let you sleep. ${CONFIG.family.partner}`,
    });
    const empty = world.shelters.list.filter((s) => s !== home && !s.stock.people && !s.plan.village).sort((a, b) => away(a) - away(b));
    empty.forEach((shelter, n) => {
      // The first says what the tower is. The next ones, who has its parts.
      const i = n - 1, part = PARTS[i], holder = part && world.shelters.list.find((s) => s.stock.part === part), last = LAST[i - PARTS.length], spot = shelter.layout.spots[shelter.layout.spots.length - 1];
      const from = shelter.plan;
      const text = n === 0 ? `There is a radio tower on the high ground ${compass(at.x - from.x, at.z - from.z)} of here. Its red light still blinks at night. The set is dead: somebody took the battery, the fuse and the handset. Fit them and it might reach someone. It will be loud.` : holder ? `The people in ${holder.layout.name.replace(/^A/, 'a')} ${compass(holder.plan.x - from.x, holder.plan.z - from.z)} of here, ${howFar(Math.hypot(holder.plan.x - from.x, holder.plan.z - from.z))}, ${HELD[part]}.${CONFIG.family.enabled ? ` ${kinWith(part)!.seen}.` : ''}` : last;
      if (text) this.list.push({ key: `note:${n}`, shelter, place: { ...spot, x: spot.x + 0.16, turn: [0, 0.8, 0] }, text });
    });
    return this.list;
  }

  read(key: string): string { this.seen.add(key); return this.list.find((n) => n.key === key)?.text ?? ''; }
  /** Everything read so far, to look back on. */
  get known(): string[] { return this.list.filter((n) => this.seen.has(n.key)).map((n) => n.text); }

  save(): string[] { return [...this.seen]; }
  load(s: string[]): void { this.seen = new Set(s.map(String)); }
}
