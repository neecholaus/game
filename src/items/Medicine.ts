import { CONFIG } from '../config';
import type { Condition } from '../player/Condition';
import type { Player } from '../player/Player';
import type { Inventory } from './Inventory';
import type { ItemId } from './items';

/** Treats him with the best thing in the pack. Nothing is used up unless he finishes. */
export class Medicine {
  onStart: (what: ItemId) => void = () => {};
  onDone: (what: ItemId) => void = () => {};

  constructor(private player: Player, private bag: Inventory, private condition: Condition) {}

  /** What H would use, or null when nothing would help. */
  get best(): ItemId | null {
    const { bag, condition: c } = this, kit = bag.count('kit') > 0, bandage = bag.count('bandage') > 0;
    if (kit && c.health < 0.7) return 'kit';
    if (c.bleeding) return bandage ? 'bandage' : kit ? 'kit' : null;
    return kit && c.health < 0.9 ? 'kit' : null;
  }

  /** Returns why not, or null once he has started. */
  use(): string | null {
    const what = this.best;
    if (this.player.busy) return null;
    if (this.bag.arms) return 'Put it down first';
    if (!what) return this.condition.bleeding || this.condition.health < 0.9 ? 'Nothing to treat it with' : 'You are not badly hurt';
    this.onStart(what);
    this.player.kneelFor(what === 'kit' ? CONFIG.health.kitSeconds : CONFIG.health.bandageSeconds, () => {
      if (!this.bag.take(what)) return;
      if (what === 'kit') this.condition.mend(CONFIG.health.kitMends); else { this.condition.bind(); this.condition.mend(CONFIG.health.bandageMends); }
      this.onDone(what);
    });
    return null;
  }
}
