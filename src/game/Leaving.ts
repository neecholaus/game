import { CONFIG } from '../config';
import { clamp } from '../core/math';
import type { Survivor, Survivors } from '../creatures/Survivors';
import type { Family, Member, Offer } from '../family/Family';
import type { Player } from '../player/Player';
import { createPlane } from '../world/planeModel';
import type { World } from '../world/World';
import type { Signal } from './Signal';

/** Where the plane comes in from, and how far from the middle of the lake it stops. */
const FROM = 0.7;
const spoken = (n: string[]) => n.length < 2 ? n[0] ?? '' : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;

/** The end of it: the plane on the ice, whoever else heard the call, and who gets on. */
export class Leaving {
  readonly model = createPlane();
  private here: Survivor[] = [];
  private came = false;
  private walk = 0;
  /** Seconds in which a second press means it. */
  private sure = 0;
  notify: (text: string) => void = () => {};
  say: (...lines: string[]) => void = () => {};
  /** Hours since the first midnight. */
  now: () => number = () => 0;

  constructor(private world: World, private signal: Signal, private family: Family, private band: Survivors, private player: Player) { this.model.object.visible = false; }

  enter(world: World): void { this.world = world; this.here = []; this.came = false; this.walk = this.sure = 0; this.model.object.visible = false; }

  private get stand(): { x: number; z: number } { const l = this.world.gen.rescue!, out = Math.min(22, l.radius * 0.4); return { x: l.x + Math.sin(FROM) * out, z: l.z + Math.cos(FROM) * out }; }
  private near(m: Member, reach: number): boolean { const { x, z } = this.stand; return Math.hypot(m.position.x - x, m.position.z - z) < reach; }
  /** Whoever is close enough to climb in with him, and whoever is not. */
  get aboard(): Member[] { return this.family.members.filter((m) => m.where === 'arms' || (['follow', 'stay', 'down', 'hide'].includes(m.where) && this.near(m, CONFIG.rescue.boards))); }
  get behind(): Member[] { const on = this.aboard; return this.family.members.filter((m) => !on.includes(m)); }

  /** What can be done beside the plane. */
  actions(): Offer[] {
    const { signal, player } = this, { x, z } = this.stand;
    if (signal.stage !== 'waiting' || player.mount || Math.hypot(player.position.x - x, player.position.z - z) > CONFIG.rescue.reach) return [];
    const on = this.aboard, left = this.behind, all = this.family.members.length;
    if (on.length && signal.told === 'lie' && !signal.persuaded) return [
      { key: 'G', code: 'KeyG', hint: '“There are more of us”', run: () => { signal.persuade(); this.say('Nobody answers. The engine drops to a mutter.', '“…Get them in. Quickly.”'); } },
    ];
    const go = () => {
      if (left.length && this.sure <= 0) { this.sure = 5; return this.notify(`${spoken(left.map((m) => m.kin.name))} ${left.length > 1 ? 'are' : 'is'} not here`); }
      signal.leave();
    };
    const hint = !all || !left.length ? 'Get on' : `Go without ${spoken(left.map((m) => m.kin.name))}`;
    return [{ key: 'G', code: 'KeyG', hint: this.sure > 0 && left.length ? `${hint}. Again, if you mean it` : hint, run: go }];
  }

  update(dt: number): void {
    this.sure -= dt;
    this.fly(dt);
    const { signal, player: { position: p } } = this, l = this.world.gen.rescue!, far = Math.hypot(p.x - l.x, p.z - l.z);
    const expected = signal.stage === 'landing' || signal.stage === 'waiting' || (signal.stage === 'answered' && this.now() > signal.due - CONFIG.rescue.bandEarly);
    if (!expected || signal.told !== 'truth') { if (this.came) this.disperse(); return; }
    if (!this.came && far < 170) this.gatherBand();
    if ((this.walk -= dt) > 0) return;
    this.walk = 14;
    // Round the shore until there is something to walk to.
    for (const s of this.here) {
      const a = Math.random() * 6.28, out = l.radius * 0.8;
      s.leaves = signal.stage === 'waiting' ? this.stand : { x: l.x + Math.sin(a) * out, z: l.z + Math.cos(a) * out };
    }
  }

  /** Whoever is left of them heard it too. */
  private gatherBand(): void {
    this.came = true;
    const l = this.world.gen.rescue!, p = this.player.position, away = Math.atan2(l.x - p.x, l.z - p.z);
    const homes = this.world.shelters.list.filter((s) => this.band.living(s) > 0).sort((a, b) => Math.hypot(a.plan.x - l.x, a.plan.z - l.z) - Math.hypot(b.plan.x - l.x, b.plan.z - l.z));
    const count = Math.min(CONFIG.rescue.band, homes.reduce((n, s) => n + this.band.living(s), 0));
    for (let i = 0; i < count; i++) {
      const a = away + (i - (count - 1) / 2) * 0.35, out = l.radius + 26, s = this.band.post(`lake.${i}`, homes[i % homes.length], { x: l.x + Math.sin(a) * out, z: l.z + Math.cos(a) * out }, i);
      if (s) { s.leaves = { x: l.x + Math.sin(a) * l.radius * 0.8, z: l.z + Math.cos(a) * l.radius * 0.8 }; this.here.push(s); }
    }
  }
  private disperse(): void { for (const s of this.here) if (s.alive && this.band.list.includes(s) && s.position.distanceTo(this.player.position) > 70) this.band.dismiss(s); this.here = []; this.came = false; }

  /** Lights low over the trees, down onto the ice, and standing there with the engine turning. */
  private fly(dt: number): void {
    const { signal, model: { object, lamp, propeller } } = this, down = signal.stage === 'waiting';
    object.visible = signal.stage === 'landing' || down;
    if (!object.visible) return;
    const l = this.world.gen.rescue!, at = this.stand, t = down ? 1 : clamp(signal.landing / CONFIG.rescue.landing), out = (1 - t) ** 1.3 * 360;
    object.position.set(at.x + Math.sin(FROM) * out, l.level + 0.05 + (1 - t) ** 1.6 * 85, at.z + Math.cos(FROM) * out);
    object.rotation.set(-0.06 * (1 - t), FROM + Math.PI, 0);
    propeller.rotation.z += dt * (down ? 19 : 43);
    lamp.scale.setScalar((down ? 2.2 : 11 - 6 * t) + Math.sin(signal.landing * 17) * 0.3);
    if (!down) return;
    // Nobody walks through it.
    const p = this.player.position, dx = p.x - at.x, dz = p.z - at.z, sin = Math.sin(object.rotation.y), cos = Math.cos(object.rotation.y), z = clamp(dx * sin + dz * cos, -4.6, 3), ox = dx - sin * z, oz = dz - cos * z, gap = Math.hypot(ox, oz);
    if (gap < 1 && gap > 1e-4 && !this.player.mount) { p.x += (ox / gap) * (1 - gap); p.z += (oz / gap) * (1 - gap); }
  }

  /** The last words, by who is with him. */
  ending(lasted: string): { title: string; lines: string[] } {
    const on = this.aboard, left = this.behind, { signal } = this;
    if (!this.family.members.length) return { title: 'Someone came', lines: [`You lasted ${lasted}.`, 'They wore no markings, and nobody aboard would say who had answered you.', 'But it was warm, and you slept.'] };
    if (!left.length) return { title: 'All four of you', lines: [`It took ${lasted}.`, signal.told === 'lie' ? 'You had told them one. Nobody aboard said a word about it.' : 'You had told them four, and there were four seats.', `${on.find((m) => m.kin.id === 'younger')?.kin.name ?? 'The little one'} was asleep before the trees were out of sight. Nobody let go of anybody.`] };
    const words = left.map(({ kin: { name }, where, holder }) =>
      where === 'held' || where === 'led' ? `${name} is still in ${holder!.layout.name.replace(/^An? /, 'the ')}, knocking on the wall. Three, a gap, then three more.`
        : where === 'home' ? `${name} has kept the stove in, and is listening for your boots at the door.`
          : `${name} was told you would not be long, and is waiting where you said to wait.`);
    return { title: on.length ? `${spoken(on.map((m) => m.kin.name))}, and not ${spoken(left.map((m) => m.kin.name))}` : 'Only you', lines: [`It took ${lasted}.`, ...words, on.length ? 'From the air there was one thread of smoke. Nobody said whose it was.' : 'There were three empty seats. You sat where you could not see them.'] };
  }
}
