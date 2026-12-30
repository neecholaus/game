/** Guns, blows and what they do. Units are metres, seconds and degrees. */
export const weapons = {
  /** How he stands to load a gun. Places are from the middle of his chest: left, up, ahead. Times are in each gun's loadSeconds. */
  loading: {
    turns: 0.95, // radians round to his right, to bring the gun out from behind him
    looks: 0.34, // his head bends to it
    bends: 0.035, // metres he sinks at the knees
    long: [-0.2, 0.07, 0.27] as const, longPoints: [0.1, 0.6, 0.79] as const, longUp: [-0.62, 0.62, -0.45] as const,
    shells: [-0.2, 0.1, 0.36] as const, // the same for a gun fed by hand, held further out
    short: [-0.14, 0.2, 0.4] as const, shortPoints: [0.12, 0.5, 0.86] as const, shortUp: [-0.5, 0.8, -0.4] as const,
    pouch: [0.23, -0.36, 0.1] as const, // where the full ones are
    flick: [0.12, -0.24, 0.5] as const, // where he lets go of the old one
  },
  /** Old magazines on the ground. */
  magazines: {
    most: 24, // lying about before the oldest goes
    out: 0.9, on: 0.9, down: 1.2, // metres a second to his right, ahead and downward as it leaves his hand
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
    frightens: 0.2, // each shot
  },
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
    frightens: 0.55, // chance that each wolf in earshot runs
  },
  /** One round for each pull of the trigger, however long it is held. */
  ar15: {
    holds: 25, // in the magazine
    foundWith: 25,
    loadSeconds: 2.1, // for a whole magazine
    raiseSeconds: 0.27,
    cycleSeconds: 0.11, // at the soonest, from one shot to the next
    semi: true,
    pellets: 1,
    spread: 0.3,
    range: 160,
    sway: 1,
    power: 0.7,
    kick: 1.5,
    frightens: 0.08, // it has a silencer
  },
  /** What the axe does to a body. Chances for each blow that lands. */
  gore: {
    glancing: 0.3, // share of the chance that is left to a quick swing on the move
    legs: 0.36, // share of blows to the body that find a leg; looking down always goes for one
    wholeLegs: 0.5, // share of those off at the hip, not the knee
    // Metres. Closer than the first, guns take off anything as below. Past the second, only the very limb or head that was hit: a body hit just knocks them back or down.
    looseWithin: 6, strictBeyond: 9,
    burstLimb: 0.3, whenDown: 0.25, // from past there: share of the chance each round of a burst has at a limb or head, and any shot at one already dead
    shotClose: 16, shotFar: 46, // metres; a load of shot is as likely as it gets, and never
    shotWhole: 0.3, // share of the pellets that is enough to do it as surely as all of them
    burstGap: 0.45, // seconds without a hit before everything may catch again
    wreckedAt: 0.9, // how far past dead a machine gun has to go before nothing holds together
    pieces: 40, // lying about before the oldest go
    flinch: 1.35, // how far the part that was hit snaps back; 0 turns it off
    limbHarm: 0.2, // extra, against a full blow's 1
    crawl: 1, // how fast one with a leg gone drags itself: 1 is 0.6 metres a second with both arms, 0.3 with one, and less with none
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
    ar15: { drives: 0.55, jolts: 0.5, stops: 0.025, thump: 0.6, blood: 1, limb: 0.6, head: 0.6, body: 0.14, more: 0.05, most: 2, heads: 0, wrecks: false, breaks: 1.3 },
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
};
