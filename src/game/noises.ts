import { Vector3 } from 'three';
import type { Flare } from '../items/Flares';
import type { Parts } from './parts';
import { FIREARMS } from '../gear/firearms';
import { clamp } from '../core/math';
import { surfaceOf } from '../audio/Footsteps';

/** What everything sounds like from where he stands, and the prints it leaves in the snow. */
export function createNoises(g: Parts) {
  const { player, sound, hud, playAt, zombies, survivors, birds, gunfire, puffs, fires, wildfire, torch, flares, sled, family, hear, wolves, grazers, spills, alight, rolling, footprints } = g;

  /** Shut doors and walls between him and it take the edge off a sound. */
  sound.muffled = (spot) => {
    const a = g.world.shelters.at(player.position.x, player.position.z), b = g.world.shelters.at(spot.x, spot.z);
    return a === b ? 0 : Math.max(a ? (a.open ? 0.35 : 0.9) : 0, b ? (b.open ? 0.35 : 0.9) : 0);
  };
  fires.onCrackle = (where, heat) => {
    playAt('crackle', where, 0.4 + 0.6 * heat, 6);
    if (Math.random() < 0.35) playAt('pop', where, 0.3 + Math.random() * 0.7, 6);
  };
  fires.onFlare = (fire) => playAt('flare', fire, 0.8, 6);
  fires.onOut = (fire) => playAt('hiss', fire, 1, 6);
  wildfire.onCatch = (tree) => { playAt('flare', tree, 1.4, 14); hud.notify('The tree has caught fire'); };
  spills.onEat = (_, where, broken) => { if (broken) { playAt('crash', where, 1, 20); } };
  alight.onCatch = (who) => playAt('flare', who.position, 0.8, 16);
  /** The steady roar of the nearest blaze, with the torch fluttering close to the ear. */
  function hearFire(): void {
    const blaze = fires.loudest;
    const loud = blaze ? hear(blaze, 5 * blaze.power) * blaze.heat * Math.min(1.5, blaze.power) : 0, own = torch.lit ? 0.16 : 0;
    sound.setFire(loud + own, blaze && loud > own ? blaze : player.position);
    // The nearest flare hisses.
    let near: Flare | null = null, most = 0;
    for (const f of flares.all) { const l = f.state === 'held' ? 0.42 : hear(f, 9); if (l > most) { most = l; near = f; } }
    sound.setFlare(near ? most : 0, near ?? player.position);
  }
  rolling.onBump = (round, force) => playAt('thud', round, Math.min(1, 0.35 + force), 8);
  rolling.onCrunch = (round, speed) => {
    sound.footstep(surfaceOf(g.world.siteAt(round.x, round.z)), Math.min(0.8, 0.2 + speed * 0.15) * hear(round, 8), 0, round);
  };
  birds.onSong = (kind, where) => playAt(kind, where, kind === 'croak' ? 0.8 : 1, kind === 'croak' ? 40 : 16);
  birds.onFlush = (where) => playAt('flutter', where, 0.9, 12);
  wolves.onSound = (kind, where, loudness) => playAt(kind, where, loudness, kind === 'howl' ? 60 : 12, true);
  wolves.onStep = (x, z, heading) => {
    if (Math.hypot(x - player.position.x, z - player.position.z) < 28 && g.world.siteAt(x, z).snowDepth > 0.07) footprints.add(x, z, heading, 0.15, (px, pz) => g.world.heightAt(px, pz));
  };
  grazers.onSound = (kind, where, loudness) => playAt(kind, where, loudness, kind === 'bugle' ? 70 : 18, true);
  grazers.onStep = (one, x, z) => {
    const d = Math.hypot(x - player.position.x, z - player.position.z);
    if (one.speed > 4 && d < 45 && Math.random() < 0.5) playAt('thump', { x, z }, 0.3 * one.size, 12);
    if (d < 30 && g.world.siteAt(x, z).snowDepth > 0.07) footprints.add(x, z, one.heading, 0.12 * one.size, (px, pz) => g.world.heightAt(px, pz));
    if (one.speed > 5 && d < 40 && Math.random() < 0.6) puffs.emit(new Vector3(x, g.world.heightAt(x, z) + 0.1, z), new Vector3((Math.random() - 0.5) * 1.2, 0.9 + Math.random(), (Math.random() - 0.5) * 1.2), 0.8, 0.35, 0.3, undefined, 2);
  };
  zombies.onSound = (kind, where, loudness) => playAt(kind, where, loudness, kind === 'scream' ? 38 : kind === 'beat' || kind === 'glass' ? 16 : 13, true);
  zombies.onStep = (x, z, heading, dragged) => {
    const d = Math.hypot(x - player.position.x, z - player.position.z);
    if (d < 22) sound.footstep(surfaceOf(g.world.siteAt(x, z)), (dragged ? 0.5 : 0.75) * hear({ x, z }, 7), 0, { x, z });
    if (d < 32 && g.world.siteAt(x, z).snowDepth > 0.07) footprints.add(x, z, heading, dragged ? 0.46 : 0.36, (px, pz) => g.world.heightAt(px, pz));
  };
  survivors.onSound = (kind, where, loudness) => playAt(kind, where, loudness, kind === 'shout' ? 30 : 13, true);
  survivors.onStep = (x, z, heading, side) => {
    const d = Math.hypot(x - player.position.x, z - player.position.z), site = g.world.siteAt(x, z);
    if (d < 24) sound.footstep(surfaceOf(site), 0.8 * hear({ x, z }, 7), 0, { x, z });
    if (d < 40 && site.snowDepth > 0.07 && !g.world.shelters.at(x, z)) footprints.add(x, z, heading, 0.36, (px, pz) => g.world.heightAt(px, pz));
    void side;
  };
  survivors.onShoot = (who, id) => {
    playAt(FIREARMS[id].bare?.shot ?? FIREARMS[id].sounds.shot, who.position, 1.2, id === 'rifle' ? 160 : 70);
    gunfire.fire(id, who, g.world, puffs);
    birds.startle(who.position.x, who.position.z, 80);
  };
  survivors.onGun = (who, id, does) => {
    if (does === 'eject') return gunfire.eject(id, who);
    const { cycle, insert, unload } = FIREARMS[id].sounds, what = does === 'cycle' ? cycle : does === 'insert' ? insert : unload;
    if (what) playAt(what, who.position, 0.8, 7);
  };
  survivors.onDoor = (where, broken) => { playAt(broken ? 'beat' : 'door', where, broken ? 1.3 : 0.8, 12); if (broken) hud.notify('The door has given way'); };
  family.onSound = (what, where, loudness) => playAt(({ knock: 'knock', cloth: 'cloth', door: 'door', shove: 'thud', hurt: 'splat' } as const)[what], where, loudness, what === 'knock' ? 14 : 9);
  family.onStep = (x, z, heading, size) => {
    const d = Math.hypot(x - player.position.x, z - player.position.z), site = g.world.siteAt(x, z);
    if (d < 18) sound.footstep(surfaceOf(site), 0.5 * size * hear({ x, z }, 6), 0, { x, z });
    if (d < 40 && site.snowDepth > 0.07 && !g.world.shelters.at(x, z)) { footprints.add(x, z, heading, 0.36 * size, (px, pz) => g.world.heightAt(px, pz)); }
  };
  sled.onGlide = (where, speed) => playAt('sled', where, clamp(speed * 0.4, 0.15, 0.9), 7);

  return { hearFire };
}
