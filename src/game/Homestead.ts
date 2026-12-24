import { CONFIG } from '../config';
import type { Inventory } from '../items/Inventory';
import type { Player } from '../player/Player';
import type { Barrier, Shelter } from '../world/shelters/Shelters';

export interface Action { key: string; code: string; hint: string; run: () => void }

/** What can be done to the inside of a shelter: boarding up, mending, the chest and the bunk. */
export class Homestead {
  say: (text: string) => void = () => {};
  onHammer: () => void = () => {};
  onPull: () => void = () => {};
  onChest: (shelter: Shelter) => void = () => {};
  onSleep: () => void = () => {};
  /** Whether anyone still lives here. */
  lived: (shelter: Shelter) => boolean = () => false;

  constructor(private player: Player, private bag: Inventory) {}

  /** Everything on offer where he stands. The keys are B, G and Z. */
  actions(shelter: Shelter | null): Action[] {
    const { player, bag } = this, { x, z } = player.position;
    if (!shelter || player.busy || bag.arms) return [];
    const out: Action[] = [], way = shelter.barrierBy(x, z, player.heading);
    if (way && !(way.isDoor && (shelter.layout.doorless || shelter.swing > 0.1))) out.push(...this.carpentry(shelter, way));
    if (shelter.by('chest', x, z)) out.push({ key: 'G', code: 'KeyG', hint: shelter.chestOpen ? 'Close chest' : 'Open chest', run: () => this.onChest(shelter) });
    if (shelter.by('bunk', x, z) && !this.lived(shelter)) out.push({ key: 'Z', code: 'KeyZ', hint: 'Sleep', run: () => this.onSleep() });
    return out;
  }

  private carpentry(shelter: Shelter, way: Barrier): Action[] {
    const { boardCost, boardSeconds, mostBoards, mends } = CONFIG.home, wood = this.bag.count('kindling'), what = way.isDoor ? 'door' : 'window';
    const out: Action[] = [];
    const work = (hint: string, done: () => void) => out.push({
      key: 'B', code: 'KeyB', hint, run: () => {
        if (wood < boardCost) return this.say(`That takes ${boardCost} kindling`);
        this.onHammer();
        this.player.kneelFor(boardSeconds, () => { for (let i = 0; i < boardCost; i++) this.bag.take('kindling'); done(); });
      },
    });
    if (way.isDoor && way.body < 0.95 && way.boards <= 0) work('Mend door', () => { way.body = Math.min(1, way.body + mends); });
    else if (way.boards < mostBoards - 0.05) work(`Board up ${what}`, () => { if (way.isDoor) shelter.open = false; way.boards = Math.min(mostBoards, Math.ceil(way.boards - 0.01) + 1); });
    // Only a door needs opening again.
    if (way.isDoor && way.boards > 0) out.push({ key: 'G', code: 'KeyG', hint: 'Pull off a board', run: () => { way.boards = Math.max(0, Math.ceil(way.boards) - 1); this.bag.stow('kindling'); this.onPull(); } });
    return out;
  }
}
