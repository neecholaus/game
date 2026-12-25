/** Fire, light, wood and what he hauls. Units are metres, seconds and degrees. */
export const fire = {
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
    firstTank: 0.26, // share of a tank in the one beside the track
    topSpeed: 18.5, // metres a second, in the highest gear
    /** How fast each gear goes, and how hard it pulls: metres a second gained each second. */
    gears: [{ top: 5.5, pull: 8.8 }, { top: 10, pull: 7.2 }, { top: 14.5, pull: 5.8 }, { top: 18.5, pull: 4.8 }],
    lugs: 0.3, // share of its pull left in a gear far too high for its speed
    holdsBack: 5, // most it slows by, shifted down at speed
    clutch: 0.22, // seconds a shift takes, and to wait for a second tap of Space
    reverse: 2.2,
    brakes: 9,
    coasts: 1.1, // lost each second with the throttle shut
    grassDrags: 0.35, // and by the grass, with no snow to run on
    snowDrags: 0.32, // share of its speed deep snow takes
    turns: 1.55, // radians a second, at best
    grip: 3.4, // how fast a sideways slide is caught
    landsUpTo: 8.2, // metres a second into the ground that it takes without harm; past that it is a crash
    maxSlope: 0.85,
    range: 4200, // metres to a full tank
    canHolds: 0.5, // share of a tank in one can
    startsEmpty: 0.35, // share of them with a dry tank
    startsDead: 0.25, // and with no spark plug
    pullSeconds: 0.85, // for each try at the cord
    noise: 1, // against `senses.noise.motor`
    crashFrom: 7, // metres a second into something solid that throws him off
    rollsFrom: 4, jumpHurts: 0.1, // metres a second he cannot simply step off at, and share of his health it costs at full speed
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
  wildfire: {
    reach: 1.8, // metres past the edge of the boughs that a roaring campfire can still light them
    catching: 0.04, // chance each second when the fire is right against a tree
    spread: 0.25, // chance that each tree touching a burning one catches from it
    burnSeconds: 38,
    mostAtOnce: 8,
    hurts: 0.22, // share of his health a second, standing in a burning tree; others in proportion
  },
};
