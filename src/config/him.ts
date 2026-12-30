/** Him: moving, wounds, cold, food and sleep. Units are metres, seconds and degrees. */
export const him = {
  /** Bodies let go of, his and theirs. */
  falls: {
    slides: 0.94, // share of its speed left each 120th of a second where it touches the snow
    limp: 0.9992, // the same, in the air
    most: 6, // bodies falling at once; past that the dead go down the plain way
    axe: 0.45, light: 0.18, // chance that a full or a hurried swing puts one of the dead on its back
    shot: 0.2, // the same for a pistol shot anywhere; each round of a burst has less
    running: 0.25, legs: 0.75, // added if it was coming at a run, or was struck in the legs
    legsBelow: 0.88, // metres up that count as legs
    checks: 0.4, // share of its pace that a blow takes for a moment, if it stays up
    gives: 0.4, crawlerGives: 0.2, // share of a weapon's `drives` that moves one still on its feet, and one crawling
    guns: 0.55, // times how hard a gun drives them, past a pistol's
    shaken: 0.35, // chance one he breaks free of goes down
    lurchSeconds: 1.25, lurchPace: 2.6, // caught by the foot without going down: how long he runs to catch his balance, and metres a second at its fastest
    theirTrips: 0.1, // chance that a stumble at a run brings one down by itself
    lieFor: [0.1, 0.5], risesIn: 0.55, // seconds before one starts to get up, and that the first of getting up takes
    settles: 1.4, // seconds after which it starts to get up even if it has not stopped sliding
    // Him: running into something knee-high without vaulting it, and running down something steep.
    trips: true, overThings: 0.65, tripsAbove: 3, steep: 0.42, steepChance: 0.3, falls: 0.3,
  },
  /** Jumping, and going off an edge. Heights are metres fallen, from the top of the jump. */
  drops: {
    gravity: 10,
    stepsOff: 0.55, // how sharp a step down has to be before he jumps off it instead of walking down
    walksOff: 1.8, // the highest he will step off at a walk. Over that he stops at the edge, unless he jumps or runs
    clears: 3.6, // metres a second outwards that he makes off a cliff with at the least, to keep clear of the rock
    steers: 0.15, // share of his usual say in where he goes while he is in the air
    easy: 0.95, // below this he runs straight on
    rolls: 1.35, // above this he rolls out of it if he was moving, or else stumbles
    rollSaves: 0.55, // share of the harm that is left if he rolls
    tumbles: 5.6, // above this there is no landing it, and he goes head over heels
  },
  /** The noise he makes with an effort. `loud` turns it all up or down, 0 is off; the rest are chances of one each time, and `tired` is added as he runs out of breath. */
  grunts: { loud: 1, foe: 0.95, wood: 0.6, quick: 0.85, dodge: 0.85, tired: 0.4 },
  /** Left Alt. At a run he rolls; otherwise he throws himself a step to that side, or back if he is going nowhere. */
  dodge: {
    stepMetres: 2.1, stepSeconds: 0.42,
    rollMetres: 3.5, rollSeconds: 0.78,
    upAgain: 0.72, // share of the roll after which a gun can come up
    evades: 1.1, // times that long in which nothing gets hold of him
    between: 0.18, // seconds before the next
    noise: 0.5,
  },
  /** Being taken hold of, and what he can do about it. F throws one as it lunges, or fights loose of it. */
  grapple: {
    lungeSeconds: 0.55, // from its lunge to its hands being on him: how long there is to act
    early: 0.16, // seconds too soon that a press still counts
    first: 1.35, // metres within which he can take hold of one that is after him before it lunges
    throwSeconds: 0.98, kickSeconds: 0.42,
    letsGo: 0.48, free: 0.7, // shares of that at which it leaves his hands, and he can do something else
    round: 1.65, // radians round him it is swung, from in front
    flips: 4.1, // radians it has gone over by when he lets go
    slams: 0.9, spins: 9, // metres a second further down he drives it as he lets go, and the most it may still be turning, in radians a second
    harms: 0.3, // of a full axe blow
    stuns: [1.3, 2.1], // seconds it lies there before it starts to get up
    bowls: 1.15, bowledOver: 0.65, // metres round where it lands that others are caught by it, and the chance they go down
    tap: 0.17, leans: 0.75, walks: 0.45, // what a tap of F, a second of holding it and a second of pulling away are worth, against `breakFree`
    stops: 0.045, // seconds everything catches as it lands
  },
  /** A controller. How fast the stick turns the view can also be set in the menus. */
  pad: {
    dead: 0.16, // how far a stick moves before it counts
    turns: 2.7, tilts: 1.5, // radians a second with the stick right over
    curve: 1.9, // above 1, small pushes turn slower than their share
    gathers: 0.5, gathersBy: 0.5, // seconds held right over to gather speed, and how much more it is by then
    holdSeconds: 0.35, // for a button that does something else when held
    menuFirst: 0.38, menuNext: 0.12, // seconds before a held direction steps on, and between steps after
    scrolls: 900, // pixels a second
    sticks: 0.5, sticksWithin: 2.6, sticksTo: 45, // share the view slows by, aiming, with one of them within so many degrees of the middle, up to so many metres off; 0 is off
  },
  stamina: {
    enabled: true,
    runSeconds: 24, // of flat-out running from full to nothing
    restSeconds: 7, // from nothing to full, standing still
    walkSeconds: 20, // the same, walking or crawling
    waits: 0.7, // seconds after the last effort before any comes back
    runsAgain: 0.3, // how much he needs back before he can run, once he has run out
    throw: 0.13, step: 0.16, roll: 0.22, swing: 0.05, vault: 0.05, // what each costs
    weakCosts: 0.5, // more for running, when badly cold or hurt
  },
  player: {
    walkSpeed: 1.9,
    runSpeed: 4.7,
    aimRunSlows: 0.15, // share of that lost with a gun raised
    aimRunSway: 0.3, // how far running throws the aim off, times what the gun wanders
    runSway: 0.4, // degrees running jerks the view with no gun raised
    sneakSpeed: 1.05,
    crawlSpeed: 0.75, // flat on the ground
    crawlTurn: 3.2, // how fast he swings round there; `turnSpeed` is on his feet
    proneSeconds: 0.55, // to get down, or up
    gunStaysUp: 2.4, // seconds a gun stays raised after a shot from the hip
    gunStaysOut: 4.2, // and in his hands lying down, before he needs them to crawl
    proneHold: 0.28, // seconds of holding C that mean lie down
    acceleration: 7,
    turnSpeed: 9,
    radius: 0.32,
    maxSlope: 1.05, // rise over run that can still be climbed
    snowDrag: 0.45, // speed lost in the deepest snow
    slopeDrag: 0.6,
    backSpeed: 0.62, // share of normal speed when walking backwards
    sideSpeed: 0.8, // and when stepping sideways
    swingSeconds: 1.7, // longer feels heavier
    lightSwingSeconds: 1.12, // the quick swing you make while moving
    lightSwingSpeed: 0.85, // share of normal speed during it, before the axe holds him back and drags him on
    headTurn: 1.45, // how far the head turns for how far you look; 1 is true to life
    headLead: 2.4, // the same on the move, where the body soon catches up
    headLimit: 1.5, // the furthest it goes, in radians, shared between neck and chest
    vaultReach: 1.1, // how close an obstacle must be to vault it
    vaultAhead: 0.24, // and how much sooner he can ask for it, in seconds, at a run
    vaultHeight: 1.45, // the tallest thing that can be vaulted
    vaultSpan: 3.8, // and the widest
    hopHeight: 0.34,
    foeHaste: 0.52, // a full swing at an animal takes this share of the time
    weakPower: 0.35, // how much of a full hit it counts for
    swingReach: 1.5, // how far away something can be and still be the target
    swingMoveSpeed: 0.55, // share of normal speed if you set off during a full swing
  },
  /** How strongly the thing your axe would hit is lit. 0 turns it off. */
  targetCue: 0.8,
  inventory: {
    pockets: 4, // kilograms you can stow without a backpack
    pack: 20,
    ammoWeighs: 0, // share of its real weight that rounds count for; 1 is all of it
    reach: 1.7, // how close something must be to pick it up
    heaviest: 15, // kilograms that slow you all the way down to the shares below
    carrySpeed: 0.3, // of walking speed
    carryTurn: 0.22, // of turning speed; the head still looks round freely
    carryPickup: 0.35, // of acceleration
  },
  health: {
    healSeconds: 420, // of good rest from nothing to full, though rest only finishes the quarter you are in
    sleepMends: 0.05, // of all his health, for each hour asleep, past what rest alone can do
    fireHealing: 4, // times faster beside a good fire
    restSeconds: 7, // without a wound before healing starts
    bleedFrom: 0.14, // wounds at least this deep may bleed
    bleedChance: 0.45,
    bleedOutSeconds: 330, // from full health to nothing
    bandageSeconds: 2.2,
    bandageMends: 0.04,
    kitSeconds: 4,
    kitMends: 0.7,
    slowest: 0.3, // share of speed lost when nearly dead
  },
  /** Minutes and seconds are how long each takes to go all the way on its own. */
  cold: {
    nightMinutes: 15, // a still night, from warm to frozen
    windMinutes: 9, // a gale, on top of that
    wetMinutes: 22, // soaked through, on a mild day
    wetBites: 0.35, // how much faster everything chills you when soaked
    underRoof: 0.3, // share of the cold that gets in
    dayWarmsMinutes: 6,
    fireWarms: 45, // seconds beside a good fire from frozen to warm
    torchWarms: 0.0007, // heat a torch gives back each second
    rainSoaks: 100, // seconds
    snowSoaks: 420,
    wadingSoaks: 700,
    fireDries: 60,
    roofDries: 500,
    killsSeconds: 170, // from full health once frozen
    slowest: 0.3, // share of speed lost when frozen
    rainEats: 1.7, // extra wood an open fire burns in heavy rain
    windEats: 0.8, // and in a gale
  },
  /** How a run begins. */
  start: {
    shells: 6, bullets: 7, // beside the shotgun and the pistol in the cabin, besides what is already in them
    armed: true, // while the game is being built: the big piles in `startAmmo` are in the trunk. False is a normal run, with `car.packs`
  },
  /** The weapon wheel. */
  wheel: {
    after: 0.14, // seconds Tab is held before it opens; any less is a tap, which opens the pack
    slows: 0.25, // how fast the world goes while it is open. 1 does not slow it
  },
  /** Rounds in his pockets when he starts armed. */
  startAmmo: { shells: 150, bullets: 250, cartridges: 200, belt: 900 },
  food: {
    lasts: 300, // seconds a meal goes on helping
    warms: 0.15, // share of full warmth at once
    healing: 2.5, // times faster while it lasts
    chillSlowed: 0.7, // how fast he loses heat while it lasts
  },
  sleep: {
    hours: 8,
    secondsPerHour: 0.9, // real time
    visitor: 0.05, // chance each hour that one of the dead comes by
    wakesBelow: 0.3, // body heat
    wakesNear: 30, // metres; nobody lies down, or sleeps on, with one of the dead closer and up to something
    wakesIdle: 12, // and for one that only stands there
  },
};
