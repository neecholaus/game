# Tasks

Short list of things to remember. Tick or delete as they land.

## Next up
- [ ] Aim down sights: the shotgun has a close over-the-shoulder aim; a true view along the barrel is still to do
- [ ] More supplies in the starting cabin
- [ ] Decide how the axe is really carried; it just hangs on his back for now (`src/gear/gear.ts`)
- [ ] Shotgun shells to find elsewhere, scarce
- [ ] Charcoal as an item, once it has a use
- [ ] Burning trees should hurt if you stand in them, and scare wolves
- [ ] Warmth: body heat, wind chill, wetness
- [ ] Sleep in the cabin bunk or by a fire to pass the night
- [ ] Start time is set to evening for now (`time.startHour`)
- [ ] Rain dampening fires, storms wearing the player down

## World
- [ ] More cabins over the map: raise `shelters.elsewhere` in `src/config.ts` when ready
- [ ] More kinds of shelter: ranger station, fishing village, crashed plane, mine
- [ ] Shelters that can be repaired into outposts
- [ ] Loot, better the further you get from the coast
- [ ] Thin ice that cracks, and falling in soaks you

## Threats (all natural for now)
- [ ] Bears: rare, best avoided
- [ ] Moose: fine until you get too close
- [ ] More weapons: bow, flares, scarce rifle ammo

## Sound
- [ ] Tune wind and footsteps for each area (`src/audio/soundscapes.ts`)
- [ ] Listen to every sound and adjust; they were only checked by measurement, and the shotgun and sled sounds not at all

## Polish
- [ ] Branches still cross the view in thick forest
- [ ] Save and load: the seed plus what the player changed (`World.edits` already holds the changes)
- [ ] Black aim dot is hard to see at night
