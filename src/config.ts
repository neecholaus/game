/** Every number worth tweaking lives here. Units are metres, seconds and degrees. */
export const CONFIG = {
  saveEvery: 45, // seconds between automatic saves
  world: {
    size: 2400, // edge length of the playable square
    chunkSize: 64,
    chunkSegments: 64, // terrain quads per chunk edge
    viewRadius: 3, // chunks loaded in each direction
    buildBudget: 1.5, // milliseconds per frame spent preparing new land
    detailRadius: 1, // chunks that use full-detail props and cast shadows
    lakes: 15,
    rivers: [-0.38, 0.34], // centre line of each river, -1 (west) to 1 (east)
    hillHeight: 15,
    mountainHeight: 190,
  },
  shelters: {
    nearSpawn: 1, // cabins within sight of where you start
    elsewhere: 15, // and scattered over the country around
    apart: 170, // metres between any two of those
    furthest: 1000, // metres from the start
    seenFrom: 210,
    chartedFrom: 45, // how close before one goes on the map
  },
  tower: {
    nearest: 420, furthest: 850, // metres from the start
    fromShelters: 90,
    height: 32,
    beaconSeen: 1100, // how far the red light carries on a clear night
    warmUp: 180, // seconds the set takes once it is started
    stayWithin: 22, // metres; any further off and it stops warming up
    waves: [2, 2, 2, 3, 3, 3], // how many of the dead come each time, spread over the warm up
    comeFrom: 62, // metres
    shells: 6, // left in the crate beside it
    warms: 0.6, // heat off the running generator, as a share of a good fire's
    warmsWithin: 7, // metres
  },
  rescue: {
    fromTower: 480, // metres, as near as the lakes allow
    notBefore: 6, // hours after the call, at least
    at: 8, // o'clock
    waits: 3, // hours they will look for you
    landing: 16, // seconds from first hearing the engine until it stands on the ice
    waitsTruth: 210, waitsLie: 45, persuadedFor: 75, // seconds it stands there: told the truth, told a lie, and talked into staying
    reach: 5.5, boards: 16, // metres from it he can get on, and that the others can be and still come with him
    againAfter: 24, // more hours before they come a second time
    band: 4, bandEarly: 1.5, // how many others come to the lake if he told the truth, and hours before the plane
  },
  scatter: {
    treeCell: 3.6, // at most one large prop per cell of this size
    coverCell: 1.7, // same for grass, twigs and small stones
    treeDensity: 0.72,
    coverDensity: 1,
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
  /** Log rounds pushed along the ground. */
  rolling: {
    lean: 0.25, // seconds of walking into a standing round before it tips over
    pushSpeed: 0.75, // share of walking speed while pushing one
    grip: 0.9, // how quickly it slows on firm ground, in metres per second each second
    snowDrag: 1.5, // and extra for each metre of snow
    topSpeed: 7,
  },
  snowmobile: {
    share: 0.34, // of the shelters beyond home that have one
    least: 3, // in every world
    firstWithin: 500, // metres from the start, for the nearest
    topSpeed: 14, // metres a second
    reverse: 2.2,
    pull: 5.2, // how hard it gets going, metres a second gained each second
    brakes: 9,
    coasts: 1.1, // lost each second with the throttle shut
    snowDrags: 0.32, // share of its speed deep snow takes
    turns: 1.55, // radians a second, at best
    grip: 3.4, // how fast a sideways slide is caught
    maxSlope: 0.85,
    range: 4200, // metres to a full tank
    canHolds: 0.5, // share of a tank in one can
    startsEmpty: 0.35, // share of them with a dry tank
    startsDead: 0.25, // and with no spark plug
    pullSeconds: 0.85, // for each try at the cord
    noise: 1, // against `senses.noise.motor`
    crashFrom: 7, // metres a second into something solid that throws him off
    crashHurts: 0.3, // share of his health at full speed
    wears: 0.5, // share of the machine's life one crash at full speed takes
    bodyWears: 0.025, // and each body it hits
    bodySlows: 0.13, // share of its speed each body takes
    tearsFrom: 6.5, // metres a second that takes them apart instead of knocking them down
    aimsWorse: 0.45, // added to how unsteady a pistol is, from the seat
    marks: 700, // lengths of track remembered
    buildBudget: 4, // milliseconds a frame for new land, while riding
  },
  sled: {
    holds: 10, // log rounds
    rope: 1.15, // metres from the nose to his hand
    drag: 0.12, // share of his speed an empty one costs
    dragPerLog: 0.022, // and each log on it
    grip: 1.1, // how quickly it slows by itself
    topSpeed: 7,
    tracks: 1400, // marks left before the oldest fade
  },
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
  wood: { toughness: 1 }, // multiplies the hits every tree and log takes
  fire: {
    kindlingToBuild: 2,
    buildSeconds: 2.6,
    kindlingSeconds: 60, // burning time a piece adds to a fire that is nearly out
    kindlingWhenBig: 0.15, // share of that it adds to a roaring one
    roundSeconds: 240, // burning time a log adds to a roaring fire
    roundWhenSmall: 0.5, // share of that it gives a small one
    roaring: 240, // seconds of fuel at which a fire burns at full size
    hearty: 620, // seconds of fuel that make a full campfire; past this it grows into a bonfire
    growth: 900, // fuel past that for each step up in size; lower grows faster
    mostSeconds: 12000, // a bonfire this big is as far as it goes
    light: 34,
    lightRange: 20, // metres
    fearRadius: 8, // how far a big fire keeps wolves back
    reach: 2.1, // how close you must be to feed it
  },
  stove: {
    mostSeconds: 1500, // all the wood it holds
    thrift: 0.6, // how fast it burns wood against an open fire
    glow: 0.42, // light against a campfire's 1
  },
  headlamp: {
    light: 95,
    range: 60, // metres
    width: 46, // degrees across
    softness: 0.75, // how gradually the edge of the beam falls away
    fade: 1.35, // how fast it weakens with distance
    onMachine: 1.6, // how much brighter a snowmobile's lamp is
    follow: 16, // how quickly it catches up with the camera
    showsYou: 0.8, // how plainly it gives you away in the dark from any side, against a torch's 1
    beamShows: 110, // metres at night from which anyone it shines on can see where it comes from
    undoesHiding: 0.75, // share of the good of crouching or lying down that is lost with it on
  },
  torch: {
    burnSeconds: 240, // how long one kindling lasts as a torch
    light: 20,
    range: 24, // metres
  },
  flare: {
    atStart: 12, // when he starts armed
    inCabin: 8,
    burnSeconds: 75,
    light: 60,
    range: 48, // metres
    fade: 1.35, // lower carries the light further out
    throws: 26, // metres, at most
    // One burning on the ground draws the dead from this far, if they can see it.
    drawsByDay: 46, drawsByNight: 65,
    minds: 5, // metres; any nearer to you than this and they take no notice of it
    dulls: 0.12, // share of their sight of you that is left while they stare at one
    wolfFear: 5.5, // metres wolves keep from one
  },
  tents: {
    count: 26, // little camps in the woods, over the whole map
    firstWithin: 150, // metres from the start, for one of them
    nearest: 60, furthest: 1050, apart: 80, fromShelters: 45,
    fallen: 0.3, // chance that one has come down under the snow
    finds: [2, 4], // least and most things lying about
    body: 0.5, // chance of a body beside it
    stirs: 0.3, // and chance that the body is one of the dead, only frozen
  },
  molotov: {
    atStart: 2, whenArmed: 8,
    throws: 21, // metres, at most
    holdSeconds: 9, // lit, before it goes off in his hand
    radius: 1.5, // metres across the middle of what burns, from its centre
    runs: 1.6, // how much further it runs down a slope
    burnSeconds: 15, // rain and snow shorten it
    hurts: 0.3, // share of his health a second, standing in it
    bodySeconds: 6.5, // someone who has caught fire burns this long
    killsIn: 4.2, // seconds alight that use up all of one of the dead's health; people and wolves in proportion
    passesWithin: 0.85, passes: 0.3, // metres, and the chance each third of a second that it spreads to whoever is that close
    catchesTrees: 0.3, // chance each half second for a tree with fire against its boughs
    eatsWood: 1.7, // blows a second that fire is worth against a door or boards
    noise: 1,
    perCan: 3, // how many one can of fuel fills
    makeSeconds: 4,
    inShelters: 0.14, bottles: 0.35, // chance that a shelter holds a full one, and an empty bottle or two
  },
  wildfire: {
    reach: 1.8, // metres past the edge of the boughs that a roaring campfire can still light them
    catching: 0.04, // chance each second when the fire is right against a tree
    spread: 0.25, // chance that each tree touching a burning one catches from it
    burnSeconds: 38,
    mostAtOnce: 8,
    hurts: 0.22, // share of his health a second, standing in a burning tree; others in proportion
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
  /** A light one, fired from the shoulder. */
  machinegun: {
    holds: 100, // in the box under it
    foundWith: 101,
    boxOf: 300, // in the can beside it, when he starts armed
    found: 100, // in each of the one or two boxes there are in a world otherwise
    loadSeconds: 3.6, // for a fresh box
    raiseSeconds: 0.45,
    cycleSeconds: 0.1, // between shots
    pellets: 1,
    spread: 1.4,
    range: 110,
    sway: 1.7,
    wild: 0.06, // how much further it wanders with each shot of a burst
    slows: 0.16, // share of his pace it costs to carry in hand
    power: 0.42,
    kick: 1.5,
    assist: 14,
    frightens: 0.2, // each shot
  },
  /** How a run begins. */
  start: {
    shells: 6, bullets: 7, // beside the shotgun and the pistol in the cabin, besides what is already in them
    armed: true, // while the game is being built. False is a normal run, with only the shotgun and the pistol. True: every gun in the cabin, and `startAmmo` and flares in his pockets. `?armed` in the address does the same
  },
  /** Who he is looking for. */
  family: {
    enabled: true, // false for a run about the tower alone
    partner: 'Ruth', children: ['Ada', 'Tom'],
    walk: 1.5, run: 4.3, childRun: 3.7, sneak: 1.1, // metres a second
    freeSeconds: 3, helpSeconds: 2.5,
    knocksCarry: 22, // metres from the wall that someone held can be heard
    tokenOut: 48, // metres from where they are held that something of theirs lies
    hears: 40, // metres a call carries to them
    scaredWithin: 11, // metres at which children run and hide
    leash: 38, // metres behind before they come up out of his sight
    stepsCarry: 0.55, // of the noise he makes himself
    childWeight: 30, // of a load, against a log's
    pushedWithin: 60, // metres from where they are held that gunfire has them shoved into the back
    boardsWithin: 9, // metres from the snowmobile they get on from
    coldMinutes: 9, warmsSeconds: 35, // from warm to frozen on a calm day, and back by a fire
    harm: 0.9, // share of a blow his partner feels
    shove: 0.03, shoveEvery: 4.5, // strength of a shove, and seconds between them
    barsBeyond: 16, // metres from home at which his partner bars the door
    appear: 75,
  },
  /** Rounds in his pockets when he starts armed. */
  startAmmo: { shells: 150, bullets: 250, cartridges: 80, belt: 900 },
  pistol: {
    holds: 7, // rounds in the magazine
    foundWith: 6,
    boxOf: 21,
    loadSeconds: 1.7, // for a whole magazine
    raiseSeconds: 0.18,
    pellets: 1,
    spread: 0.7,
    range: 60,
    sway: 1.5,
    power: 0.52,
    kick: 1.5,
    assist: 20,
    frightens: 0.05, // it has a silencer
  },
  shotgun: {
    holds: 5, // shells in the magazine, besides the one in the chamber
    foundWith: 2, // already in it when you find it
    boxOf: 12, // shells in the carton beside it
    pumpSeconds: 0.55,
    loadSeconds: 0.62, // for each shell
    raiseSeconds: 0.24,
    pellets: 9,
    spread: 2, // degrees either side of the aim
    range: 46, // metres
    sway: 1.1, // degrees the aim wanders when he is at his worst
    power: 0.2, // against an axe blow's 1
    kick: 3.4, // how hard it jolts the view
    assist: 24, // degrees it helps with in the follow camera, where there is no mouse to aim with
    frightens: 0.55, // chance that each wolf in earshot runs
  },
  rifle: {
    holds: 4,
    foundWith: 3,
    pumpSeconds: 1.15, // to work the bolt
    settleSeconds: 0.45, // before he starts on it
    loadSeconds: 0.75,
    raiseSeconds: 0.42,
    pellets: 1,
    spread: 0.02,
    range: 230, // about as far as the fog lets anyone see
    sway: 0.62,
    power: 2.4,
    throughWood: 0.6, // share of its power left after one wall
    kick: 5.5,
    assist: 10,
    frightens: 0.9,
    flight: { speed: 620, zero: 75 }, // metres a second, and metres
  },
  scope: {
    fov: 7.5, // degrees seen through it
    eye: 1.6, // height above his feet
    crouched: 1.02,
    prone: 0.46,
    crouchSteadies: 0.45, // share of the wander left when bent low
    proneSteadies: 0.2, // and lying down
    breathSteadies: 0.12, // and while holding a breath
    breathSeconds: 4.5,
  },
  /** What the axe does to a body. Chances for each blow that lands. */
  gore: {
    glancing: 0.3, // share of the chance that is left to a quick swing on the move
    legs: 0.36, // share of blows to the body that find a leg; looking down always goes for one
    wholeLegs: 0.5, // share of those off at the hip, not the knee
    shotClose: 16, shotFar: 46, // metres; a load of shot is as likely as it gets, and never
    shotWhole: 0.3, // share of the pellets that is enough to do it as surely as all of them
    burstGap: 0.45, // seconds without a hit before everything may catch again
    wreckedAt: 0.9, // how far past dead a machine gun has to go before nothing holds together
    pieces: 40, // lying about before the oldest go
    flinch: 1.35, // how far the part that was hit snaps back; 0 turns it off
    limbHarm: 0.2, // extra, against a full blow's 1
    crawl: 0.55, // metres a second, with a leg gone
  },
  /**
   * How each weapon's blow is felt. `drives` is metres it throws one of the dead back, `jolts` how hard the view jumps on top of the
   * weapon's own kick, `stops` seconds everything catches, `thump` how loud the low knock under the wet sound is, `blood` how much is thrown.
   * `limb`, `head` and `body` are chances of something coming off, by where it lands; `more` that another goes with it, up to `most`.
   * `heads` is the chance that a shot to the body which kills one of the dead takes its head as well.
   * `breaks` is what it does to a door or boards, against one blow from the dead.
   * The shotgun is the one the others are measured by.
   */
  impact: {
    axe: { drives: 0.82, jolts: 0, stops: 0.075, thump: 0.7, blood: 1, limb: 0.82, head: 0.88, body: 0.82, more: 0.12, most: 2, heads: 0, wrecks: false, breaks: 0 },
    shotgun: { drives: 0.94, jolts: 0, stops: 0, thump: 0.5, blood: 1, limb: 1, head: 1, body: 1, more: 0.72, most: 5, heads: 0.55, wrecks: false, breaks: 0.8 },
    pistol: { drives: 0.46, jolts: 0.5, stops: 0.022, thump: 0.45, blood: 0.75, limb: 0.24, head: 0.18, body: 0.03, more: 0, most: 1, heads: 0, wrecks: false, breaks: 0.8 },
    rifle: { drives: 1.25, jolts: 2.2, stops: 0.06, thump: 1, blood: 1.3, limb: 1, head: 1, body: 0.96, more: 0.35, most: 3, heads: 0.3, wrecks: false, breaks: 4 },
    snowmobile: { drives: 2.4, jolts: 2.5, stops: 0.03, thump: 0.9, blood: 1.3, limb: 0.9, head: 0.6, body: 0.8, more: 0.5, most: 4, heads: 0, wrecks: false, breaks: 0 },
    machinegun: { drives: 0.17, jolts: 0.5, stops: 0.05, thump: 0.6, blood: 0.6, limb: 0.96, head: 1, body: 0.92, more: 0.35, most: 3, heads: 0.4, wrecks: true, breaks: 1.4 },
  },
  blood: {
    drops: 1.8, // how much shows on a hit; 0 turns it off
    stains: 1800, // spots kept on the ground before the oldest go
    trail: 45, // seconds a solid hit goes on dripping
    drips: 1.3, // a second, standing still
    dripsPerMetre: 1.5,
    dries: 150, // seconds to go from wet to dark and dull
    pool: 1.35, // size of what spreads under a body
    poolSeconds: 16, // it takes to spread
  },
  stock: {
    lived: 0.45, // share of shelters with people in them
    fuel: 0.4, plug: 0.2, // chance of a can, and of a spark plug, in each shelter
    suppliesWithin: 420, // metres from home that a second kit and a few shells lie; with no other shelter that near, they are in the first
  },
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
  opening: {
    visitorAt: 150, // seconds before the first of the dead comes to the door
  },
  home: {
    boardCost: 2, // kindling for each board
    boardSeconds: 2.6,
    mends: 0.5, // share of a sound door one board's worth of wood puts back
    doorStrength: 26, // blows from the dead a sound door takes
    glassStrength: 5,
    boardStrength: 13, // each board
    mostBoards: 3,
  },
  survivors: {
    enabled: true,
    appear: 150, // metres from a shelter before its people are there
    toughness: 1.5, // against a full axe blow's 1
    headWorth: 2.6,
    unawares: true, // one shot to the head is enough while he has not noticed anyone
    findsBody: 16, // metres off that they make out one of their own lying dead
    backsOff: 0.45, // share of that left when he pulls back for a moment
    harm: 0.17, // health lost by the player for the same blow or shot
    shotguns: 0.25, pistols: 0.3, // share who carry each; the rest have axes
    walk: 1.35, run: 3.3,
    notices: 0.85, // how fast they make someone out
    minds: 12, // metres at which they go for the dead or wolves
    calls: 45, // how far a shout brings the others
    warns: 1.6, // seconds between the shout and a first shot or blow, at least
    lookoutWarns: 3.2,
    lookoutSees: 2.1, // how much further the lookout sees
    wonders: 3.5, // seconds spent looking before he comes to see
    searches: 34,
    loses: 14, // seconds without a sight of you before he goes back to searching
    leash: 230, // metres from home he will follow tracks
    aimWorst: 7, aimBest: 1.7, aimLookout: 0.55, // degrees off, before and after he has steadied
    steadies: 5.5, // seconds
    shotgunKeeps: 8, pistolKeeps: 12, rifleKeeps: 45, // metres each likes to fight from
    shootsFrom: { shotgun: 17, pistol: 28, rifle: 130, machinegun: 28 },
    firesEvery: { shotgun: 1.5, pistol: 0.75, rifle: 3.4, machinegun: 0.75 },
    swingSeconds: 1.15, swingEvery: 1.7,
    breaksDoors: 3,
  },
  /** How the people who took them live, and what they do about being robbed. */
  band: {
    outings: true, raids: true,
    staysIn: [100, 240], staysOut: [90, 170], // seconds between trips out by day, and how long they last
    leavesOne: 0.45, // chance someone is left behind
    wanders: [34, 60], // metres from the door they go
    sleepers: 0.4, // how far a noise reaches someone asleep, against awake
    follows: 420, // metres from home they will follow a robber's tracks
    trailLasts: 9, // hours his way home can be followed
    snowCovers: 170, // seconds of heavy snow that hide it
    waits: [3, 7], // hours before they come and look
    signBefore: 1.6, // hours between the sign and the raid
    party: 3,
    seizeSeconds: 5,
    takesUnseen: 0.4, // chance they get someone while he is away, less for every board
    boardsHold: 4, // boards on doors and windows at which they never do
  },
  zombies: {
    enabled: true,
    cell: 52, // metres; the land is dealt out in squares this big
    nearHome: 0.1, // how many to a square close to the cabin
    farOut: 1.9, // and at `farFrom` metres and beyond
    gentleTo: 110, // metres from the cabin before there begin to be more
    farFrom: 420,
    byShelters: 2.4, // extra in a square with an empty shelter in it
    roundPeople: 1.6, // extra in the squares round a lived-in one, drawn by its smoke but kept off the doorstep
    appear: 88, // metres off they come into being, and further off they are forgotten
    most: 45,
    fast: 0.08, // share that can run
    screams: 0.4, // chance one screams as it sees you; those that run always do
    screamGap: 2.6, // seconds between screams, so a crowd does not all go at once
    lying: 0.3, // share found lying down
    walk: 0.65, // metres a second, wandering
    chase: 1.85,
    run: 3.9,
    sprints: 14, recovers: 12, // seconds one that runs can keep it up, more or less, and then has to slow for
    toughness: 1.35, // full axe blows to the body; one to the head is enough
    headWorth: 3, // how much more a hit to the head does
    bite: 0.115, // share of your health
    grabs: 1.25, // metres off it can take hold
    glances: 0.35, // chance a full swing misses the head and only staggers it
    biteEvery: 1.25, // seconds, while it holds on
    biteGap: 0.8, // and between any two bites, however many have hold of him
    knotsFrom: 240, // metres from the cabin before whole knots of them turn up
    knot: 5, // how many extra in one, up to twice this
    breakFree: 0.85, // seconds of pulling away, which shakes off all of them
    slips: 1.6, // seconds after that before any can take hold again
    forgets: 14, // seconds of searching before it gives up
    fireHurts: 0.14, // a second, standing in one
  },
  wolves: {
    enabled: true,
    pack: 3,
    firstPack: 2, // in the first to find him
    firstVisit: 420, // seconds into a run before the first pack finds you
    sparesUnarmed: 1200, // but none comes before he has found a gun, for this many seconds at most
    afterGun: 150, // and never sooner than this once he has
    sparesHurt: 0.4, // no new pack comes for someone with less health than this
    between: 1150, // and between packs, give or take a third
    spawnDistance: 48,
    speed: 7.6, // at a full charge
    bite: 0.16, // share of your health
    patience: 9, // seconds between attacks, give or take
    tires: 80, // seconds before a pack gives up on someone still on his feet
    toughness: 1, // full axe blows each one takes
  },
  /** What hunters can hear, see and follow. Distances are metres on a calm day. */
  senses: {
    noise: { crawl: 1.1, sneak: 2.5, walk: 9, run: 22, swing: 8, vault: 14, chop: 38, door: 14, treeFall: 85, shot: 190, pistol: 18, pistolBare: 130, rifle: 320, machinegun: 290, cry: 26, beat: 24, radio: 150, flare: 24, bottle: 26, motor: 240 },
    stormCovers: 0.7, // share of a noise lost in the worst storm
    wallsMuffle: 0.45, // share that gets out of a shut building
    seeByDay: 48,
    seeByNight: 13,
    seeLit: 65, // carrying a torch or beside a fire in the dark
    sneakHides: 0.33, // share of the distance left when bent low
    proneHides: 0.2, // flat on the ground
    coverHides: 0.6, // further share gone lying in thick brush or deep snow
    stillHides: 0.75,
    stormBlinds: 0.65,
    boughsHide: 0.55, // what each tree's branches let through
    trackLength: 500, // marks remembered, each a step or two
    trackLasts: 1500, // seconds
    snowFills: 7, // times faster in heavy snow
  },
  /** Brush strokes and stepped light on people and animals: 0 plain, 1 full. */
  paintWorld: 0.45, // the same on trees, rocks and buildings
  paint: 1,
  birds: {
    enabled: true,
    flock: 9, // small birds in the trees
    ravens: 2,
    chirpEvery: 11, // seconds, give or take
    croakEvery: 55,
  },
  /** Shown in mouse look, where the camera is aimed. */
  /** `color` over anything bright, `onDark` once what is behind it is darker than `darkBelow` (0 black, 1 white). */
  faceBlur: 1, // how far every face is smeared, as on the news. 0 turns it off
  aimDot: { size: 3, line: 1.1, color: '#000000', onDark: '#ffffff', darkBelow: 0.4 },
  camera: {
    fov: 32,
    /** Over the shoulder, inside a shelter. */
    indoors: {
      fov: 56,
      distance: 1.25,
      height: 1.56, // of the point the camera swings round, above the floor
      aside: 0.36, // metres to one side of him
      pitch: 6, // degrees below level at rest
      ease: 4.5, // how briskly it moves in and out
    },
    /** Looking along a raised gun. */
    sights: { fov: 40, distance: 1.3, height: 1.58, aside: 0.42, pitch: 3, ease: 8 },
    /** Lying down: shares of the usual height, distance and downward angle. */
    prone: { height: 0.5, close: 0.36, distance: 0.7, pitch: 0.7 },
    minDistance: 4.5,
    maxDistance: 34,
    startDistance: 8.5, // how far back it stands; scrolling changes it from there
    beside: 0.85, // metres it stands to one side of him at that distance, and it stays there
    pitchNear: 11, // degrees below horizontal when zoomed right in
    pitchFar: 30, // and when zoomed right out
    frameAhead: 0.11, // aims past the player, as a share of zoom distance; 0 centres them
    mode: 'follow' as 'follow' | 'look', // F switches in game
    followTurn: 1.7, // how briskly it swings
    sensitivity: 0.0024, // mouse look, radians per pixel
    aimDistance: 0.35, // holding right click brings the camera in to this share of its distance
    aimNearest: 2.1, // but no closer than this, in metres
    aimFov: 26, // and narrows the view to this, for a longer look
    aimSensitivity: 0.5, // and slows the mouse by this much
    lookUp: 50, // degrees above the horizon the view can tilt
    lookDown: 65,
    lookSmoothing: 9, // lower is heavier
    lookDrift: 0.3, // furthest the player slides in a turn, as a share of the way to the screen edge
    shoulder: 0.1, // how far to one side they may stay afterwards, as the same kind of share
    recentreAfter: 10, // seconds without much sideways looking before they ease back to the middle
    recentreIgnores: 6, // degrees per second that count as not looking round
    lookSettle: 2.6, // how briskly they ease back from a big turn
    lookSway: 1, // camera movement from walking and running
    windowInner: 0.8, // see-through window around a hidden player, in metres
    windowOuter: 2.1,
    ridingBack: 0.12, // share further back the camera stands on a snowmobile
    ridesAlong: 0.9, // share of a snowmobile's turns that mouse look goes along with
    startShoulder: 'right' as 'left' | 'right', // the one the camera looks over until Q swaps it
    follow: 5,
    lookAhead: 0.55,
  },
  render: {
    maxPixelRatio: 1.75,
    minPixelRatio: 0.9, // sharpness it may drop to when frames run slow
    targetFps: 60,
    shadowSize: 3072,
    shadowRange: 58,
    snowflakes: 9000, // in the worst blizzard
    raindrops: 5200,
    footprints: 1600,
  },
  audio: { master: 0.8, wind: 0.55, footsteps: 0.5, actions: 0.6, fire: 0.6, rain: 0.5, engine: 0.26 }, // per-area levels are in audio/soundscapes.ts
  atmosphere: 'cycle', // or the name of a mood in render/Atmosphere.ts to stay in it
  weather: {
    changes: true, // false keeps whatever weather it is
    clearMinutes: 6, // between storms, give or take
    stormMinutes: 3.5,
    rollIn: 40, // seconds to arrive or clear
    odds: { wind: 3, snow: 4, rain: 2, thunder: 2 }, // how often each comes, against the others
    flash: 1, // brightness of lightning; lower it if the flashes bother you
  },
  /** One curve, from 0 on the first day to 1 on day `fullDay`, drives everything here. The numbers are how things stand at 1. */
  winter: {
    enabled: true,
    mildDays: 1, // days before it begins to turn
    fullDay: 8,
    creeps: 0.25, // how much further it goes in the end
    colder: 0.45, // extra heat lost out of doors, and in
    bleaker: 0.85, // share of a still day's warmth that is gone
    stormsLonger: 0.7, clearShorter: 0.35, // extra, and share lost
    lessRain: 0.8, // share of the rain and thunder that turns to snow
    darker: 1.5, // hours lost at each end of the day
    /** The dead near the cabin: how many to a square, and how far out it stays quiet, against `zombies.nearHome` and `gentleTo`. */
    nearHome: 0.75, gentleTo: 45,
    visitor: 2.4, // times likelier that one comes by in the night
    /** A great storm, with hours of warning in the sky, the wind and the birds, and never a word on screen. Times are game hours. */
    great: { first: [38, 60], between: [54, 80], breaks: [13, 17], warns: 4, lasts: 5, putOff: 20, bites: 1.9 },
  },
  time: {
    dayMinutes: 30, // real minutes for a whole day and night
    startHour: 18, // a new game begins in the evening; 9 is mid-morning
    sunrise: 7,
    sunset: 19,
    sunHeight: 28, // degrees above the horizon at its highest
    moonHeight: 42,
    swing: 78, // degrees east and west of south where they rise and set
  },
};
