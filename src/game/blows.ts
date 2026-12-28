import { CONFIG } from '../config';
import { type Struck } from '../combat/Ballistics';
import { type Foe } from '../combat/Foes';
import { FIREARMS } from '../gear/firearms';
import { Catch, impactOf, takes } from '../combat/impact';
import { showImpact, showStrike } from '../render/impacts';
import type { Parts } from './parts';
import { Vector3 } from 'three';

/** Blows landing: who they hurt, what they take off, and how hard it is felt on both ends. */
export function createBlows(g: Parts) {
  const { self, player, rig, sound, playAt, foes, zombies, survivors, senses, gunfire, puffs, blood, limbs, wood } = g;
  const at = new Vector3(), drift = new Vector3();

  /** Blood thrown away from whatever struck the blow. */
  function bleed(who: Foe, where: Vector3, from: { x: number; z: number }, amount: number): void {
    const dx = where.x - from.x, dz = where.z - from.z, d = Math.hypot(dx, dz) || 1;
    const way = { x: dx / d, z: dz / d };
    blood.spill(where, way, amount, g.world, puffs);
    // His own small wounds soon stop, so a long trail means he needs binding up.
    blood.open(who, who === self ? 0.15 : amount);
  }

  /** An arrow does what a round would, and far more to someone who never saw it coming. */
  g.arrows.onHit = (hit, by, share, from) => {
    const open = hit.what === 'body' && hit.foe.alive && hit.foe.unaware;
    gunfire.onHits([hit], by, 'bow', share * (open ? CONFIG.bow.unaware : 1), from);
  };
  g.arrows.onLand = (hit) => {
    const soft = hit.what === 'ground';
    playAt(soft ? 'chopSnow' : 'nock', hit.at, soft ? 0.35 : 1.3, 14);
    senses.make('arrow', hit.at.x, hit.at.z, soft ? 0.55 : 1);
  };
  gunfire.onHits = (hits, by, id, share, from) => {
    const shot = new Map<Foe, { pellets: number; at: Vector3; sum: Vector3 }>();
    for (const h of hits) if (h.what === 'body') { const s = shot.get(h.foe); if (s) { s.pellets++; s.sum.add(h.at); if (h.at.y > s.at.y) s.at = h.at; } else shot.set(h.foe, { pellets: 1, at: h.at, sum: h.at.clone() }); }
    for (const [foe, { pellets, at: where, sum }] of shot) {
      const { pellets: load, power: each, kick } = by.guns[id].numbers, power = pellets * share * each, felt = impactOf(id), landed = pellets / load;
      bleed(foe, where, from, Math.min(1.4, 0.5 + power * 0.6) * felt.blood);
      foe.hit({ power, from, at: where, by: 'shot', quiet: FIREARMS[id].quiet && !by.bare, centre: sum.divideScalar(pellets), tears: load > 1 ? landed : undefined, takes: takes(id, landed, where.distanceTo(from)), drives: felt.drives * (load > 1 ? Math.min(1, 0.26 + 0.53 * power) : Math.min(1.2, share)) });
      if (thumped <= 0) { thumped = 0.09; playAt('thump', where, felt.thump, 14); }
      if (by !== player) continue;
      if (felt.jolts) rig.kick(kick + felt.jolts);
      caught.hold(felt.stops);
    }
    severedNow = false;
    if (by === player) for (const h of hits) breach(h, from, impactOf(id).breaks);
    for (const h of hits) if (h.what === 'prop') g.alarm.knock(h.at.x, h.at.z, 0.3);
    const wall = hits.find((h) => h.what === 'prop' || h.what === 'building');
    if (wall) playAt('chopWood', wall.at, 0.5, 10);
  };
  /** What a shot does to a building on its way: glass goes, and doors and boards are chewed through. */
  function breach(hit: Struck, from: Vector3, force: number): void {
    const near = g.world.shelters.near(hit.at.x, hit.at.z), mine = g.world.shelters.near(from.x, from.z);
    for (const s of new Set([mine, near])) {
      const pane = s?.paneBetween(from, hit.at);
      if (!pane) continue;
      pane.barrier.body = 0;
      playAt('glass', pane.at, 1, 16);
      for (let i = 0; i < 14; i++) puffs.emit(pane.at, drift.set((Math.random() - 0.5) * 3, Math.random() * 1.6, (Math.random() - 0.5) * 3), 0.5 + Math.random() * 0.3, 0.02 + Math.random() * 0.02, 0.8, [0.8, 0.9, 0.95], 8);
    }
    const barrier = hit.what === 'building' ? near?.barrierAt(hit.at) : null;
    if (barrier && !barrier.broken && force > 0) {
      if (barrier.hit(force)) { playAt('beat', hit.at, 1.3, 16); playAt('crash', hit.at, 0.4, 16); }
      for (let i = 0; i < 5; i++) puffs.emit(hit.at, drift.set((from.x - hit.at.x) * 0.2 + Math.random() - 0.5, Math.random() * 1.5, (from.z - hit.at.z) * 0.2 + Math.random() - 0.5), 0.6, 0.035, 1, [0.5, 0.36, 0.22], 8);
    }
  }
  /** Everything catches for an instant as a blow lands. */
  const caught = new Catch();
  let severedNow = false;
  /** Seconds before another low knock, or another piece coming off, is worth hearing by itself. */
  let thumped = 0, torn = 0;
  /** The axe being wrenched back out, and who it is still in. */
  let dragging: { foe: Foe; left: number } | null = null;
  /** How far a long burst has set the gun wandering, 0 to 1. */
  let wild = 0;
  zombies.onSever = survivors.onSever = (who, piece, way, power) => {
    severedNow = true;
    limbs.toss(piece, way, power);
    const from = piece.object.position.clone();
    blood.spill(from, way, 1.3, g.world, puffs);
    blood.gush(() => from.set(who.position.x, Math.max(who.position.y + 0.15, from.y - 0.02), who.position.z));
    blood.open(who, 1.2);
    if (torn > 0) return;
    torn = 0.07;
    playAt('splat', who.position, 1.3, 12);
    playAt('chopWood', who.position, 0.4, 10);
  };
  player.onImpact = (hit) => {
    const foe = hit.target ? null : foes.inReach(player.position, hit.heading, 2.2) ?? underfoot(hit.heading);
    if (foe) {
      // Looking down at someone standing goes for the legs.
      const low = foe.middle > 1 && rig.gazePitch < -0.22, h = hit.heading, across = hit.style === 'side' ? 0.85 : 0.1;
      at.copy(foe.position).setY(foe.position.y + (low ? 0.5 : foe.middle * (foe.middle > 1 ? 1.25 : 1)));
      showStrike(at, hit.power, puffs);
      bleed(foe, at, player.position, 0.45 + 0.55 * hit.power);
      const felt = impactOf('axe'), living = foe.alive, full = takes('axe', 1, 0);
      sound.play('thud', 0.6 + 0.4 * hit.power);
      sound.play('thump', felt.thump * (0.4 + 0.6 * hit.power));
      foe.hit({ power: hit.power, from: player.position, at: at.clone(), by: 'axe', way: { x: Math.sin(h) * 0.55 + Math.cos(h) * across, z: Math.cos(h) * 0.55 - Math.sin(h) * across }, takes: full, drives: felt.drives * (0.3 + 0.7 * hit.power) });
      const killed = living && !foe.alive;
      rig.kick(hit.power * (killed ? 1.6 : 1.15));
      // Through a limb it carries on, and through a killing blow; into a body it sticks, and has to be wrenched out.
      if (!severedNow && !killed) { player.animator.swing.lodge(); if (hit.power > 0.8) dragging = { foe, left: 0.2 }; }
      severedNow = false;
      caught.hold(felt.stops * (0.4 + 0.6 * hit.power) * (killed ? 1.35 : 1));
      return;
    }
    if (!hit.target && hit.style === 'side') return; // a level swing at nothing just cuts air
    showImpact(hit, puffs);
    sound.play(!hit.target ? 'chopSnow' : hit.material === 'wood' ? 'chopWood' : 'chopStone', 0.45 + 0.55 * hit.power);
    rig.kick(hit.target ? hit.power : 0.4);
    if (hit.target) senses.make('chop', player.position.x, player.position.z, 0.5 + 0.5 * hit.power);
    if (hit.target) wood.hit(hit.target, hit.point, hit.power, player.heading);
  };

  let aimedAt: Foe | null = null;/** With his eyes on the ground, a body lying there. */
  const underfoot = (heading: number): Foe | null => (rig.gazePitch < -0.22 ? foes.fallen(player.position, heading, 1.7) : null);
  player.foe = (heading, reach) => (aimedAt = foes.inReach(player.position, heading, reach) ?? underfoot(heading))?.position ?? null;
  player.foeLow = () => (aimedAt?.middle ?? 1) < 0.4;

  return {
    bleed,
    /** Everything catches for a moment. */
    stop: (seconds: number): void => caught.hold(seconds),
    /** A gun has just gone off in his hands. `much` is how far each shot sets it wandering. */
    shook(much: number): void { wild = Math.min(0.7, wild + much); },
    get wild(): number { return wild; },
    /** Takes the real time gone by and gives back how much the world should live through. */
    pass(dt: number): number {
      dt = caught.pass(dt);
      thumped -= dt; torn -= dt;
      wild = Math.max(0, wild - dt * 1.1);
      if (dragging && (dragging.left -= dt) <= 0) {
        // It comes back a little way with the blade.
        const { foe } = dragging, dx = player.position.x - foe.position.x, dz = player.position.z - foe.position.z, d = Math.hypot(dx, dz) || 1;
        if (foe.alive && d < 3) { foe.knock?.(dx / d, dz / d, Math.min(0.3, Math.max(0, d - 0.9))); sound.play('splat', 0.45); }
        dragging = null;
      }
      return dt;
    },
  };
}
