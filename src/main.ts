import { Color, Scene, Vector3 } from 'three';
import { Gunfire } from './combat/Gunfire';
import { Magazines } from './combat/Magazines';
import { FIREARMS, FIREARM_IDS, isFirearm } from './gear/firearms';
import { GEAR } from './gear/gear';
import { Blood } from './render/Blood';
import { Limbs } from './render/Limbs';
import { Compass } from './ui/Compass';
import { ShellCount } from './ui/ShellCount';
import { Sled } from './world/Sled';
import { lerp, clamp, damp, smoothstep, wrapAngle } from './core/math';
import { surfaceOf } from './audio/Footsteps';
import { Sound } from './audio/Sound';
import { CONFIG } from './config';
import { askedArmed, nextSeed, pin, slot } from './game/Session';
import { num, Save, type SaveFile } from './game/Save';
import { ITEMS } from './items/items';
import type { SavedEdits } from './world/World';
import { Input } from './core/input';
import { Birds } from './creatures/Birds';
import { Food } from './items/Food';
import { Chest } from './items/Chest';
import { Rest } from './game/Rest';
import { Homestead } from './game/Homestead';
import { Charted } from './game/Charted';
import { Winter } from './game/Winter';
import { Reading } from './ui/Reading';
import { TOWER } from './world/towerModel';
import { Headlamp } from './items/Headlamp';
import { Wolves } from './creatures/Wolves';
import { Survivors } from './creatures/Survivors';
import { Zombies } from './creatures/Zombies';
import { Foes, type Foe } from './combat/Foes';
import { lens, preparePeople } from './people/person';
import { prepareSkins } from './people/skinMaps';
import { DEAD, RESEARCHERS, SURVIVORS, TURNED, modelLook } from './people/looks';
import { Grazers } from './creatures/Grazers';
import { prepareDeer } from './creatures/deerModel';
import { prepareWolves } from './creatures/wolfModel';
import { Gather } from './items/Gather';
import { Inventory } from './items/Inventory';
import { Medicine } from './items/Medicine';
import { nameOf, Pickups } from './items/Pickups';
import { Cold } from './player/Cold';
import { Condition } from './player/Condition';
import { Player } from './player/Player';
import { AdaptiveResolution } from './render/AdaptiveResolution';
import { DayCycle } from './render/DayCycle';
import { Lightning } from './render/Lightning';
import { Rain } from './render/Rain';
import { Weather, type WeatherKind } from './render/Weather';
import { Atmosphere, MOODS, type Mood } from './render/Atmosphere';
import { CameraRig } from './render/CameraRig';
import { Footprints, GROOVE } from './render/Footprints';
import { showCrash } from './render/impacts';
import { Puffs } from './render/Puffs';
import { Renderer } from './render/Renderer';
import { Leaves } from './render/Leaves';
import { Snowfall } from './render/Snowfall';
import { shared } from './render/uniforms';
import { AimDot } from './ui/AimDot';
import type { Liked } from './core/liked';
import { mouseSpeed, PauseMenu } from './ui/PauseMenu';
import { PadMenu } from './ui/PadMenu';
import { padHelp, refreshOptions, useHands } from './ui/options';
import { samples } from './game/samples';
import { KillCount } from './ui/KillCount';
import { EndScreen } from './ui/EndScreen';
import { Hud } from './ui/Hud';
import { InventoryView } from './ui/InventoryView';
import { createBlows } from './game/blows';
import { createGrapple } from './game/grapple';
import { createHands } from './game/hands';
import { WeaponWheel } from './ui/WeaponWheel';
import { Keys } from './gear/Keys';
import type { Parts } from './game/parts';
import { Dashboard } from './car/Dashboard';
import { Herd } from './creatures/Herd';
import { Hordes } from './creatures/Hordes';
import { Mine } from './world/Mine';
import { Trailer } from './world/Trailer';
import { Landmarks } from './game/Landmarks';
import { Surprises } from './surprises/Surprises';
import { Underfoot } from './surprises/Underfoot';
import type { Generator } from './surprises/Generator';
import { Alarm } from './world/Alarm';
import { createAim } from './game/aim';
import { createNoises } from './game/noises';
import { createStance } from './game/stance';
import { createStorm } from './game/storm';
import { MapView } from './ui/MapView';
import { Prompt } from './ui/Prompt';
import { TuningPanel } from './ui/TuningPanel';
import { Vignette } from './ui/Vignette';
import { Vitals } from './ui/Vitals';
import { GearView } from './ui/GearView';
import { WeaponBar, type Slot } from './ui/WeaponBar';
import type { PropInstance } from './world/scatter';
import { Woodcutting } from './world/Woodcutting';
import { Flares } from './items/Flares';
import { Torch } from './items/Torch';
import { Molotovs } from './items/Molotovs';
import { Alight } from './combat/Alight';
import { Spills } from './world/Spills';
import { Fires } from './world/Fires';
import { Senses } from './world/Senses';
import { SensesView } from './ui/SensesView';
import { Rolling } from './world/Rolling';
import { Wildfire } from './world/Wildfire';
import { Car } from './car/Car';
import { Drop } from './game/Drop';
import { Mission } from './game/Mission';
import { Crate } from './world/Crate';
import { Loading } from './ui/Loading';
import { MainMenu } from './ui/MainMenu';
import { Garage } from './vehicles/Garage';
import { RIDE } from './vehicles/snowmobileModel';
import { World } from './world/World';
import { WorldGen } from './world/WorldGen';

const loading = new Loading('land', 'wolves', 'deer', 'people', 'sounds', 'shaders');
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
const winter = new Winter();
const rain = new Rain();
const lightning = new Lightning();
const snowfall = new Snowfall(), leaves = new Leaves();
const footprints = new Footprints();
/** Furrows left by crawling. */
const furrow = new Footprints(260, GROOVE);
const puffs = new Puffs();
const resolution = new AdaptiveResolution();
const hud = new Hud(hudRoot, (text) => input.words(text));
const prompt = new Prompt(hudRoot, (key) => input.hint(key));
const aimDot = new AimDot(hudRoot);
const sound = new Sound();
const pickups = new Pickups();

let world = new World(new WorldGen(startSeed));
const player = new Player(world);
const wood = new Woodcutting(world);
const bag = new Inventory();
const gather = new Gather(player, bag, wood);
const keys = new Keys();
const bagView = new InventoryView(hudRoot, bag, keys);
keys.onChange = () => bagView.render();
const fires = new Fires(world);
fires.sparks = puffs;
const wildfire = new Wildfire(world);
const headlamp = new Headlamp(player.rig.bones.head);
const torch = new Torch();
const flares = new Flares();
const molotovs = new Molotovs(), spills = new Spills(world), alight = new Alight();
spills.scorch = { lay: (x, z, size) => fires.scorch(x, z, size), clear: (mesh) => fires.clearGround(mesh) };
const rolling = new Rolling(world);
const wolves = new Wolves(world, fires);
const senses = new Senses(world);
const grazers = new Grazers(world, senses);
const sensesView = new SensesView(senses, (x, z) => world.heightAt(x, z));
const zombies = new Zombies(world, fires, senses);
const survivors = new Survivors(world, senses);
wolves.rivals = { get list() { return [...zombies.list, ...survivors.list, ...grazers.list]; } };
const foes = new Foes([wolves, zombies, survivors, grazers]);
grazers.hunters = [{ group: wolves, within: CONFIG.grazers.fears.wolves }, { group: zombies, within: CONFIG.grazers.fears.dead }, { group: survivors, within: CONFIG.grazers.fears.people }];
grazers.inView = (x, z) => zombies.inView(x, z);
survivors.others = [zombies, wolves];
fires.tended = (shelter) => survivors.living(shelter) > 0;
const birds = new Birds(world);
const sled = new Sled(world);
const garage = new Garage(world, player, foes, puffs);
const car = new Car(world, player);
const chest = new Chest(bag), boot = new Chest(bag);
zombies.prey = [wolves, survivors, grazers];
const drop = new Drop(player), crate = new Crate();
const gunfire = new Gunfire(), magazines = new Magazines();
const blood = new Blood(), limbs = new Limbs();
const northward = new Compass(hudRoot);
const shellCount = new ShellCount(hudRoot), weaponBar = new WeaponBar(hudRoot), wheel = new WeaponWheel(hudRoot), slots: Slot[] = [];
const { loadout, guns } = player;
const condition = new Condition();
const cold = new Cold();
const medicine = new Medicine(player, bag, condition);
const vignette = new Vignette(hudRoot);
const vitals = new Vitals(hudRoot), gearView = new GearView(hudRoot);
const rest = new Rest(hudRoot);
const kills = new KillCount(hudRoot);
zombies.onKill = () => { if (!player.down) kills.add(); };
const ending = new EndScreen(hudRoot, (code) => input.label(code));
const food = new Food();
const homestead = new Homestead(player, bag);
const charted = new Charted();
const reading = new Reading(hudRoot);
charted.extra = () => [...mission.marks(), ...garage.marks(), ...car.marks(), ...landmarks.marks()];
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
    if (player.dodges && blow.by !== 'shot') return;
    condition.hurt(Math.min(0.62, blow.power * CONFIG.survivors.harm * (blow.at.y - player.position.y > 1.5 ? 1.5 : 1)), blow.by === 'shot' ? 'You were shot by someone who lived here.' : 'You were cut down by someone who lived here.');
    blows.bleed(self, wound.copy(player.position).setY(player.position.y + 1.2), blow.from, 0.7);
  },
};
survivors.player = self;
survivors.foes = new Foes([{ list: [self] }, zombies, wolves]);
const map = new MapView(hudRoot, world.gen);
/** What the other pieces of the game are handed. */
zombies.cab = car;
const alarm = new Alarm(), dash = new Dashboard(car), trailer = new Trailer(), mine = new Mine();
const parts: Parts = {
  surprises: null!, landmarks: null!, mission: null!,
  alarm, dash, car, crate, boot,
  get world() { return world; },
  player, rig, input, sound, hud, prompt, playAt, robbed: (from) => survivors.robbed(from), self, foes, zombies, survivors, birds, senses, gunfire, magazines, puffs, blood, limbs, wood, fires, wildfire, torch, flares, molotovs, sled, garage,
  keys, bag, bagView, gather, pickups, chest, food, cold, loadout, guns, homestead, reading, shellCount, weaponBar,
  hear, condition, weather, wolves, grazers, spills, alight, rolling, footprints, lightning,
};
const herd = new Herd(parts);
const landmarks = (parts.landmarks = new Landmarks(parts));
const mission = (parts.mission = new Mission(parts, drop));
const hordes = new Hordes(parts, () => (mission.phase === 'seek' ? mission.goal : null));
hordes.onMeet = () => reading.say('A horde. They have not noticed you.', `Crouch with ${input.label('KeyC')} and go round behind them, or throw a flare to draw them off. If you shoot, they will all come.`);
const surprises = (parts.surprises = new Surprises(parts)), underfoot = new Underfoot(parts);
scene.add(magazines.group, mine.object, underfoot.group, landmarks.group, surprises.group, alarm.group, car.model.object, world.group, player.rig.object, snowfall.points, leaves.mesh, rain.lines, lightning.bolt, footprints.mesh, furrow.mesh, puffs.points, pickups.group, wood.group, fires.group, wildfire.group, torch.group, flares.group, molotovs.group, spills.group, alight.group, rolling.group, headlamp.group, wolves.group, grazers.group, zombies.group, survivors.group, birds.group, sensesView.group, sled.group, garage.group, gunfire.group, blood.mesh, limbs.group, drop.heli.model.object, drop.homeward.line.mesh, crate.object, mission.group);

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
/** And it ended well. */
let rescued = false;
/** Whether the crate holds far more rounds than he should need. */
let armed = false;
/** Set out a fresh run in the current world, with the helicopter already in the air behind the menu. */
/** `again` for a run about to be picked up: everything is cleared, and he is not put anywhere yet. */
function startRun(full = CONFIG.start.armed || askedArmed, again = false): void {
  armed = full;
  const spawn = world.gen.findSpawn();
  if (!again) {
    drop.begin(world);
    // The clearing itself is there from the first picture, which takes about a quarter of a second. The rest fills in behind the trees.
    world.update(drop.spot.x, drop.spot.z, 260);
    player.heading = drop.heli.heading;
    player.enter(world, drop.heli.position.x, drop.heli.position.z);
    footprints.clear(); furrow.clear();
  }
  crate.hide();
  loadout.clear();
  for (const id of FIREARM_IDS) guns[id].reset();
  gunfire.clear();
  magazines.clear();
  blood.clear();
  limbs.clear();
  // The sled stands outside whichever trapper's cabin is nearest.
  const cabin = world.shelters.list.filter((s) => s.layout.places.sled).sort((a, b) => Math.hypot(a.plan.x - spawn.x, a.plan.z - spawn.z) - Math.hypot(b.plan.x - spawn.x, b.plan.z - spawn.z))[0], at = cabin?.layout.places.sled;
  sled.enter(world, at ? { ...cabin.toWorld(at.x, at.z), heading: cabin.plan.rotation + (at.turn?.[1] ?? 0) } : null);
  garage.enter(world);
  car.enter(world, false);
  alarm.enter(world);
  dash.enter();
  trailer.enter(world);
  mine.enter(world);
  landmarks.reset();
  herd.enter();
  hordes.enter();
  surprises.enter();
  underfoot.enter();
  mission.enter(world);
  car.trunk.fill(armed, 'few');
  boot.clear();
  player.carry(null);
  bag.clear();
  wood.enter(world);
  fires.enter(world);
  wildfire.enter(world);
  rolling.enter(world);
  torch.snuff();
  flares.clear();
  molotovs.clear();
  spills.enter(world);
  alight.clear();
  hands.reset();
  headlamp.on = false;
  wolves.enter(world);
  grazers.enter(world);
  zombies.enter(world);
  survivors.enter(world);
  birds.enter(world, player.position);
  senses.enter(world);
  chest.clear();
  food.left = 0;
  charted.reset();
  hands.openChest(null);
  condition.restore();
  cold.restore();
  clock.reset();
  weather.reset();
  weather.begin(anySky());
  winter.reset(world.gen.seed);
  fading = 0;
  rescued = player.safe = player.down = false;
  kills.reset();
  reading.clear();
  ending.hide();
  pickups.reset(world);
  if (!again) { player.getOn(drop.heli.seat); toMenu(); }
  const onTower = world.tower.toWorld(TOWER.onCrate.x, TOWER.onCrate.z);
  pickups.leave('tower:shells', { x: onTower.x, y: world.tower.at.level + TOWER.onCrate.y, z: onTower.z }, 'shells', CONFIG.tower.shells);
}

/** Any weather at all to begin with. */
function anySky(): WeatherKind {
  const odds = Object.entries(CONFIG.drop.skies) as [WeatherKind, number][];
  let roll = Math.random() * odds.reduce((sum, [, n]) => sum + n, 0);
  return odds.find(([, n]) => (roll -= n) <= 0)?.[0] ?? 'clear';
}

/** Settings changed in either menu. */
function applyLiked({ volume, mouse, model }: Liked): void { sound.volume = volume; mouseSpeed(mouse); player.rig.wear(modelLook(model)); renderer.render(); }

/** What the game opens on. */
const mainMenu = new MainMenu(hudRoot, { keys: () => input.padded ? [input.pad.button('A'), input.pad.button('B')] : ['Enter', 'Esc'], onLiked: applyLiked, minutes: () => { const file = save.read(); return file && Math.max(1, Math.round((file.parts.mission as { lasted: number }).lasted / 60)); }, goOn, newGame: () => {
  save.erase();
  mainMenu.toggle(false);
  hudRoot.classList.add('on-the-way');
  input.freeCursor(false);
  drop.start();
} });
function toMenu(): void {
  mainMenu.toggle(true);
  hudRoot.classList.remove('on-the-way');
  input.freeCursor(true);
}
mission.onLeave = () => { rescued = player.safe = true; save.erase(); loadout.put(null); hudRoot.classList.add('on-the-way'); prompt.hide(); reading.clear(); };
drop.onJump = () => { prompt.hide(); sound.play('cloth'); senses.enter(world); };
drop.onLand = (at) => {
  rig.snapTo(player.position, drop.facing);
  zombies.begin(at);
  mission.begin(at);
  birds.enter(world, player.position);
  playAt('thud', at, 1.2, 30);
  // Snow thrown out all round him, low down.
  for (let i = 0; i < 22; i++) { const a = Math.random() * 6.28, v = 1.5 + Math.random() * 3; puffs.emit(new Vector3(at.x + Math.sin(a) * 0.5, at.y + 0.1, at.z + Math.cos(a) * 0.5), new Vector3(Math.sin(a) * v, 0.4 + Math.random() * 1.1, Math.cos(a) * v), 0.7, 0.22, 0.28, [air.r * 1.2, air.g * 1.2, air.b * 1.2], 2); }
};
drop.onUp = () => { hudRoot.classList.remove('on-the-way'); mission.brief(); };
drop.crate = crate;
drop.onPush = (from, x, z, heading) => crate.fall(world, from, x, z, heading, armed);
crate.onLand = () => { playAt('thud', crate.position, 1.5, 40); playAt('clunk', crate.position, 0.9, 20); rig.kick(1.1); senses.make('vault', crate.position.x, crate.position.z, 0.6); };
crate.onSound = () => playAt('creak', crate.position, 0.8, 12);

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



/** The run being played. Loaded in this order. */
const save = new Save(slot)
  .add('start', { save: () => ({ armed, glade: world.gen.glade }), load: () => {} }) // read before anything is laid out
  .add('world', { save: () => world.save([...wood.loose, ...rolling.loose], fires.piles), load: () => {} }) // put back before any land is built
  .add('clock', clock).add('winter', { save: () => winter.save(), load: (w: ReturnType<Winter['save']>) => winter.load(w, clock.lasted) }).add('weather', weather)
  .add('doors', { save: () => world.shelters.save(), load: (d: ReturnType<World['shelters']['save']>) => world.shelters.load(d) })
  .add('player', {
    save: () => ({ x: player.position.x, z: player.position.z, heading: player.heading }),
    load: (s: { x: number; z: number; heading: number }) => { player.heading = num(s.heading); placePlayer(num(s.x), num(s.z)); if (world.shelters.at(s.x, s.z)) rig.beginIndoors(); },
  })
  .add('fires', fires).add('pickups', { save: () => pickups.save(), load: (s: ReturnType<typeof pickups.save>) => pickups.load(s, world) }).add('gear', loadout)
  .add('guns', {
    save: () => Object.fromEntries(FIREARM_IDS.map((id) => [id, guns[id].save()])),
    load: (s: Record<string, ReturnType<(typeof guns)[(typeof FIREARM_IDS)[number]]['save']>>) => { for (const id of FIREARM_IDS) if (s[id]) guns[id].load(s[id]); else guns[id].reset(); },
  })
  .add('bag', {
    save: () => bag.save(),
    load: (s: ReturnType<typeof bag.save>) => {
      bag.load(s);
      if (bag.arms) player.carry(world.mover(ITEMS[bag.arms.id].prop, bag.arms.variant).mesh, bag.arms.scale, ITEMS[bag.arms.id].weight ?? 0);
    },
  })
  .add('sled', sled).add('torch', torch).add('headlamp', headlamp).add('wolves', wolves).add('survivors', survivors).add('condition', condition).add('cold', cold).add('chest', chest).add('food', food).add('charted', charted).add('camera', rig)
  .add('flares', { save: () => flares.save(), load: (f: ReturnType<Flares['save']>) => { flares.load(f); hands.flareOut = flares.held !== null && !loadout.chosen; } })
  .add('molotovs', { save: () => molotovs.save(), load: (f: ReturnType<Molotovs['save']>) => { molotovs.load(f); if (molotovs.held) hands.flareOut = !loadout.chosen; } })
  .add('drop', drop)
  .add('zombies', { save: () => zombies.save(), load: (s: ReturnType<typeof zombies.save>) => { zombies.begin(drop.landed); zombies.load(s); } })
  .add('mission', {
    save: () => mission.save(),
    load: (s: ReturnType<typeof mission.save>) => { mission.load(s); if (s.stands) garage.bring({ x: drop.landed.x, z: drop.landed.z, heading: 0 }); },
  })
  .addLater('kills', kills).addLater('hordes', hordes).addLater('trail', { save: () => mission.trail.save(), load: (s: ReturnType<typeof mission.trail.save> | null) => { mission.trail.load(s); if (!s) mission.trail.begin(drop.landed); } }).add('garage', garage).add('car', car).add('alarm', alarm).add('dash', dash).add('surprises', surprises).add('landmarks', landmarks).add('herd', herd).add('grazers', grazers).add('boot', boot)
  .add('crate', { save: () => crate.save(), load: (s: ReturnType<typeof crate.save>) => crate.load(s ?? { x: player.position.x + 3, z: player.position.z, heading: 0, trunk: { open: false, left: [], packed: [] } }, world, armed) });

/** Pick the last run up again. If any of it is damaged, it is back to the menu with a new world. */
function resume(file: SaveFile): void {
  try {
    const start = file.parts.start as { armed?: boolean; glade: typeof world.gen.glade }, { plan } = file.parts.mission as ReturnType<typeof mission.save>;
    buildWorld(file.seed);
    world.gen.glade = start.glade;
    if (plan) mission.raise(world, plan);
    world.load(file.parts.world as SavedEdits);
    startRun(start.armed === true, true);
    save.restore(file);
    birds.enter(world, player.position);
    senses.enter(world);
    hudRoot.classList.remove('on-the-way');
    prompt.hide();
  } catch (e) {
    console.warn('That run could not be picked up', e);
    save.erase();
    beginAgain();
  }
}
/** From the menu: into the dark while the land is built again, and out of it where he was. */
function goOn(): void {
  const file = save.read();
  if (!file) return;
  input.freeCursor(false);
  mainMenu.cover(true, () => { mainMenu.toggle(false); resume(file); last = performance.now(); mainMenu.cover(false); });
}

/** There is only something to keep between landing and the end. */
function keepRun(): void { sinceSave = 0; if ((drop.phase === 'down' || drop.phase === 'done') && !mainMenu.open && !player.down && !rescued) save.write(world.gen.seedText); }
let sinceSave = 0;
addEventListener('pagehide', keepRun);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepRun(); });

function beginAgain(): void {
  save.erase();
  buildWorld(nextSeed());
  startRun();
}


const air = new Color(), faint = new Color(0.07, 0.08, 0.1);
crate.airTint = mission.air = air;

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
player.onLand = (hard) => {
  const { x, z } = player.position, side = Math.cos(player.heading) * 0.11, back = -Math.sin(player.heading) * 0.11;
  for (const s of [1, -1]) player.animator.onFootstep(x + side * s, z + back * s, player.heading, s, 0.8 + 0.4 * hard);
  rig.kick(0.35 * hard);
  senses.make('vault', x, z, 0.6 + 0.4 * hard);
};
/** Snow thrown up round his feet. */
const kickUp = (n: number) => { for (let i = 0; i < n; i++) puffs.emit(new Vector3(player.position.x + (Math.random() - 0.5) * 1.1, player.position.y + 0.08, player.position.z + (Math.random() - 0.5) * 1.1), new Vector3((Math.random() - 0.5) * 2, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 2), 0.8, 0.32, 0.3, undefined, 2.2); };
player.onThump = (hard) => { playAt('thud', player.position, Math.min(1, 0.25 + hard * 0.12), 16); rig.kick(Math.min(1.6, hard * 0.28)); for (let i = 0; i < 10; i++) puffs.emit(at.copy(player.position).setY(player.position.y + 0.15).clone(), new Vector3((Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.2, (Math.random() - 0.5) * 2.4), 0.9, 0.4, 0.35, undefined, 2.2); senses.make('vault', player.position.x, player.position.z, 0.8); };
player.onPlunge = (high) => { const c = CONFIG.crags; condition.hurt(clamp((high - c.softens) * c.hurts, 0, c.most), 'You went over the edge, and did not get up.'); playAt('thud', player.position, 1, 26); rig.kick(1.6); kickUp(14); senses.make('vault', player.position.x, player.position.z, 1.4); };
/** Louder and surer the more it takes out of him. */
const grunt = (how: 'heave' | 'effort', chance: number) => { const c = CONFIG.grunts, spent = 1 - player.stamina.level; if (c.loud > 0 && Math.random() < chance + spent * c.tired) sound.play(how, c.loud * (0.75 + 0.35 * spent + Math.random() * 0.15)); };
player.onDodge = (roll) => { grunt('effort', CONFIG.grunts.dodge); sound.play('cloth', roll ? 1 : 0.8); kickUp(roll ? 3 : 6); rig.kick(0.25); senses.make('vault', player.position.x, player.position.z, CONFIG.dodge.noise); };
player.onRoll = () => { playAt('thud', player.position, 0.3, 10); kickUp(9); rig.kick(0.45); };
player.onTrip = (fell) => { sound.play('cloth'); if (!fell) sound.play('thump', 0.4); };
player.onWhoosh = (light, foe) => { const c = CONFIG.grunts; grunt(light ? 'effort' : 'heave', light ? c.quick : foe ? c.foe : c.wood); sound.play('whoosh'); senses.make('swing', player.position.x, player.position.z); };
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
    blows.shook(gun.numbers.wild ?? 0);
    gunfire.fire(id, player, world, puffs);
    wolves.startle(player.position, frightens);
    birds.startle(x, z, reach / 2);
  };
  gun.onCycle = () => { if (sounds.cycle) sound.play(sounds.cycle); };
  gun.onEject = () => gunfire.eject(id, player);
  gun.onHandling = (what) => { const s = sounds[what]; if (s) sound.play(s); };
  gun.onToss = () => magazines.toss(id, player.animator.gear, player);
  gun.onDry = () => { sound.play('dry'); hud.notify(bag.count(ammo) ? 'Empty. Press R to load' : `Out of ${nameOf(ammo, 2)}`); };
}
magazines.onLand = (at, id, hard) => {
  playAt(hard ? 'magazineClatter' : 'magazineDrop', at, id === 'machinegun' ? 1 : 0.8, 9);
  if (!hard) for (let i = 0; i < 5; i++) puffs.emit(at, new Vector3((Math.random() - 0.5) * 0.7, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 0.7), 0.5, 0.05, 0.5);
};
garage.barred = () => bag.arms ? 'Put it down first' : hands.litHand() ? 'He needs both hands for the bars' : player.grabbed || player.airborne || player.busy ? '' : null;
garage.count = (what) => bag.count(what);
garage.use = (what) => { bag.take(what); };
garage.say = (text) => { if (text) hud.notify(text); };
garage.onNoise = (x, z, scale) => { senses.make('motor', x, z, scale); if (scale > 0.5) birds.startle(x, z, 45); };
garage.onSound = (what, where, loudness) => playAt(({ cord: 'cord', cough: 'cough', crash: 'smash', land: 'thud', pour: 'pour', fit: 'clunk', stall: 'cough' } as const)[what], where, loudness, 25, true);
garage.onHit = (foe, speed) => { blows.bleed(foe, wound.copy(foe.position).setY(foe.position.y + 0.8), garage.ridden!.position, Math.min(1.4, 0.3 + speed * 0.08)); rig.kick(0.5 + speed * 0.06); playAt('thud', foe.position, 1, 12); };
garage.onCrash = (speed, thrown) => {
  const hard = clamp(speed / CONFIG.snowmobile.topSpeed);
  rig.kick(1 + hard * 2.4);
  if (thrown) condition.hurt(CONFIG.snowmobile.crashHurts * hard, 'You were thrown, and did not get up.');
};
garage.onJump = (speed) => { rig.kick(0.8); condition.hurt(CONFIG.snowmobile.jumpHurts * clamp(speed / CONFIG.snowmobile.topSpeed), 'You jumped, and did not get up.'); };
alarm.onBlare = (at) => { playAt('alarm', at, 1.1, 34); senses.make('alarm', at.x, at.z); };
dash.onSound = (what, at, loudness) => playAt(what, at, loudness, what === 'horn' ? 40 : 5);
dash.onNoise = (what) => senses.make(what, car.position.x, car.position.z);
dash.say = (...lines) => reading.say(...lines);
dash.notify = (text) => hud.notify(text);
dash.spare = () => bag.count('tin') > 0;
dash.useTin = () => { bag.take('tin'); };
dash.giveTin = () => { bag.stow('tin', 1); };
trailer.onStir = (at) => playAt(Math.random() < 0.5 ? 'thump' : 'cloth', at, 0.8, 7);
// They let him go by, and then come out behind him.
mine.onPass = (corner) => { for (let i = 0; i < 3; i++) zombies.wake(`mine:${i}`, corner); };
mine.onDrip = (at) => playAt(Math.random() < 0.85 ? 'splat' : 'thump', at, 0.3, 9);
trailer.onEnter = () => { zombies.wake('trailer', player.position); };
car.say = (...lines) => reading.say(...lines);
car.notify = (text) => hud.notify(text);
car.barred = () => bag.arms ? 'Put it down first' : sled.towed ? 'Let go of the sled first' : hands.litHand() ? 'Not with that in his hand' : player.grabbed || player.airborne || player.busy ? '' : null;
car.onSound = (what, where, loudness) => playAt(({ crank: 'crank', door: 'door', lid: 'creak', switch: 'dry', glass: 'glass' } as const)[what], where, loudness, 20);
car.onNoise = (what) => senses.make(what, car.position.x, car.position.z);

const wound = new Vector3(), blows = createBlows(parts), grapple = createGrapple(parts, hudRoot, (seconds) => blows.stop(seconds));

player.onHandsFull = () => hud.notify('Put it down first');
wood.onEvent = (kind, where, dir, size) => {
  const near = 1 / (1 + where.distanceTo(player.position) / 14);
  if (kind === 'crash') { birds.startle(where.x, where.z, 30); senses.make('treeFall', where.x, where.z, Math.min(1, 0.35 + size / 12)); }
  sound.play(kind, near * (kind === 'crash' ? Math.min(1, 0.35 + size / 12) : 1), { x: where.x, z: where.z });
  if (kind === 'crash') {
    showCrash(where, dir, size, (x, z) => world.heightAt(x, z), puffs);
    rig.kick(near * size * 0.25);
  }
};

/** How loud something is from here, when at `carry` metres it has halved. */
function hear(where: { x: number; z: number }, carry: number): number { return 1 / (1 + (Math.hypot(where.x - player.position.x, where.z - player.position.z) / carry) ** 1.5); }
/** `follow` is for anything whose own position is passed, so the sound goes with it. */
function playAt(name: Parameters<Sound['play']>[0], where: { x: number; y?: number; z: number }, loudness: number, carry: number, follow = false): void {
  sound.play(name, loudness * hear(where, carry), where, follow);
}
flares.onLand = (f) => { playAt('thud', f, 0.35, 8); senses.make('flare', f.x, f.z); };
flares.onOut = (f) => { if (f.state === 'held') { sound.play('hiss', 0.5); hud.notify('The flare burned out'); hands.handFree(); } else playAt('hiss', f, 0.7, 8); };
molotovs.strikes = (p) => foes.near((x, z) => Math.hypot(x - p.x, z - p.z) < 0.6).some((f) => f.alive && f.position.distanceTo(player.position) > 0.9 && f.holds(p));
molotovs.onBreak = (where, lit) => {
  playAt('glass', where, 1, 26);
  senses.make('bottle', where.x, where.z);
  hands.handFree();
  if (!lit) return;
  playAt('flare', where, 1.8, 40);
  spills.spill(where.x, where.z);
  for (const f of foes.near((x, z) => Math.hypot(x - where.x, z - where.z) < CONFIG.molotov.radius * 0.8)) alight.set(f);
  birds.startle(where.x, where.z, 50);
};
survivors.hot = spills;
torch.onOut = () => { sound.play('hiss', 0.6); hud.notify('Your torch burned out'); };

zombies.onClaw = (from) => {
  if (rescued) return;
  condition.hurt(CONFIG.zombies.claw, 'The dead tore you down.');
  if (Math.random() < 0.5) blows.bleed(self, wound.copy(player.position).setY(player.position.y + 1.25), from, 0.25);
  sound.play('cloth', 0.9);
};
zombies.onBite = (from) => {
  if (rescued) return;
  condition.hurt(CONFIG.zombies.bite, 'The dead pulled you down.');
  blows.bleed(self, wound.copy(player.position).setY(player.position.y + 1.3), from, 0.6);
};
survivors.onDrop = (key, spot, what, count) => pickups.drop(world, key, spot.x, spot.z, what, count);
zombies.onBreak = (_, way) => (_ === car) ? (car.shatter(way), hud.notify('The window has gone')) : hud.notify(way.isDoor ? 'The door has given way' : 'They are coming through a window');
const peek = new Vector3();
zombies.inView = (x, z) => { peek.set(x, world.gen.sample(x, z).height + 1, z).project(rig.camera); return peek.z < 1 && Math.abs(peek.x) < 1.15 && Math.abs(peek.y) < 1.3; };
wolves.onBite = (from) => {
  condition.hurt(CONFIG.wolves.bite, 'Wolves brought you down.');
  blows.bleed(self, wound.copy(player.position).setY(player.position.y + 1), from, 0.75);
};
condition.onHurt = (_, amount) => { if (molotovs.held?.lit && amount > 0.08) { molotovs.letFall(); hands.handFree(); hud.notify('He dropped it'); } vignette.flash(); rig.kick(amount > 0.08 ? 1.6 : 0.8); player.interrupt(); };
condition.onBleed = () => hud.notify(bag.count('bandage') || bag.count('kit') ? 'You are bleeding. Press H' : 'You are bleeding');
medicine.onStart = () => sound.play('cloth');
medicine.onDone = (what) => { blood.close(self); sound.play('cloth', 0.6); hud.notify(what === 'kit' ? 'Wounds dressed' : 'Bleeding stopped'); };
condition.onCollapse = (cause) => {
  player.down = true;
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
  ending.show('You died', [causeOfDeath, kills.words, `You lasted ${Math.max(1, Math.round(mission.lasted / 60))} min on the ground. The team is still waiting.`]);
}

bagView.state = () => `Day ${clock.day}. ` + [
  condition.bleeding ? 'Bleeding' : condition.health > 0.9 ? 'Unhurt' : condition.health > 0.6 ? 'Hurt' : condition.health > 0.3 ? 'Badly hurt' : 'Close to death',
  cold.heat > 0.6 ? 'warm' : cold.heat > 0.3 ? 'cold' : 'freezing', ...(cold.wet > 0.35 ? ['wet through'] : [])].join(', ');
bagView.gear = () => loadout.owned.map((id) => [id, GEAR[id].name, `${isFirearm(id) ? `${guns[id].loaded} loaded, ` : ''}${loadout.inHand === id ? 'in hand' : GEAR[id].slung.belt ? 'on your belt' : 'on your back'}`]);
bag.onChange = () => bagView.render();
bagView.onDrop = (what) => { if (what === 'arms') gather.putDown(world); else gather.dropStowed(world, what); };

const hands = createHands(parts);
const { gunReady, takeAim } = createAim(parts, hands), { hearFire } = createNoises(parts), { stance, lookForCover } = createStance(parts), storm = createStorm(parts, air);
homestead.onSleep = () => {
  if (condition.bleeding) return hud.notify('Not while you are bleeding');
  if (cold.heat < CONFIG.sleep.wakesBelow + 0.1) return hud.notify('Too cold to sleep. Light the stove');
  if (zombies.near(player.position, CONFIG.sleep.wakesNear, CONFIG.sleep.wakesIdle)) return hud.notify('Not with something so close');
  rest.begin();
};
/** Hours go by all at once: the fire burns down, he cools or warms, wounds knit, weather moves on. */
rest.pass = (hours) => {
  const seconds = (hours / 24) * CONFIG.time.dayMinutes * 60;
  for (let left = seconds; left > 0; left -= 2) { const dt = Math.min(2, left); clock.update(dt); season(); weather.update(clock.update(0), dt); fires.update(player.position, puffs, wildfire.list, dt); feel(dt); }
  condition.knit(CONFIG.health.sleepMends * hours);
  if (Math.random() < CONFIG.sleep.visitor * winter.from(1, CONFIG.winter.visitor) * hours) zombies.summon(1, player.position, 34, player.position);
};
rest.disturbed = () => {
  if (player.down) return '';
  if (condition.bleeding) return 'You are bleeding';
  if (cold.heat < CONFIG.sleep.wakesBelow) return 'The cold woke you';
  if (survivors.list.some((s) => s.alive && s.mood !== 'calm' && s.position.distanceTo(player.position) < 50)) return 'Someone is outside';
  return zombies.near(player.position, CONFIG.sleep.wakesNear, CONFIG.sleep.wakesIdle) ? 'Something outside woke you' : null;
};
rest.onWake = (why) => { hud.notify(why ?? 'You slept through'); };
/** Softly light whatever a swing would hit. */
let marked: PropInstance | null = null;
function markTarget(dt: number): void {
  const target = bag.arms || player.busy || loadout.ready !== 'axe' ? null : player.findTarget(rig.heading);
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

input.onCaptureRefused = (canRetry) => hud.notify(canRetry ? 'Click to capture the mouse' : 'Open in Chrome or Safari to hold the mouse');

const pause = new PauseMenu(document.getElementById('hud')!, {
  onChange: (open) => {
    input.asleep = open;
    if (!open) last = performance.now();
    input.freeCursor(open);
    sound.hold(open);
  },
  onLiked: applyLiked,
  beginAgain: () => beginAgain(),
});
input.onFreed = () => { closeWheel(); if (!ending.shown && !rescued && !mainMenu.open) pause.begin(); };
input.onPress('Escape', () => {
  if (mainMenu.open) return;
  if (wheel.open) return closeWheel();
  // Whatever lies open is put away first.
  if (hands.openedChest) return hands.openChest(null);
  if (bagView.open) return input.freeCursor(bagView.toggle());
  if (pause.open || (!ending.shown && !rescued)) pause.escape();
});

const padMenu = new PadMenu(input.pad);
useHands(() => (input.padded ? input.pad : null));
input.onHands = (padded) => { hud.explain(padded ? padHelp(input.pad) : undefined); mainMenu.name(); refreshOptions(); };
input.onPad = (there) => {
  if (there) return hud.notify('Controller connected');
  // Its batteries have gone, or it was pulled out: nobody should die of that.
  if (input.padded && !mainMenu.open && !ending.shown && !rescued) pause.begin();
};
rig.onKick = (strength) => { if (input.padded) input.pad.rumble(strength); };
/** With a stick, the view slows a little as it comes across one of them. */
function sightsSlow(): number {
  const c = CONFIG.pad;
  if (!input.padded || !input.aiming || !c.sticks || !isFirearm(loadout.ready)) return 0;
  const e = rig.camera.matrixWorld.elements;
  let near = 0;
  for (const f of [...zombies.list, ...wolves.list, ...survivors.list]) {
    if (!f.alive) continue;
    at.copy(f.position).setY(f.position.y + f.middle).sub(rig.camera.position);
    const d = at.length();
    if (d > c.sticksTo || d < 0.5) continue;
    const off = (Math.acos(clamp(-(at.x * e[8] + at.y * e[9] + at.z * e[10]) / d)) * 180) / Math.PI;
    near = Math.max(near, 1 - smoothstep(c.sticksWithin * 0.4, c.sticksWithin + 20 / d, off));
  }
  return near * c.sticks;
}

let breathIn = 2;
function breathe(dt: number): void {
  const effort = Math.hypot(player.velocity.x, player.velocity.z) / CONFIG.player.runSpeed;
  breathIn -= dt * (1 + effort * 1.6 + (1 - player.stamina.level) * 2.4 + player.shiver * 1.1 + player.frail);
  if (breathIn > 0) return;
  breathIn = 3.4;
  // No mist in a warm room.
  if ((world.shelters.at(player.position.x, player.position.z)?.warmth ?? 0) > 0.3) return;
  player.rig.bones.head.localToWorld(at.set(0, 0.07, 0.15));
  // Mist is only as bright as the light on it.
  const lit = lerp(1, 0.5, clock.night), mist: [number, number, number] = [0.82 * lit, 0.87 * lit, 0.94 * lit];
  for (let i = 0; i < 4; i++) {
    drift.set(Math.sin(player.heading), 0.25, Math.cos(player.heading)).multiplyScalar(0.5 + i * 0.12).add(player.velocity);
    puffs.emit(at, drift, 1.5, 0.13 + i * 0.03, 0.1, mist);
  }
}

let fps = 60;
let last = performance.now();
let placeTimer = 0;
/** Seconds it has gone on waiting for a first click. */
let toldToClick = 0;
const panel = new TuningPanel({
  seed: startSeed, loadSeed, applyMood, clock, weather,
  senses: sensesView,
  callWolves: () => wolves.spawn(player),
  stats: () => `${fps.toFixed(0)} fps, ${(renderer.gl.info.render.triangles / 1e6).toFixed(2)}M tris, ${renderer.gl.info.render.calls} draws, ${resolution.ratio.toFixed(2)}x`,
});

weather.onChange = (front) => { if (front.notice) hud.notify(front.notice); };
let numb = 1;
let singed = 0, untilSinged = 0;
/** A burning tree is no place to stand, for anyone. */
function scorch(dt: number): void {
  if (!wildfire.list.length && !spills.list.length) return;
  const { hurts } = CONFIG.wildfire, his = player.down ? 0 : Math.max(wildfire.burnsAt(player.position.x, player.position.z), (spills.burnsAt(player.position.x, player.position.z) * CONFIG.molotov.hurts) / hurts);
  if (his > 0) {
    condition.drain(his * hurts * dt, 'You burned.');
    if ((singed -= dt) <= 0) { singed = 0.7; vignette.flash(); sound.play('hiss', 0.4); rig.kick(0.5); }
  }
  if ((untilSinged -= dt) > 0) return;
  untilSinged = 0.5;
  for (const s of spills.list) if (s.heat > 0.4) wildfire.lick(s.x, s.z, CONFIG.molotov.catchesTrees);
  for (const f of [...zombies.list, ...survivors.list, ...wolves.list, ...grazers.list]) {
    if (f.alive && spills.burnsAt(f.position.x, f.position.z) > 0.25) alight.set(f);
    const heat = f.alive ? wildfire.burnsAt(f.position.x, f.position.z) : 0;
    if (heat > 0.1) f.hit({ power: heat * hurts * 0.75, from: f.position, at: at.copy(f.position).setY(f.position.y + 0.8).clone(), by: 'hands', drives: 0 });
  }
}

/** Weather, fire and wounds acting on him, and how that shows. */
function feel(dt: number): void {
  const { x, z } = player.position, home = world.shelters.at(x, z), fire = fires.warmthAt(x, z), now = weather.now;
  const hush = 1 - CONFIG.crags.gullyCalm * (world.gen.crags?.below(x, z) ?? 0);
  cold.update({
    night: clock.night, wind: shared.uWind.value * hush, rain: now.rain, snow: now.snow, depth: player.snowDepth, moving: clamp(Math.hypot(player.velocity.x, player.velocity.z) / 4),
    roof: home !== null || car.seated || trailer.covers(player.position.x, player.position.z) || mine.covers(player.position.x, player.position.z), room: car.seated && !car.breached ? CONFIG.car.cold : home?.warmth ?? 0, fire, torch: torch.lit, fed: food.fed,
    winter: winter.depth, bitter: weather.kind === 'great' ? CONFIG.winter.great.bites : 1,
  }, dt);
  fires.weather.rain = now.rain;
  fires.weather.wind = shared.uWind.value;
  if (cold.freezing) condition.drain(dt / CONFIG.cold.killsSeconds, 'The cold took you.');
  condition.update((food.fed ? CONFIG.food.healing : 1) * (cold.heat < 0.4 ? 0 : 0.35 + (CONFIG.health.fireHealing - 0.35) * Math.max(fire, home ? home.warmth * 0.6 : 0)), dt);
  player.shiver = damp(player.shiver, cold.shiver, 1.5, dt);
  player.frail = damp(player.frail, condition.frail, 2, dt);
  rig.unsteady = Math.min(1, player.unsteady + blows.wild);
  rig.jostle = player.jostled; rig.levelled = player.raise;
  vignette.frost = player.shiver;
  // Said once each on the way down.
  for (const [below, words] of [[0.5, 'You are getting cold'], [0.22, 'You are freezing. Find a fire']] as const) if (cold.heat < below && numb >= below && !player.down) hud.notify(words);
  numb = cold.heat;
  senses.night = clock.night;
  senses.beam = headlamp.lent && garage.ridden ? player.heading : headlamp.on ? rig.heading : null;
  senses.storm = stormy();
  senses.snow = Math.min(1, now.snow / 2.5);
  senses.lit = Math.max(torch.lit ? 1 : 0, flares.shownAt(x, z), molotovs.shows, spills.shownAt(x, z), headlamp.on || (headlamp.lent && garage.ridden) ? CONFIG.headlamp.showsYou : 0, Math.min(1, fire * 1.6));
  senses.update(dt);
  footprints.update(senses.snow, dt);
  furrow.update(senses.snow, dt);
  sensesView.update(dt);
}

/** 0 on a calm day to 1 in the thick of a storm. */
const stormy = () => clamp(Math.max((shared.uWind.value - 1.6) / 3.6, weather.now.rain * 0.7, weather.now.snow / 2.8));

/** Winter comes on a little with every hour. */
function season(): void {
  winter.update(clock.lasted);
  weather.script = winter.storm;
  weather.depth = winter.depth;
  weather.night = clock.night;
  clock.shorter = CONFIG.winter.darker * Math.min(1, winter.depth);
  zombies.winter = Math.floor(winter.depth * 8) / 8;
}

const breast = new Vector3(), lampAt = new Vector3(), lampTo = new Vector3();
/** 0 outdoors to 1 inside a shelter, eased. */
let within = 0;
/** Seconds Tab has been down: a tap is his things, and holding it the wheel. */
let tabbed = -1;
function closeWheel(): void { wheel.cancel(); input.choose(false); tabbed = -1; }
/** The weapon wheel, for as long as Tab is held. Gives back how fast the world goes meanwhile. */
function turnWheel(dt: number): number {
  const down = input.isHeld('Tab'), able = !player.down && !rest.asleep && !car.seated && !player.grabbed && !hands.openedChest;
  if (input.wasPressed('Tab')) {
    if (hands.openedChest) hands.openChest(null); else if (bagView.open) input.freeCursor(bagView.toggle()); else tabbed = 0;
  }
  if (tabbed < 0) return 1;
  if (!able && wheel.open) { closeWheel(); return 1; }
  tabbed += dt;
  if (!down) {
    const tapped = tabbed <= CONFIG.wheel.after + dt, id = wheel.open ? wheel.end() : null;
    closeWheel();
    if (id) hands.pick(id); else if (tapped && (input.padded || document.hasFocus())) input.freeCursor(bagView.toggle());
    return 1;
  }
  if (!wheel.open && able && tabbed > CONFIG.wheel.after) { wheel.begin(hands.choices()); input.choose(true); }
  if (!wheel.open) return 1;
  const { right } = input.pad;
  if (right.far > 0.45) wheel.point(right.x, right.y);
  const { x, y } = input.takeNudge();
  wheel.steer(x, y, Math.sign(input.takeWheel()));
  return CONFIG.wheel.slows;
}

/** What goes on overhead whatever he is doing: the hour, the weather, the storm. */
function sky(dt: number): void {
  shared.uTime.value += dt;
  const look = clock.update(dt);
  season();
  const mood = weather.update(fixedMood ?? look, dt), high = smoothstep(4, 55, rig.camera.position.y - world.heightAt(rig.camera.position.x, rig.camera.position.z));
  // From the air there is the whole country to see, as far as the weather allows.
  const [murk, open] = CONFIG.drop.sees, sees = Math.max(drop.phase === 'home' ? CONFIG.drop.route.sees : 0, lerp(murk, open, smoothstep(0.1, 1, weather.now.sight)));
  // Looking up for the helicopter, whatever the weather it can just be made out.
  const up = drop.phase === 'arrive' || drop.phase === 'fall' ? smoothstep(0.3, 0.7, rig.camera.getWorldDirection(at).y) : 0, { through } = CONFIG.drop.pass;
  if (up > 0) setLook({ ...mood, fogNear: lerp(mood.fogNear, Math.max(mood.fogNear, through * 0.12), up), fogFar: lerp(mood.fogFar, Math.max(mood.fogFar, through), up) });
  else setLook(high > 0 ? { ...mood, fogNear: lerp(mood.fogNear, sees * 0.06, high), fogFar: lerp(mood.fogFar, sees, high) } : mood);
  // Going home the camera hangs well away from the helicopter, and the real land is wherever that is.
  world.vista.show(high > 0, drop.phase === 'home' ? drop.spot : rig.camera.position);
  shared.uBlown.value += shared.uWind.value * dt;
  lightning.update(dt);
  storm(dt);
}

/** From the menu until he is on the ground, and on the way home. Nothing on the ground has begun yet. */
function inTheAir(dt: number): void {
  sky(dt);
  const menu = drop.phase === 'menu';
  if (!menu && input.wasPressed('KeyM')) map.toggle();
  if (input.wasPressed('KeyN')) sound.toggleMute();
  if (input.wasPressed('Backquote')) panel.toggle();
  drop.update(input, rig.camera, dt);
  crate.update(puffs, rig.camera.position, dt);
  if (drop.phase === 'home') { if (mission.homeward(dt)) ending.show('You got them out', [...mission.words, kills.words], true); finish(dt); }
  prompt.hide();
  const { camera } = rig, eye = camera.position, { spot } = drop;
  // While the picture is still coming up out of the dark there is time to spare.
  world.update(spot.x, spot.z, menu ? 9 : CONFIG.snowmobile.buildBudget);
  world.shelters.update(spot.x, spot.z, dt);
  world.tower.update(eye, clock.night, stormy(), dt);
  world.cull(camera);
  world.shelters.light(camera, air);
  renderer.exposure = atmosphere.mood.exposure;
  puffs.resize(drawHeight, camera.fov);
  shared.uPlayerView.value.copy(breast.copy(spot)).applyMatrix4(camera.matrixWorldInverse);
  atmosphere.update(rig.pointAhead(CONFIG.render.shadowRange * 0.6, at));
  snowfall.update(spot, drawHeight);
  leaves.update(at.set(eye.x, world.heightAt(eye.x, eye.z), eye.z), world, atmosphere.mood, weather.now.rain, smoothstep(4, 20, eye.y - at.y), dt);
  rain.update(eye, weather.now.rain);
  footprints.update(0, dt); furrow.update(0, dt);
  sound.rain = weather.now.rain;
  if (drop.phase === 'home') zombies.update(player, dt);
  sound.setRotor(menu ? 0 : (0.35 + 0.65 / (1 + eye.distanceTo(drop.heli.position) / 45)) * drop.nearing, drop.heli.position);
  sound.setArea(drop.phase === 'home' ? '' : 'The clearing');
  sound.listen(eye, camera.getWorldDirection(at));
  sound.update(shared.uWind.value, dt);
  map.update(player.position.x, player.position.z, drop.heli.heading, menu ? [] : charted.marks(world), mission.notes);
  northward.update(camera, player.position, mission.goal);
  panel.update();
  input.endFrame();
}

function update(dt: number): void {
  if (drop.aloft) return inTheAir(dt);
  dt = blows.pass(dt * turnWheel(dt));
  sky(dt);
  // With his things open and a number waiting to be changed, that is all a number does.
  if (bagView.changing) { const n = input.takeNumber(); if (n) bagView.give(n); }
  if (input.wasPressed('KeyM')) map.toggle();
  if (input.wasPressed('KeyI')) { if (hands.openedChest) hands.openChest(null); else input.freeCursor(bagView.toggle()); }
  if (input.wasPressed('KeyV') && !player.down) hands.eat();
  if (rest.asleep && (input.move.x || input.move.y)) rest.wake('');
  if (input.wasPressed('Space')) player.jump();
  if (input.wasPressed('AltLeft') || input.wasPressed('AltRight')) player.evade();
  if (!player.down && !player.mount) stance(dt);
  lookForCover(dt);
  rig.low = player.low * player.low * (3 - 2 * player.low);
  if (input.wasPressed('KeyH') && !player.down) { const why = medicine.use(); if (why) hud.notify(why); }
  if (input.wasPressed('KeyL') && !player.down && !car.seated) { headlamp.toggle(); sound.play('dry', 0.4); }
  if (input.wasPressed('Backquote')) panel.toggle();
  if (input.wasPressed('KeyN')) hud.notify(sound.toggleMute() ? 'Sound off' : 'Sound on');
  rig.handleInput(input, dt);

  const { x, y } = input.move;
  if (x || y) hud.dimHelp();
  takeAim();
  garage.chill = 1 - cold.heat;
  rig.riding = garage.ridden ? 1 : 0;
  garage.dark = Math.max(clock.night, stormy());
  const facing = player.heading;
  garage.update(rest.asleep ? { x: 0, y: 0 } : input.move, input.wasPressed('KeyW') || input.wasPressed('ArrowUp'), input.wasPressed('Space'), dt);
  gearView.update(garage.ridden?.running ? garage.ridden.gear : null, CONFIG.snowmobile.gears.length);
  if (garage.ridden) { player.leaning = damp(player.leaning, -input.move.x * clamp(garage.ridden.speed / 6), 6, dt); player.pulling = garage.pull; rig.turnWith(wrapAngle(garage.ridden.heading - facing)); }
  car.update(garage.dark, dt);
  if (Math.hypot(player.velocity.x, player.velocity.z) > 2.6) alarm.knock(player.position.x, player.position.z, 0.45);
  alarm.update(world, player.position, dt);
  dash.update(dt);
  trailer.update(player.position, dt);
  mine.update(player.position, dt);
  grapple.update(dt);
  const swinging = hands.swinging() && !rest.asleep && !car.seated;
  player.update({ raise: input.aiming && !car.seated, ...rig.steer(x, y), run: input.running, swing: swinging, press: swinging && input.click, aim: { heading: rig.heading, pitch: rig.gazePitch } }, dt);
  mission.update(dt);
  // In case the browser goes without a word.
  if ((sinceSave += dt) > CONFIG.saveEvery) keepRun();
  if (!player.mount) { crate.resolve(player.position, CONFIG.player.radius); mission.resolve(player.position, CONFIG.player.radius); }
  for (const z of zombies.list) { if (z.position.distanceToSquared(crate.position) < 9) crate.resolve(z.position, 0.3); mission.resolve(z.position, 0.3); }
  crate.update(puffs, rig.camera.position, dt);
  sound.setRotor(drop.heli.model.object.visible ? hear(drop.heli.position, 90) : 0, drop.heli.position);
  world.update(player.position.x, player.position.z, garage.ridden?.running ? CONFIG.snowmobile.buildBudget : undefined);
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
  loadout.owned.forEach((id) => slots.push({ id, key: keys.of(id) }));
  if (flares.held || bag.count('flare')) slots.push({ id: 'flare', key: keys.of('flare') });
  const left = hands.inLeft;
  if (left === 'molotov' || bag.count('molotov')) slots.push({ id: 'molotov', key: keys.of('molotov') });
  slots.sort((a, b) => a.key - b.key);
  weaponBar.update(slots, hands.flareOut && left ? left : loadout.chosen, left && (hands.flareOut ? loadout.chosen : left), dt);
  wood.update(dt);
  wildfire.update(fires.list, puffs, dt);
  spills.update(weather.now, puffs, dt);
  fires.update(player.position, puffs, [...wildfire.list, ...spills.list, ...(car.lamp ? [car.lamp] : []), ...(crate.shines ? [crate.shines] : []), ...(mission.shines ? [mission.shines] : []), ...surprises.blazes], dt);
  player.torch = hands.litHand();
  torch.update(player.leftPalm(palm), player.heading, puffs, dt);
  flares.update(palm, player.heading, world, puffs, dt);
  molotovs.update(palm, player.heading, world, puffs, dt);
  if (alight.count) alight.update([...zombies.list, ...survivors.list, ...wolves.list], puffs, dt);
  surprises.update(dt);
  underfoot.update(dt);
  landmarks.update(dt);
  if (drop.phase === 'done' && mission.phase === 'seek') hordes.update(dt);
  herd.update(dt);
  const lure = (surprises.list.find((s) => s.id === 'generator') as Generator).lure, showing = car.brightness > 0.15 && garage.dark > 0.35 && !car.seated;
  senses.lures = spills.list.length || showing || lure ? [...flares.lying, ...spills.list, ...(showing ? [{ ...car.shining.from, draws: CONFIG.car.draws }] : []), ...(lure ? [lure] : [])] : flares.lying;
  wolves.flares = wildfire.list.length || spills.list.length ? [...flares.all, ...wildfire.frightening, ...spills.list] : flares.all;
  scorch(dt);
  const ride = garage.ridden, lamp = ride?.running && garage.dark > 0.25;
  const beams = !headlamp.on && car.brightness > 0.05 && car.position.distanceTo(player.position) < 70;
  headlamp.lent = lamp ? { from: ride.place(RIDE.lamp, lampAt), at: ride.place(lampTo.set(0, -0.6, 14), lampTo) } : beams ? car.shining : null;
  headlamp.borrowed = lamp ? CONFIG.headlamp.onMachine : car.brightness * CONFIG.car.beams;
  sound.setEngine(ride?.running ? 1 : 0, ride?.revs ?? 0, ride ? clamp(Math.abs(ride.speed) / CONFIG.snowmobile.topSpeed) : 0, player.position);
  headlamp.update(player.rig.bones.head.getWorldPosition(breast).setY(breast.y + 0.17), rig.sight(player.position, (px, pz) => world.heightAt(px, pz), at, drift), dt);
  hearFire();
  wolves.quarryHealth = condition.health;
  wolves.unarmed = !loadout.owned.some((id) => isFirearm(id));
  wolves.held = drop.since < CONFIG.drop.calm;
  wolves.update(player, dt);
  grazers.update(player, dt);
  zombies.eye.setFromMatrixPosition(rig.camera.matrixWorld);
  zombies.mildness = 1 - 0.55 * clock.night - 0.5 * stormy();
  zombies.update(player, dt);
  survivors.eye.copy(zombies.eye);
  survivors.night = clock.night;
  survivors.playerSpeed.copy(player.velocity);
  survivors.playerLow = player.sneaking && !player.prone;
  survivors.update(player, dt);
  birds.update(player.position, clock.night, weather.kind === 'hush' ? 1 : stormy(), dt);
  food.update(dt);
  world.tower.update(zombies.eye, clock.night, stormy(), dt);
  reading.update(dt);
  feel(dt);
  rest.update(`${String(Math.floor(clock.hour)).padStart(2, '0')}:${String(Math.floor((clock.hour % 1) * 60)).padStart(2, '0')}`, dt);
  vignette.health = condition.health;
  vitals.update({ health: condition.health, warmth: cold.heat, stamina: player.stamina.level }, hands.checking(), dt);
  finish(dt);
  hands.handleItems(dt);
  markTarget(dt);
  pickups.update(world, player.position.x, player.position.z);

  const home = world.shelters.at(player.position.x, player.position.z);
  rig.cab = car.seated ? 1 : 0;
  rig.peer = (car.trunk.open && car.behind() !== null) || (crate.trunk.open && crate.behind(player.position, player.heading) !== null) ? 1 : 0;
  const boxed = [trailer, mine].find((o) => o.covers(player.position.x, player.position.z));
  rig.walls = car.seated ? car.cabin : boxed ? boxed.within : home && ((spot, margin) => home.clearFor(spot, margin));
  const beside = home ? null : world.shelters.near(player.position.x, player.position.z, 20);
  const masses = home || boxed ? null : world.massesNear(player.position.x, player.position.z, 10);
  rig.building = beside || masses ? (spot) => (beside?.fills(spot, 0.28) ?? false) || (masses?.(spot, 0.2) ?? false) : null;
  // Eyes adjust to the dim.
  within = damp(within, home || boxed ? 1 : 0, 4.5, dt);
  renderer.exposure = atmosphere.mood.exposure * (1 + 0.6 * within);
  sound.indoors = within * (1 - 0.45 * (home?.swing ?? 0));
  if (gun) rig.sway = gun.numbers.sway;
  rig.sighting = isFirearm(loadout.ready) && input.aiming && player.raise > 0 && !player.rolling ? 1 : 0;
  rig.falling = player.plunging ? 1 : 0;
  rig.update(player.position, player.velocity, (px, pz) => world.heightAt(px, pz), dt);
  drop.ground(rig.camera, dt);
  grapple.show();
  world.cull(rig.camera);
  lens.zoom = Math.max(1, Math.tan((CONFIG.camera.fov * Math.PI) / 360) / Math.tan((rig.camera.fov * Math.PI) / 360));
  world.shelters.light(rig.camera, air);
  puffs.resize(drawHeight, rig.camera.fov);
  shared.uPlayerView.value.copy(breast.copy(player.position).setY(player.position.y + 1)).applyMatrix4(rig.camera.matrixWorldInverse);
  atmosphere.update(rig.pointAhead(CONFIG.render.shadowRange * 0.6, at));
  snowfall.update(rig.focus, drawHeight);
  leaves.update(player.position, world, atmosphere.mood, weather.now.rain, 0, dt);
  rain.update(rig.focus, weather.now.rain);
  sound.rain = weather.now.rain;
  sound.listen(breast.copy(player.position).setY(player.position.y + lerp(1.6, 0.4, player.low)), rig.camera.getWorldDirection(at));
  sound.update(shared.uWind.value, dt);
  breathe(dt);
  map.update(player.position.x, player.position.z, player.heading, charted.marks(world), mission.notes);
  gunfire.update(world, rig.camera, dt);
  magazines.update(world, dt);
  northward.update(rig.camera, player.position, mission.goal, mission.pointed);
  // Coming in to look along a gun, the camera ends up in front of his slung guns. Leave them be until it is past them.
  const past = rig.sights > 0.05 && rig.behind(player.position) < CONFIG.camera.sights.pastBack;
  if (past) player.animator.gear.clearBack();
  aimDot.update(true, gunReady());
  panel.update();

  placeTimer -= dt;
  if (placeTimer <= 0) {
    placeTimer = 1;
    if (input.idle && toldToClick++ % 7 === 0) hud.notify('Click to look around');
    const site = world.siteAt(player.position.x, player.position.z);
    charted.update(world, player.position.x, player.position.z);
    sound.setArea(site.biome.name);
    hud.setPlace(home ? home.layout.name : site.ice > 0 ? (site.north < 0.17 ? 'Sea ice' : 'Frozen water') : site.road > 0.5 && Math.abs(site.across) < 7 ? 'The highway' : site.biome.name);
  }
  input.endFrame();
}

function frame(now: number): void {
  // Asked for first, so that one thing going wrong costs a picture and not the whole game.
  requestAnimationFrame(frame);
  const since = Math.min(0.05, Math.max(0, (now - last) / 1000));
  input.pad.riding = garage.ridden !== null; input.pad.slows = sightsSlow();
  input.poll(padMenu.root === null, since);
  padMenu.update(since);
  // The last picture stays up behind the menu.
  if (pause.open) { last = now; input.endFrame(); return; }
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (elapsed > 0) fps += (1 / elapsed - fps) * 0.05;
  // Hitches while things are still being made say nothing about how fast it draws.
  if (loading.over && resolution.update(elapsed)) resize();
  try { update(Math.min(elapsed, 0.05)); } catch (e) { input.endFrame(); console.error(e); }
  renderer.render();
  if (world.filled) loading.done('land');
}

addEventListener('resize', () => { resize(); if (pause.open) renderer.render(); });
resize();
applyMood(fixedMood);
startRun();
requestAnimationFrame(frame);
const wolvesMade = new Promise<void>((done) => setTimeout(() => { prepareWolves(); loading.done('wolves'); done(); }, 1500));
setTimeout(() => prepareDeer('elk'), 2300);
const deerMade = new Promise<void>((done) => setTimeout(() => { prepareDeer('deer'); loading.done('deer'); done(); }, 2700));
const peopleMade = Promise.all([preparePeople([...DEAD, ...TURNED, ...SURVIVORS, ...RESEARCHERS]), prepareSkins()]).then(() => loading.done('people'));
// The graphics card is told what is coming while there is still a menu to look at.
void Promise.all([wolvesMade, deerMade, peopleMade]).then(() => {
  renderer.prepare(samples(world, fires, DEAD[0]));
  const wait = setInterval(() => { if (renderer.readied.idle) { clearInterval(wait); loading.done('shaders'); } }, 50);
});
void sound.ready.then(() => loading.done('sounds'));

// Handy in the browser console: blackfrost.goTo(x, z)
if (import.meta.env.DEV) Object.assign(window, { blackfrost: { kills, magazines, hordes, underfoot, padMenu, pollPad: (dt: number) => { input.pad.riding = garage.ridden !== null; input.pad.slows = sightsSlow(); input.poll(padMenu.root === null, dt); padMenu.update(dt); }, grapple, wheel, keys, bagView, grazers, herd, mine, landmarks, surprises, dash, trailer, alarm, car, boot, molotovs, spills, alight, hands, garage, CONFIG, GEAR, puffs, limbs, goTo: placePlayer, player, rig, input, sound, resolution, pickups, wood, fires, wildfire, rolling, sled, gunfire, blood, loadout, guns, get gun() { return player.gun; }, torch, wolves, zombies, survivors, foes, birds, senses, sensesView, flares, headlamp, rest, charted, food, chest, homestead, reading, condition, cold, medicine, bag, gather, clock, weather, winter, lightning, rain, applyMood, loadSeed, MOODS, update, beginAgain, drop, crate, mission, mainMenu, ending, vignette, hud, render: () => renderer.render(), sizeTo: (w: number, h: number, ratio: number) => { drawHeight = renderer.resize(w, h, ratio); rig.camera.aspect = w / h; rig.camera.updateProjectionMatrix(); }, gl: renderer.gl, renderer, pause, get world() { return world; } } });
