# Tasks

Short list of things to remember. Tick or delete as they land.

## Next up
- [ ] Stages 12 to 20 of PLAN-2.md
- [ ] The other five surprises from stage 7 of PLAN-3.md, once the first five have been played
- [ ] Play a few whole runs by hand and say what feels unfair: the balance was only set with a scripted player
- [ ] No run has been won yet since the family was added: find out by hand whether it can be, and how long it takes
- [ ] Twice the scripted player got nowhere for minutes while bringing Ada home; the cause is not known
- [ ] A little over 60 frames' worth of time with 45 of the dead in view, even at the lowest sharpness
- [ ] Aim down sights: the shotgun has a close over-the-shoulder aim; a true view along the barrel is still to do
- [ ] Decide how the axe is really carried; it just hangs on his back for now (`src/gear/gear.ts`)
- [ ] Charcoal as an item, once it has a use
- [ ] Start time is set to evening for now (`time.startHour`)
- [ ] Pick real names for the family: Ruth, Ada and Tom are made up (`family` in `src/config`)
- [ ] The big piles of ammunition are in the trunk while testing: set `start.armed` to `false` in `src/config/him.ts` for a normal run

## World
- [ ] More kinds of shelter: fishing village, crashed plane, mine
- [ ] Shelters that can be repaired into outposts
- [ ] Falling through thin ice soaks you

## Threats (all natural for now)
- [ ] Bears: rare, best avoided
- [ ] Moose: fine until you get too close

## Sound
- [ ] Tune wind and footsteps for each area (`src/audio/soundscapes.ts`)
- [ ] Listen to every sound and adjust (`level` in `src/audio/Foley.ts`): loudness is balanced by measurement, but nobody has heard them

- [ ] Hear the bow by ear: drawing, loosing, and an arrow going into wood
- [ ] Hear the knocks through a wall and the plane on the ice by ear
- [ ] Hear the snowmobile's engine by ear (`src/audio/EngineBed.ts`, `engine` under `audio`)

- [ ] Hear the car, its horn and radio, the alarm, the avalanche, the bus and the generator by ear

## Polish
- [ ] Check in an ordinary browser that Resume in the pause menu takes the mouse back
- [ ] Look once at a severed head from the front, faces through the scope, and vaulting a guard rail
- [ ] Ride all the way home with the family aboard, in several worlds
- [ ] The ground shader is still the dearest thing on screen (`src/world/terrainMaterial.ts`)
