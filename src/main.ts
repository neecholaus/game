import { Color, Scene, Vector3 } from 'three';
import { trace, type Struck } from './combat/Ballistics';
import { Gunfire } from './combat/Gunfire';
import { Catch, impactOf, takes } from './combat/impact';
import type { Firearm } from './gear/Firearm';
import { FIREARMS, FIREARM_IDS, isFirearm, type FirearmId } from './gear/firearms';
import { GEAR } from './gear/gear';
import type { GearId } from './gear/types';
import { Blood } from './render/Blood';
import { Limbs } from './render/Limbs';
import { Compass } from './ui/Compass';
import { ShellCount } from './ui/ShellCount';
import { Sled } from './world/Sled';
import { lerp, clamp, damp, DEG } from './core/math';
import { surfaceOf } from './audio/Footsteps';
import { Sound } from './audio/Sound';
import { CONFIG } from './config';
import { num, Save, type SaveFile } from './game/Save';
import { askedFor, nextSeed, pin, slot } from './game/Session';
import { Input } from './core/input';
import { Birds } from './creatures/Birds';
import { Food } from './items/Food';
import { Chest } from './items/Chest';
import { Rest } from './game/Rest';
import { Homestead } from './game/Homestead';
import { Charted } from './game/Charted';
import { Opening } from './game/Opening';
import { Signal } from './game/Signal';
import { Notes } from './game/Notes';
import { Reading } from './ui/Reading';
import { glow } from './world/Tower';
import { TOWER } from './world/towerModel';
import { ScopeView } from './ui/ScopeView';
import { Headlamp } from './items/Headlamp';
import { Wolves } from './creatures/Wolves';
import { Survivors } from './creatures/Survivors';
import { Zombies } from './creatures/Zombies';
import { Foes, type Foe } from './combat/Foes';
import { preparePeople } from './people/person';
import { DEAD, SURVIVORS } from './people/looks';
import { prepareWolves } from './creatures/wolfModel';
import { Gather } from './items/Gather';
import { Inventory } from './items/Inventory';
import { ITEMS, type ItemId } from './items/items';
import { Medicine } from './items/Medicine';
import { nameOf, Pickups, type FindId } from './items/Pickups';
import { Cold } from './player/Cold';
import { Condition } from './player/Condition';
import { Player } from './player/Player';
import { AdaptiveResolution } from './render/AdaptiveResolution';
import { DayCycle } from './render/DayCycle';
import { Lightning } from './render/Lightning';
import { Rain } from './render/Rain';
import { Weather } from './render/Weather';
import { Atmosphere, MOODS, type Mood } from './render/Atmosphere';
import { CameraRig } from './render/CameraRig';
import { Footprints, GROOVE } from './render/Footprints';
import { showCrash, showImpact, showStrike } from './render/impacts';
import { Puffs } from './render/Puffs';
import { Renderer } from './render/Renderer';
import { Snowfall } from './render/Snowfall';
import { shared } from './render/uniforms';
import { AimDot } from './ui/AimDot';
import { EndScreen, span } from './ui/EndScreen';
import { Hud } from './ui/Hud';
import { InventoryView } from './ui/InventoryView';
import { MapView } from './ui/MapView';
import { Prompt } from './ui/Prompt';
import { TuningPanel } from './ui/TuningPanel';
import { Vignette } from './ui/Vignette';
import { Vitals } from './ui/Vitals';
import { WeaponBar, type Slot } from './ui/WeaponBar';
import type { PropInstance } from './world/scatter';
import { Woodcutting } from './world/Woodcutting';
import { Flares, type Flare } from './items/Flares';
import { Torch } from './items/Torch';
import { Fires, type Fire } from './world/Fires';
import { Senses } from './world/Senses';
import { SensesView } from './ui/SensesView';
import { Rolling } from './world/Rolling';
import { Wildfire } from './world/Wildfire';
import type { Shelter } from './world/shelters/Shelters';
import { World, type SavedEdits } from './world/World';
import { WorldGen } from './world/WorldGen';

const container = document.getElementById('game')!;
const hudRoot = document.getElementById('hud')!;
const startSeed = nextSeed();

const scene = new Scene();
const rig = new CameraRig();
const renderer = new Renderer(container, scene, rig.camera);
const input = new Input(renderer.gl.domElement);
const atmosphere = new Atmosphere(scene);
const clock = new DayCycle();
const weather = new Weather();
const rain = new Rain();
const lightning = new Lightning();
const snowfall = new Snowfall();
const footprints = new Footprints();
/** Furrows left by crawling. */
const furrow = new Footprints(260, GROOVE);
const puffs = new Puffs();
const resolution = new AdaptiveResolution();
const hud = new Hud(hudRoot);
const prompt = new Prompt(hudRoot);
const aimDot = new AimDot(hudRoot);
const sound = new Sound();
const pickups = new Pickups();

let world = new World(new WorldGen(startSeed));
const player = new Player(world);
const wood = new Woodcutting(world);
const bag = new Inventory();
const gather = new Gather(player, bag, wood);
const bagView = new InventoryView(hudRoot, bag);
const fires = new Fires(world);
fires.sparks = puffs;
const wildfire = new Wildfire(world);
const headlamp = new Headlamp(player.rig.bones.head);
const torch = new Torch();
const flares = new Flares();
/** Whether his left hand is taken up with something burning. */
const litHand = () => torch.lit || flares.held !== null;
const rolling = new Rolling(world);
const wolves = new Wolves(world, fires);
const senses = new Senses(world);
const sensesView = new SensesView(senses, (x, z) => world.heightAt(x, z));
const zombies = new Zombies(world, fires, senses);
const survivors = new Survivors(world, senses);
zombies.prey = [wolves, survivors];
wolves.rivals = { get list() { return [...zombies.list, ...survivors.list]; } };
const foes = new Foes([wolves, zombies, survivors]);
survivors.others = [zombies, wolves];
fires.tended = (shelter) => survivors.living(shelter) > 0;
const birds = new Birds(world);
const sled = new Sled(world);
const gunfire = new Gunfire();
const blood = new Blood(), limbs = new Limbs();
const northward = new Compass(hudRoot);
const shellCount = new ShellCount(hudRoot), weaponBar = new WeaponBar(hudRoot), slots: Slot[] = [];
const { loadout, guns } = player;
const condition = new Condition();
const cold = new Cold();
const medicine = new Medicine(player, bag, condition);
const vignette = new Vignette(hudRoot);
const vitals = new Vitals(hudRoot);
const scopeView = new ScopeView(hudRoot);
const rest = new Rest(hudRoot);
const ending = new EndScreen(hudRoot);
const food = new Food();
const chest = new Chest(bag);
const homestead = new Homestead(player, bag);
const opening = new Opening();
const charted = new Charted();
const signal = new Signal();
const notes = new Notes();
const reading = new Reading(hudRoot);
/** The lights of whatever comes in to land. */
const plane = glow(0xfff0d0);
plane.visible = false;
charted.extra = () => signal.marks(world);
homestead.lived = (shelter) => survivors.living(shelter) > 0;
player.foes = foes;
/** The player as others see him: something that can be shot at and struck. */
const self: Foe = {
  position: player.position, girth: 0.25, get middle() { return player.prone ? 0.28 : 1.25; }, get alive() { return !player.down; },
  holds: (p) => {
    if (player.low > 0.6) {
      const dx = p.x - player.position.x, dz = p.z - player.position.z, sin = Math.sin(player.heading), cos = Math.cos(player.heading), up = p.y - player.position.y;
      return up > 0 && up < 0.5 && Math.abs(dx * sin + dz * cos) < 0.85 && Math.abs(dx * cos - dz * sin) < 0.26;
    }
    const y = p.y - player.position.y, tall = player.sneaking ? 1.35 : 1.8; return y > 0 && y < tall && Math.hypot(p.x - player.position.x, p.z - player.position.z) < (y > tall - 0.3 ? 0.17 : 0.26); },
  hit: (blow) => {
    condition.hurt(Math.min(0.62, blow.power * CONFIG.survivors.harm * (blow.at.y - player.position.y > 1.5 ? 1.5 : 1)), blow.by === 'shot' ? 'You were shot by someone who lived here.' : 'You were cut down by someone who lived here.');
    bleed(self, wound.copy(player.position).setY(player.position.y + 1.2), blow.from, 0.7);
  },
};
survivors.player = self;
survivors.foes = new Foes([{ list: [self] }, zombies, wolves]);
const map = new MapView(hudRoot, world.gen);
scene.add(world.group, player.rig.object, snowfall.points, rain.lines, lightning.bolt, footprints.mesh, furrow.mesh, puffs.points, pickups.group, wood.group, fires.group, wildfire.group, torch.group, flares.group, rolling.group, headlamp.group, wolves.group, zombies.group, survivors.group, birds.group, sensesView.group, sled.group, gunfire.group, blood.mesh, limbs.group, plane);

function placePlayer(x: number, z: number): void {
  world.update(x, z, Infinity);
  player.enter(world, x, z);
  rig.snapTo(player.position, player.heading);
  footprints.clear();
  furrow.clear();
}

const palm = new Vector3();
/** Seconds until the end screen, once he has gone down. */
let fading = 0;
/** The run is over, so there is nothing left to save. */
let over = false;
/** And it ended well. */
let rescued = false;

/** The cabin you start in, which the pointer in the corner leads back to. */
const homeCabin = () => (CONFIG.shelters.nearSpawn > 0 ? world.shelters.list[0] ?? null : null);

/** Where a run begins: beside the bunk, or out in the open if there is no cabin. */
function startSpot(): { x: number; z: number } {
  const home = homeCabin(), place = home?.layout.places.start;
  return home && place ? home.toWorld(place.x, place.z) : world.gen.findSpawn();
}

/** Pockets full of rounds, as `startAmmo` says. */
function giveAmmo(): void { for (const [id, n] of Object.entries(CONFIG.startAmmo)) if (n > 0) bag.stow(id as ItemId, n); }

/** Begin a fresh run in the current world: only rounds and flares on you, everything still to find. */
function startRun(): void {
  const spawn = world.gen.findSpawn(), home = homeCabin(), start = startSpot();
  if (home) player.heading = home.plan.rotation;
  placePlayer(start.x, start.z);
  loadout.clear();
  for (const id of FIREARM_IDS) guns[id].reset();
  gunfire.clear();
  blood.clear();
  limbs.clear();
  const at = home?.layout.places.sled;
  sled.enter(world, home && at ? { ...home.toWorld(at.x, at.z), heading: home.plan.rotation + (at.turn?.[1] ?? 0) } : null);
  player.rig.backpack.visible = false;
  player.carry(null);
  bag.clear();
  wood.enter(world);
  fires.enter(world);
  wildfire.enter(world);
  rolling.enter(world);
  torch.snuff();
  flares.clear();
  setAside = null;
  flareOut = false;
  headlamp.on = false;
  wolves.enter(world);
  zombies.enter(world);
  survivors.enter(world);
  birds.enter(world, player.position);
  senses.enter(world);
  chest.clear();
  food.left = 0;
  opening.reset();
  charted.reset();
  openChest(null);
  condition.restore();
  cold.restore();
  clock.reset();
  weather.reset();
  fading = 0;
  over = rescued = player.down = false;
  signal.reset();
  reading.clear();
  plane.visible = false;
  ending.hide();
  pickups.reset(world, spawn, home);
  for (const n of notes.enter(world, home)) pickups.lay(n.shelter, n.key, n.place, 'note', 1);
  const crate = world.tower.toWorld(TOWER.onCrate.x, TOWER.onCrate.z);
  pickups.leave('tower:shells', { x: crate.x, y: world.tower.at.level + TOWER.onCrate.y, z: crate.z }, 'shells', CONFIG.tower.shells);
  bag.stow('flare', CONFIG.flare.atStart);
  giveAmmo();
  if (!home) { loadout.gain('axe'); return; }
  // Straight in: on your feet by a low stove, with the camera already at his shoulder.
  rig.beginIndoors(1);
  const stove = fires.list.find((f) => f.stove?.shelter === home);
  // Nearly out, so wood is the first thing on his mind.
  if (stove) { fires.feed(stove, 'kindling'); fires.feed(stove, 'kindling'); fires.settle(stove); }
}

function buildWorld(seed: string): void {
  scene.remove(world.group);
  world.dispose();
  world = new World(new WorldGen(seed));
  scene.add(world.group);
  map.setWorld(world.gen);
}

/** Leave this run for a chosen world. */
function loadSeed(seed: string): void {
  pin(seed);
  buildWorld(seed);
  startRun();
}

/** Everything a run remembers. Order matters: later parts lean on earlier ones. */
const save = new Save(slot)
  .add('world', { save: () => world.save([...wood.loose, ...rolling.loose], fires.piles), load: () => {} }) // put back before any land is built
  .add('clock', clock).add('weather', weather)
  .add('doors', { save: () => world.shelters.save(), load: (d: ReturnType<World['shelters']['save']>) => world.shelters.load(d) })
  .add('fires', fires).add('pickups', { save: () => pickups.save(), load: (s: ReturnType<Pickups['save']>) => pickups.load(s, world) }).add('gear', loadout).add('guns', {
    save: () => Object.fromEntries(FIREARM_IDS.map((id) => [id, guns[id].save()])),
    load: (s: Record<string, ReturnType<Firearm['save']>>) => { for (const id of FIREARM_IDS) if (s[id]) guns[id].load(s[id]); else guns[id].reset(); },
  })
  .add('player', {
    save: () => ({ x: player.position.x, z: player.position.z, heading: player.heading }),
    load: (s: { x: number; z: number; heading: number }) => { player.heading = num(s.heading); placePlayer(num(s.x), num(s.z)); if (world.shelters.at(s.x, s.z)) rig.beginIndoors(1); },
  })
  .add('bag', {
    save: () => bag.save(),
    load: (s: ReturnType<Inventory['save']>) => {
      bag.load(s);
      player.rig.backpack.visible = bag.hasPack;
      if (bag.arms) player.carry(world.mover(ITEMS[bag.arms.id].prop, bag.arms.variant).mesh, bag.arms.scale, ITEMS[bag.arms.id].weight);
    },
  })
  .add('sled', sled).add('torch', torch).add('headlamp', headlamp).add('wolves', wolves).add('zombies', zombies).add('survivors', survivors).add('condition', condition).add('cold', cold).add('chest', chest).add('food', food).add('opening', opening).add('charted', charted).add('signal', signal).add('notes', notes).add('camera', rig)
  .addLater('flares', { save: () => flares.save(), load: (s: ReturnType<Flares['save']> | null) => { if (s) { flares.load(s); flareOut = flares.held !== null && !loadout.chosen; } else if (!bag.count('flare')) bag.stow('flare', CONFIG.flare.atStart); } })
  .addLater('ammo', { save: () => ({ given: true }), load: (s: { given: boolean } | null) => { if (!s) giveAmmo(); } });

/** Pick up a saved run. If any of it is damaged, start afresh. */
function resume(file: SaveFile): void {
  try {
    buildWorld(file.seed);
    world.load(file.parts.world as SavedEdits);
    startRun();
    save.restore(file);
  } catch (e) {
    console.warn('That save could not be read, so this is a new run', e);
    save.erase();
    beginAgain();
  }
}

function beginAgain(): void {
  buildWorld(nextSeed());
  startRun();
}

let sinceSave = 0;
function keepRun(): void { if (!over) save.write(world.gen.seedText); sinceSave = 0; }
addEventListener('pagehide', keepRun);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepRun(); });

const air = new Color(), faint = new Color(0.07, 0.08, 0.1);

/** A mood to stay in, or null to follow the time of day. */
let fixedMood: Mood | null = MOODS[CONFIG.atmosphere] ?? null;
function applyMood(mood: Mood | null): void {
  fixedMood = mood;
  setLook(weather.update(mood ?? clock.update(0), 0));
}

function setLook(mood: Mood): void {
  atmosphere.apply(mood);
  renderer.exposure = mood.exposure;
  snowfall.intensity = mood.snowfall;
  shared.uWind.value = mood.wind;
  // Flakes and drops are lit by the air around them, never quite black.
  air.set(mood.fog);
  snowfall.tint.value.copy(air).multiplyScalar(1.5).add(faint);
  rain.tint.value.copy(air).multiplyScalar(1.7).add(faint);
}

let drawHeight = 1;
function resize(): void {
  drawHeight = renderer.resize(innerWidth, innerHeight, resolution.ratio);
  rig.resize(innerWidth / innerHeight);
  puffs.resize(drawHeight, CONFIG.camera.fov);
}

const at = new Vector3(), drift = new Vector3();
player.animator.onFootstep = (x, z, heading, side, strength) => {
  sound.footstep(surfaceOf(world.siteAt(x, z)), strength * (player.sneaking ? 0.35 : 1), side);
  senses.make(player.sneaking ? 'sneak' : Math.hypot(player.velocity.x, player.velocity.z) > 3 ? 'run' : 'walk', x, z);
  if (player.snowDepth < 0.07 || world.shelters.at(x, z)) return;
  const heightAt = (px: number, pz: number) => world.heightAt(px, pz);
  footprints.add(x, z, heading, 0.37, heightAt);
  senses.step(x, z);
  for (let i = 0; i < 4 * strength; i++) {
    at.set(x, heightAt(x, z) + 0.05, z);
    drift.set((Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2).multiplyScalar(strength);
    puffs.emit(at, drift, 0.7, 0.16, 0.3 * strength);
  }
};

player.animator.onCrawl = (x, z, heading, side) => {
  sound.footstep(surfaceOf(world.siteAt(x, z)), 0.2, side);
  senses.make('crawl', x, z);
  if (player.snowDepth < 0.07 || world.shelters.at(x, z)) return;
  furrow.add(x - Math.sin(heading) * 0.3, z - Math.cos(heading) * 0.3, heading, 0.95, (px, pz) => world.heightAt(px, pz));
  senses.step(x, z);
};
const COVER: Record<string, number> = { grass: 0.2, twigs: 0.35 };
let untilCover = 0;
/** How well he is hidden where he lies: brush close round him, or snow deep enough to sink in. */
function lookForCover(dt: number): void {
  if (!player.prone) { player.cover = 0; return; }
  if ((untilCover -= dt) > 0) return;
  untilCover = 0.3;
  const { x, z } = player.position;
  let brush = 0;
  for (const p of world.propsNear(x, z, 1.5)) if (Math.hypot(p.x - x, p.z - z) < 1.5) brush += COVER[p.kind] ?? 0;
  player.cover = clamp(brush + 0.6 * clamp((player.snowDepth - 0.12) / 0.4));
}
/** C: a tap bends him low or brings him up a step, and holding it puts him flat. */
let heldC = -1;
function stance(dt: number): void {
  if (input.wasPressed('KeyC')) {
    if (player.prone) { player.getUp(); heldC = -1; }
    else { heldC = player.sneaking ? 1 : 0; if (!player.sneaking) player.sneaking = true; cHeld = 0; }
  }
  if (heldC >= 0) {
    if (input.isHeld('KeyC')) {
      if ((cHeld += dt) >= CONFIG.player.proneHold) {
        heldC = -1;
        if (player.lieDown()) sound.play('cloth', 0.7); else if (player.carrying) hud.notify('Put it down first'); else if (player.towing) hud.notify('Let go of the sled first');
      }
    } else { if (heldC === 1) player.sneaking = false; heldC = -1; }
  }
  if (player.prone && !input.aiming && (input.wasPressed('ShiftLeft') || input.wasPressed('ShiftRight'))) player.getUp(true);
}
let cHeld = 0;

player.onLand = (hard) => {
  const { x, z } = player.position, side = Math.cos(player.heading) * 0.11, back = -Math.sin(player.heading) * 0.11;
  for (const s of [1, -1]) player.animator.onFootstep(x + side * s, z + back * s, player.heading, s, 0.8 + 0.4 * hard);
  rig.kick(0.35 * hard);
  senses.make('vault', x, z, 0.6 + 0.4 * hard);
};
player.onWhoosh = () => { sound.play('whoosh'); senses.make('swing', player.position.x, player.position.z); };
loadout.onSwap = (_, out) => sound.play('cloth', out ? 0.8 : 0.6);
loadout.onChange = () => bagView.render();
for (const id of FIREARM_IDS) {
  const gun = guns[id], { ammo, sounds, noise } = FIREARMS[id], { kick, frightens } = gun.numbers;
  gun.takeRound = () => bag.take(ammo);
  gun.hasMore = () => bag.count(ammo) > 0;
  gun.onFire = () => {
    const { x, z } = player.position;
    sound.play(sounds.shot);
    const { reach } = senses.make(noise, x, z);
    rig.kick(kick);
    wild = Math.min(0.7, wild + (gun.numbers.wild ?? 0));
    gunfire.fire(id, player, world, puffs);
    wolves.startle(player.position, frightens);
    birds.startle(x, z, reach / 2);
  };
  gun.onCycle = () => sound.play(sounds.cycle);
  gun.onEject = () => gunfire.eject(id, player);
  gun.onUnload = () => { if (sounds.unload) sound.play(sounds.unload); };
  gun.onInsert = () => sound.play(sounds.insert);
  gun.onDry = () => { sound.play('dry'); hud.notify(bag.count(ammo) ? 'Empty. Press R to load' : `Out of ${nameOf(ammo, 2)}`); };
}
gunfire.onHits = (hits, by, id, share, from) => {
  const shot = new Map<Foe, { pellets: number; at: Vector3; sum: Vector3 }>();
  for (const h of hits) if (h.what === 'body') { const s = shot.get(h.foe); if (s) { s.pellets++; s.sum.add(h.at); if (h.at.y > s.at.y) s.at = h.at; } else shot.set(h.foe, { pellets: 1, at: h.at, sum: h.at.clone() }); }
  for (const [foe, { pellets, at: where, sum }] of shot) {
    const { pellets: load, power: each, kick } = by.guns[id].numbers, power = pellets * share * each, felt = impactOf(id), landed = pellets / load;
    bleed(foe, where, from, Math.min(1.4, 0.5 + power * 0.6) * felt.blood);
    foe.hit({ power, from, at: where, by: 'shot', centre: sum.divideScalar(pellets), tears: load > 1 ? landed : undefined, takes: takes(id, landed, where.distanceTo(from)), drives: felt.drives * (load > 1 ? Math.min(1, 0.26 + 0.53 * power) : share) });
    if (thumped <= 0) { thumped = 0.09; playAt('thump', where, felt.thump, 14); }
    if (by !== player) continue;
    if (felt.jolts) rig.kick(kick + felt.jolts);
    caught.hold(felt.stops);
  }
  severedNow = false;
  if (by === player) for (const h of hits) breach(h, from, impactOf(id).breaks);
  const wall = hits.find((h) => h.what === 'prop' || h.what === 'building');
  if (wall) playAt('chopWood', wall.at, 0.5, 10);
};
/** What a shot does to a building on its way: glass goes, and doors and boards are chewed through. */
function breach(hit: Struck, from: Vector3, force: number): void {
  const near = world.shelters.near(hit.at.x, hit.at.z), mine = world.shelters.near(from.x, from.z);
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
sled.onGlide = (where, speed) => playAt('sled', where, clamp(speed * 0.4, 0.15, 0.9), 7);

/** Blood thrown away from whatever struck the blow. */
function bleed(who: Foe, where: Vector3, from: { x: number; z: number }, amount: number): void {
  const dx = where.x - from.x, dz = where.z - from.z, d = Math.hypot(dx, dz) || 1;
  const way = { x: dx / d, z: dz / d };
  blood.spill(where, way, amount, world, puffs);
  // His own small wounds soon stop, so a long trail means he needs binding up.
  blood.open(who, who === self ? 0.15 : amount);
}

const wound = new Vector3();

const scopeEye = new Vector3();
/** Seconds of held breath left, and whether he must get it back before holding it again. */
let breath = CONFIG.scope.breathSeconds, winded = false;
/** The gun in hand has a scope and he wants to look through it. */
function scopeReady(): boolean { const id = loadout.ready; return isFirearm(id) && FIREARMS[id].scope === true && input.aiming && player.raise > 0.92 && rig.mode === 'look' && !player.down; }
/** Bring the scope to his eye, and let him steady it: bent low, or by holding a breath with Shift. */
function steadyScope(dt: number): void {
  const c = CONFIG.scope, on = scopeReady(), holding = on && input.running && !winded && !input.move.x && !input.move.y;
  rig.scope = on ? 1 : 0;
  rig.eye = damp(rig.eye, player.prone ? c.prone : player.sneaking ? c.crouched : c.eye, 8, dt);
  breath = holding ? breath - dt : Math.min(c.breathSeconds, breath + dt * 0.7);
  if (breath <= 0) winded = true; else if (breath > c.breathSeconds * 0.6) winded = false;
  if (on) rig.unsteady = player.unsteady * (player.prone ? c.proneSteadies : player.sneaking ? c.crouchSteadies : 1) * (holding ? c.breathSteadies : winded ? 1.8 : 1);
}

/** The gun that would fire this instant if he pulled the trigger, if any. */
function gunReady(): FirearmId | null {
  const { gun, gunId } = player;
  return !flareOut && gun && loadout.ready === gunId && player.raise > 0.96 && gun.chambered && gun.idle ? gunId : null;
}

/** What a raised gun points at: whatever is under the dot, or in the follow camera the nearest animal ahead. */
function takeAim(): void {
  const { position, mark3, heading } = player;
  player.locked = false;
  if (!isFirearm(loadout.inHand)) return;
  const { range, assist } = guns[loadout.inHand].numbers;
  if (rig.through > 0.55) { const e = rig.camera.matrixWorld.elements; mark3.set(-e[8], -e[9], -e[10]).multiplyScalar(range).add(at.setFromMatrixPosition(rig.camera.matrixWorld)); return; }
  if (rig.mode === 'look') {
    const e = rig.camera.matrixWorld.elements, from = at.setFromMatrixPosition(rig.camera.matrixWorld), dir = drift.set(-e[8], -e[9], -e[10]);
    // Start level with him, so nothing behind his back can be aimed at.
    const skip = Math.max(0, wound.copy(position).setY(position.y + 1.4).sub(from).dot(dir)) + 0.5;
    from.addScaledVector(dir, skip);
    const hit = trace(world, foes, from, dir, Math.min(range, 60));
    mark3.copy(hit ? hit.at : from.addScaledVector(dir, range));
    // Never back at himself.
    if (mark3.distanceTo(position) < 1.6) mark3.copy(position).addScaledVector(dir, 8).setY(position.y + 1.4 + dir.y * 8);
    return;
  }
  const foe = foes.inReach(position, heading, 36, assist * DEG);
  player.locked = foe !== null;
  if (foe) mark3.copy(foe.position).setY(foe.position.y + foe.middle);
  else mark3.set(position.x + Math.sin(heading) * 18, position.y + 1.3, position.z + Math.cos(heading) * 18);
}
player.onHandsFull = () => hud.notify('Put it down first');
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
  blood.spill(from, way, 1.3, world, puffs);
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
    const low = foe.middle > 1 && rig.mode === 'look' && rig.gazePitch < -0.22, h = hit.heading, across = hit.style === 'side' ? 0.85 : 0.1;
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

wood.onEvent = (kind, where, dir, size) => {
  const near = 1 / (1 + where.distanceTo(player.position) / 14);
  if (kind === 'crash') { birds.startle(where.x, where.z, 30); senses.make('treeFall', where.x, where.z, Math.min(1, 0.35 + size / 12)); }
  sound.play(kind, near * (kind === 'crash' ? Math.min(1, 0.35 + size / 12) : 1), { x: where.x, z: where.z });
  if (kind === 'crash') {
    showCrash(where, dir, size, (x, z) => world.heightAt(x, z), puffs);
    rig.kick(near * size * 0.25);
  }
};

let aimedAt: Foe | null = null;
/** With his eyes on the ground, a body lying there. */
const underfoot = (heading: number): Foe | null => (rig.mode === 'look' && rig.gazePitch < -0.22 ? foes.fallen(player.position, heading, 1.7) : null);
player.foe = (heading, reach) => (aimedAt = foes.inReach(player.position, heading, reach) ?? underfoot(heading))?.position ?? null;
player.foeLow = () => (aimedAt?.middle ?? 1) < 0.4;

/** How loud something is from here, when at `carry` metres it has halved. */
function hear(where: { x: number; z: number }, carry: number): number { return 1 / (1 + (Math.hypot(where.x - player.position.x, where.z - player.position.z) / carry) ** 1.5); }
/** `follow` is for anything whose own position is passed, so the sound goes with it. */
function playAt(name: Parameters<Sound['play']>[0], where: { x: number; y?: number; z: number }, loudness: number, carry: number, follow = false): void {
  sound.play(name, loudness * hear(where, carry), where, follow);
}
/** Shut doors and walls between him and it take the edge off a sound. */
sound.muffled = (spot) => {
  const a = world.shelters.at(player.position.x, player.position.z), b = world.shelters.at(spot.x, spot.z);
  return a === b ? 0 : Math.max(a ? (a.open ? 0.35 : 0.9) : 0, b ? (b.open ? 0.35 : 0.9) : 0);
};
fires.onCrackle = (where, heat) => {
  playAt('crackle', where, 0.4 + 0.6 * heat, 6);
  if (Math.random() < 0.35) playAt('pop', where, 0.3 + Math.random() * 0.7, 6);
};
fires.onFlare = (fire) => playAt('flare', fire, 0.8, 6);
fires.onOut = (fire) => playAt('hiss', fire, 1, 6);
wildfire.onCatch = (tree) => { playAt('flare', tree, 1.4, 14); hud.notify('The tree has caught fire'); };
flares.onLand = (f) => { playAt('thud', f, 0.35, 8); senses.make('flare', f.x, f.z); };
flares.onOut = (f) => { if (f.state === 'held') { sound.play('hiss', 0.5); hud.notify('The flare burned out'); handFree(); } else playAt('hiss', f, 0.7, 8); };
torch.onOut = () => { sound.play('hiss', 0.6); hud.notify('Your torch burned out'); };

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
  sound.footstep(surfaceOf(world.siteAt(round.x, round.z)), Math.min(0.8, 0.2 + speed * 0.15) * hear(round, 8), 0, round);
};
birds.onSong = (kind, where) => playAt(kind, where, kind === 'croak' ? 0.8 : 1, kind === 'croak' ? 40 : 16);
birds.onFlush = (where) => playAt('flutter', where, 0.9, 12);
wolves.onSound = (kind, where, loudness) => playAt(kind, where, loudness, kind === 'howl' ? 60 : 12, true);
wolves.onStep = (x, z, heading) => {
  if (Math.hypot(x - player.position.x, z - player.position.z) < 28 && world.siteAt(x, z).snowDepth > 0.07) footprints.add(x, z, heading, 0.15, (px, pz) => world.heightAt(px, pz));
};
zombies.onSound = (kind, where, loudness) => playAt(kind, where, loudness, kind === 'scream' ? 38 : kind === 'beat' || kind === 'glass' ? 16 : 13, true);
zombies.onStep = (x, z, heading, dragged) => {
  const d = Math.hypot(x - player.position.x, z - player.position.z);
  if (d < 22) sound.footstep(surfaceOf(world.siteAt(x, z)), (dragged ? 0.5 : 0.75) * hear({ x, z }, 7), 0, { x, z });
  if (d < 32 && world.siteAt(x, z).snowDepth > 0.07) footprints.add(x, z, heading, dragged ? 0.46 : 0.36, (px, pz) => world.heightAt(px, pz));
};
zombies.onBite = (from) => {
  condition.hurt(CONFIG.zombies.bite, 'The dead pulled you down.');
  bleed(self, wound.copy(player.position).setY(player.position.y + 1.3), from, 0.6);
};
survivors.onSound = (kind, where, loudness) => playAt(kind, where, loudness, kind === 'shout' ? 30 : 13, true);
survivors.onStep = (x, z, heading, side) => {
  const d = Math.hypot(x - player.position.x, z - player.position.z), site = world.siteAt(x, z);
  if (d < 24) sound.footstep(surfaceOf(site), 0.8 * hear({ x, z }, 7), 0, { x, z });
  if (d < 40 && site.snowDepth > 0.07 && !world.shelters.at(x, z)) footprints.add(x, z, heading, 0.36, (px, pz) => world.heightAt(px, pz));
  void side;
};
survivors.onShoot = (who, id) => {
  playAt(FIREARMS[id].sounds.shot, who.position, 1.2, id === 'rifle' ? 160 : 70);
  gunfire.fire(id, who, world, puffs);
  birds.startle(who.position.x, who.position.z, 80);
};
survivors.onGun = (who, id, does) => {
  if (does === 'eject') return gunfire.eject(id, who);
  const { cycle, insert, unload } = FIREARMS[id].sounds, what = does === 'cycle' ? cycle : does === 'insert' ? insert : unload;
  if (what) playAt(what, who.position, 0.8, 7);
};
survivors.onDoor = (where, broken) => { playAt(broken ? 'beat' : 'door', where, broken ? 1.3 : 0.8, 12); if (broken) hud.notify('The door has given way'); };
survivors.onDrop = (key, spot, what, count) => pickups.drop(world, key, spot.x, spot.z, what, count);
zombies.onBreak = (_, way) => hud.notify(way.isDoor ? 'The door has given way' : 'They are coming through a window');
const peek = new Vector3();
zombies.inView = (x, z) => { peek.set(x, world.gen.sample(x, z).height + 1, z).project(rig.camera); return peek.z < 1 && Math.abs(peek.x) < 1.15 && Math.abs(peek.y) < 1.3; };
wolves.onBite = (from) => {
  condition.hurt(CONFIG.wolves.bite, 'Wolves brought you down.');
  bleed(self, wound.copy(player.position).setY(player.position.y + 1), from, 0.75);
};
condition.onHurt = () => { vignette.flash(); rig.kick(1.6); player.interrupt(); };
condition.onBleed = () => hud.notify(bag.count('bandage') || bag.count('kit') ? 'You are bleeding. Press H' : 'You are bleeding');
medicine.onStart = () => sound.play('cloth');
medicine.onDone = (what) => { blood.close(self); sound.play('cloth', 0.6); hud.notify(what === 'kit' ? 'Wounds dressed' : 'Bleeding stopped'); };
signal.has = (part) => bag.count(part) > 0;
signal.take = (part) => { bag.take(part); };
signal.say = (...lines) => reading.say(...lines);
signal.notify = (text) => hud.notify(text);
signal.onFit = () => { sound.play('clunk'); sound.play('dry', 0.6); keepRun(); };
signal.onStart = () => sound.play('static');
signal.onHum = () => playAt('chug', world.tower.at, 1, 22);
signal.onCall = () => { senses.make('radio', world.tower.at.x, world.tower.at.z); if (Math.random() < 0.4) playAt('static', world.tower.at, 0.7, 14); };
signal.onWave = (count) => { zombies.summon(count, world.tower.at, CONFIG.tower.comeFrom, world.tower.at); };
signal.onStatic = () => sound.play('static');
signal.onVoice = () => { sound.play('voice'); keepRun(); };
signal.onEngine = (t) => playAt('engine', plane.position, 0.25 + 0.9 * t, 90, true);
signal.onRescued = () => {
  over = rescued = true;
  save.erase();
  prompt.hide();
  reading.clear();
  ending.show('Someone came', [`You lasted ${span(clock.lasted)}.`, 'They wore no markings, and nobody aboard would say who had answered you.', 'But it was warm, and you slept.']);
};
/** Lights low over the trees, coming down onto the ice. */
function bringPlane(): void {
  plane.visible = signal.stage === 'landing';
  if (!plane.visible) return;
  const l = world.gen.rescue!, t = clamp(signal.landing / CONFIG.rescue.landing), out = (1 - t) ** 1.3 * 380 + 22, a = 0.7;
  plane.position.set(l.x + Math.sin(a) * out, l.level + 2.5 + (1 - t) ** 1.6 * 85, l.z + Math.cos(a) * out);
  plane.scale.setScalar(6 + 5 * t + Math.sin(signal.landing * 17) * 0.4);
}
condition.onCollapse = (cause) => {
  over = player.down = true;
  causeOfDeath = cause;
  fading = 2.4;
  torch.snuff();
  save.erase();
};

let causeOfDeath = '';
/** Go down, fade out, and wait to be told to begin again. */
function finish(dt: number): void {
  if (ending.shown) { if (ending.ready && input.wasPressed('Enter')) beginAgain(); return; }
  if (fading <= 0 || (fading -= dt) > 0) return;
  ending.show('You died', [causeOfDeath, `You lasted ${span(clock.lasted)}.`]);
}

bagView.state = () => [
  condition.bleeding ? 'Bleeding' : condition.health > 0.9 ? 'Unhurt' : condition.health > 0.6 ? 'Hurt' : condition.health > 0.3 ? 'Badly hurt' : 'Close to death',
  cold.heat > 0.6 ? 'warm' : cold.heat > 0.3 ? 'cold' : 'freezing', ...(cold.wet > 0.35 ? ['wet through'] : [])].join(', ');
bagView.gear = () => loadout.owned.map((id) => [GEAR[id].name, `${isFirearm(id) ? `${guns[id].loaded} loaded, ` : ''}${loadout.inHand === id ? 'in hand' : GEAR[id].slung.belt ? 'on your belt' : 'on your back'}`]);
bag.onChange = () => bagView.render();
bagView.onDrop = (what) => { if (what === 'arms') gather.putDown(world); else gather.dropStowed(world, what); };

/** What R would do here: feed the fire at your feet, or build one if you have the kindling. */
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
    const ahead = 1.15, spot = world.freeSpot(x + Math.sin(player.heading) * ahead, z + Math.cos(player.heading) * ahead, 0.55);
    const problem = fires.obstacle(spot.x, spot.z);
    if (problem) return hud.notify(problem);
    sound.play('clunk');
    player.kneelFor(CONFIG.fire.buildSeconds, () => {
      for (let i = 0; i < need; i++) bag.take('kindling');
      warnOfTrees(fires.build(spot.x, spot.z));
    });
  } };
}

/** Flares keep one number whatever he finds, straight after every weapon there is. */
const FLARE_KEY = 5;
/** The number for a place on his back. They step round the flare's. */
const keyFor = (place: number) => (place + 1 < FLARE_KEY ? place + 1 : place + 2);
/** The flare in his hand is what a click will throw. */
let flareOut = false;
/** A click has been used up on a throw, until the button comes up again. */
let spent = false;
/** What he put away to hold a flare, to be brought out again after. */
let setAside: GearId | null = null;
const thrownTo = new Vector3(), along = new Vector3();
/** Its number strikes a flare. `both` keeps what is in his right hand, and leaves the click to that. */
function takeFlare(both: boolean): void {
  const right = loadout.chosen;
  if (flares.held) {
    if (!both) { if (flareOut) hud.notify('Click to throw it'); flareOut = true; return; }
    if (!right && setAside && !GEAR[setAside].twoHanded) loadout.put(setAside);
    if (loadout.chosen) { flareOut = false; setAside = null; player.wantGun(); }
    return;
  }
  if (bag.arms || sled.towed) return hud.notify(bag.arms ? 'Put it down first' : 'Let go of the sled first');
  if (player.busy || player.tossing || player.grabbed) return;
  if (torch.lit) return hud.notify('Put the torch out first');
  if (both && right && GEAR[right].twoHanded) return hud.notify(`The ${GEAR[right].name.toLowerCase()} needs both hands`);
  if (!bag.take('flare')) return hud.notify('No flares left');
  flares.strike();
  sound.play('fizz', 0.8);
  const left = `${bag.count('flare') || 'None'} left`;
  if (both && right) { flareOut = false; setAside = null; player.wantGun(); hud.notify(`${FLARE_KEY}, then click, throws it. ${left}`); return; }
  putAside();
  hud.notify(`Click to throw it. ${left}`);
}
function putAside(): void { setAside = loadout.chosen; loadout.put(null); flareOut = true; }
/** What the mouse button does to a weapon, once a flare has had first call on it. */
function swinging(): boolean {
  if (flareOut && input.click && player.throwLeft(throwFlare)) spent = true;
  if (!input.swing) spent = false;
  return input.swing && !spent && !flareOut && !player.tossing;
}
function throwFlare(): void {
  if (!flares.held) return;
  const { position } = player, floor = (px: number, pz: number) => world.heightAt(px, pz);
  rig.sight(position, floor, thrownTo, along);
  const dx = thrownTo.x - position.x, dz = thrownTo.z - position.z, d = Math.hypot(dx, dz), go = rig.mode === 'look' ? clamp(d, 1.5, CONFIG.flare.throws) : 16;
  // Never behind him, however steeply the camera looks down.
  const a = d > 1.2 && rig.mode === 'look' ? Math.atan2(dx, dz) : player.heading;
  thrownTo.set(position.x + Math.sin(a) * go, 0, position.z + Math.cos(a) * go);
  flares.throw(thrownTo.setY(floor(thrownTo.x, thrownTo.z)));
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
  else if (flares.held) hud.notify('Throw the flare first');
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
    return `${GEAR[id].name}: press ${keyFor(loadout.owned.indexOf(id))} to put away or take out`;
  }
  const id = what as ItemId;
  if (!bag.stow(id, count)) { hud.notify(gather.obstacle(id) ?? 'No room'); return null; }
  return `${count > 1 ? `${count} ` : ''}${nameOf(id, count)}${FOUND[id] ?? ''}`.replace(/^./, (c) => c.toUpperCase());
}
const FOUND: Partial<Record<ItemId, string>> = { shells: '. R loads the shotgun', bullets: '. R loads the pistol', cartridges: '. R loads the rifle', belt: '. R loads the machine gun', tin: '. V to eat', battery: ' for a radio', fuse: ' for a radio', handset: ' for a radio', kit: '. H treats your wounds', bandage: '. H stops bleeding' };

/** Whether the display is up: he pressed R or a number, or is loading. */
function checking(): boolean { return weaponBar.shown || (player.gun?.loading ?? false); }

/** Number keys take things off your back and put them away. */
function handleGear(): void {
  const both = input.running;
  if (input.wasPressed('KeyR')) weaponBar.show();
  if (input.wasPressed(`Digit${FLARE_KEY}`) && !player.down) { weaponBar.show(); takeFlare(both); }
  for (let i = 0; i < loadout.owned.length; i++) {
    if (!input.wasPressed(`Digit${keyFor(i)}`)) continue;
    const id = loadout.owned[i];
    weaponBar.show();
    if (bag.arms) hud.notify('Put it down first');
    else if (litHand() && GEAR[id].twoHanded) hud.notify(torch.lit ? 'Needs both hands. Put the torch out first' : 'Needs both hands. Throw the flare first');
    else if (both && loadout.chosen && loadout.chosen !== id && !GEAR[id].twoHanded && !GEAR[loadout.chosen].twoHanded) hud.notify('Those both go in his right hand');
    // Lying down his hands are for crawling, so what he chose last may need bringing out again.
    else {
      if (loadout.chosen !== id || (!both && (!player.prone || loadout.inHand === id))) loadout.choose(i);
      if (loadout.chosen === id) player.wantGun();
      // With a pistol or the axe the flare stays lit in his other hand.
      flareOut = flares.held !== null && !loadout.chosen;
      setAside = null;
    }
  }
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
    player.carry(world.mover('round', log.variant).mesh, log.scale, ITEMS.round.weight);
    sound.play('cloth');
  } };
}

let openedChest: Shelter | null = null;
/** Lift the lid and show what is in it, or shut it again. */
function openChest(at: Shelter | null): void {
  if (openedChest === at) return;
  if (openedChest) openedChest.chestOpen = false;
  openedChest = at;
  if (at) at.chestOpen = true;
  bagView.setStore(at && { list: () => chest.list, put: (id) => chest.store(id), take: (id) => { if (!chest.fetch(id)) hud.notify(gather.obstacle(id) ?? 'No room'); } });
  input.freeCursor(at !== null);
  sound.play('creak', 0.25);
}
chest.onChange = () => bagView.render();
homestead.say = (text) => hud.notify(text);
homestead.onHammer = () => { sound.play('knock'); senses.make('chop', player.position.x, player.position.z, 0.6); };
homestead.onPull = () => sound.play('creak', 0.7);
homestead.onChest = (at) => openChest(openedChest === at ? null : at);
homestead.onSleep = () => {
  if (condition.bleeding) return hud.notify('Not while you are bleeding');
  if (cold.heat < CONFIG.sleep.wakesBelow + 0.1) return hud.notify('Too cold to sleep. Light the stove');
  if (zombies.near(player.position, 30)) return hud.notify('Not with something so close');
  rest.begin();
};
/** Hours go by all at once: the fire burns down, he cools or warms, wounds knit, weather moves on. */
rest.pass = (hours) => {
  const seconds = (hours / 24) * CONFIG.time.dayMinutes * 60;
  for (let left = seconds; left > 0; left -= 2) { const dt = Math.min(2, left); clock.update(dt); weather.update(clock.update(0), dt); fires.update(player.position, puffs, wildfire.list, dt); feel(dt); }
  if (Math.random() < CONFIG.sleep.visitor * hours) zombies.summon(1, player.position, 34, player.position);
};
rest.disturbed = () => {
  if (player.down) return '';
  if (condition.bleeding) return 'You are bleeding';
  if (cold.heat < CONFIG.sleep.wakesBelow) return 'The cold woke you';
  if (signal.soon(hoursIn())) return 'It is nearly time. Be on the ice';
  if (survivors.list.some((s) => s.alive && s.mood !== 'calm' && s.position.distanceTo(player.position) < 50)) return 'Someone is outside';
  return zombies.near(player.position, 40) ? 'Something outside woke you' : null;
};
rest.onWake = (why) => { hud.notify(why ?? 'You slept through'); keepRun(); };
opening.visitor = () => {
  const home = homeCabin();
  if (!home) return true;
  const { x, z } = home.toWorld(home.layout.door.along, 0.8);
  if (Math.hypot(player.position.x - x, player.position.z - z) > 45) return false;
  // Slow, and alone. It heads for the warmth, whether or not he is in.
  const [one] = zombies.summon(1, { x, z }, 40, { x, z });
  if (one) { one.fast = false; one.notice = 0.8; }
  return one !== undefined;
};
function eat(): void {
  if (player.busy) return;
  if (!bag.take('tin')) return hud.notify('Nothing to eat');
  food.eat();
  cold.heat = Math.min(1, cold.heat + CONFIG.food.warms);
  sound.play('cloth', 0.6);
  hud.notify('That will keep you going');
}
bagView.onEat = eat;

/** Keys that take, put down and burn. The prompt always names what will happen. */
let toldAboutFire = false, loadWhenOut = false;
function handleItems(): void {
  if (player.down) return prompt.hide();
  handleGear();
  // Asked for while the gun was still coming off his back.
  const { gun, gunId } = player, spare = gunId ? bag.count(FIREARMS[gunId].ammo) : 0;
  if (loadWhenOut) player.wantGun();
  if (loadWhenOut && gun && loadout.ready === gunId && gun.idle) { gun.reload(); loadWhenOut = false; }
  if (!gun) loadWhenOut = false;
  const letGo = sled.towed && !bag.arms;
  if (input.wasPressed('KeyX') && letGo) { sled.towed = false; sound.play('cloth'); }
  else if (input.wasPressed('KeyX') && gather.putDown(world)) sound.play('cloth');
  const take = input.wasPressed('KeyG');
  const roof = world.shelters.at(player.position.x, player.position.z), jobs = homestead.actions(roof);
  const special = pickups.nearest(player.position.x, player.position.z, player.heading);
  if (special && !bag.arms) {
    // G goes to what can be picked up; anything on another key can still be done here.
    const besides = jobs.filter((j) => j.key !== 'G');
    prompt.show(['G', `${special.what === 'note' ? 'Read' : 'Take'} ${special.name}`], ...besides.map((j): [string, string] => [j.key, j.hint]));
    for (const j of besides) if (input.wasPressed(j.code)) return j.run();
    if (!take) return;
    if (special.what === 'note') { pickups.take(special); sound.play('cloth', 0.5); reading.say(notes.read(special.key)); if (!notes.known[1]) hud.notify('Kept with your map'); return; }
    const said = collect(special.what, special.count);
    if (!said) return;
    pickups.take(special);
    sound.play('cloth');
    hud.notify(said);
    return;
  }
  if (!bag.arms && !player.busy && world.tower.within(player.position.x, player.position.z, player.heading)) {
    const todo = signal.actions(world);
    if (todo.length) {
      prompt.show(...todo.map((j): [string, string] => [j.key, j.hint]));
      // Loading still matters here, with company on the way.
      if (take) { todo.find((j) => j.key)?.run(); return; }
      if (gun && spare && gun.idle && !gun.full && input.wasPressed('KeyR')) loadWhenOut = true;
      return;
    }
  }
  for (const j of jobs) if (input.wasPressed(j.code)) return j.run();
  if (openedChest && (!roof || !roof.by('chest', player.position.x, player.position.z))) openChest(null);
  const door = world.shelters.near(player.position.x, player.position.z), indoorJobs = jobs.map((j): [string, string] => [j.key, j.hint]);
  if (jobs.some((j) => j.key === 'G')) return prompt.show(...indoorJobs);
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
  const burn = fireAction(), loads = gun !== null && !bag.arms && !litHand() && !burn?.hint;
  if (loads && !gun!.loaded && gun!.idle && spare) hints.push(['R', 'Load']);
  if (loads && input.wasPressed('KeyR')) {
    shellCount.show();
    if (gun!.full) { /* The rounds say so. */ } else if (!spare) hud.notify(`No ${nameOf(FIREARMS[gunId!].ammo, 2)} left`); else { loadWhenOut = true; player.wantGun(); }
  } else if (input.wasPressed('KeyR') && !player.busy) burn?.run();
  else if (burn?.hint) hints.push(['R', burn.hint]);
  const light = handleTorch();
  if (light) hints.push(light);
  const loose = gather.nearest(world), haul = sledAction();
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
    if (take && gather.take(world, loose)) {
      sound.play('cloth');
      if (!toldAboutFire && !fires.list.length && (bag.list.find((i) => i.id === 'kindling')?.count ?? 0) >= CONFIG.fire.kindlingToBuild) {
        toldAboutFire = true;
        hud.notify('Press R to build a fire');
      }
    }
  } else if (bag.arms) hints.push(['X', `Put down ${ITEMS[bag.arms.id].name.toLowerCase()}`]);
  else if (problem) hints.push(['', problem]);
  if (hints.length) prompt.show(...hints); else prompt.hide();
}

/** Softly light whatever a swing would hit. */
let marked: PropInstance | null = null;
function markTarget(dt: number): void {
  const target = bag.arms || player.busy || loadout.ready !== 'axe' ? null : player.findTarget(rig.mode === 'look' ? rig.heading : player.heading);
  const mark = shared.uMark.value;
  if (target !== marked) {
    // Fade the old one out before the new one comes up.
    mark.z -= dt * 5;
    if (mark.z > 0 && marked) return;
    marked = target;
    mark.set(target?.x ?? 0, target?.z ?? 0, 0, 0);
  }
  if (target) mark.z += (CONFIG.targetCue - mark.z) * (1 - Math.exp(-8 * dt));
}

input.onPress('KeyF', () => {
  const mode = rig.toggleMode();
  input.setMouseLook(mode === 'look');
  hud.notify(mode === 'look' ? 'Mouse look' : 'Follow camera');
});
input.onCaptureRefused = (canRetry) => hud.notify(canRetry ? 'Click to capture the mouse' : 'Open in Chrome or Safari to hold the mouse');

let breathIn = 2;
function breathe(dt: number): void {
  const effort = Math.hypot(player.velocity.x, player.velocity.z) / CONFIG.player.runSpeed;
  breathIn -= dt * (1 + effort * 1.6 + player.shiver * 1.1 + player.frail);
  if (breathIn > 0) return;
  breathIn = 3.4;
  // No mist in a warm room.
  if ((world.shelters.at(player.position.x, player.position.z)?.warmth ?? 0) > 0.3) return;
  player.rig.bones.head.localToWorld(at.set(0, 0.07, 0.15));
  for (let i = 0; i < 4; i++) {
    drift.set(Math.sin(player.heading), 0.25, Math.cos(player.heading)).multiplyScalar(0.5 + i * 0.12).add(player.velocity);
    puffs.emit(at, drift, 1.5, 0.13 + i * 0.03, 0.1);
  }
}

let fps = 60;
let placeTimer = 0;
const panel = new TuningPanel({
  seed: startSeed, loadSeed, applyMood, clock, weather,
  senses: sensesView,
  callWolves: () => wolves.spawn(player),
  stats: () => `${fps.toFixed(0)} fps, ${(renderer.gl.info.render.triangles / 1e6).toFixed(2)}M tris, ${renderer.gl.info.render.calls} draws, ${resolution.ratio.toFixed(2)}x`,
});

weather.onChange = (front) => hud.notify(front.notice);
/** Thunder still on its way: light arrives at once, sound takes three seconds a kilometre. */
let thunder: { wait: number; distance: number; way: number }[] = [];
weather.onStrike = (distance) => {
  // Most strikes fall somewhere in view, where they can be enjoyed.
  const off = (Math.random() - 0.5) * (Math.random() < 0.65 ? 1.2 : 6);
  lightning.strike(player.position, rig.heading + off, distance);
  thunder.push({ wait: distance / 343, distance, way: rig.heading + off });
};

let spindrift = 0, splash = 0;
/** What a storm does close to the ground, and the thunder that follows each flash. */
function storm(dt: number): void {
  for (const t of thunder) {
    if ((t.wait -= dt) > 0) continue;
    sound.play(t.distance < 700 ? 'thunderClose' : 'thunder', 1.5 / (0.8 + t.distance / 900), { x: player.position.x + Math.sin(t.way) * 20, y: player.position.y + 14, z: player.position.z + Math.cos(t.way) * 20 });
  }
  thunder = thunder.filter((t) => t.wait > 0);

  const { drift: lifted, rain: wet } = weather.now, wind = shared.uWind.value, { x, z } = player.position;
  spindrift -= dt * lifted;
  while (spindrift < 0 && lifted > 0.02) {
    spindrift += 0.035;
    // Snow streams along the ground from upwind.
    const px = x - 6 + (Math.random() - 0.5) * 34, pz = z - 2 + (Math.random() - 0.5) * 30;
    if (world.siteAt(px, pz).snowDepth < 0.05 || world.shelters.at(px, pz)) continue;
    at.set(px, world.heightAt(px, pz) + 0.1 + Math.random() * 0.35, pz);
    drift.set(wind * (1.3 + Math.random() * 0.8), 0.1 + Math.random() * 0.3, wind * (0.4 + Math.random() * 0.35));
    const pale: [number, number, number] = [air.r * 1.9 + 0.01, air.g * 1.9 + 0.012, air.b * 1.9 + 0.018];
    puffs.emit(at, drift, 1.5, 0.6 + Math.random() * 0.7, 0.42, pale, 0);
    // A blizzard also throws whole sheets of it past at head height.
    if (weather.now.snow < 1 || Math.random() < 0.55) continue;
    at.y += 0.8 + Math.random() * 3.5;
    drift.multiplyScalar(1.5);
    puffs.emit(at, drift, 1.4, 2 + Math.random() * 2, 0.15, pale, 0);
  }
  splash -= dt * wet;
  while (splash < 0 && wet > 0.02) {
    splash += 0.014;
    const px = x + (Math.random() - 0.5) * 16, pz = z + (Math.random() - 0.5) * 16;
    if (world.shelters.near(px, pz, 4)) continue;
    at.set(px, world.heightAt(px, pz) + 0.03, pz);
    drift.set((Math.random() - 0.5) * 0.5, 0.7 + Math.random() * 0.5, (Math.random() - 0.5) * 0.5);
    puffs.emit(at, drift, 0.24, 0.035, 0.45, [air.r * 1.4 + 0.04, air.g * 1.4 + 0.04, air.b * 1.4 + 0.05], 5);
  }
}

let numb = 1;
/** Weather, fire and wounds acting on him, and how that shows. */
function feel(dt: number): void {
  const { x, z } = player.position, home = world.shelters.at(x, z), fire = fires.warmthAt(x, z), now = weather.now;
  const engine = signal.running ? CONFIG.tower.warms * clamp(1.4 - world.tower.distance(player.position) / CONFIG.tower.warmsWithin) : 0;
  cold.update({
    night: clock.night, wind: shared.uWind.value, rain: now.rain, snow: now.snow, depth: player.snowDepth, moving: clamp(Math.hypot(player.velocity.x, player.velocity.z) / 4),
    roof: home !== null, room: home?.warmth ?? 0, fire: Math.max(fire, engine), torch: torch.lit, fed: food.fed,
  }, dt);
  fires.weather.rain = now.rain;
  fires.weather.wind = shared.uWind.value;
  if (cold.freezing) condition.drain(dt / CONFIG.cold.killsSeconds, 'The cold took you.');
  condition.update((food.fed ? CONFIG.food.healing : 1) * (cold.heat < 0.4 ? 0 : 0.35 + (CONFIG.health.fireHealing - 0.35) * Math.max(fire, home ? home.warmth * 0.6 : 0)), dt);
  player.shiver = damp(player.shiver, cold.shiver, 1.5, dt);
  player.frail = damp(player.frail, condition.frail, 2, dt);
  rig.unsteady = Math.min(1, player.unsteady + wild);
  rig.jostle = player.jostled; rig.levelled = player.raise;
  vignette.frost = player.shiver;
  // Said once each on the way down.
  for (const [below, words] of [[0.5, 'You are getting cold'], [0.22, 'You are freezing. Find a fire']] as const) if (cold.heat < below && numb >= below && !player.down) hud.notify(words);
  numb = cold.heat;
  senses.night = clock.night;
  senses.beam = headlamp.on ? rig.heading : null;
  senses.storm = stormy();
  senses.snow = Math.min(1, now.snow / 2.5);
  senses.lit = Math.max(torch.lit ? 1 : 0, flares.shownAt(x, z), signal.running && world.tower.distance(player.position) < 13 ? 0.9 : 0, headlamp.on ? CONFIG.headlamp.showsYou : 0, Math.min(1, fire * 1.6));
  senses.update(dt);
  footprints.update(senses.snow, dt);
  furrow.update(senses.snow, dt);
  sensesView.update(dt);
}

/** 0 on a calm day to 1 in the thick of a storm. */
const stormy = () => clamp(Math.max((shared.uWind.value - 1.6) / 3.6, weather.now.rain * 0.7, weather.now.snow / 2.8));

/** Hours since the first midnight. */
const hoursIn = () => (clock.day - 1) * 24 + clock.hour;

const breast = new Vector3();
/** 0 outdoors to 1 inside a shelter, eased. */
let within = 0;
function update(dt: number): void {
  if (rescued) { finish(dt); input.endFrame(); return; }
  dt = caught.pass(dt);
  thumped -= dt; torn -= dt;
  wild = Math.max(0, wild - dt * 1.1);
  if (dragging && (dragging.left -= dt) <= 0) {
    // It comes back a little way with the blade.
    const { foe } = dragging, dx = player.position.x - foe.position.x, dz = player.position.z - foe.position.z, d = Math.hypot(dx, dz) || 1;
    if (foe.alive && d < 3) { foe.knock?.(dx / d, dz / d, Math.min(0.3, Math.max(0, d - 0.9))); sound.play('splat', 0.45); }
    dragging = null;
  }
  shared.uTime.value += dt;
  const look = clock.update(dt);
  setLook(weather.update(fixedMood ?? look, dt));
  shared.uBlown.value += shared.uWind.value * dt;
  lightning.update(dt);
  storm(dt);
  if (input.wasPressed('KeyM')) map.toggle();
  if (input.wasPressed('KeyI') || input.wasPressed('Tab')) { if (openedChest) openChest(null); else input.freeCursor(bagView.toggle()); }
  if (input.wasPressed('KeyV') && !player.down) eat();
  if (rest.asleep && (input.move.x || input.move.y)) rest.wake('');
  if (input.wasPressed('Space')) player.jump();
  if (!player.down) stance(dt);
  lookForCover(dt);
  rig.low = player.low * player.low * (3 - 2 * player.low);
  if (input.wasPressed('KeyH') && !player.down) { const why = medicine.use(); if (why) hud.notify(why); }
  if (input.wasPressed('KeyL') && !player.down) { headlamp.toggle(); sound.play('dry', 0.4); }
  if (input.wasPressed('Backquote')) panel.toggle();
  if (input.wasPressed('KeyN')) hud.notify(sound.toggleMute() ? 'Sound off' : 'Sound on');
  rig.handleInput(input, dt);

  const { x, y } = input.move;
  if (x || y) hud.dimHelp();
  takeAim();
  player.update({ raise: input.aiming, ...rig.steer(x, y), run: input.running && !(scopeReady() && !x && !y), swing: swinging() && !rest.asleep, aim: rig.mode === 'look' ? { heading: rig.heading, pitch: rig.gazePitch } : null }, dt);
  world.update(player.position.x, player.position.z);
  world.shelters.update(player.position.x, player.position.z, dt);
  rolling.update(player, puffs, dt);
  sled.update(player, dt);
  if (condition.bleeding) blood.open(self, 0.4);
  limbs.update(dt, world, blood);
  blood.light = Math.max(1 - 0.88 * senses.night, 0.7 * senses.lit);
  blood.update(dt, world, puffs);
  const { gun, gunId } = player;
  if (gun && gunId) shellCount.update(loadout.ready === gunId ? FIREARMS[gunId].ammo : null, !gun.idle || player.raise > 0.5, gun.chambered, gun.stored, gun.numbers.holds, bag.count(FIREARMS[gunId].ammo), dt);
  else shellCount.update(null, false, false, 0, 0, 0, dt);
  slots.length = 0;
  loadout.owned.forEach((id, i) => slots.push({ id, key: keyFor(i) }));
  if (flares.held || bag.count('flare')) slots.push({ id: 'flare', key: FLARE_KEY });
  weaponBar.update(slots, flareOut ? 'flare' : loadout.chosen, flares.held ? (flareOut ? loadout.chosen : 'flare') : null, dt);
  wood.update(dt);
  wildfire.update(fires.list, puffs, dt);
  fires.update(player.position, puffs, wildfire.list, dt);
  player.torch = litHand();
  torch.update(player.leftPalm(palm), player.heading, puffs, dt);
  flares.update(palm, player.heading, world, puffs, dt);
  senses.lures = flares.lying;
  wolves.flares = flares.all;
  headlamp.update(player.rig.bones.head.getWorldPosition(breast).setY(breast.y + 0.17), rig.sight(player.position, (px, pz) => world.heightAt(px, pz), at, drift), dt);
  hearFire();
  wolves.update(player, dt);
  zombies.eye.setFromMatrixPosition(rig.camera.matrixWorld);
  zombies.mildness = 1 - 0.55 * clock.night - 0.5 * stormy();
  zombies.update(player, dt);
  survivors.eye.copy(zombies.eye);
  survivors.night = clock.night;
  survivors.playerSpeed.copy(player.velocity);
  survivors.playerLow = player.sneaking && !player.prone;
  survivors.update(player, dt);
  birds.update(player.position, clock.night, stormy(), dt);
  food.update(dt);
  opening.update(dt);
  const lake = world.gen.rescue!;
  signal.update(world, player.position, hoursIn(), Math.hypot(player.position.x - lake.x, player.position.z - lake.z) < lake.radius * 0.85, !player.down, dt);
  bringPlane();
  world.tower.update(zombies.eye, clock.night, stormy(), dt);
  reading.update(dt);
  feel(dt);
  rest.update(`${String(Math.floor(clock.hour)).padStart(2, '0')}:${String(Math.floor((clock.hour % 1) * 60)).padStart(2, '0')}`, dt);
  vignette.health = condition.health;
  vitals.update({ health: condition.health, warmth: cold.heat }, checking());
  finish(dt);
  if ((sinceSave += dt) > CONFIG.saveEvery) keepRun();
  handleItems();
  markTarget(dt);
  pickups.update(player.position.x, player.position.z);

  const home = world.shelters.at(player.position.x, player.position.z);
  rig.walls = home && ((spot, margin) => home.clearFor(spot, margin));
  const beside = home ? null : world.shelters.near(player.position.x, player.position.z, 20);
  rig.building = beside && ((spot) => beside.fills(spot, 0.28));
  // Eyes adjust to the dim.
  within = damp(within, home ? 1 : 0, 4.5, dt);
  renderer.exposure = atmosphere.mood.exposure * (1 + 0.6 * within);
  sound.indoors = within * (1 - 0.45 * (home?.swing ?? 0));
  if (gun) rig.sway = gun.numbers.sway;
  rig.sighting = isFirearm(loadout.ready) && input.aiming && player.raise > 0 ? 1 : 0;
  steadyScope(dt);
  rig.update(player.position, player.velocity, player.heading, (px, pz) => world.heightAt(px, pz), dt);
  world.cull(rig.camera);
  world.shelters.light(rig.camera, air);
  puffs.resize(drawHeight, rig.camera.fov);
  shared.uPlayerView.value.copy(breast.copy(player.position).setY(player.position.y + 1)).applyMatrix4(rig.camera.matrixWorldInverse);
  atmosphere.update(rig.pointAhead(CONFIG.render.shadowRange * 0.6, at));
  snowfall.update(rig.focus, drawHeight);
  rain.update(rig.focus, weather.now.rain);
  sound.rain = weather.now.rain;
  sound.listen(breast.copy(player.position).setY(player.position.y + lerp(1.6, 0.4, player.low)), rig.camera.getWorldDirection(at));
  sound.update(shared.uWind.value, dt);
  breathe(dt);
  map.update(player.position.x, player.position.z, player.heading, charted.marks(world), notes.known);
  gunfire.update(world, rig.camera, puffs, dt);
  northward.update(rig.camera);
  const through = rig.through > 0.55;
  scopeView.update(rig.through);
  player.rig.object.visible = !through;
  player.eyeAt = through ? scopeEye.setFromMatrixPosition(rig.camera.matrixWorld) : null;
  aimDot.update(rig.mode === 'look' && !through, renderer.glance.brightness, gunReady());
  panel.update();

  placeTimer -= dt;
  if (placeTimer <= 0) {
    placeTimer = 1;
    const site = world.siteAt(player.position.x, player.position.z);
    charted.update(world, player.position.x, player.position.z);
    sound.setArea(site.biome.name);
    hud.setPlace(home ? home.layout.name : site.ice > 0 ? (site.north < 0.17 ? 'Sea ice' : 'Frozen water') : site.biome.name);
  }
  input.endFrame();
}

let last = performance.now();
function frame(now: number): void {
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (elapsed > 0) fps += (1 / elapsed - fps) * 0.05;
  if (resolution.update(elapsed)) resize();
  update(Math.min(elapsed, 0.05));
  renderer.render();
  requestAnimationFrame(frame);
}

addEventListener('resize', resize);
resize();
applyMood(fixedMood);
const kept = save.read();
if (kept && (!askedFor() || askedFor() === kept.seed)) resume(kept); else startRun();
if (rig.mode === 'look') input.setMouseLook(true);
requestAnimationFrame(frame);
setTimeout(prepareWolves, 1500);
setTimeout(() => preparePeople(DEAD, () => preparePeople(SURVIVORS)), 2200);

// Handy in the browser console: blackfrost.goTo(x, z)
if (import.meta.env.DEV) Object.assign(window, { blackfrost: { CONFIG, GEAR, puffs, limbs, goTo: placePlayer, player, rig, input, sound, resolution, pickups, wood, fires, wildfire, rolling, sled, gunfire, blood, loadout, guns, get gun() { return player.gun; }, torch, wolves, zombies, survivors, foes, birds, senses, sensesView, flares, headlamp, rest, charted, food, chest, opening, homestead, signal, notes, reading, condition, cold, medicine, bag, gather, clock, weather, lightning, rain, applyMood, loadSeed, MOODS, update, save, keepRun, beginAgain, ending, vignette, hud, render: () => renderer.render(), sizeTo: (w: number, h: number, ratio: number) => { drawHeight = renderer.resize(w, h, ratio); rig.camera.aspect = w / h; rig.camera.updateProjectionMatrix(); }, gl: renderer.gl, get world() { return world; }, get home() { return homeCabin(); } } });
