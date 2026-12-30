/** The job: how he gets here, what is dropped after him, and the lab he has come for. Units are metres and seconds. */
export const mission = {
  saveEvery: 15, // seconds between keeping the run, besides whenever the page is left
  drop: {
    sees: [420, 3000], // metres from up there, in the thickest weather and in clear air
    /** What the sky is doing when a game begins, and how likely each is. */
    skies: { clear: 3, wind: 1.6, snow: 1.8, rain: 1.6, thunder: 1.6 },
    /**
     * The clearing the menu stands in: how much of the map it may be on (1 is all the way to the edges), how far across the open ground is, how high the eye,
     * how much is seen at once in degrees, how far it looks up, how far it is turned in towards the hills, and how far in front he lands.
     */
    glade: { within: 0.74, wide: 8.5, eye: 1.55, fov: 42, up: 0.1, aside: 0.22, lands: 8 },
    /** The helicopter going over when a game begins: seconds until he jumps, and how long before that the crate goes out, how long it takes to slow down before that, how long the camera takes to look up, metres up, metres a second on the way and over the clearing, how far from straight at the camera, and how steeply the camera looks up over the trees before it is in sight, and how far it can be seen through the worst of the weather. */
    pass: { jumps: 3.6, crateLeads: 1.5, brakes: 1.7, looksUp: 1.2, above: 46, speed: 24, creeps: 3.5, turned: 0.4, skyline: 0.75, through: 230 },
    /** The far country as one rough picture: metres between points, how far it reaches each way, and how many trees. */
    vista: { cell: 14, west: 2000, north: 2300, south: 1300, trees: 20000 },
    fallsAt: 30, crateFallsAt: 42, // metres a second at which the air stops him, and the crate, from going any faster
    /**
     * The way he went, seen on the way home: its colour, how wide the line is as a share of the picture's height, seconds until it begins and that it takes to draw itself,
     * between which seconds the camera turns to it, the widest view in degrees, how much of the bottom of the picture is left for the last words,
     * where in the picture the helicopter is (-1 to 1) and how many metres off, how far round the middle of it they fly at least and at most, how high and how fast, and how far can be seen whatever the weather.
     */
    route: { color: 0x0a55ff, width: 0.006, starts: 6, takes: 9, opens: [3.5, 10], most: 68, words: 0.28, beside: { x: 0.5, y: 0.42, far: 46 }, rings: [330, 620], above: 260, speed: 25, sees: 1700 },
    boards: { comes: 1.6, settles: 0.35, fov: 43, goes: 3.4 }, // getting in at the end: seconds for the camera to come round to the door, that he sits before they lift off, how wide the view is, and seconds until it looks no longer at the door but at all of them
    teaches: { until: 40, most: 150 }, // the compass is large to begin with: metres he has to have gone towards the lab before it shrinks into its corner, and seconds at most
    tumbles: 3, // metres a second along the ground when he hits it, at least
    calm: 90, // seconds before wolves take an interest
    clear: 75, // metres round where he lands with none of the dead to begin with
    machine: [110, 170], // how far off a snowmobile stands, towards the lab
  },
  lab: {
    away: [750, 1350], nearest: 600, // how far from where he lands, and the least that will do if there is nowhere better
    flat: 22, clear: 26, // metres of level ground round it, and with no trees
    crowd: 9, crowdFrom: 120, // of the dead hanging about it, and how near he is when they are put there
    team: [2, 4], // how many of them are alive
    comes: 75, // seconds from the call until the helicopter is over the lab
    waves: [[4, 8], [17, 9], [30, 10], [44, 12], [58, 13]], // seconds after the call, and how many of the dead it brings
    pad: 18, // metres in front of the door where it sets down
    leaves: 17, // seconds in the air before the last words
  },
};
