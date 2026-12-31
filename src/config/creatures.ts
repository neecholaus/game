/** Everyone and everything else alive, or nearly. Units are metres, seconds and degrees. */
export const creatures = {
  survivors: {
    enabled: true,
    appear: 150, // metres from a shelter before its people are there
    toughness: 1.5, // against a full axe blow's 1
    headWorth: 2.6, // for an axe; one shot to the head is enough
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
    shotgunKeeps: 8, pistolKeeps: 12, ar15Keeps: 45, // metres each likes to fight from
    shootsFrom: { shotgun: 17, pistol: 28, ar15: 110, machinegun: 28 },
    firesEvery: { shotgun: 1.5, pistol: 0.75, ar15: 1.2, machinegun: 0.75 },
    swingSeconds: 1.15, swingEvery: 1.7,
    breaksDoors: 3,
  },
  /** How the people who took them live, and what they do about being robbed. */
  band: {
    outings: true,
    staysIn: [100, 240], staysOut: [90, 170], // seconds between trips out by day, and how long they last
    leavesOne: 0.45, // chance someone is left behind
    wanders: [34, 60], // metres from the door they go
    sleepers: 0.4, // how far a noise reaches someone asleep, against awake
    follows: 420, // metres from home they will follow a robber's tracks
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
    fast: 0.05, // share that can run
    quick: 0.28, quickPace: [2.3, 2.9], // share that only hurry, and metres a second they do it at
    screams: 0.4, // chance one screams as it sees you; those that run always do
    runnersLoud: 1.5, // times as loud, from one that runs
    screamGap: 2.6, // seconds between screams, so a crowd does not all go at once
    lying: 0.3, // share found lying down
    walk: 0.65, // metres a second, wandering
    pauses: 0.3, strays: 26, // chance it stops a while between one bit of wandering and the next, and metres it drifts from where it was
    chase: 1.85,
    run: 6.2, // those that can; he runs at `runSpeed`, 4.7
    sprints: 14, recovers: 12, // seconds one that runs can keep it up, more or less, and then has to slow for
    toughness: 1.35, // full axe blows to the body; any shot to the head is enough
    headWorth: 3, // how much more an axe to the head does
    bite: 0.115, // share of your health
    grabs: 1.25, // metres off it can take hold
    glances: 0.35, // chance a full swing misses the head and only staggers it
    lunges: 2.05, lungePace: 6.4, // metres off it throws itself at him, and how fast at most
    lungeAgain: 0.8, // seconds after one misses before another tries
    firstBite: 0.65, // seconds it has hold of him before it bites
    biteEvery: 1.1, // seconds, while it holds on
    biteGap: 0.6, // and between any two bites, however many have hold of him
    claw: 0.05, // share of his health lost to a rake of its hands, which needs no hold on him
    clawsFrom: 1.2, clawReach: 1.4, // metres off it starts one, and how far off it still lands
    clawSeconds: 0.75, clawLands: 0.5, // how long one takes, and the share of that at which it lands
    clawEvery: 1.3, clawGap: 0.4, // seconds between one's own, more or less, and between any two however many are round him
    breath: 0.6, // seconds without either once he has fought loose
    knotsFrom: 240, // metres from the cabin before whole knots of them turn up
    knot: 5, // how many extra in one, up to twice this
    breakFree: 0.85, // seconds of pulling away, which shakes off all of them
    slips: 1.6, // seconds after that before any can take hold again
    forgets: 14, // seconds of searching before it gives up
    eyes: 1.2, ears: 1.15, // how far off they see and hear him, times what `senses` says
    spots: 1.3, // how quickly they make him out once he is in sight
    cutsOff: 1.1, // seconds ahead of him that they aim for as he runs; 0 and they only follow
    fansOut: 0.32, // how far to either side they spread as they come on, as a share of how far off he is
    presses: 14, // metres they go on, the way he went, after losing sight of him
    climbs: true, haulsIn: 1.25, // whether they get over fences, logs and rocks, and seconds to drag themselves on to a fence; those that run take less
    follows: 20, // metres off that one will fall in behind another that is onto something, or behind one already following
    followsAfter: 0.9, // seconds before it does, give or take
    fireHurts: 0.14, // a second, standing in one
    coughs: [14, 50], coughsAtOnce: 3, // seconds between one's own coughing fits, and how many may be at it together; 0 for none
    coughClear: 6, // metres off he must be before one already after him will stop for it
  },
  wolves: {
    enabled: true,
    furTo: 16, // metres off at which single hairs give way to a plain coat
    pack: 3,
    firstPack: 2, // in the first to find him
    firstVisit: 420, // seconds after he first reaches the cabin before the first pack finds him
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
  /** Thirty or so together, crossing the country and passing near home. */
  herd: {
    enabled: true, size: 28,
    first: 1300, every: 2600, // seconds into a run it sets off, and from the end of one crossing to the next
    from: 420, // metres from home it starts, and as far beyond it that it goes
    passes: [22, 60], // metres from the cabin at the nearest
    pace: 0.95, // of a walk
    turnedBy: 100, drawnFor: 45, // reach of a noise that turns all of it, and seconds before it takes up its line again
    heardFrom: 170,
  },
  /** Knots of a dozen or so wandering the country all the time, to be fought or slipped past. */
  hordes: {
    enabled: true,
    count: 3, size: [9, 15], // about at once within `forgets` of him, and how many in each
    first: 25, settles: 20, every: 75, // seconds into a run the first is put down, between one and the next, and before a lost one is made up for
    from: [120, 230], ahead: 0.7, // metres off they start, and the share of them that start across the way he is going
    apart: 90, clearOfGoal: 110, forgets: 330, // metres between any two, from the lab, and behind him at which one is given up
    strolls: [40, 110], stands: [4, 16], pace: 0.95, // metres they go at a time, seconds they stand between, and speed as a share of a walk
    heardFrom: 75, noticed: 65, // metres off they are heard, and off which the first is pointed out to him
  },
  /** Deer and elk. */
  grazers: {
    enabled: true, cell: 170, share: 0.42, elkShare: 0.38, // one square of country in so many has a band, and how many of those are elk
    appear: 150, most: 18,
    furTo: 20, // metres off at which single hairs give way to a plain coat
    deer: { band: [2, 5], size: [0.86, 1.02], speed: 9.6, toughness: 0.8, bulk: 1.3 }, // toughness in full axe blows, bulk against a person's
    elk: { band: [5, 8], size: [1.3, 1.5], speed: 8.6, toughness: 1.7, bulk: 4 },
    eyes: 1.15, alarm: 0.9, // how far they see against the dead, and how fast being seen frightens them
    ears: 1.1, // share of a noise's reach at which they mind it
    runs: [70, 150], // metres before they stop and look back
    fears: { wolves: 34, dead: 15, people: 26 }, // metres
  },
  /** What hunters can hear, see and follow. Distances are metres on a calm day. */
  senses: {
    noise: { crawl: 1.1, sneak: 2.5, walk: 9, run: 22, swing: 8, vault: 14, chop: 38, door: 14, treeFall: 85, shot: 190, pistol: 18, pistolBare: 130, ar15: 26, ar15Bare: 320, machinegun: 290, cry: 26, beat: 24, radio: 150, flare: 24, bottle: 26, motor: 240, crank: 34, lid: 12, alarm: 118, horn: 135, bell: 170 },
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
  birds: {
    enabled: true,
    flock: 9, // small birds in the trees
    ravens: 2,
    chirpEvery: 11, // seconds, give or take
    croakEvery: 55,
  },
};
