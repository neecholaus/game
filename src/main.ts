import { Scene, Vector3 } from 'three';
import { surfaceOf } from './audio/Footsteps';
import { Sound } from './audio/Sound';
import { CONFIG } from './config';
import { Input } from './core/input';
import { Pickups } from './items/Pickups';
import { Player } from './player/Player';
import { AdaptiveResolution } from './render/AdaptiveResolution';
import { Atmosphere, MOODS, type Mood } from './render/Atmosphere';
import { CameraRig } from './render/CameraRig';
import { Footprints } from './render/Footprints';
import { showImpact } from './render/impacts';
import { Puffs } from './render/Puffs';
import { Renderer } from './render/Renderer';
import { Snowfall } from './render/Snowfall';
import { shared } from './render/uniforms';
import { AimDot } from './ui/AimDot';
import { Hud } from './ui/Hud';
import { MapView } from './ui/MapView';
import { Prompt } from './ui/Prompt';
import { TuningPanel } from './ui/TuningPanel';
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
const map = new MapView(hudRoot, world.gen);
scene.add(world.group, player.rig.object, snowfall.points, footprints.mesh, puffs.points, pickups.group);

function placePlayer(x: number, z: number): void {
  world.update(x, z, Infinity);
  player.enter(world, x, z);
  rig.snapTo(player.position, player.heading);
  footprints.clear();
}

/** Begin a fresh run in the current world: axe in hand, everything else still to find. */
function startRun(): void {
  const spawn = world.gen.findSpawn();
  placePlayer(spawn.x, spawn.z);
  player.rig.backpack.visible = false;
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

function applyMood(mood: Mood): void {
  atmosphere.apply(mood);
  renderer.exposure = mood.exposure;
  snowfall.intensity = mood.snowfall;
  shared.uWind.value = mood.wind;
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
  if (player.snowDepth < 0.07) return;
  const heightAt = (px: number, pz: number) => world.heightAt(px, pz);
  footprints.add(x, z, heading, 0.37, heightAt);
  for (let i = 0; i < 4 * strength; i++) {
    at.set(x, heightAt(x, z) + 0.05, z);
    drift.set((Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2).multiplyScalar(strength);
    puffs.emit(at, drift, 0.7, 0.16, 0.3 * strength);
  }
};

player.onWhoosh = () => sound.play('whoosh');
player.onImpact = (hit) => {
  if (!hit.target && hit.style === 'side') return; // a level swing at nothing just cuts air
  showImpact(hit, puffs);
  sound.play(!hit.target ? 'chopSnow' : hit.material === 'wood' ? 'chopWood' : 'chopStone');
};

function offerPickup(): void {
  const item = pickups.nearest(player.position.x, player.position.z);
  if (!item) return prompt.hide();
  prompt.show('G', `Take ${item.name}`);
  if (!input.wasPressed('KeyG')) return;
  pickups.take(item);
  if (item.id === 'backpack') player.rig.backpack.visible = true;
  sound.play('cloth');
  hud.notify('Backpack equipped');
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
  player.rig.bones.head.localToWorld(at.set(0, 0.07, 0.15));
  for (let i = 0; i < 4; i++) {
    drift.set(Math.sin(player.heading), 0.25, Math.cos(player.heading)).multiplyScalar(0.5 + i * 0.12).add(player.velocity);
    puffs.emit(at, drift, 1.5, 0.13 + i * 0.03, 0.1);
  }
}

let fps = 60;
let placeTimer = 0;
const panel = new TuningPanel({
  seed: startSeed, loadSeed, applyMood,
  stats: () => `${fps.toFixed(0)} fps, ${(renderer.gl.info.render.triangles / 1e6).toFixed(2)}M tris, ${renderer.gl.info.render.calls} draws, ${resolution.ratio.toFixed(2)}x`,
});

const chest = new Vector3();
function update(dt: number): void {
  shared.uTime.value += dt;
  if (input.wasPressed('KeyM')) map.toggle();
  if (input.wasPressed('Backquote')) panel.toggle();
  if (input.wasPressed('KeyN')) hud.notify(sound.toggleMute() ? 'Sound off' : 'Sound on');
  rig.handleInput(input, dt);

  const { x, y } = input.move;
  if (x || y) hud.dimHelp();
  player.update({ ...rig.steer(x, y), run: input.running, swing: input.swing, aim: rig.mode === 'look' ? { heading: rig.heading, pitch: rig.gazePitch } : null }, dt);
  world.update(player.position.x, player.position.z);
  offerPickup();
  pickups.update();

  rig.update(player.position, player.velocity, player.heading, (px, pz) => world.heightAt(px, pz), dt);
  shared.uPlayerView.value.copy(chest.copy(player.position).setY(player.position.y + 1)).applyMatrix4(rig.camera.matrixWorldInverse);
  atmosphere.update(rig.pointAhead(CONFIG.render.shadowRange * 0.6, at));
  snowfall.update(rig.focus, drawHeight);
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
applyMood(MOODS[CONFIG.atmosphere]);
if (rig.mode === 'look') input.setMouseLook(true);
startRun();
requestAnimationFrame(frame);

// Handy in the browser console: blackfrost.goTo(x, z)
if (import.meta.env.DEV) Object.assign(window, { blackfrost: { goTo: placePlayer, player, rig, input, sound, resolution, pickups, applyMood, loadSeed, MOODS, update, render: () => renderer.render(), gl: renderer.gl, get world() { return world; } } });
