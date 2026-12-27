/** The job: how he gets here, what is dropped after him, and the lab he has come for. Units are metres and seconds. */
export const mission = {
  saveEvery: 15, // seconds between keeping the run, besides whenever the page is left
  drop: {
    /** The way the helicopter flies round the country, about a middle in metres. */
    round: { x: 0, z: 100, wide: 720, deep: 480 },
    speed: 27, above: 85, // metres a second, and metres over the ground
    sees: [420, 3000], // metres from up there, in the thickest weather and in clear air
    /** What the sky is doing when a game begins, and how likely each is. */
    skies: { clear: 3, wind: 1.6, snow: 1.8, rain: 1.6, thunder: 1.6 },
    /** The clearing the menu stands in: where on the round it may be, how far across the open ground is, how high the eye, how much is seen at once in degrees, how far it looks up, and how far it is turned in towards the hills. */
    glade: { from: [2.55, 3.75], wide: 8.5, eye: 1.55, fov: 42, up: 0.1, aside: 0.22 },
    /** When a game begins: seconds to rise out of the trees, metres over them at the top, and how steeply it looks up into the sky on the way. */
    rise: { seconds: 5, above: 34, up: 0.95 },
    /** The helicopter comes past the camera after this many seconds, this far to one side; the camera sets off after it, and has caught up. */
    arrival: { passes: 4.9, off: -13, follows: 6.2, joins: 9.6 },
    /** The far country as one rough picture: metres between points, how far it reaches each way, and how many trees. */
    vista: { cell: 14, west: 2000, north: 2300, south: 1300, trees: 20000 },
    fallsAt: 26, // as fast as he goes on the way down
    comesDown: 65, // about how far ahead of where he jumped
    calm: 90, // seconds before wolves take an interest
    clear: 75, // metres round where he lands with none of the dead to begin with
    crateAfter: 2.5, crateFrom: 70, crateFalls: 21, crateAhead: 9, // seconds after he is up, how high it starts, how fast it comes, and how far off
    machine: [110, 170], // how far off a snowmobile stands, towards the lab
  },
  lab: {
    away: [850, 1200], nearest: 600, // how far from where he lands, and the least that will do if there is nowhere better
    flat: 22, clear: 26, // metres of level ground round it, and with no trees
    crowd: 9, crowdFrom: 120, // of the dead hanging about it, and how near he is when they are put there
    team: [2, 4], // how many of them are alive
    comes: 75, // seconds from the call until the helicopter is over the lab
    waves: [[6, 5], [28, 6], [52, 7]], // seconds after the call, and how many of the dead it brings
    pad: 18, // metres in front of the door where it sets down
    leaves: 9, // seconds in the air before the last words
  },
};
