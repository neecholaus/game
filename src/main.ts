import { Color, Scene, Vector3 } from 'three';
import { surfaceOf } from './audio/Footsteps';
import { Sound } from './audio/Sound';
import { CONFIG } from './config';
import { Input } from './core/input';
import { Wolves } from './creatures/Wolves';
import { Gather } from './items/Gather';
import { Inventory } from './items/Inventory';
import { ITEMS } from './items/items';
import { Pickups } from './items/Pickups';
import { Condition } from './player/Condition';
import { Player } from './player/Player';
import { AdaptiveResolution } from './render/AdaptiveResolution';
import { DayCycle } from './render/DayCycle';
import { Lightning } from './render/Lightning';
import { Rain } from './render/Rain';
import { Weather } from './render/Weather';
import { Atmosphere, MOODS, type Mood } from './render/Atmosphere';
import { CameraRig } from './render/CameraRig';
import { Footprints } from './render/Footprints';
import { showCrash, showImpact, showStrike } from './render/impacts';
import { Puffs } from './render/Puffs';
import { Renderer } from './render/Renderer';
import { Snowfall } from './render/Snowfall';
import { shared } from './render/uniforms';
import { AimDot } from './ui/AimDot';
import { Hud } from './ui/Hud';
import { InventoryView } from './ui/InventoryView';
import { MapView } from './ui/MapView';
import { Prompt } from './ui/Prompt';
import { TuningPanel } from './ui/TuningPanel';
import { Vignette } from './ui/Vignette';
import type { PropInstance } from './world/scatter';
import { Woodcutting } from './world/Woodcutting';
import { Torch } from './items/Torch';
import { Fires, type Fire } from './world/Fires';
import { Rolling } from './world/Rolling';
import { Wildfire } from './world/Wildfire';
import { World } from './world/World';
import { WorldGen } from './world/WorldGen';

const container = document.getElementById('game')!;
const hudRoot = document.getElementById('hud')!;
const startSeed = new URLSearchParams(location.search).get('seed') ?? CONFIG.world.defaultSeed;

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
const torch = new Torch();
const rolling = new Rolling(world);
const wolves = new Wolves(world, fires);
const condition = new Condition();
const vignette = new Vignette(hudRoot);
const map = new MapView(hudRoot, world.gen);
scene.add(world.group, player.rig.object, snowfall.points, rain.lines, lightning.bolt, footprints.mesh, puffs.points, pickups.group, wood.group, fires.group, wildfire.group, torch.group, rolling.group, wolves.group);

function placePlayer(x: number, z: number): void {
  world.update(x, z, Infinity);
  player.enter(world, x, z);
  rig.snapTo(player.position, player.heading);
  footprints.clear();
}

const palm = new Vector3();
let wakeIn = 0;

/** Begin a fresh run in the current world: axe in hand, everything else still to find. */
function startRun(): void {
  const spawn = world.gen.findSpawn();
  // Start out facing the nearest shelter, a little to one side of it.
  const cabin = world.gen.shelters[0];
  if (cabin && CONFIG.shelters.nearSpawn) player.heading = Math.atan2(cabin.x - spawn.x, cabin.z - spawn.z) + 0.12;
  placePlayer(spawn.x, spawn.z);
  player.rig.backpack.visible = false;
  player.carry(null);
  bag.clear();
  wood.enter(world);
  fires.enter(world);
  wildfire.enter(world);
  rolling.enter(world);
  torch.snuff();
  wolves.enter(world);
  condition.restore();
  clock.reset();
  weather.reset();
  wakeIn = 0;
  player.down = vignette.closed = false;
  pickups.reset(world, spawn);
}

function loadSeed(seed: string): void {
  scene.remove(world.group);
  world.dispose();
  world = new World(new WorldGen(seed));
  scene.add(world.group);
  map.setWorld(world.gen);
  history.replaceState(null, '', `?seed=${encodeURIComponent(seed)}`);
  startRun();
}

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
  sound.footstep(surfaceOf(world.siteAt(x, z)), strength, side);
  if (player.snowDepth < 0.07 || world.shelters.at(x, z)) return;
  const heightAt = (px: number, pz: number) => world.heightAt(px, pz);
  footprints.add(x, z, heading, 0.37, heightAt);
  for (let i = 0; i < 4 * strength; i++) {
    at.set(x, heightAt(x, z) + 0.05, z);
    drift.set((Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2).multiplyScalar(strength);
    puffs.emit(at, drift, 0.7, 0.16, 0.3 * strength);
  }
};

player.onLand = (hard) => {
  const { x, z } = player.position, side = Math.cos(player.heading) * 0.11, back = -Math.sin(player.heading) * 0.11;
  for (const s of [1, -1]) player.animator.onFootstep(x + side * s, z + back * s, player.heading, s, 0.8 + 0.4 * hard);
  rig.kick(0.35 * hard);
};
player.onWhoosh = () => sound.play('whoosh');
player.onHandsFull = () => hud.notify('Put it down first');
player.onImpact = (hit) => {
  const wolf = hit.target ? null : wolves.inReach(player.position, hit.heading, 2.2);
  if (wolf) {
    at.copy(wolf.position).setY(wolf.position.y + 0.6);
    showStrike(at, hit.power, puffs);
    sound.play('thud', 0.6 + 0.4 * hit.power);
    rig.kick(hit.power);
    wolves.strike(wolf, hit.power, player.position);
    return;
  }
  if (!hit.target && hit.style === 'side') return; // a level swing at nothing just cuts air
  showImpact(hit, puffs);
  sound.play(!hit.target ? 'chopSnow' : hit.material === 'wood' ? 'chopWood' : 'chopStone', 0.45 + 0.55 * hit.power);
  rig.kick(hit.target ? hit.power : 0.4);
  if (hit.target) wood.hit(hit.target, hit.point, hit.power, player.heading);
};

wood.onEvent = (kind, where, dir, size) => {
  const near = 1 / (1 + where.distanceTo(player.position) / 14);
  sound.play(kind, near * (kind === 'crash' ? Math.min(1, 0.35 + size / 12) : 1));
  if (kind === 'crash') {
    showCrash(where, dir, size, (x, z) => world.heightAt(x, z), puffs);
    rig.kick(near * size * 0.25);
  }
};

player.foe = (heading, reach) => wolves.inReach(player.position, heading, reach)?.position ?? null;

/** How loud something is from here, and which side it is on: -1 hard left, 1 hard right. */
function hear(where: { x: number; z: number }, carry: number): { near: number; pan: number } {
  const dx = where.x - player.position.x, dz = where.z - player.position.z, d = Math.hypot(dx, dz);
  const e = rig.camera.matrixWorld.elements; // its first column points right
  return { near: 1 / (1 + (d / carry) ** 1.5), pan: d < 0.5 ? 0 : ((dx * e[0] + dz * e[2]) / d) * 0.75 * Math.min(1, d / 4) };
}
function playAt(name: Parameters<Sound['play']>[0], where: { x: number; z: number }, loudness: number, carry: number): void {
  const { near, pan } = hear(where, carry);
  sound.play(name, loudness * near, pan);
}
fires.onCrackle = (where, heat) => {
  playAt('crackle', where, 0.4 + 0.6 * heat, 6);
  if (Math.random() < 0.35) playAt('pop', where, 0.3 + Math.random() * 0.7, 6);
};
fires.onFlare = (fire) => playAt('flare', fire, 0.8, 6);
fires.onOut = (fire) => playAt('hiss', fire, 1, 6);
wildfire.onCatch = (tree) => { playAt('flare', tree, 1.4, 14); hud.notify('The tree has caught fire'); };
torch.onOut = () => { sound.play('hiss', 0.6); hud.notify('Your torch burned out'); };

/** The steady roar of the nearest blaze, with the torch fluttering close to the ear. */
function hearFire(): void {
  const blaze = fires.loudest;
  const { near, pan } = blaze ? hear(blaze, 5 * blaze.power) : { near: 0, pan: 0 };
  const loud = blaze ? near * blaze.heat * Math.min(1.5, blaze.power) : 0, own = torch.lit ? 0.16 : 0;
  sound.setFire(loud + own, (pan * loud) / (loud + own || 1));
}
rolling.onBump = (round, force) => playAt('thud', round, Math.min(1, 0.35 + force), 8);
rolling.onCrunch = (round, speed) => {
  const { near } = hear(round, 8);
  sound.footstep(surfaceOf(world.siteAt(round.x, round.z)), Math.min(0.8, 0.2 + speed * 0.15) * near, 0);
};
wolves.onSound = (kind, where, loudness) => playAt(kind, where, loudness, kind === 'howl' ? 60 : 12);
wolves.onStep = (x, z, heading) => {
  if (Math.hypot(x - player.position.x, z - player.position.z) < 28 && world.siteAt(x, z).snowDepth > 0.07) footprints.add(x, z, heading, 0.15, (px, pz) => world.heightAt(px, pz));
};
wolves.onBite = () => condition.hurt(CONFIG.wolves.bite);
condition.onHurt = () => { vignette.flash(); rig.kick(1.6); };
condition.onCollapse = () => { torch.snuff(); player.down = true; wakeIn = 4.2; };

/** Black out, then come round by the last fire, or where the run began. */
function recover(dt: number): void {
  if (wakeIn <= 0) return;
  wakeIn -= dt;
  if (wakeIn < 3.2) vignette.closed = true;
  if (wakeIn > 0) return;
  const camp = fires.list.filter((f) => !f.stove || f.fuel > 0).pop();
  const start = world.gen.findSpawn();
  const spot = camp?.stove?.stand ?? (camp ? { x: camp.x + 1.4, z: camp.z } : start);
  placePlayer(spot.x, spot.z);
  wolves.clear();
  condition.restore(0.55);
  player.down = vignette.closed = false;
}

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

/** T lights one kindling at a fire to carry as a torch, or puts it out again. */
function handleTorch(): [string, string] | null {
  const fire = fires.nearest(player.position.x, player.position.z, CONFIG.fire.reach);
  const kindling = bag.list.find((i) => i.id === 'kindling')?.count ?? 0;
  const ready = !torch.lit && !bag.arms && kindling > 0 && fire !== null && fire.heat > 0.08;
  if (!input.wasPressed('KeyT')) return ready ? ['T', 'Light a torch'] : null;
  if (torch.lit) { torch.snuff(); sound.play('hiss', 0.6); }
  else if (ready) { bag.take('kindling'); torch.ignite(); sound.play('flare', 0.5); }
  else if (bag.arms) hud.notify('Put it down first');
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

/** Keys that take, put down and burn. The prompt always names what will happen. */
let toldAboutFire = false;
function handleItems(): void {
  if (player.down) return prompt.hide();
  if (input.wasPressed('KeyX') && gather.putDown(world)) sound.play('cloth');
  const take = input.wasPressed('KeyG');
  const special = pickups.nearest(player.position.x, player.position.z);
  if (special) {
    prompt.show(['G', `Take ${special.name}`]);
    if (!take) return;
    pickups.take(special);
    player.rig.backpack.visible = true;
    bag.wearPack(true);
    sound.play('cloth');
    hud.notify('Backpack equipped');
    return;
  }
  const door = world.shelters.near(player.position.x, player.position.z);
  if (door?.atDoor(player.position.x, player.position.z, player.heading)) {
    prompt.show(['G', door.open ? 'Close door' : 'Open door']);
    if (!take) return;
    if (door.open && door.doorwayBlocked(player.position.x, player.position.z)) return hud.notify('You are in the way');
    door.open = !door.open;
    sound.play('door', 0.8);
    return;
  }
  const hints: [string, string][] = [];
  const burn = fireAction();
  if (input.wasPressed('KeyR') && !player.busy) burn?.run();
  else if (burn?.hint) hints.push(['R', burn.hint]);
  const light = handleTorch();
  if (light) hints.push(light);
  const loose = gather.nearest(world);
  const problem = loose && (torch.lit && !ITEMS[loose.id].stows ? 'Needs both hands' : gather.obstacle(loose.id));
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
  const target = bag.arms || player.busy ? null : player.findTarget(rig.mode === 'look' ? rig.heading : player.heading);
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
  breathIn -= dt * (1 + effort * 1.6);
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
  callWolves: () => wolves.spawn(player),
  stats: () => `${fps.toFixed(0)} fps, ${(renderer.gl.info.render.triangles / 1e6).toFixed(2)}M tris, ${renderer.gl.info.render.calls} draws, ${resolution.ratio.toFixed(2)}x`,
});

weather.onChange = (front) => hud.notify(front.notice);
/** Thunder still on its way: light arrives at once, sound takes three seconds a kilometre. */
let thunder: { wait: number; distance: number; pan: number }[] = [];
weather.onStrike = (distance) => {
  // Most strikes fall somewhere in view, where they can be enjoyed.
  const off = (Math.random() - 0.5) * (Math.random() < 0.65 ? 1.2 : 6);
  lightning.strike(player.position, rig.heading + off, distance);
  thunder.push({ wait: distance / 343, distance, pan: -Math.sin(off) * 0.5 });
};

let spindrift = 0, splash = 0;
/** What a storm does close to the ground, and the thunder that follows each flash. */
function storm(dt: number): void {
  for (const t of thunder) {
    if ((t.wait -= dt) > 0) continue;
    sound.play(t.distance < 700 ? 'thunderClose' : 'thunder', 1.5 / (0.8 + t.distance / 900), t.pan);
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

const chest = new Vector3();
function update(dt: number): void {
  shared.uTime.value += dt;
  const look = clock.update(dt);
  setLook(weather.update(fixedMood ?? look, dt));
  shared.uBlown.value += shared.uWind.value * dt;
  lightning.update(dt);
  storm(dt);
  if (input.wasPressed('KeyM')) map.toggle();
  if (input.wasPressed('KeyI') || input.wasPressed('Tab')) input.freeCursor(bagView.toggle());
  if (input.wasPressed('Space')) player.jump();
  if (input.wasPressed('Backquote')) panel.toggle();
  if (input.wasPressed('KeyN')) hud.notify(sound.toggleMute() ? 'Sound off' : 'Sound on');
  rig.handleInput(input, dt);

  const { x, y } = input.move;
  if (x || y) hud.dimHelp();
  player.update({ ...rig.steer(x, y), run: input.running, swing: input.swing, aim: rig.mode === 'look' ? { heading: rig.heading, pitch: rig.gazePitch } : null }, dt);
  world.update(player.position.x, player.position.z);
  world.shelters.update(player.position.x, player.position.z, dt);
  rolling.update(player, puffs, dt);
  wood.update(dt);
  wildfire.update(fires.list, puffs, dt);
  fires.update(player.position, puffs, wildfire.list, dt);
  player.torch = torch.lit;
  torch.update(player.leftPalm(palm), player.heading, puffs, dt);
  hearFire();
  wolves.update(player, dt);
  condition.update(fires.warmthAt(player.position.x, player.position.z), dt);
  vignette.health = condition.health;
  recover(dt);
  handleItems();
  markTarget(dt);
  pickups.update();

  const home = world.shelters.at(player.position.x, player.position.z);
  rig.walls = home && ((spot, margin) => home.clearFor(spot, margin));
  const beside = home ? null : world.shelters.near(player.position.x, player.position.z, 20);
  rig.building = beside && ((spot) => beside.fills(spot, 0.28));
  // Eyes adjust to the dim.
  renderer.exposure = atmosphere.mood.exposure * (1 + 0.6 * rig.room);
  sound.indoors = rig.room * (1 - 0.45 * (home?.swing ?? 0));
  rig.update(player.position, player.velocity, player.heading, (px, pz) => world.heightAt(px, pz), dt);
  world.cull(rig.camera);
  world.shelters.light(rig.camera, air);
  puffs.resize(drawHeight, rig.camera.fov);
  shared.uPlayerView.value.copy(chest.copy(player.position).setY(player.position.y + 1)).applyMatrix4(rig.camera.matrixWorldInverse);
  atmosphere.update(rig.pointAhead(CONFIG.render.shadowRange * 0.6, at));
  snowfall.update(rig.focus, drawHeight);
  rain.update(rig.focus, weather.now.rain);
  sound.rain = weather.now.rain;
  sound.update(shared.uWind.value, dt);
  breathe(dt);
  map.update(player.position.x, player.position.z, player.heading);
  aimDot.update(rig.mode === 'look');
  panel.update();

  placeTimer -= dt;
  if (placeTimer <= 0) {
    placeTimer = 1;
    const site = world.siteAt(player.position.x, player.position.z);
    sound.setArea(site.biome.name);
    hud.setPlace(site.ice > 0 ? (site.north < 0.17 ? 'Sea ice' : 'Frozen water') : site.biome.name);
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
if (rig.mode === 'look') input.setMouseLook(true);
startRun();
requestAnimationFrame(frame);

// Handy in the browser console: blackfrost.goTo(x, z)
if (import.meta.env.DEV) Object.assign(window, { blackfrost: { goTo: placePlayer, player, rig, input, sound, resolution, pickups, wood, fires, wildfire, rolling, torch, wolves, condition, bag, gather, clock, weather, lightning, rain, applyMood, loadSeed, MOODS, update, render: () => renderer.render(), gl: renderer.gl, get world() { return world; } } });
