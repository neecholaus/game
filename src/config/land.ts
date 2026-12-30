/** Land, shelters and what is scattered over it. Units are metres, seconds and degrees. */
export const land = {
  /** Metres from him to which things are drawn in full, and then more simply. A narrower view counts as closer. */
  detail: {
    blends: 0.16, // each one changes from one to the next little by little, over this share of the distance to either side
    fullTo: 32, lighterTo: 75, // trees and large things; past the second they cast no shadow
    coverTo: 38, coverEnds: 130, // grass, twigs and stones; past the second they are left out
  },
  world: {
    size: 2400, // edge length of the playable square
    chunkSize: 64,
    chunkSegments: 64, // terrain quads per chunk edge
    viewRadius: 3, // chunks loaded in each direction
    buildBudget: 1.5, // milliseconds per frame spent preparing new land
    detailRadius: 1, // chunks always drawn, as their shadows can fall into view, and whose ground casts shadows
    /** Every world is dealt its own country from these: each pair is the least and the most of something. */
    lay: {
      lakes: [6, 22], lakeSize: [0.75, 1.35],
      rivers: [1, 3], riverReach: 0.78, riverApart: 0.46, riverSwings: [90, 290], // how many, how far out they may run (1 is the edge), how far apart, and metres they wander
      shore: [-0.05, 0.08], slant: 0.09, // how far north the sea comes, and how far the whole country may lean to east or west
      start: { north: [0.31, 0.6], wide: 0.52 }, // where the road and the cabins gather: from the sea (0) to the mountains (1), and how far to either side
      hills: [15, 32], // metres
      /** Long high ridges with deep country between them: metres high and across, how drawn out they are, and how much of the land has them. */
      ridges: { high: [50, 115], across: [520, 900], drawn: [1.2, 2.3], share: [0.35, 0.7] },
      mountains: [170, 270],
    },
  },
  shelters: {
    nearSpawn: 0, // cabins within sight of where you start
    elsewhere: 16, // and scattered over the country around
    apart: 170, // metres between any two of those
    furthest: 1000, // metres from the start
    seenFrom: 210,
    chartedFrom: 45, // how close before one goes on the map
  },
  tower: {
    nearest: 420, furthest: 1300, // metres from the start
    fromShelters: 90,
    height: 32,
    beaconSeen: 1100, // how far the red light carries on a clear night
    shells: 6, // left in the crate beside it
  },
  /** Cliffs, and chains of great boulders: things to find a way round. */
  crags: {
    enabled: true,
    every: 125, often: 0.9, // one try at a cliff in each square of so many metres, and the chance of trying
    long: [55, 170], high: [4, 9], // metres
    back: 44, // how far behind the edge the land takes to come down again
    ramp: 20, // metres at each end over which it sinks to nothing
    breaksOver: 105, // longer than this and there is a way through somewhere in the middle
    fieldEvery: 78, fieldOften: 0.55, // the same for boulders
    giants: [4, 11], gaps: 0.38, gapWide: [1.5, 3], // how many in a chain, chance of a way between two of them, and its width
    gullyEvery: 180, gullyOften: 0.8, // the same for gullies
    gullyLong: [75, 160], gullyDeep: [3.8, 6.5], gullyWide: [5.5, 9], gullyNarrow: 4.2, // metres; the widths are of the floor, and the last is at the narrowest place
    gullyCalm: 0.75, // share of the wind that does not reach the bottom
    hurts: 0.07, softens: 2.5, most: 0.55, // share of his health for each metre fallen past the first few, and the most a fall can take
    theirs: 0.07, // the same for the dead
  },
  leaps: {
    enabled: true,
    every: 100, often: 0.7, // one try at a drift to jump from in each square of so many metres
    high: [1.4, 2.3], // metres at the lip
    overHigh: 2.3, overLong: 11, // the ones that throw you across a gully
    runUp: 30, // metres of clear going before the lip
  },
  scatter: {
    treeCell: 3.6, // at most one large prop per cell of this size
    /** Open ground the wind and sun have cleared down to the grass: how far across it runs, in metres, and how much of the land it takes, roughly. */
    bare: { across: 190, share: 0.2 },
    coverCell: 1.7, // same for grass, twigs and small stones
    treeDensity: 0.72,
    coverDensity: 1,
  },
  road: {
    half: 4, // from the middle of the highway to its edge
    bank: 19, // and to where the land is as it was
    nearest: 170, furthest: 330, // metres south of the start; it keeps as far off as the trees go
    wanders: 110, // how far to either side of that it may swing to stay level and dry
    toSlide: 470, // metres from the start to the slide that closes it
    past: 130, // how far it goes on beyond the bridge and the slide before it is lost
    slideHigh: 6,
    groups: [5, 7], // knots of wrecks, besides the one he stops at
    lying: 5, // of the dead between the cars, who get up one after another
    clearFor: 72, // metres round the car with none of the dead in sight at the start; they see 65 at the very most
    stirAt: 60, stirEvery: 13, // seconds into a run, and between one and the next
    alarmSeconds: 30, alarmLasts: 90, // one bout of the car alarm, and what its battery holds
    swept: 0.42, // share of the road the wind keeps bare
  },
  landmarks: {
    seenFrom: 95, // metres at which one goes on his map
    blink: 2.4, // seconds between winks of the light on the crashed plane
    wolves: 3, // that have found it first
    tolls: 9, tollEvery: 2.3, // how long the village bell goes on swinging by itself, and seconds from one stroke to the next
  },
  /** Hands out of the ground, in the open. They trip him, and the rest comes up behind him. */
  underfoot: {
    enabled: true,
    chance: 0.08, // for every 100 m he walks or runs over open ground
    holds: 0, // share of the times that it keeps hold of his leg instead, until he fights loose
    first: 60, apart: 200, // seconds before it can happen at all, and from one to the next
    clear: 3.5, steep: 0.35, // metres with nothing solid, and how steep the ground may be
    deep: 2.1, hands: 1.8, waist: 0.95, // metres of it under the ground: before, with its hands on his leg, and once it has dragged itself half out
    waits: 0.5, rises: 2.4, // seconds holding on before it starts to come up, and that it takes
    firstBite: 2.1, reach: 1.1, lets: 3.4, // seconds before it bites, metres it can hold him from, and seconds after he is loose before any can take hold again
    climbs: 0.62, // metres a second it comes out at, by itself
  },
  surprises: {
    each: 3, // dealt to a run, out of those in src/surprises
    first: 240, apart: 600, // seconds before the first may happen, and from one to the next
    fightAfter: 900, fightDead: 7, // seconds into a run, and how many of the dead are in it
    inBus: 8,
    steep: 0.42, // how much a slope must rise for each metre along, over about 50 m, to come down
    slideWide: 7.5, slideFast: 17, slideHurts: 0.5, // half its width in metres, metres a second, share of his health
    generatorLasts: 300, lightsDraw: 170, // seconds of fuel, and metres from which the dead see it
  },
  track: {
    half: 1.7, // from the middle of the old track to the trees
    marks: [20, 36], // metres between one post or blaze and the next
    machineAt: 0.56, // share of the way at which the snowmobile stands
    jumpAfter: 34, // metres beyond it to a bank to jump
    jumpHigh: 1.05,
  },
  car: {
    aside: 5.6, // metres from the middle of the road to where it ran off
    askew: 0.3, // turned that far towards the trees, in radians
    /** What a normal run finds in the back, besides what the guns are loaded with. */
    packs: { shells: 10, bullets: 21, cartridges: 25, belt: 60, flares: 4 },
    allSeconds: 6, // to empty it by holding G
    holdAfter: 0.4, // seconds of holding before the next thing comes
    beams: 2, // how bright its lamps are against the one he wears
    hornLasts: 75, // seconds, wedged down with a tin
    draws: 46, // metres from which its headlights draw the dead in the dark
    cold: 0.3, // how much of a warm room it is, with the windows whole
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
  stock: {
    lived: 0.45, // share of shelters with people in them
    fuel: 0.4, plug: 0.2, // chance of a can, and of a spark plug, in each shelter
    suppliesWithin: 420, // metres from home that a second kit and a few shells lie; with no other shelter that near, they are in the first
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
};
