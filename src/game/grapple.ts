import { Vector3 } from 'three';
import { CONFIG } from '../config';
import { Throw } from '../combat/Throw';
import { clamp } from '../core/math';
import type { Zombie } from '../creatures/Zombies';
import { GrabCue } from '../ui/GrabCue';
import type { Parts } from './parts';

/** The dead laying hands on him: seeing it coming, throwing one down, and fighting loose. */
export function createGrapple(g: Parts, hud: HTMLElement, stops: (seconds: number) => void) {
  const { player, rig, input, zombies, sound, playAt, puffs, senses } = g, c = CONFIG.grapple;
  const cue = new GrabCue(hud), at = new Vector3(), drift = new Vector3(), hold = new Vector3();
  /** Seconds a press still counts for, if it came a touch early. */
  let asked = 0;
  let had = false;

  const throws = (z: Zombie) => !z.snagged && !z.crawls;
  /** Room beside him for it to come down in, and better still another of them to come down on. */
  function sideFor(z: Zombie, from: number): 1 | -1 {
    const { position: p } = player, score = (side: number) => {
      const a = from + side * c.round, x = p.x + Math.sin(a) * 1.2, y = p.z + Math.cos(a) * 1.2;
      at.set(x, 0, y); g.world.resolveCollisions(at, 0.4);
      const blocked = Math.hypot(at.x - x, at.z - y), near = zombies.list.some((o) => o !== z && o.alive && Math.hypot(o.position.x - x, o.position.z - y) < 1);
      return blocked * 4 - (near ? 1 : 0) - side * 0.1 * rig.side;
    };
    return score(1) <= score(-1) ? 1 : -1;
  }
  /** Just above its head, wherever that is. */
  const over = (z: Zombie) => { z.rig.bones.head.getWorldPosition(at); at.y += 0.42; return at; };
  /** Down it goes, or if it is on its belly already, off it goes. */
  function hurl(z: Zombie): boolean {
    if (!player.canGrapple || z.snagged) return false;
    if (!player.stamina.spend(CONFIG.stamina[z.crawls ? 'step' : 'throw'], true)) return false;
    const { position: p } = player, from = Math.atan2(z.position.x - p.x, z.position.z - p.z);
    const t = new Throw(p, from, player.heading, sideFor(z, from), !throws(z), Math.hypot(z.position.x - p.x, z.position.z - p.z));
    player.grapple(t);
    if (t.kick) zombies.kickOff(z, t); else zombies.hurl(z, t);
    asked = 0; input.used('KeyR');
    sound.play('effort', CONFIG.grunts.loud * 1.1);
    sound.play('whoosh', 0.8);
    sound.play('cloth', 1);
    rig.kick(0.4);
    return true;
  }
  zombies.onFree = hurl;
  zombies.onKick = (z) => { sound.play('effort', CONFIG.grunts.loud * 1.1); playAt('thump', z.position, 1, 10); z.reeling = 1; rig.kick(0.8); };
  zombies.onSlam = (where, hard) => {
    playAt('thud', where, 1.3, 16); playAt('thump', where, 1, 14);
    stops(c.stops); rig.kick(1.5 * hard);
    senses.make('vault', where.x, where.z, 0.7);
    at.set(where.x, where.y + 0.12, where.z);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28, v = 1.2 + Math.random() * 1.6; puffs.emit(at, drift.set(Math.sin(a) * v, 0.5 + Math.random() * 1.1, Math.cos(a) * v), 0.9, 0.35, 0.4, undefined, 2.4); }
  };

  return {
    /** Before he moves. */
    update(dt: number): void {
      asked = Math.max(0, asked - dt);
      const press = input.wasPressed('KeyF'), { holder } = zombies;
      player.held = player.grabbed && holder ? hold.copy(holder.position).setY(holder.position.y - (holder.below ? 0.8 : 0)) : null;
      rig.gripped = player.held ? 1 : 0;
      if (player.held && !had) { rig.kick(1.1); sound.play('cloth', 1); }
      had = player.held !== null;
      if (had) {
        // On a controller they share a button.
        input.used('KeyR');
        // Whatever he presses to get away, it helps.
        if (press || input.wasPressed('Space') || input.wasPressed('AltLeft') || input.wasPressed('AltRight')) { player.wrench(c.tap); cue.beat(); rig.kick(0.3); sound.play('cloth', 0.7); }
        else if (input.isHeld('KeyF')) player.wrench(c.leans * dt);
        return;
      }
      if (press) asked = c.early;
      if (asked <= 0) return;
      const z = zombies.lunging ?? zombies.within(player.position, player.heading, c.first);
      if (z) hurl(z);
    },
    /** Once the camera is where it will be for this picture. */
    show(): void {
      const { lunging: z, holder } = zombies, key = input.label('KeyF');
      if (player.held && player.grabbed && holder && !player.down) return cue.show(over(holder), rig.camera, clamp(player.struggle / zombies.hold(holder)), true, key, 'Break free');
      if (z && !player.down && player.canGrapple && player.stamina.level > CONFIG.stamina.throw * 0.6 && !z.snagged) return cue.show(over(z), rig.camera, 1 - z.time / c.lungeSeconds, false, key, z.crawls ? 'Kick' : 'Throw');
      cue.hide();
    },
  };
}
