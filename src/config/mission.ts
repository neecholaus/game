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
};
