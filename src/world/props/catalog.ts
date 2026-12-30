import { buildBell, buildCreels, buildDinghy, buildFishRack, buildIcehole, buildJetty, buildTrawler } from './harbour';
import { buildLuggage, buildPlaneEngine, buildPlaneNose, buildPlaneTail, buildPlaneWing } from './aircraft';
import type { BufferGeometry } from 'three';
import type { Rng } from '../../core/random';
import { buildAlder, buildBirch, buildLarch, buildLeafy, buildLog, buildSnag, buildSpruce, LEAFY } from './trees';
import { buildCampfire, buildCharcoal, buildCharred, buildKindling, buildRound, buildShells, buildStump, buildTimber } from './wood';
import { lyingBottle, standingBottle } from '../../items/molotovModel';
import { buildBandage, buildFuel, buildPlug, buildBelt, buildBullets, buildCartridges, buildFlare, buildKit, buildTin } from './goods';
import { MeshBuilder } from './MeshBuilder';
import { buildVehicle } from './vehicles';
import { buildBlaze, buildBlind, buildCases, buildFence, buildLeash, buildTractor, buildTrailer, buildWedding, buildGuardrail, buildMailbox, buildPole, buildSign, buildSpan, buildTrailPost } from './roadside';
import { buildTent } from './tent';
import { buildGrass, buildMeadow, buildCrag, buildGiant, buildRock, buildTwigs } from './ground';

export type PropKind =
  | 'spruceTall' | 'spruce' | 'spruceYoung' | 'birch' | 'snag' | 'larch' | 'alder' | 'aspen' | 'maple' | 'rowan' | 'willow' | 'log' | 'driftwood'
  | 'boulder' | 'giant' | 'crag' | 'stone' | 'twigs' | 'grass' | 'meadow'
  | 'timber' | 'pole' | 'poleBirch' | 'stump' | 'stumpBirch' | 'round' | 'kindling' | 'shells' | 'bullets' | 'cartridges' | 'belt' | 'kit' | 'bandage' | 'tin' | 'flare' | 'molotov' | 'bottle' | 'fuel' | 'plug' 
  | 'charred' | 'charcoal' | 'campfireLow' | 'campfire' | 'campfireFull' | 'campfire1' | 'campfire2' | 'campfire3' | 'campfire4' | 'campfire5' | 'campfire6' | 'campfire7' | 'campfire8' | 'ashes' | 'tent' | 'tentDown'
  | 'sedan' | 'pickup' | 'van' | 'burnt' | 'bus' | 'planeNose' | 'planeTail' | 'planeWing' | 'planeEngine' | 'luggage' | 'jetty' | 'trawler' | 'dinghy' | 'fishRack' | 'creels' | 'icehole' | 'bell' | 'guardrail' | 'powerPole' | 'poleDown' | 'signDiamond' | 'signGreen' | 'brokenSpan' | 'ownCar' | 'mailbox' | 'trailPost' | 'blaze' | 'fence' | 'blind' | 'trailer' | 'trailerInside' | 'trailerSide' | 'trailerEnd' | 'trailerDoor' | 'tractor' | 'cases' | 'leash' | 'wedding';

export interface PropDef {
  layer: 'large' | 'cover';
  variants: number;
  scale: [number, number];
  /** Collision radius at scale 1. */
  radius: number;
  /** Half the length at scale 1, for things lying along their own X axis. */
  half?: number;
  /** Too low to hide the player, so never faded out in front of them. */
  low?: boolean;
  /** Height of the model's centre above the ground at scale 1, for things modelled around their axis. */
  lift?: number;
  /** How far the model is pushed into the ground at scale 1. */
  sink: number;
  maxSlope: number;
  /** How much wind moves it. */
  sway: number;
  castShadow: boolean;
  /** Light both faces of each blade alike, for things too thin to have a dark side. */
  thin?: boolean;
  /** Surface pattern drawn by the shader. Plain bark if left out. */
  surface?: 'birch' | 'rock' | 'cut' | 'cloth' | 'metal' | 'leaf';
  /** Radius at scale 1 of the shade and bare ground beneath it. */
  canopy?: number;
  /** Its boughs begin well above his head, so they hide nobody standing beneath. */
  open?: boolean;
  /** Height at scale 1 that stops a bullet, for low things that cannot be vaulted. Without this or `vault` it is as tall as a tree. */
  height?: number;
  /** Height of its top at scale 1, for things low enough to vault. */
  vault?: number;
  /** How an axe meets it: swing style, what it is made of, and how far back to stand,
   *  and how much further down to reach (radians). */
  chop?: { style: 'side' | 'down'; material: 'wood' | 'stone'; stand: number; dip?: number };
  /** `far` asks for a cheaper model, used outside the detail radius. */
  build(rng: Rng, far: boolean): BufferGeometry;
  /** Metres within which the full model is used, if not `detail.fullTo`. */
  fullTo?: number;
  /** The same shape in fewer pieces, for the middle distance. Without it the full model is used there. */
  lighter?(rng: Rng): BufferGeometry;
}

const STANDING = { style: 'side', material: 'wood', stand: 0.95 } as const;
const FALLEN = { style: 'down', material: 'wood', stand: 0.52, dip: -0.5 } as const;

const MADE = { layer: 'cover', low: true, scale: [1, 1] as [number, number], sink: 0, maxSlope: 9, sway: 0, castShadow: true } as const;
const LYING = { ...MADE, layer: 'large', chop: FALLEN } as const;

const THIN = { ...FALLEN, stand: 0.64, dip: -0.25 } as const;

const WRECK = { ...MADE, layer: 'large', low: false, canopy: 1.4, surface: 'metal' } as const;

const BROADLEAF = { layer: 'large', chop: STANDING, sink: 0.1, castShadow: true, surface: 'leaf' } as const;

const HEARTH = { ...MADE, variants: 1, radius: 0.38, height: 0.4 } as const;

/** Their smallest sprays are only worth drawing close to. */
const EVERGREEN = { layer: 'large', chop: STANDING, castShadow: true, fullTo: 17 } as const;

/** Add a prop by adding an entry, then list it under a biome in biomes.ts. */
const WALL: PropDef = { ...WRECK, low: true, variants: 1, radius: 0.1, height: 2.7, canopy: 0, castShadow: false, build: () => new MeshBuilder().build() };
export const PROPS: Record<PropKind, PropDef> = {
  spruceTall: { ...EVERGREEN, variants: 4, scale: [0.85, 1.25], radius: 0.34, sink: 0.2, maxSlope: 0.8, sway: 1, castShadow: true, canopy: 2.6, build: (r, far) => buildSpruce(r, far, 12, 2.1, 0.24), lighter: (r) => buildSpruce(r, false, 12, 2.1, 0.24, true) },
  spruce: { ...EVERGREEN, variants: 4, scale: [0.8, 1.25], radius: 0.26, sink: 0.15, maxSlope: 0.85, sway: 1, castShadow: true, canopy: 2.2, build: (r, far) => buildSpruce(r, far, 7.5, 1.75, 0.17), lighter: (r) => buildSpruce(r, false, 7.5, 1.75, 0.17, true) },
  spruceYoung: { ...EVERGREEN, variants: 3, scale: [0.6, 1.3], radius: 0.16, sink: 0.12, maxSlope: 0.9, sway: 1.4, castShadow: true, canopy: 1.2, build: (r, far) => buildSpruce(r, far, 2.9, 0.95, 0.07), lighter: (r) => buildSpruce(r, false, 2.9, 0.95, 0.07, true) },
  birch: { layer: 'large', chop: STANDING, variants: 4, scale: [0.8, 1.2], radius: 0.17, sink: 0.1, maxSlope: 0.6, sway: 1.1, castShadow: true, canopy: 0.7, surface: 'birch', build: buildBirch },
  snag: { layer: 'large', chop: STANDING, variants: 3, scale: [0.8, 1.3], radius: 0.24, sink: 0.1, maxSlope: 0.7, sway: 0.2, castShadow: true, canopy: 0.8, build: buildSnag },
  // Bare in the snow: one tall and open, one low and tangled.
  larch: { layer: 'large', chop: STANDING, variants: 2, scale: [0.75, 1.25], radius: 0.22, sink: 0.12, maxSlope: 0.8, sway: 0.7, castShadow: true, canopy: 0.8, open: true, build: (r, far) => buildLarch(r, far), lighter: (r) => buildLarch(r, false, true) },
  alder: { layer: 'large', chop: STANDING, variants: 2, scale: [0.75, 1.2], radius: 0.24, sink: 0.1, maxSlope: 0.7, sway: 1.2, castShadow: true, canopy: 0.9, build: (r, far) => buildAlder(r, far), lighter: (r) => buildAlder(r, false, true) },
  // In autumn leaf, where no snow lies.
  aspen: { ...BROADLEAF, variants: 2, scale: [0.8, 1.25], radius: 0.18, maxSlope: 0.7, sway: 1.1, canopy: 1.5, open: true, build: (r, far) => buildLeafy(r, far ? 2 : 0, LEAFY.aspen), lighter: (r) => buildLeafy(r, 1, LEAFY.aspen) },
  maple: { ...BROADLEAF, variants: 2, scale: [0.75, 1.25], radius: 0.22, maxSlope: 0.6, sway: 0.8, canopy: 2.3, build: (r, far) => buildLeafy(r, far ? 2 : 0, LEAFY.maple), lighter: (r) => buildLeafy(r, 1, LEAFY.maple) },
  rowan: { ...BROADLEAF, variants: 2, scale: [0.8, 1.3], radius: 0.13, maxSlope: 0.8, sway: 1.1, canopy: 1.4, open: true, build: (r, far) => buildLeafy(r, far ? 2 : 0, LEAFY.rowan), lighter: (r) => buildLeafy(r, 1, LEAFY.rowan) },
  willow: { ...BROADLEAF, variants: 2, scale: [0.7, 1.35], radius: 0.26, maxSlope: 0.8, sway: 1.5, canopy: 1.4, build: (r, far) => buildLeafy(r, far ? 2 : 0, LEAFY.willow), lighter: (r) => buildLeafy(r, 1, LEAFY.willow) },
  log: { layer: 'large', vault: 0.42, low: true, chop: FALLEN, variants: 2, scale: [0.8, 1.2], radius: 0.22, half: 1.45, sink: 0.05, maxSlope: 0.4, sway: 0, castShadow: true, canopy: 1.5, build: (r) => buildLog(r, 0x4a3b30) },
  driftwood: { layer: 'large', vault: 0.42, low: true, chop: FALLEN, variants: 2, scale: [0.6, 1], radius: 0.22, half: 1.45, sink: 0.05, maxSlope: 0.4, sway: 0, castShadow: true, build: (r) => buildLog(r, 0x857a6e) },
  boulder: { layer: 'large', vault: 0.55, chop: { style: 'down', material: 'stone', stand: 0.6, dip: -0.5 }, variants: 4, scale: [0.6, 2], radius: 0.85, sink: 0.35, maxSlope: 1.4, sway: 0, castShadow: true, canopy: 1.5, surface: 'rock', build: (r, far) => buildRock(r, far ? 2 : 6) },
  // Placed by crags.ts, never scattered.
  giant: { layer: 'large', height: 2.9, variants: 5, scale: [0.6, 1.35], radius: 2.2, sink: 0, maxSlope: 9, sway: 0, castShadow: true, canopy: 2.9, surface: 'rock', build: (r, far) => buildGiant(r, far ? 2 : 5) },
  crag: { layer: 'large', height: 3.4, low: true, variants: 4, scale: [0.5, 2], radius: 0.95, sink: 0, maxSlope: 9, sway: 0, castShadow: true, surface: 'rock', build: buildCrag },
  stone: { layer: 'cover', variants: 3, scale: [0.14, 0.36], radius: 0, sink: 0.3, maxSlope: 1.6, sway: 0, castShadow: false, surface: 'rock', build: (r, far) => buildRock(r, far ? 1 : 2) },
  twigs: { layer: 'cover', chop: { style: 'down', material: 'wood', stand: 0.6, dip: 0.1 }, variants: 3, scale: [0.7, 1.5], radius: 0, sink: 0.05, maxSlope: 0.8, sway: 1.5, castShadow: true, build: buildTwigs },
  grass: { layer: 'cover', variants: 3, scale: [0.7, 1.4], radius: 0, sink: 0.05, maxSlope: 0.8, sway: 2.5, castShadow: false, thin: true, build: buildGrass },
  meadow: { layer: 'cover', variants: 4, scale: [0.8, 1.35], radius: 0, sink: 0.03, maxSlope: 0.8, sway: 1.6, castShadow: false, thin: true, build: buildMeadow },

  // Made by the axe, never scattered. See Woodcutting.ts.
  timber: { ...LYING, vault: 0.36, variants: 2, radius: 0.19, half: 1.3, lift: 0.17, build: (r) => buildTimber(r, 1.3, 0.19, 0x4a3b30, 6) },
  pole: { ...LYING, vault: 0.16, chop: THIN, variants: 1, radius: 0.08, half: 1.1, lift: 0.07, build: (r) => buildTimber(r, 1.1, 0.075, 0x4a3b30, 7) },
  poleBirch: { ...LYING, vault: 0.2, chop: THIN, variants: 1, radius: 0.11, half: 1.25, lift: 0.095, surface: 'birch', build: (r) => buildTimber(r, 1.25, 0.105, 0xcfcac0, 4) },
  stump: { ...MADE, vault: 1, layer: 'large', variants: 1, radius: 0.2, build: (r) => buildStump(r, 0x3d3029) },
  stumpBirch: { ...MADE, vault: 1, layer: 'large', variants: 1, radius: 0.2, surface: 'birch', build: (r) => buildStump(r, 0xcfcac0) },
  round: { ...MADE, vault: 0.36, chop: FALLEN, variants: 2, radius: 0.17, surface: 'cut', build: buildRound },
  kindling: { ...MADE, variants: 2, radius: 0, build: buildKindling },
  shells: { ...MADE, variants: 1, radius: 0, build: buildShells },
  bullets: { ...MADE, variants: 1, radius: 0, build: buildBullets },
  cartridges: { ...MADE, variants: 1, radius: 0, build: buildCartridges },
  belt: { ...MADE, variants: 1, radius: 0, build: buildBelt },
  tin: { ...MADE, variants: 2, radius: 0, build: buildTin },
  flare: { ...MADE, variants: 1, radius: 0, build: buildFlare },
  molotov: { ...MADE, variants: 1, radius: 0, build: standingBottle },
  bottle: { ...MADE, variants: 1, radius: 0, build: lyingBottle },
  fuel: { ...MADE, variants: 1, radius: 0, build: buildFuel },
  plug: { ...MADE, variants: 1, radius: 0, build: buildPlug },
  kit: { ...MADE, variants: 1, radius: 0, build: buildKit },
  bandage: { ...MADE, variants: 1, radius: 0, build: buildBandage },
  charred: { ...MADE, low: false, layer: 'large', variants: 2, radius: 0.15, build: buildCharred },
  charcoal: { ...MADE, variants: 2, radius: 0, build: buildCharcoal },
  // A fire goes through these as wood is added and burns away. See Fires.ts.
  campfireLow: { ...HEARTH, height: 0.1, build: (r) => buildCampfire(r, 'low') },
  campfire: { ...HEARTH, build: (r) => buildCampfire(r, { twigs: 9 }) },
  campfireFull: { ...HEARTH, build: (r) => buildCampfire(r, { twigs: 19 }) },
  campfire1: { ...HEARTH, build: (r) => buildCampfire(r, { logs: 1 }) },
  campfire2: { ...HEARTH, build: (r) => buildCampfire(r, { logs: 2 }) },
  campfire3: { ...HEARTH, build: (r) => buildCampfire(r, { logs: 3 }) },
  campfire4: { ...HEARTH, build: (r) => buildCampfire(r, { logs: 5 }) },
  campfire5: { ...HEARTH, height: 0.5, build: (r) => buildCampfire(r, { logs: 7 }) },
  campfire6: { ...HEARTH, height: 0.6, radius: 0.48, build: (r) => buildCampfire(r, { logs: 13, across: 3 }) },
  campfire7: { ...HEARTH, height: 0.7, radius: 0.6, build: (r) => buildCampfire(r, { logs: 22, across: 4 }) },
  campfire8: { ...HEARTH, height: 0.8, radius: 0.85, build: (r) => buildCampfire(r, { logs: 39, across: 6 }) },
  ashes: { ...HEARTH, radius: 0, build: (r) => buildCampfire(r, 'ashes') },
  // Pitched in the woods by the seed. See tents.ts. Shots go through cloth.
  tent: { ...MADE, layer: 'large', variants: 4, radius: 0.76, half: 0.42, height: 0.05, canopy: 0.8, surface: 'cloth', build: (r, far) => buildTent(r, far, false) },
  tentDown: { ...MADE, layer: 'large', variants: 4, radius: 0.5, half: 0.4, height: 0.05, canopy: 0.8, surface: 'cloth', build: (r, far) => buildTent(r, far, true) },

  // Along the highway. See wrecks.ts.
  sedan: { ...WRECK, variants: 4, radius: 0.9, half: 1.35, height: 1.35, build: (r, far) => buildVehicle(r, far, 'sedan') },
  pickup: { ...WRECK, variants: 3, radius: 0.96, half: 1.65, height: 1.5, build: (r, far) => buildVehicle(r, far, 'pickup') },
  van: { ...WRECK, variants: 3, radius: 0.98, half: 1.45, height: 1.9, build: (r, far) => buildVehicle(r, far, 'van') },
  burnt: { ...WRECK, variants: 2, radius: 0.9, half: 1.35, height: 1.35, build: (r, far) => buildVehicle(r, far, 'sedan', true) },
  bus: { ...WRECK, variants: 1, radius: 1.28, half: 4.5, height: 2.9, build: (r, far) => buildVehicle(r, far, 'bus') },
  // The crashed plane. See world/landmarks.ts.
  planeNose: { ...WRECK, variants: 1, radius: 1.3, half: 3.7, height: 2.55, build: buildPlaneNose },
  planeTail: { ...WRECK, variants: 1, radius: 1.25, half: 2.3, height: 2.55, build: buildPlaneTail },
  planeWing: { ...WRECK, variants: 1, radius: 0.8, half: 3.2, height: 0.35, canopy: 0, build: buildPlaneWing },
  planeEngine: { ...WRECK, variants: 1, radius: 0.7, half: 0.4, height: 1.25, canopy: 0, build: buildPlaneEngine },
  luggage: { ...WRECK, low: true, variants: 4, radius: 0, canopy: 0, build: buildLuggage },
  // The fishing village.
  jetty: { ...WRECK, low: true, variants: 1, radius: 0.95, half: 7, height: 0.8, vault: 0.8, canopy: 0, build: buildJetty },
  trawler: { ...WRECK, variants: 1, radius: 1.7, half: 3.4, height: 2.2, build: buildTrawler },
  dinghy: { ...WRECK, low: true, variants: 1, radius: 0.62, half: 1.2, height: 0.7, vault: 0.7, canopy: 0, build: buildDinghy },
  fishRack: { ...WRECK, low: true, variants: 1, radius: 0.25, half: 1.7, height: 0.1, canopy: 0, build: buildFishRack },
  creels: { ...WRECK, low: true, variants: 1, radius: 0.75, height: 0.9, canopy: 0, build: buildCreels },
  icehole: { ...WRECK, low: true, variants: 1, radius: 0, canopy: 0, build: buildIcehole },
  bell: { ...WRECK, low: true, variants: 1, radius: 0.16, height: 2.6, canopy: 0, build: buildBell },
  /** His car draws itself, so this is only what bullets and shoulders meet. */
  ownCar: { ...WRECK, variants: 1, radius: 0.92, half: 1.45, height: 1.45, castShadow: false, build: () => new MeshBuilder().build() },
  guardrail: { ...WRECK, low: true, variants: 2, radius: 0.13, half: 1.9, vault: 0.76, canopy: 0, build: buildGuardrail },
  powerPole: { ...MADE, layer: 'large', low: false, variants: 3, radius: 0.17, build: (r, far) => buildPole(r, far, false) },
  poleDown: { ...MADE, layer: 'large', variants: 2, radius: 0.18, height: 0.7, build: (r, far) => buildPole(r, far, true) },
  signDiamond: { ...WRECK, low: true, variants: 1, radius: 0.08, height: 0.1, canopy: 0, build: (r) => buildSign(r, true) },
  signGreen: { ...WRECK, low: true, variants: 1, radius: 0.1, height: 0.1, canopy: 0, build: (r) => buildSign(r, false) },
  // Along the old track to the cabin. See Track.ts.
  mailbox: { ...WRECK, low: true, variants: 1, radius: 0.12, height: 1, canopy: 0, build: buildMailbox },
  trailPost: { ...WRECK, low: true, variants: 2, radius: 0.08, height: 0.9, canopy: 0, build: (r) => buildTrailPost(r) },
  blaze: { ...WRECK, variants: 2, radius: 0.17, height: 2.6, canopy: 0, build: buildBlaze },
  fence: { ...WRECK, low: true, variants: 2, radius: 0.1, half: 1.15, vault: 0.9, canopy: 0, build: buildFence },
  blind: { ...WRECK, low: true, variants: 1, radius: 0, canopy: 0, build: buildBlind },
  // A trailer drawn whole, and the walls of it for shoulders and bullets. See Trailer.ts.
  trailer: { ...WRECK, low: true, variants: 1, radius: 0, canopy: 0, build: (r, far) => buildTrailer(r, far) },
  trailerInside: { ...WRECK, low: true, variants: 1, radius: 0, canopy: 0, surface: 'cut', build: (r, far) => buildTrailer(r, far, true) },
  trailerSide: { ...WALL, half: 4.9 },
  trailerEnd: { ...WALL, half: 1.2 },
  trailerDoor: { ...WALL, half: 0.55 },
  tractor: { ...WRECK, variants: 1, radius: 1.2, half: 1.7, height: 2.8, build: buildTractor },
  // What is left of other people's evenings.
  cases: { ...WRECK, low: true, variants: 1, radius: 0, canopy: 0, build: buildCases },
  leash: { ...WRECK, low: true, variants: 1, radius: 0, canopy: 0, build: buildLeash },
  wedding: { ...WRECK, low: true, variants: 1, radius: 0, canopy: 0, build: buildWedding },
  brokenSpan: { ...WRECK, low: true, variants: 1, radius: 0, canopy: 0, build: buildSpan },
};
