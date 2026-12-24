# Tasks

Short list of things to remember. Tick or delete as they land.

## Next up
- [ ] Play a few whole runs by hand and say what feels unfair: the balance was only set with a scripted player
- [ ] Aim down sights: the shotgun has a close over-the-shoulder aim; a true view along the barrel is still to do
- [ ] More supplies in the starting cabin
- [ ] Decide how the axe is really carried; it just hangs on his back for now (`src/gear/gear.ts`)
- [ ] Charcoal as an item, once it has a use
- [ ] Burning trees should hurt if you stand in them, and scare wolves
- [ ] Start time is set to evening for now (`time.startHour`)

## World
- [ ] More kinds of shelter: fishing village, crashed plane, mine
- [ ] Shelters that can be repaired into outposts
- [ ] Thin ice that cracks, and falling in soaks you

## Threats (all natural for now)
- [ ] Bears: rare, best avoided
- [ ] Moose: fine until you get too close
- [ ] More weapons: bow

## Sound
- [ ] Tune wind and footsteps for each area (`src/audio/soundscapes.ts`)
- [ ] Pick real screams for the zombies on the listening page (`audition/index.html`), then add them to `src/audio/voices` as `scream.*.mp3`
- [ ] Listen to every sound and adjust (`level` in `src/audio/Foley.ts`): loudness is balanced by measurement, but nobody has heard them

## Polish
- [ ] The ground shader is still the dearest thing on screen (`src/world/terrainMaterial.ts`)
