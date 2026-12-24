# Blackfrost: plan for working unattended

You wake in a cabin in frozen Alaska. The dead are outside, and the living are worse. Stay warm, stay quiet, find the
parts to bring a radio tower back to life, and learn whether anyone is out there. If you die, that run is over.

The heart of it: **what keeps you alive also gives you away.** Fire makes smoke and light, chopping and shooting make
noise, walking leaves tracks. When a choice is open, take the one that sharpens this.

## Settled by the user

- Every run starts in the cabin, which is home base, and trouble starts almost at once.
- Three pressures: the elements, zombies, and other survivors in other shelters.
- Other survivors are hostile. If they discover you, there is always a fight.
- Death restarts the game.
- There is a radio tower for calling for help and finding out if anyone is there. It is missing parts, which turn up at
  random in different survivor shelters.
- Health matters in play, and first aid kits can be found at survivor shelters.
- A sniper rifle can be found and used.
- Character models stay made in code, but better, and nobody has a face. A painted look is welcome.

## Assumed (the user has not confirmed these; keep them easy to change in `src/config.ts`)

- Zombies are slow and many, with an occasional fast one.
- A restart means a new world seed, with nothing carried over.
- The tower needs three parts: battery, fuse and handset. Calling draws the dead. Hold out, then reach a rescue point to win.
- Survivors come 1 to 3 to a shelter. About half of shelters are empty.
- Wolves stay, but come less often.
- Health no longer comes all the way back by itself: see stage 3. It shows as wounds and red edges, and as a plain reading
  on the pack screen, not as a bar in play.
- One sniper rifle per world, with few rounds.

## How to work

1. **Finish and commit what is already in progress first** (the shotgun, `src/gear`, `src/combat`, `Waking`, `Blood`).
2. Do the stages in order. Each must leave the game playable. Do not start one until the last meets its "Done when".
3. Commit at least once per stage, on `main`, locally. Never push. Commit only your own files: other sessions may share
   this folder. Never reset, stash or discard work you did not make.
4. Keep pieces modular, as now: one job per file, numbers in `src/config.ts`, wiring only in `main.ts`.
   `WorldGen` stays a pure function of seed and position.
5. Check each stage in the browser: drive it by script, look at screenshots, read the console, run the type-check and
   `npm run build`. Report only what was really checked. Sound can only be measured, not heard: say so.
6. Speed: aim for 60 fps, about 16 ms a frame. Measure with a full crowd on screen. Extra lights stay constant in number,
   since adding one rebuilds every shader.
7. Do not stop to ask about taste. Choose, note it under "Decisions" below, and go on. Stop only if something would
   destroy work, needs a download, account or purchase, or contradicts "Settled by the user".
8. If a stage fights back after three honest attempts, ship the simplest version that works, note it, and move on.
9. Everything is made in code, as now: no downloaded models, sounds or textures.
10. After each stage, update `README.md`, `TASKS.md` and the progress list here.

## Stages

### 1. A run: death, restart, saving
Everything later depends on what a run is.
- `Condition` reaching zero ends the run. Replace waking at the last fire with a short, quiet end screen: days survived,
  what killed you, one key to begin again.
- A new run picks a new seed, unless one is given in the address, and starts in the cabin with the existing wake-up.
- Save by itself every minute or so and when the page closes: seed, time, weather, player, pack, gear, world edits,
  fires, doors. Continue on reload. Delete the save on death. Give it a version number and drop saves that do not match.

**Done when:** a reload puts you back where you were with felled trees still down; dying starts a different world; a
damaged save starts a new run instead of crashing.

### 2. Cold
- Body heat falls with night, wind, wetness and storms, slower under a roof. Fires, the stove and a torch give it back.
- Shown on the body and the screen, not by a bar: breath, shivering, hunched walk, frost at the edges, unsteady aim.
- Very cold: slower, then losing health. It must be possible to recover from until late.
- Rain and deep snow wet you; warmth dries you. Rain and storms burn fires down faster, never a stove.

**Done when:** a calm day is safe for a long walk, a stormy night without fire kills in roughly 6 to 10 minutes, and a
fire or the stove turns it round. Check with simulated time.

### 3. Health and first aid
- Build on `src/player/Condition.ts`; keep it the one place health lives, for the player and later for survivors.
- Wounds stay. Rest and warmth bring back only the last part lost, up to the next quarter. Beyond that takes first aid.
- Bad hits bleed: a slow drain and a trail of blood until bandaged. Cloth bandages stop it; they do not restore much.
- **First aid kit:** restores most health and stops bleeding. Takes about 4 seconds kneeling, and moving or being hit
  interrupts it without using it up. **H** uses the best thing you have. It is stowed in the pack like other items.
- Hurt shows on the body: limping, a hand to the side, heavier breath, slower swings, less steady aim.
- Until stage 8 places them in shelters, put one kit in the home cabin so this can be tested and played.

**Done when:** bites leave lasting harm, a kit fixes it, an interrupted kit is kept, bleeding can kill but slowly enough
to act on, and health survives a save and reload.

### 4. Noise, light and tracks
One shared system for everything that hunts you. Build and test it before anything uses it.
- `src/world/Senses.ts`: things report a noise (place, loudness) or can be asked how visible the player is.
- Loudness, quiet to loud: sneaking, walking, running, vaulting, chopping, a tree falling, a shot. Storms cover sound.
- Visibility: distance, light, movement, crouching, trees and walls between. A torch or fire shows far off at night.
- Add crouching and sneaking: slower, quieter, harder to see. **C** is free.
- Footprints become something others can follow; falling snow fills them in.
- A debug view in the tuning panel showing noise rings and what can see you.

**Done when:** each action gives the expected ring, and walls, night, storms and crouching all measurably reduce it.

### 5. Better people
Still sculpted in code (`src/player/sculpt.ts`, `survivor.ts`, `clothMaterial.ts`). Improve them before zombies and survivors
are built from the same parts.
- **No faces.** Take off the eyes, nose, mouth, moustache and beard. The player's head is covered: hat low, scarf or
  balaclava up, hood, dark between. It should read as wrapped against the cold, not as a blank mask.
- Better outline first, since the camera is usually metres away: proportions, shoulders, taper at waist and wrist, a coat
  with weight, boots and gloves with a real shape. Hands need a thumb and a grip that closes round what they hold.
- **A painted look**, as if brushed by hand: *The Long Dark* is the guide. Broad visible strokes that follow the form, a
  few clear steps from light to shade instead of a smooth fade, cooler shadows and warmer lights, slightly uneven edges
  of colour. Muted, not cartoonish: no black outlines, no bright flat colours.
- Paint the detail in rather than modelling it: seams, folds at elbow, knee and waist, straps, fur trim, snow and wear.
  Strokes stay fixed to the body, so they never swim or shimmer as he moves, and fade out with distance.
- Put the painting in one shared shader piece with a strength setting in the tuning panel, used by people, zombies and
  wolves. Then try it gently on trees, rocks and the cabin, so people do not look pasted into the world. Keep that only
  if it looks better, and note the choice.
- A simpler version for further away, so a crowd stays cheap.
- Split it into parts that can be mixed: body build, coat, trousers, boots, headwear, pack, colours. The player, survivors
  and zombies are then choices from one set.
- Survivors: faces hidden too, told apart by coat, headwear and build. Zombies: heads bowed, wrapped, hooded or
  frosted over, with torn clothes and wrong posture doing the work. No facial features on anyone.
- Keep the skeleton and joint names, so every existing animation, hold and the waking scene still fits.

**Done when:** before and after pictures from the front, side, back, zoomed in and at normal distance are clearly better;
the paint holds still in motion and suits day, night and firelight; walking, swinging, vaulting, carrying, aiming and waking show no tearing or poking through; three different people can be
made from the parts; frame time is no worse.

### 6. Zombies
- `src/creatures/`: people-shaped, reusing the survivor's skeleton and `sculpt`. Frostbitten, torn winter clothes, several
  looks. Uneven, dragging gait. Shared geometry, so a crowd stays cheap.
- They wander, turn to noise or a glimpse, search, and lose interest. Loud noise pulls in all who hear it.
- **Cold slows them.** In deep cold they stand or lie frozen under snow and look dead. Day, a nearby fire or a hit thaws
  them. This makes nights safer from them and deadlier from cold.
- They grab and bite; swinging or moving breaks free. Axe: a full blow to the head kills, others stagger. The shotgun
  works, and brings more.
- They beat on doors and windows, which hold for a while. Fire hurts them but does not frighten them.
- They and wolves attack each other. Make packs of wolves rarer.
- Placement by seed: few near home, more by shelters and further out. Never let them appear in view.

**Done when:** one is beatable with the axe, three are dangerous, ten must be avoided; you can sneak past a group; 20 on
screen keeps the frame target; none walk through walls, trees or each other.

### 7. Home, and the first ten minutes
- Opening: evening, stove nearly out, little wood, something scratching at the door. The player learns fire, chopping and
  fighting by needing them. No tutorial text beyond the usual prompts. Never kill them in the first two minutes.
- Boards from wood: cover windows, brace and repair the door. Damage shows.
- A chest for storage, and sleeping in the bunk to pass time, which noise or cold can interrupt.

**Done when:** a scripted run lasts ten minutes from a cold start using only what is at hand.

### 8. Shelters and things to find
- Turn on `shelters.elsewhere` and add 3 or 4 layouts beside the cabin (lean-to, ranger hut, hunting blind, half-fallen
  ruin), each with varied condition, furniture and contents from the seed.
- Loot in crates and shelves: shells, cloth for bandages, tinned food, fuel. Better further from home.
- The seed marks which shelters are lived in. **Survivor shelters hold the best things**: first aid kits, rifle rounds and
  the tower parts. Empty ones may hold bandages, never a kit or a part.
- Tower parts: each in a different survivor shelter, chosen at random by the seed, never the nearest one to home. Always
  all three in every world. They cannot be destroyed, and lie where they fall if dropped.
- First aid kits: about one in every two survivor shelters, and always at least two per world.
- Keep hunger light: food speeds healing and warming. It should never be the main worry.
- Someone living there can be read from outside: smoke, lit windows, tracks, sounds.

**Done when:** over 20 seeds, shelters stand level, can be entered, never overlap water or each other, and hold enough to
finish a run: three parts in three different survivor shelters, at least two kits, and one rifle.

### 9. Survivors
The hardest stage. Build in this order, testing each: standing guard, noticing, searching, fighting, group behaviour.
- They reuse the player's body, animations, gear and holds, with their own coats, headwear and builds from stage 5. No faces.
- They live there: tend the stove, sleep, chop, patrol by day.
- **Being found is slow and readable:** unaware, suspicious, searching, fighting. Each stage shows in how they stand and
  move, with a sound. Once fighting, it is to the end: no talking, no surrender.
- They use axes and a few guns, take cover, back off when hurt, and shout to each other. Aim starts poor and steadies.
- They may follow your tracks home. They fight zombies and wolves, so luring one to the other works.
- What they carry can be taken.
- Shelters marked as lived in now get their people. Clearing or sneaking through one is how you get kits and parts.

**Done when:** you can scout, sneak past or ambush; a careless approach means a fair but dangerous fight; they never see
through walls or get stuck for more than a few seconds; the player always gets a warning before the first shot.

### 10. Sniper rifle
- A bolt-action hunting rifle, built on `src/gear` and `src/combat` like the shotgun: its own model, hold, sling and sounds.
- One per world. The seed puts it either in a far survivor shelter or in a survivor's hands, as a lookout who uses it on
  you. A glint off the scope and a moment's pause always warn before the first shot.
- Right click looks through the scope: a narrow view, sway that follows breath, cold and wounds. Crouching steadies it, and
  holding **Shift** holds a breath for a few seconds.
- One heavy bullet with travel time and drop. Kills most things in one hit; heads always. It can go through thin wood.
- Slow: work the bolt after each shot. Rounds are rare, 3 to 5 at a time, found mostly with survivors.
- **The loudest thing in the game.** Everything for a long way hears it. Shooting far off gives time to move before they
  arrive, so the skill is choosing the shot and leaving.
- The world is drawn only so far and the fog hides more. Set the range to what can really be seen, and make sure animals,
  zombies and survivors at that distance are there, moving, and can be hit.

**Done when:** the crosshair and the hit agree at 25, 75 and 150 metres (or the furthest that can be seen), looking
through the scope keeps the frame target, a shot draws in those who hear it, and a lookout's first shot can be avoided.

### 11. The radio tower
- One tower per world, far from home on high ground, with a red light visible at night from a long way off.
- It is dead when found: a battery, a fuse and a handset are missing, each in a different survivor shelter (stage 8). The
  tower shows which are still needed. Notes and radio static hint at where, never exactly.
- Parts can be fitted one at a time, in any order, and stay fitted.
- Starting it is loud and lit: the dead come. Hold out about three minutes while it warms up.
- Then a voice answers. They will come, once, to a place and time given on the map. Reach it alive to end the run in
  rescue, with its own ending. Leave a little doubt about who answered.

**Done when:** over 20 seeds the tower and all three parts can be reached on foot, and a scripted run goes from waking to
rescue.

### 12. Balance and polish
- Play whole runs by script across several seeds and record how long they last and what ends them. Aim for a first run of
  20 to 40 minutes and a winning run of 1 to 2 hours.
- Fix the worst problems found, then speed, then sound levels, then the "Polish" list in `TASKS.md`.
- Finish with a short report in this file: what works, what is weak, what needs the user's eyes and ears.

## Leave out for now

Friendly survivors, dialogue, vehicles, base building beyond boards and repairs, bears, moose, thin ice, multiplayer.

## Progress

- [x] 0. Work already in progress committed
- [x] 1. Runs and saving
- [x] 2. Cold
- [x] 3. Health and first aid
- [x] 4. Senses
- [x] 5. Better people
- [x] 6. Zombies
- [x] 7. Home and opening
- [x] 8. Shelters and loot
- [x] 9. Survivors
- [x] 10. Sniper rifle
- [x] 11. Radio tower
- [x] 12. Balance and polish

## Decisions

Choices made along the way, newest last: what, why, and where to change it.

- **No wake-up scene.** The user asked for it to go after this plan was written, so runs start standing in the cabin and later
  stages do not test it. Where the plan says "wake up", read "start".
- **Random worlds.** The user asked for this directly too: no `seed` in the address means a new world every run. A seed in the
  address is kept, even after dying, since it was asked for by name.
- **Only one save**, plus `?slot=name` for tests. A save with anything wrong in it is dropped whole rather than half loaded.
- **Cold numbers.** A stormy night freezes him in about 5 minutes and kills in about 8; a still night takes 17 to freeze; a
  fire or stove brings him back in about one. All in `cold` in `src/config.ts`.
- **Only deep wounds bleed**, and not every time (`bleedFrom`, `bleedChance`). Bleeding out from full health takes 5 and a half minutes.
- **C is a switch**, not held. Running stands him up again.
- **Birds** were asked for by the user during this work: a small flock and two ravens. They hide at night and in storms, and
  fly up from people, falling trees and shots. Numbers under `birds` in `src/config.ts`.
- **Paint** covers people, wolves and packs. On trees, rocks and buildings at a bit under half strength (`paintWorld`), which looked better there than none or full. Strength is
  `paint` in `src/config.ts` and a slider under Atmosphere.
- **The player keeps his hood down**, with a low hat and a scarf over the nose, so his outline from behind stays as it was.
- **Noise and sight** numbers are all under `senses` in `src/config.ts`. Wolves do not use them yet.
- **Pistol**, asked for by the user during this work: on the cabin table with 21 rounds. Weaker than the shotgun but quieter,
  quick to draw, and it leaves a hand free for a torch. Numbers under `pistol` in `src/config.ts`.
- **Aim dot, jacket, beanie and headlamp**, asked for by the user during this work. The dot is black over bright ground and white
  over dark (`aimDot`). The player wears a waxed canvas jacket and a knitted beanie (`src/people/looks.ts`). The headlamp (**L**) is
  worn from the start, needs no battery, and gives you away in the dark (`headlamp`).
- **Zombies** kill with one clean axe blow to the head, but about one full swing in three glances off and only staggers them.
  Each bite costs 11.5% of health. Moving breaks a grip in under a second. Three are survivable with care, ten are not. All under
  `zombies` in `src/config.ts`. Wolves will turn on them if they come close.
- **Doors** hold one of the dead for about 22 seconds, a group for less; a window for about four. Boards add about 11 each.
- **The first evening:** the stove starts with two kindling in it and three more lie beside it. One slow zombie comes to the door
  after 150 seconds (`opening`), and only if the player is near home.
- **Boards** cost two kindling each, nailed up from inside with **B**. The door must be shut. Pulling one off with **G** gives one
  back. The same key and cost mends a damaged door. Numbers under `home`.
- **Sleep** (**Z** by the bunk) passes up to 8 hours in about 8 seconds. Cold, blood, the dead or moving wake him. `sleep`.
- **The chest** is only in the home cabin and has no limit. **Pockets** went from 2.5 to 4 kg: the first evening's finds filled
  them, leaving no room for the kindling the stove needs.
- **Food** (**V**) is never needed. It warms a little, then heals faster and chills slower for five minutes. `food`.
- **Fuel is kindling.** No lamp oil: nothing in the game would burn it.
- **Shelters:** 15 beyond home, at least 170 m apart, within 1 km of the start; about half the livable ones have people. The one
  nearest home that could be lived in always stands empty. `shelters` and `stock`. Checked over 24 seeds.
- **Map marks** appear within 45 m of a place (`shelters.chartedFrom`).
- **Test player:** `tools/bot.js` plays by pressing keys, much faster than real time, and is not part of the build.
- **Survivors:** a quarter carry shotguns, three in ten pistols, the rest axes. Everything under `survivors` in `src/config.ts`. By
  day they notice someone walking up at about 40 m and someone sneaking at about 20; at night, with their door shut, hardly at
  all. The first shot always comes at least 1.6 seconds after a shout. `harm` is how hard they hit.
- **They do not sleep in their bunks** or tend wounds. At night they kneel by the stove or stand about indoors.
- **What they drop:** the weapon, some of its rounds, and a bandage from the first of each household. A gun you already own gives
  its few rounds instead.
- **Killed survivors stay dead** after a reload, but their bodies are gone, as with zombies.
- **Rifle:** looks through the scope only in mouse look; in the follow camera it aims like the shotgun. Sights are set for 75 m.
  Checked to hit at 25, 75 and 150 m. Bullets go through one wall at 60% strength. `rifle` and `scope`.
- **Tower:** 420 to 850 m from the start, on the highest climbable ground. Over 60 seeds the tower, the lake and all three parts
  can be reached on foot. Numbers under `tower` and `rescue` in `src/config.ts`; story in `src/game/Signal.ts`.
- **Holding out:** 180 seconds, stopping if you go more than 22 m away. Fifteen of the dead come in six waves. A steady scripted
  player who arrives fresh wins unhurt, but one who walked there with the parts is worn down and short of rounds, and died there or
  soon after in two runs of three. Left as it is.
- **Rescue:** a plane to a frozen lake about 480 m from the tower, at 8 in the morning, at least 6 hours after the call, waiting
  3 hours. It comes once: miss it and that run cannot be won.
- **Hints:** a note at home says where the tower is, notes in empty shelters say roughly who has each part, and with the battery
  fitted you can listen at the set for a direction. Notes read are kept under the map.
- **Seeing through trees** was a bug: past 32 m the game skipped the trees in between, so lookouts saw through forest and the axe
  could not find near trees. Fixed in `World.chunksNear`.
- **Bites** from different hands are at least 0.8 s apart, and pulling free now shakes off everyone holding on and gives 1.6 s to get
  clear. Before, each had to be shaken off in turn. `biteGap`, `slips`.
- **Wolves** bite for 16% instead of 20%, come less often, and give up after about 80 seconds of getting nowhere. `wolves`.
- **Knots of the dead** start 240 m from home and are smaller. `knotsFrom`, `knot`.
- **The generator is warm** to stand by. Holding the tower at night used to end with everyone frozen. `tower.warms`.
- **The ground shader** works out its slope exactly instead of by comparing three samples: about 2 ms a frame, same look.
- **Near branches** fade out sooner, so a tree close to the lens no longer fills the picture.
- **Voices and birdsong** were as loud as gunshots; now they sit below the guns, howls and axe.

## Report, end of stage 12

**Whole runs.** A scripted player played 16 seeds with the final rules. It knows where things are, but only presses keys, and it is
a clumsy fighter. The middle run lasted 34 minutes (from 8 to 88). One was rescued, at 88 minutes; two more got all three parts to
the tower. Nine were ended by the dead, three by people, two by bleeding, one by cold. Rounds played while tuning gave two more
rescues, at 58 and 61 minutes. The same seed can go very differently from one run to the next.

**Speed.** Measured with drawing forced to finish, which reads a little high, at 2646 x 1505 on the user's Mac: about 16 ms a frame
in a quiet scene and 20 ms with 26 of the dead in view. At 1965 x 1118 the crowd takes 15 ms. The game lowers its sharpness by itself
to hold 60. Thinking takes under 1 ms.

**What works:** the whole story from the cabin to the plane; saving; every threat; the tower and siege.

**What is weak:** the first ten minutes can still end badly if he walks straight at armed people or into a knot of the dead; four of
the 16 runs ended before 15 minutes. The ground is still the dearest thing to draw.

**What needs the user's eyes and ears:**
- Every sound. Loudness was measured, but nobody has listened.
- Whether wolves, people and the siege feel fair by hand.
- The painted look on trees, rocks and buildings, and near branches fading, while moving.
- The view through the scope, and how the sway feels.
