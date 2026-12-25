# Tasks

Short list of things to remember. Tick or delete as they land.

## Next up
- [ ] PLAN-3.md, "The Highway": a new beginning, with the direct requests listed at its top first. Then back to stages 10 to 20 of PLAN-2.md
- [ ] Play a few whole runs by hand and say what feels unfair: the balance was only set with a scripted player
- [ ] No run has been won yet since the family was added: find out by hand whether it can be, and how long it takes
- [ ] Twice the scripted player got nowhere for minutes while bringing Ada home; the cause is not known
- [ ] A little over 60 frames' worth of time with 45 of the dead in view, even at the lowest sharpness
- [ ] Aim down sights: the shotgun has a close over-the-shoulder aim; a true view along the barrel is still to do
- [ ] Decide how the axe is really carried; it just hangs on his back for now (`src/gear/gear.ts`)
- [ ] Charcoal as an item, once it has a use
- [ ] Start time is set to evening for now (`time.startHour`)
- [ ] Pick real names for the family: Ruth, Ada and Tom are made up (`family` in `src/config.ts`)
- [ ] All four guns are in the cabin while testing: set `start.armed` to `false` for a normal run, with only the shotgun and pistol
- [ ] Say how many rounds a normal run should start with: 6 shells and 7 bullets is a guess (`start` in `src/config.ts`)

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
- [ ] Listen to every sound and adjust (`level` in `src/audio/Foley.ts`): loudness is balanced by measurement, but nobody has heard them

- [ ] Hear the knocks through a wall and the plane on the ice by ear
- [ ] Hear the snowmobile's engine by ear (`src/audio/EngineBed.ts`, `engine` under `audio`)

## Polish
- [ ] A spare coat to warm the family with (in the plan, not made)
- [ ] Ride all the way home with the family aboard, in several worlds
- [ ] The ground shader is still the dearest thing on screen (`src/world/terrainMaterial.ts`)
