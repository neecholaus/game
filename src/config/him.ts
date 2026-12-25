/** Him: moving, wounds, cold, food and sleep. Units are metres, seconds and degrees. */
export const him = {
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
    lightSwingSeconds: 0.85, // the quick swing you make while moving
    lightSwingSpeed: 0.85, // share of normal speed during it
    headTurn: 1.45, // how far the head turns for how far you look; 1 is true to life
    headLead: 2.4, // the same on the move, where the body soon catches up
    headLimit: 1.5, // the furthest it goes, in radians, shared between neck and chest
    vaultReach: 1.1, // how close an obstacle must be to vault it
    vaultHeight: 1.25, // the tallest thing that can be vaulted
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
    armed: true, // while the game is being built. False is a normal run, with only the shotgun and the pistol. True: every gun in the cabin, and `startAmmo` and flares in his pockets. `?armed` in the address does the same
  },
  /** Rounds in his pockets when he starts armed. */
  startAmmo: { shells: 150, bullets: 250, cartridges: 80, belt: 900 },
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
