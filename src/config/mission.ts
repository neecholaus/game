/** The job: how he gets here, what is dropped after him, and the lab he has come for. Units are metres and seconds. */
export const mission = {
  drop: {
    /** The way the helicopter flies round the country, about a middle in metres. */
    round: { x: 0, z: 100, wide: 720, deep: 480 },
    speed: 27, above: 85, // metres a second, and metres over the ground
    sees: 235, // metres through the storm from up there
    fallsAt: 26, // as fast as he goes on the way down
    comesDown: 65, // about how far ahead of where he jumped
    stormLasts: 60, // seconds after he lands before the storm begins to clear
    strikes: 2.6, // times as much lightning as an ordinary storm, until then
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
