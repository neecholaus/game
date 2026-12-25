import { CONFIG } from '../config';
import { clamp } from '../core/math';
import { FIREARMS, isFirearm } from '../gear/firearms';
import { GEAR } from '../gear/gear';
import type { Keyed } from '../gear/Keys';
import type { GearId } from '../gear/types';
import type { Choice } from '../ui/WeaponWheel';
import { isKeepsake, nameOf, type FindId } from '../items/Pickups';
import { ITEMS, type ItemId } from '../items/items';
import { type Fire } from '../world/Fires';
import type { Does } from '../vehicles/Garage';
import type { Parts } from './parts';
import { createUnpacking } from '../car/unpacking';
import { Vector3 } from 'three';

type Thrown = 'flare' | 'molotov';

/** Everything he does with his hands besides fighting: picking up, putting down, feeding fires, lighting and throwing, drawing and putting away. */
export function createHands(g: Parts) {
  const { player, rig, input, sound, hud, prompt, senses, fires, wildfire, torch, flares, molotovs, sled, garage, car, family, keys, bag, bagView, gather, pickups, chest, food, cold, loadout, guns, homestead, signal, leaving, notes, reading, shellCount, weaponBar } = g;
  const THROWN = { flare: { kit: flares, throws: CONFIG.flare.throws }, molotov: { kit: molotovs, throws: CONFIG.molotov.throws } } as const;
  /** The flare or bottle in his left hand, if there is one. */
  const inLeft = (): Thrown | null => (flares.held ? 'flare' : molotovs.held ? 'molotov' : null);
  /** Whether his left hand is taken up with something burning. */
  const litHand = () => torch.lit || inLeft() !== null;

  /** What E would do here: feed the fire at your feet, or build one if you have the kindling. */
  function fireAction(): { hint: string | null; run: () => void } | null {
    const { x, z } = player.position;
    const kindling = bag.list.find((i) => i.id === 'kindling')?.count ?? 0;
    const fire = fires.nearest(x, z, CONFIG.fire.reach);
    if (fire?.stove && !player.busy) {
      const cold = fire.fuel <= 0;
      if (bag.arms?.id === 'round' && cold) return { hint: null, run: () => hud.notify('Get it going with kindling first') };
      if (bag.arms?.id === 'round') return { hint: 'Put log in stove', run: () => { player.carry(null); bag.hold(null); fires.feed(fire, 'round'); sound.play('clunk'); } };
      if (kindling > 0) return { hint: cold ? 'Light the stove' : 'Add kindling', run: () => { bag.take('kindling'); fires.feed(fire, 'kindling'); sound.play('clunk'); } };
      return { hint: null, run: () => hud.notify(cold ? 'Lighting it takes kindling' : 'Nothing to burn') };
    }
    if (fire) {
      if (bag.arms?.id === 'round' && fire.fuel <= 0) return { hint: null, run: () => hud.notify('Light it with kindling first') };
      if (bag.arms?.id === 'round') return { hint: 'Add log to fire', run: () => { player.carry(null); bag.hold(null); fires.feed(fire, 'round'); sound.play('thud'); warnOfTrees(fire); } };
      if (kindling > 0) return { hint: fire.fuel > 0 ? 'Add kindling' : 'Light it again', run: () => { bag.take('kindling'); fires.feed(fire, 'kindling'); sound.play('clunk'); } };
      return { hint: null, run: () => hud.notify('Nothing to burn') };
    }
    return { hint: null, run: () => {
      const need = CONFIG.fire.kindlingToBuild;
      if (bag.arms) return hud.notify('Put it down first');
      if (kindling < need) return hud.notify(`A fire needs ${need} kindling`);
      const ahead = 1.15, spot = g.world.freeSpot(x + Math.sin(player.heading) * ahead, z + Math.cos(player.heading) * ahead, 0.55);
      const problem = fires.obstacle(spot.x, spot.z);
      if (problem) return hud.notify(problem);
      sound.play('clunk');
      player.kneelFor(CONFIG.fire.buildSeconds, () => {
        for (let i = 0; i < need; i++) bag.take('kindling');
        warnOfTrees(fires.build(spot.x, spot.z));
      });
    } };
  }

  /** The flare in his hand is what a click will light, and then throw. */
  let flareOut = false;
  /** A click has been used up on a flare, until the button comes up again. */
  let spent = false;
  /** What he put away to hold a flare, to be brought out again after. */
  let setAside: GearId | null = null;
  const thrownTo = new Vector3(), along = new Vector3();
  /** Its number brings one out unlit, or puts it away again. `both` keeps what is in his right hand, and leaves the click to that. */
  function takeThrown(what: Thrown, both: boolean): void {
    const right = loadout.chosen, has = inLeft();
    if (has && has !== what) {
      if (THROWN[has].kit.held!.lit) return hud.notify(`Throw the ${has} first`);
      if (!bag.count(what)) return hud.notify(`No ${what}s left`);
      if (!pocketThrown()) return;
    } else if (has) {
      const { lit } = THROWN[has].kit.held!;
      if (!both && !lit) { if (pocketThrown()) handFree(); return; }
      if (!both) { if (flareOut) hud.notify('Click to throw it'); flareOut = true; return; }
      if (!right && setAside && !GEAR[setAside].twoHanded) loadout.put(setAside);
      if (loadout.chosen) { flareOut = false; setAside = null; player.wantGun(); }
      return;
    }
    if (bag.arms || sled.towed) return hud.notify(bag.arms ? 'Put it down first' : 'Let go of the sled first');
    if (player.busy || player.tossing || player.grabbed) return;
    if (torch.lit) return hud.notify('Put the torch out first');
    if (both && right && GEAR[right].twoHanded) return hud.notify(`The ${GEAR[right].name.toLowerCase()} needs both hands`);
    if (!bag.take(what)) return hud.notify(`No ${what}s left`);
    THROWN[what].kit.draw();
    sound.play('cloth', 0.5);
    const left = `${bag.count(what) || 'None'} left`;
    if (both && right) { flareOut = false; setAside = null; player.wantGun(); hud.notify(`Click to light it. ${left}`); return; }
    putAside();
    hud.notify(`Click to light it. ${left}`);
  }
  /** An unlit one goes back in the pack. False if it is burning, or there is no room. */
  function pocketThrown(): boolean {
    const has = inLeft();
    if (!has || THROWN[has].kit.held!.lit) return false;
    if (!bag.stow(has, 1)) { hud.notify('No room'); return false; }
    THROWN[has].kit.pocket();
    sound.play('cloth', 0.5);
    return true;
  }
  function light(): void {
    const what = inLeft()!, { kit } = THROWN[what];
    kit.strike();
    sound.play(kit === flares ? 'fizz' : 'flare', kit === flares ? 0.8 : 0.4);
    hud.notify(flareOut ? 'Click again to throw it' : `${keys.of(what)}, then click, throws it`);
  }
  function putAside(): void { setAside = loadout.chosen ?? setAside; loadout.put(null); flareOut = true; }
  /** What the mouse button does to a weapon, once what is in his other hand has had first call on it. */
  function swinging(): boolean {
    const has = inLeft();
    if (input.click && has && !THROWN[has].kit.held!.lit) {
      // Whatever is in his other hand, the first click lights it.
      if (!player.down && !player.busy && !player.grabbed) light();
      spent = true;
    } else if (flareOut && input.click && player.throwLeft(letFly)) spent = true;
    if (!input.swing) spent = false;
    return input.swing && !spent && !flareOut && !player.tossing;
  }
  function letFly(): void {
    const has = inLeft();
    if (!has) return;
    const { kit, throws } = THROWN[has];
    const { position } = player, floor = (px: number, pz: number) => g.world.heightAt(px, pz);
    rig.sight(position, floor, thrownTo, along);
    const dx = thrownTo.x - position.x, dz = thrownTo.z - position.z, d = Math.hypot(dx, dz), go = rig.mode === 'look' ? clamp(d, 1.5, throws) : 16;
    // Never behind him, however steeply the camera looks down.
    const a = d > 1.2 && rig.mode === 'look' ? Math.atan2(dx, dz) : player.heading;
    thrownTo.set(position.x + Math.sin(a) * go, 0, position.z + Math.cos(a) * go);
    kit.throw(thrownTo.setY(floor(thrownTo.x, thrownTo.z)));
    sound.play('whoosh', 0.5);
    handFree();
  }
  /** Back to the gun he had, unless he has picked something else since. */
  function handFree(): void {
    if (setAside && !loadout.chosen && loadout.has(setAside)) loadout.put(setAside);
    setAside = null;
    flareOut = false;
  }

  /** T lights one kindling at a fire to carry as a torch, or puts it out again. */
  function handleTorch(): [string, string] | null {
    const fire = fires.nearest(player.position.x, player.position.z, CONFIG.fire.reach);
    const kindling = bag.list.find((i) => i.id === 'kindling')?.count ?? 0;
    const ready = !litHand() && !bag.arms && kindling > 0 && fire !== null && fire.heat > 0.08;
    if (!input.wasPressed('KeyT')) return ready ? ['T', 'Light a torch'] : null;
    if (torch.lit) { torch.snuff(); sound.play('hiss', 0.6); }
    else if (ready) { if (loadout.chosen && GEAR[loadout.chosen].twoHanded) loadout.put(null); bag.take('kindling'); torch.ignite(); sound.play('flare', 0.5); }
    else if (bag.arms) hud.notify('Put it down first');
    else if (inLeft()) { const has = inLeft()!; hud.notify(THROWN[has].kit.held!.lit ? `Throw the ${has} first` : `${keys.of(has)} puts the ${has} away`); }
    else hud.notify(kindling > 0 ? 'Light it at a burning fire' : 'A torch needs kindling');
    return null;
  }

  /** A word of warning when a fire is close enough to set a tree alight. */
  const warned = new WeakSet<object>();
  function warnOfTrees(fire: Fire): void {
    if (warned.has(fire) || !wildfire.risky(fire.x, fire.z, fire.bulk * 1.1)) return;
    warned.add(fire);
    hud.notify('Close enough to set the trees alight');
  }

  /** Take something found into hand, onto his back or into the pack. Returns what to say, or null if it stays where it is. */
  function collect(what: FindId, count: number): string | null {
    if (what === 'backpack') { player.rig.backpack.visible = true; bag.wearPack(true); return 'Backpack equipped'; }
    if (what in GEAR) {
      const id = what as GearId;
      if (loadout.has(id)) {
        if (!isFirearm(id)) { hud.notify('You have one already'); return null; }
        const { ammo } = FIREARMS[id], n = guns[id].numbers.foundWith;
        if (!bag.stow(ammo, n)) { hud.notify('No room'); return null; }
        return `Took ${n} ${nameOf(ammo, n)} from it`;
      }
      loadout.gain(id, !(litHand() && GEAR[id].twoHanded));
      return `${GEAR[id].name}: press ${keys.of(id)} to put away or take out`;
    }
    const id = what as ItemId;
    if (!bag.stow(id, count)) { hud.notify(gather.obstacle(id) ?? 'No room'); return null; }
    return `${count > 1 ? `${count} ` : ''}${nameOf(id, count)}${id === 'flare' || id === 'molotov' ? `. ${keys.of(id)} takes one out` : FOUND[id] ?? ''}`.replace(/^./, (c) => c.toUpperCase());
  }
  const FOUND: Partial<Record<ItemId, string>> = { shells: '. R loads the shotgun', bullets: '. R loads the pistol', cartridges: '. R loads the rifle', belt: '. R loads the machine gun', arrow: '. Hold the button to draw the bow, and let go', tin: '. V to eat', bottle: '. With fuel and a bandage it makes a molotov', fuel: ' for a snowmobile', plug: ' for a snowmobile', battery: ' for a radio', fuse: ' for a radio', handset: ' for a radio', kit: '. H treats your wounds', bandage: '. H stops bleeding' };

  /** Whether the display is up: he pressed R or a number, or is loading. */
  function checking(): boolean { return weaponBar.shown || (player.gun?.loading ?? false); }

  /** What the wheel shows: everything he could bring out, by its number, and putting it all away. */
  function choices(): Choice[] {
    const left = inLeft(), list: Choice[] = loadout.owned.map((id) => ({ id, rounds: isFirearm(id) ? `${guns[id].loaded} / ${bag.count(FIREARMS[id].ammo)}` : '', held: loadout.chosen === id }));
    for (const id of ['flare', 'molotov'] as const) { const n = bag.count(id) + (left === id ? 1 : 0); if (n) list.push({ id, rounds: `${n}`, held: left === id }); }
    list.sort((a, b) => keys.of(a.id as Keyed) - keys.of(b.id as Keyed));
    return [...list, { id: 'nothing', rounds: '', held: !loadout.chosen && !left }];
  }
  /** Bring out what the wheel was left on, just as its number would. What is out already stays out. */
  function pick(id: Choice['id']): void {
    const left = inLeft(), press = (what: Keyed) => input.press(`Digit${keys.of(what)}`);
    if (id === 'nothing') { if (flareOut && left) press(left); else if (loadout.chosen && loadout.inHand) loadout.put(null); else if (left) press(left); return; }
    if (id === left || (id === loadout.chosen && !flareOut && (!player.prone || loadout.inHand === id))) return;
    press(id);
  }

  /** Number keys take things off your back and put them away. */
  function handleGear(): void {
    const both = input.running;
    if (input.wasPressed('KeyR')) { weaponBar.show(); player.bow?.letDown(); }
    for (const what of ['flare', 'molotov'] as const) if (input.wasPressed(`Digit${keys.of(what)}`) && !player.down) { loadWhenOut = false; weaponBar.show(); takeThrown(what, both); }
    for (const id of loadout.owned) {
      if (!input.wasPressed(`Digit${keys.of(id)}`)) continue;
      loadWhenOut = false;
      weaponBar.show();
      // An unlit flare makes way for whatever he picks, unless Shift asks for both. A burning one is dropped if both hands are needed.
      const has = inLeft(), kit = has && THROWN[has].kit;
      if (!bag.arms && kit?.held && loadout.chosen !== id && (GEAR[id].twoHanded || !(both || kit.held.lit))) {
        // Nobody lets a lit bottle fall at his own feet to reach for a gun.
        if (kit === molotovs && kit.held.lit) { hud.notify('Throw the molotov first'); continue; }
        if (kit.held.lit) { flares.letFall(); hud.notify('Dropped the flare'); } else if (!pocketThrown()) continue;
      }
      if (bag.arms) hud.notify('Put it down first');
      else if (litHand() && GEAR[id].twoHanded) hud.notify('Needs both hands. Put the torch out first');
      else if (both && loadout.chosen && loadout.chosen !== id && !GEAR[id].twoHanded && !GEAR[loadout.chosen].twoHanded) hud.notify('Those both go in his right hand');
      // Lying down his hands are for crawling, so what he chose last may need bringing out again.
      else {
        if (loadout.chosen !== id || (!both && (!player.prone || loadout.inHand === id))) loadout.choose(id);
        if (loadout.chosen === id) player.wantGun();
        // With a pistol or the axe the flare stays lit in his other hand.
        flareOut = inLeft() !== null && !loadout.chosen;
        setAside = null;
      }
    }
  }

  /** His own arrows, where they fell. */
  function arrowsBack(): Does[] {
    const near = g.arrows.near(player.position);
    if (!near) return [];
    return [{ key: 'G', code: 'KeyG', hint: near.count > 1 ? `Take ${near.count} arrows` : 'Take arrow', distance: near.distance * 0.5, run: () => {
      if (bag.arms) return hud.notify('Put it down first');
      if (!bag.stow('arrow', near.count)) return hud.notify('No room');
      const { whole, broken } = g.arrows.gather(player.position);
      for (let i = 0; i < near.count - whole; i++) bag.take('arrow');
      sound.play('cloth', 0.7);
      const got = whole ? `${whole > 1 ? `${whole} arrows` : 'An arrow'} back` : '', lost = broken ? `${broken > 1 ? `${broken} were` : 'one was'} broken` : '';
      hud.notify([got, lost].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()));
    } }];
  }

  /** What G would do at the sled, and how near it is. */
  function sledAction(): { hint: string; distance: number; run: () => void } | null {
    if (sled.towed || litHand() && !bag.arms) return null;
    const { distance, front } = sled.reach(player.position.x, player.position.z);
    if (distance > 0.95) return null;
    if (bag.arms) {
      if (bag.arms.id !== 'round') return null;
      if (sled.full) return { hint: 'The sled is full', distance: 0, run: () => {} };
      const { scale, variant } = bag.arms;
      return { hint: 'Put log on sled', distance: 0, run: () => { player.carry(null); bag.hold(null); sled.put(scale, variant); sound.play('clunk'); } };
    }
    if (front || sled.count === 0) return { hint: 'Pull sled', distance, run: () => { sled.towed = true; sound.play('cloth'); } };
    return { hint: 'Take log off sled', distance, run: () => {
      const log = sled.take()!;
      bag.hold({ id: 'round', ...log });
      player.carry(g.world.mover('round', log.variant).mesh, log.scale, ITEMS.round.weight);
      sound.play('cloth');
    } };
  }

  type Lidded = { chestOpen: boolean };
  const trunk: Lidded = { chestOpen: false };
  let openedChest: Lidded | null = null;
  /** Lift the lid and show what is in it, or shut it again. */
  function openChest(at: Lidded | null, chest = g.chest): void {
    if (openedChest === at) return;
    if (openedChest) openedChest.chestOpen = false;
    openedChest = at;
    if (at) at.chestOpen = true;
    bagView.setStore(at && { list: () => chest.list, put: (id) => chest.store(id), take: (id) => { if (!chest.fetch(id)) hud.notify(gather.obstacle(id) ?? 'No room'); } });
    input.freeCursor(at !== null);
    sound.play('creak', 0.25);
  }
  chest.onChange = g.boot.onChange = () => bagView.render();
  const unpack = createUnpacking(g, (open) => { if (open) openChest(trunk, g.boot); else if (openedChest === trunk) openChest(null); });
  homestead.say = (text) => hud.notify(text);
  homestead.onHammer = () => { sound.play('knock'); senses.make('chop', player.position.x, player.position.z, 0.6); };
  homestead.onPull = () => sound.play('creak', 0.7);
  homestead.onChest = (at) => openChest(openedChest === at ? null : at);
  function eat(): void {
    if (player.busy) return;
    if (!bag.take('tin')) return hud.notify('Nothing to eat');
    food.eat();
    cold.heat = Math.min(1, cold.heat + CONFIG.food.warms);
    sound.play('cloth', 0.6);
    hud.notify('That will keep you going');
  }
  bagView.onEat = eat;
  /** A bottle, a bandage for the rag, and as much fuel as one can holds. */
  function makeMolotovs(): void {
    if (player.busy || player.down || player.mount) return;
    if (bag.arms || litHand()) return hud.notify('He needs both hands');
    sound.play('pour', 0.6);
    player.kneelFor(CONFIG.molotov.makeSeconds, () => {
      const n = Math.min(CONFIG.molotov.perCan, bag.count('bottle'), bag.count('bandage'));
      if (!n || !bag.take('fuel')) return;
      for (let i = 0; i < n; i++) { bag.take('bottle'); bag.take('bandage'); bag.stow('molotov', 1); }
      sound.play('cloth', 0.6);
      hud.notify(`${n > 1 ? `${n} molotovs` : 'A molotov'}. ${keys.of('molotov')} takes one out`);
    });
  }
  bagView.makes = (from) => (from === 'bottle' && bag.count('bandage') && bag.count('fuel') ? { text: 'Make molotov', run: makeMolotovs } : null);

  /** Keys that take, put down and burn. The prompt always names what will happen. */
  let toldAboutFire = false, loadWhenOut = false;
  /** With a child in his arms he can only walk, open a door, get on the machine or put them down. */
  function whileCarrying(name: string): void {
    const { x, z } = player.position, door = g.world.shelters.near(x, z), hints: [string, string][] = [['X', `Put ${name} down`]];
    const ride = garage.actions().find((r) => r.key === 'G'), atDoor = door && !door.layout.doorless && door.atDoor(x, z, player.heading) && !(door.door.boards > 0) && !door.door.broken;
    if (atDoor) hints.push(['G', door.open ? 'Close door' : 'Open door']); else if (ride) hints.push(['G', ride.hint]);
    prompt.show(...hints);
    if (input.wasPressed('KeyX')) return family.putDown();
    if (!input.wasPressed('KeyG')) return;
    if (atDoor) { if (door.open && door.doorwayBlocked(x, z)) return hud.notify('You are in the way'); door.open = !door.open; sound.play('door', 0.8); senses.make('door', x, z); } else ride?.run();
  }

  function handleItems(dt: number): void {
    if (player.down) return prompt.hide();
    if (input.wasPressed('KeyY')) family.call();
    const off = player.busy ? [] : leaving.actions();
    if (off.length) { prompt.show(...off.map((j): [string, string] => [j.key, j.hint])); if (input.wasPressed('KeyG')) return off[0].run(); }
    if (off.length && !input.wasPressed('KeyX')) return handleGear();
    if (family.inArms && !player.mount) return whileCarrying(family.inArms.kin.name);
    handleGear();
    // Asked for while the gun was still coming off his back.
    const { gun, gunId } = player, spare = gunId ? bag.count(FIREARMS[gunId].ammo) : 0;
    if (loadWhenOut && input.click && gun?.chambered) loadWhenOut = false;
    if (loadWhenOut) player.wantGun();
    if (loadWhenOut && gun && loadout.ready === gunId && gun.idle) { gun.reload(); loadWhenOut = false; }
    if (!gun) loadWhenOut = false;
    if (car.seated) {
      const jobs = car.inside();
      prompt.show(...jobs.map((j): [string, string] => [j.key, j.hint]));
      return jobs.find((j) => input.wasPressed(j.code))?.run();
    }
    if (unpack(dt)) return;
    const letGo = sled.towed && !bag.arms;
    if (input.wasPressed('KeyX') && letGo) { sled.towed = false; sound.play('cloth'); }
    else if (input.wasPressed('KeyX') && gather.putDown(g.world)) sound.play('cloth');
    const take = input.wasPressed('KeyG');
    if (garage.ridden) {
      if (take) return garage.getOff();
      const m = garage.ridden, loadable = gun !== null && gun.idle && !gun.full && spare > 0;
      if (loadable && input.wasPressed('KeyR')) loadWhenOut = true;
      const hints: [string, string][] = m.running ? [] : [['W', m.trouble ? 'It will not start' : 'Pull the cord']];
      if (!m.running || Math.abs(m.speed) < 0.5) hints.push(['G', 'Get off']);
      if (loadable && !gun!.loaded) hints.push(['R', 'Load']);
      if (hints.length) prompt.show(...hints); else prompt.hide();
      return;
    }
    const roof = g.world.shelters.at(player.position.x, player.position.z), jobs = homestead.actions(roof);
    const kin = player.busy ? undefined : family.actions()[0];
    if (kin?.urgent) { prompt.show([kin.key, kin.hint]); if (take) kin.run(); return; }
    // Fires have a key to themselves, so nothing else about can get in its way.
    const rides = [...garage.actions(), ...car.actions(), ...g.surprises.actions(), ...g.landmarks.actions(), ...arrowsBack()], tend = player.busy ? undefined : rides.find((r) => r.key === 'E');
    const burn = tend ?? fireAction(), fireHint: [string, string][] = burn?.hint ? [['E', burn.hint]] : [];
    if (input.wasPressed('KeyE') && !player.busy && burn) return burn.run();
    const special = pickups.nearest(player.position.x, player.position.z, player.heading);
    if (special && !bag.arms) {
      // G goes to what can be picked up; anything on another key can still be done here.
      const besides = jobs.filter((j) => j.key !== 'G');
      prompt.show(['G', `${special.what === 'note' ? 'Read' : isKeepsake(special.what) ? 'Look at' : 'Take'} ${special.name}`], ...besides.map((j): [string, string] => [j.key, j.hint]), ...fireHint);
      for (const j of besides) if (input.wasPressed(j.code)) return j.run();
      if (!take) return;
      if (special.what === 'note') { pickups.take(special); sound.play('cloth', 0.5); reading.say(notes.read(special.key)); if (!notes.known[1]) hud.notify('Kept with your map'); return; }
      if (isKeepsake(special.what)) { pickups.take(special); sound.play('cloth', 0.5); reading.say(family.pickUp(special.key)); hud.notify('Kept with your map'); return; }
      const said = collect(special.what, special.count);
      if (!said) return;
      pickups.take(special);
      if (roof) g.robbed(roof);
      sound.play('cloth');
      hud.notify(said);
      return;
    }
    if (!bag.arms && !player.busy && g.world.tower.within(player.position.x, player.position.z, player.heading)) {
      const todo = signal.actions(g.world);
      if (todo.length) {
        prompt.show(...todo.map((j): [string, string] => [j.key, j.hint]));
        // Loading still matters here, with company on the way.
        const said = todo.find((j) => j.code && input.wasPressed(j.code));
        if (said) return said.run();
        if (gun && spare && gun.idle && !gun.full && input.wasPressed('KeyR')) loadWhenOut = true;
        return;
      }
    }
    for (const j of jobs) if (input.wasPressed(j.code)) return j.run();
    if (openedChest && openedChest !== trunk && (!roof || !roof.by('chest', player.position.x, player.position.z))) openChest(null);
    const door = g.world.shelters.near(player.position.x, player.position.z), indoorJobs = jobs.map((j): [string, string] => [j.key, j.hint]);
    if (jobs.some((j) => j.key === 'G')) return prompt.show(...indoorJobs, ...fireHint);
    if (!door?.layout.doorless && door?.atDoor(player.position.x, player.position.z, player.heading)) {
      if (door.door.boards > 0) return prompt.show(['', 'Boarded up from inside']);
      prompt.show(['G', door.open ? 'Close door' : 'Open door'], ...indoorJobs);
      if (!take) return;
      if (door.open && door.doorwayBlocked(player.position.x, player.position.z)) return hud.notify('You are in the way');
      if (door.door.broken) return hud.notify('The door is broken');
      door.open = !door.open;
      sound.play('door', 0.8);
      senses.make('door', player.position.x, player.position.z);
      return;
    }
    const hints: [string, string][] = indoorJobs;
    if (letGo) hints.push(['X', 'Let go of sled']);
    const loads = gun !== null && !bag.arms && !litHand();
    if (loads && !gun!.loaded && gun!.idle && spare) hints.push(['R', 'Load']);
    if (loads && input.wasPressed('KeyR')) {
      shellCount.show();
      if (gun!.full) { /* The rounds say so. */ } else if (!spare) hud.notify(`No ${nameOf(FIREARMS[gunId!].ammo, 2)} left`); else { loadWhenOut = true; player.wantGun(); }
    }
    hints.push(...fireHint);
    const lights = handleTorch();
    if (lights) hints.push(lights);
    const loose = gather.nearest(g.world), pull = sledAction(), ride = bag.arms ? undefined : rides.find((r) => r.key === 'G'), haul = ride && (!pull || ride.distance < pull.distance) ? ride : pull;
    if (haul && !(loose && !bag.arms && Math.hypot(loose.prop.x - player.position.x, loose.prop.z - player.position.z) < haul.distance)) {
      hints.push(['G', haul.hint]);
      if (take) haul.run();
      prompt.show(...hints);
      return;
    }
    const problem = loose && (litHand() && !ITEMS[loose.id].stows ? 'Needs both hands' : gather.obstacle(loose.id));
    if (loose && !problem) {
      const { name, stows } = ITEMS[loose.id];
      hints.push(['G', `${stows ? 'Take' : 'Carry'} ${name.toLowerCase()}`]);
      if (take && gather.take(g.world, loose)) {
        sound.play('cloth');
        if (!toldAboutFire && !fires.list.length && (bag.list.find((i) => i.id === 'kindling')?.count ?? 0) >= CONFIG.fire.kindlingToBuild) {
          toldAboutFire = true;
          hud.notify('Press E to build a fire');
        }
      }
    } else if (kin && !bag.arms && !litHand()) { hints.push([kin.key, kin.hint]); if (take) kin.run(); }
    else if (bag.arms) hints.push(['X', `Put down ${ITEMS[bag.arms.id].name.toLowerCase()}`]);
    else if (problem) hints.push(['', problem]);
    if (hints.length) prompt.show(...hints); else prompt.hide();
  }


  return {
    choices, pick, litHand, swinging, handFree, checking, handleItems, openChest, eat,
    get openedChest(): Lidded | null { return openedChest; },
    get inLeft(): Thrown | null { return inLeft(); },
    /** What is in his left hand is what a click will light or throw. */
    get flareOut(): boolean { return flareOut; },
    set flareOut(on: boolean) { flareOut = on; },
    reset(): void { setAside = null; flareOut = false; loadWhenOut = false; },
  };
}
