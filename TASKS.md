# Tasks

Short list of things to remember. Tick or delete as they land.

## Next up
- [ ] Play the whole mission by hand: is it about half an hour, and are the waves at the lab fair, now that 52 come instead of 18? (`src/config/mission.ts`)
- [ ] Play with the dead following each other and one in twenty of them running flat out: too easy now? (`fast`, `run`, `follows` in `src/config/creatures.ts`)
- [ ] The dead take no notice of the research team; they could be made to, so that they need protecting
- [ ] The crate holds big piles of ammunition while testing: set `start.armed` to `false` in `src/config/him.ts` for a normal amount
- [ ] Walk a few of the new, steeper worlds: too much climbing, or is the way to the lab ever tedious? (`lay` in `src/config/land.ts`)
- [ ] More surprises, once the first ones have been played: a stolen snowmobile to chase, a crate of fireworks, a sled dog to free, one of the dead that only moves when he looks away, footprints that lead to the window and stop
- [ ] Play a few whole runs by hand and say what feels unfair: the balance was only set with a scripted player
- [ ] A little over 60 frames' worth of time with 45 of the dead in view, even at the lowest sharpness
- [ ] Aim down sights: the shotgun has a close over-the-shoulder aim; a true view along the barrel is still to do
- [ ] Decide how the axe is really carried; it just hangs on his back for now (`src/gear/gear.ts`)
- [ ] Charcoal as an item, once it has a use
- [ ] Play with a real controller: stick speed, vibration, and whether sound starts without a click or key. Only a pretend one has been tried (`pad` in `src/config/him.ts`)
- [ ] Is throwing one off too easy or too hard? (`grapple` in `src/config/him.ts`, `lungeSeconds`)
- [ ] After adding something drawn in a new way, look at `blackfrost.renderer.readied.late` and add it to `src/game/samples.ts`. Test for freezes in Safari and at 2560 x 1440 as well, not only in the small built-in pane

## World
- [ ] Shelters that can be repaired into outposts
- [ ] Falling through thin ice soaks you

## Threats (all natural for now)
- [ ] Bears: rare, best avoided
- [ ] Moose: fine until you get too close

## Sound
- [ ] Tune wind and footsteps for each area (`src/audio/soundscapes.ts`)
- [ ] Listen to every sound and adjust (`level` in `src/audio/Foley.ts`): loudness is balanced by measurement, but nobody has heard them

- [ ] Hear the helicopter by ear (`src/audio/RotorBed.ts`)
- [ ] Hear the silenced AR-15 by ear (`hushedRifle` in `src/audio/Foley.ts`)
- [ ] Hear the snowmobile's engine by ear (`src/audio/EngineBed.ts`, `engine` under `audio`)

- [ ] Hear the car, its horn and radio, the alarm, the avalanche, the bus and the generator by ear

## Polish
- [ ] Check in an ordinary browser that Resume in the pause menu takes the mouse back
- [ ] Look once at a severed head from the front, and vaulting a guard rail
- [ ] The ground shader is still the dearest thing on screen (`src/world/terrainMaterial.ts`)
