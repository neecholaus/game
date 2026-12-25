# Blackfrost: third plan, "The Highway"

A new beginning. You are in your car on a dead highway, and it goes no further. Your family is somewhere beyond the trees. The guns
are in the trunk. Take everything, get off the road, and go through the woods to them.

This replaces only how a run **begins**. From the cabin on, the story in [PLAN-2.md](PLAN-2.md) carries on. Where the two differ, this
one wins.

## When to do it

Next: finish and commit the stage in hand, do this whole plan, then return to what is left of PLAN-2.md.

## Settled by the user

- A run starts along a highway, with his car.
- He is looking for his family, and knows he has to get out and go through the woods to reach them.
- **All the guns are in the trunk**, and he can grab everything out of it. That means the shotgun, pistol, rifle and machine gun, in
  a normal run and not only for testing. This replaces the guns being in the cabin and the rifle and machine gun being found.
- **The game should be fun and surprising.** When a choice is open, take the one a player would tell a friend about. Tension is part of
  the fun; waiting, tedium and unfair deaths are not.
- **A snowmobile can be found pretty quickly.**
- The code is to be cleaned up and made faster.
- Everything settled in PLAN-2.md that this does not touch still holds.
- **The pistol has a silencer**, always, so it draws little attention and can be used to stay hidden.
- **Clicking to shoot cancels reloading, and so does switching weapons.**
- **Molotov cocktails.**
- **A privacy blur over every face**, at little cost.

## Assumed (the user has not confirmed these; keep them easy to change in `src/config.ts`)

- He was on his way to meet them at their cabin in the woods, today's home cabin. The road is blocked, so he walks the last part.
- He arrives to find it turned over and them gone. That is the scene already built, so the search goes on from there as now.
- The run opens with him sitting in the car, in control at once. No cutscene: the user had the wake-up scene taken out.
- The cabin is 350 to 500 m from the car: about five minutes on foot, less if he runs.
- The first snowmobile stands beside the old track, about two minutes from the car, and he rides it the rest of the way if he likes.
- It is about an hour and a half before dark, so dusk falls while he is among the trees.
- Guns come loaded with a modest number of spare rounds. With every gun in hand from the start, **ammunition is what is scarce**.

## How to work

As in PLAN.md and PLAN-2.md: stages in order, playable after each, local commits on `main`, never push, commit only your own files,
numbers in `src/config.ts`, check in the browser, report only what was checked. Add to "Decisions" below as you go.

The user, on 24 December 2026: "i want the agent to keep working, try to do everything that doesn't need approval, commit as it goes so
that we can walk back if needed". So:

- **Keep going** from stage to stage, through this plan and then the rest of PLAN-2.md, without stopping to ask about taste or order. Choose,
  note it under "Decisions", and go on.
- **If something does need the user's approval,** write it under "Waiting for the user" below, leave it, and go on with what does not
  depend on it. Never work round a refused permission.
- **Commit small and often:** one idea to a commit, each one building and playable, with a message that says what changes for the player.
  Each surprise, each touch and each tidying step is its own commit, so any one can be undone alone.
- **Tag the end of each stage** locally, such as `plan3-stage-2`, so there is a known good place to go back to. To undo, use `git revert`;
  never rewrite history.

## Direct requests, before the stages

In this order. The user asked for each; the details are the side chat's suggestions unless "Decisions" says otherwise.

- [x] The silenced pistol: quiet, hardly any flash, no cry from someone who falls to one shot, and a shot to the head is enough for a person who has
  not noticed him. The band's own pistols stay loud.
- [x] A click, or a change of weapon, breaks off a reload. Rounds are never lost or doubled.
- [x] Molotovs: held and thrown like a flare. Two in the trunk, a few in shelters, and he can make one from a bottle, a bandage and fuel.
- [x] **Little tents in the woods** (the user, 24 December 2026: "Random little tents that can be found in the woods. With scattered loot and maybe a dead body.")
- [x] The face blur, for people and the dead but not animals, under 0.3 ms a frame with 45 in view.

## Stages

### 0. Clean and quick

Before the road, which will ask more of both the code and the machine. Nothing should play differently afterwards, except smoother.

**Speed.** Measure first, change second, measure again, and write both numbers down.

- Find the worst moments, not only the average: new land loading at full snowmobile speed, a crowd at the cabin, a long machine gun
  burst, a storm at night, a bonfire. Record the slowest frame in a hundred as well as the usual one.
- Likely places: the ground shader, shadows, memory made anew each frame, thinking done by things far off, and land built in one go.
  Go where the numbers point, not down this list.
- Check that nothing piles up over an hour's play or ten restarts: models, sounds, listeners, memory.
- Aim: 60 fps in each of those moments with sharpness no lower than now, and no single hitch over 50 ms while riding.

**Tidying.**

- `main.ts` has grown back to about 1,100 lines. Move out what is not wiring.
- Split what does several jobs: `Survivors.ts`, `Family.ts`, `Player.ts` and `Zombies.ts` are each over 500 lines. The dead, the band, the
  family and wolves should share one way of sensing, walking and being hit wherever they already do the same thing.
- Put `config.ts` into one file per subject behind the same `CONFIG`, so nothing else has to change.
- Remove settings, switches and code that nothing uses any more. Break up lines too long to read. Do not rewrite what works for its own sake.
- Small commits, one kind of change in each. After each, check the build, an existing save, and that `tools/bot.js` with one seed ends as before.

**Done when** the before and after numbers are in "Decisions", an old save still loads, and no file but data is over about 500 lines.

### 1. The road

- One two-lane highway, running roughly east to west through the forest south of the cabin. It bends with the land, stays on dry
  ground, goes round lakes, and never climbs steeply.
- **It is cut off at both ends**, so it cannot simply be followed away: a bridge down at the river on one side, and a packed jam or a
  slide of snow and trees on the other. Each should be plain from a distance.
- Snow over most of it, with dark strips of asphalt where the wind has swept it. Banks and ditches, guard rails, leaning power
  poles, a few signs. Trees stand back from it on both sides.
- **Wrecks:** 15 to 30 cars and a truck or a bus, in small groups, half buried, doors open, some burnt out. Two or three car shapes
  in several colours, drawn as instances like the trees. They block bullets, sight and walking, and the low ones can be vaulted.
- The road shows on the map.

How to build it:

- The road belongs in `WorldGen`, as a pure function of seed and position, like the rivers: a traced line, a levelled strip, and a
  `road` value in `Sample` that the ground shader, scatter and map can read.
- **Do not move the present start point.** Shelters, the tower, snowmobiles and the dead are all placed around `findSpawn()`. Keep it as
  the middle of the story, and add a separate place for the car. Then those worlds stay as they have been tested.
- Trace the road after the lakes and rivers. It must keep clear of every shelter and the tower.

**Done when** over 20 seeds the road is unbroken between its two ends, crosses no lake or shelter, and there is a walkable way from the
car to the cabin. It holds 60 fps looking along it.

### 2. The car

- His car stands out from the wrecks: whole, a clear colour, snow only starting to settle, headlights on, wipers stopped, driver's
  door towards the trees. It has run off the lane behind the blockage.
- The run starts in the driver's seat, seen from just behind his shoulder through the back of the car. One or two lines of thought say
  where he is going and why. **G** gets out.
- Small signs of the family inside: a child's seat, a drawing on the dashboard, a scarf like Ruth's.
- The engine will not start again: a few dry turns, and the lights dim a little each time. So the car is never a way out.
- He can sit in it again. It keeps wind and wet off and holds the dead off for a short while, windows breaking as they do at home.
- It is marked on the map, and stays as he left it.

**Done when** a run begins in the seat, control is there from the first second, and getting in, out, saving and reloading all work.

### 3. The trunk

This is what the user asked for, so make it the best moment of the opening.

- **G** at the back lifts the lid, with a small light inside. Everything lies there as real models, not a list: the four guns, their
  ammunition, the axe, the backpack, flares, a first aid kit, bandages, two molotovs, a tin or two, and a child's coat.
- **Tap G** to take what he is looking at. **Hold G to take everything**, one thing after another in about six seconds. Each has its own
  sound, and each gun goes to its place on his back or belt as it is taken. Letting go stops, and holding again carries on.
- The backpack goes first, so there is always room for all of it. Never make him leave something behind for lack of space.
- Taking everything must be plainly possible and right. The price is time: the lid creaks, the light shows, and things on the road start
  to stir.
- What he leaves stays there, and the trunk holds things as the chest at home does.
- **Rounds in a normal run**, besides what is loaded: about 10 shells, 21 pistol rounds, 6 rifle rounds and one spare box for the machine
  gun. The switch for testing (`start.armed`) keeps the present big piles, now in the trunk.

**Done when** everything can be taken by holding one key, one at a time, or in two visits, with nothing lost or doubled after a reload.

### 4. Getting off the road

- **The first minutes:** quiet for about a minute. Then one of the dead gets up between the cars, then a few more, from along the road and
  not from the trees. They give him a reason to go, not a fight he must win. Going early or late should both work.
- One wreck has a car alarm that goes off if it is shot or knocked. It draws the dead to itself, and can be used on purpose.
- **The way in:** a gap in the trees by the car, with a leaning mailbox and the start of an old track. A thought gives the direction, which
  the compass can follow: "The cabin is north of here, past the lake."
- **Through the woods:** the track comes and goes under the snow. Mark it lightly, with an old blaze on a tree, a fence post or a child's
  mitten, so someone watching finds the way and someone rushing may lose it.
- **The snowmobile:** always one beside the track, 150 to 250 m from the car, nose out of a drift, with its rider's tracks leading off and not
  coming back. It runs, with about a quarter of a tank, and starts within two pulls. It is seen from the track by day or dusk without a
  search. Take over the job of the "first" machine in `src/vehicles/Garage.ts`, so the total stays the same.
- Starting it is loud, so the dead behind him come on. That should make the first ride a getaway. Leave a gap in the trees wide enough for it,
  one good bank to jump, and a few of the dead to scatter. Walking on quietly must stay a fair choice.
- Two or three small things on the way, chosen by the seed: a body with a few rounds, a hunting blind, wolves heard but not seen, a lone
  one of the dead stuck in a fence.
- The mood should turn from open and exposed to close and dark, with the light going as he walks.

**Done when** the scripted player walks from the car to the cabin in 20 seeds, and at least 17 of them get there alive.

### 5. The cabin, and what follows

- The cabin keeps its turned-over look, the tracks leading off and the note. Take out the guns and what else now comes from the trunk, but
  keep the kindling, the stove, the chest and the sled.
- Reaching it is the turn in the story: they were here, and somebody took them. From there it is home, and counts as home from then on.
- What was timed from the start of a run now waits until he first steps inside: the visitor at the door (`opening`), and the first wolf pack.
- Keep the land gentle around the car and along the way as well as around home.
- **Shelters:** put ammunition, kits, fuel or parts where the rifle and the machine gun used to lie. Boxes for the machine gun stay
  rare, one or two in a world. A lookout still carries his own rifle.
- Raise the save version, since the beginning is a different one.

**Done when** the whole story, from the car to the plane, can be played on one seed without anything assuming he began at home.

### 6. Touches

Ideas from the side chat, which the user asked for but has not looked through one by one. They come after the opening works, each is
small, and each can be dropped alone. Best first.

- **The car radio.** In the seat, a key turns the dial: static, a scrap of music, then a calm voice asking whoever hears it how many of
  them there are. The same voice answers at the tower much later. Nothing points it out.
- **Her last message.** Ruth's voicemail on a phone at 4%, shown as a few written lines. It can be played again from the pack until
  the phone dies some minutes later. It names the lake and the old track, so it is also the first directions.
- **Something of theirs.** Ada's drawing and Tom's toy lie in the car, Ruth's scarf in the trunk. They weigh nothing. Given back when
  he frees them, each earns a short moment and does some good: the child is calmer, keeps closer, and does not bolt at the first scare.
- **Headlights.** They light the road, and draw the dead to the car. He can switch them off and work at the trunk in the gloom, or leave
  them on as a lure while he slips into the trees.
- **The horn.** Pressed, it calls the dead. Wedged down with a log or a tin, it goes on for a minute or two after he has gone, and
  empties the road ahead of him or the woods behind.
- **The long trailer.** A jackknifed truck with its back doors ajar. Pitch dark, one way in, something moving at the far end, and a good
  find behind it. Never needed, always tempting.
- **What happened here.** Four or five small scenes among the wrecks, told by objects alone: a wedding car, a ring of cases round a dead
  fire, a dog lead tied to a rail, one car facing the other way. No notes, no dead children.
- **Seen from the air.** In the ending, the plane banks over the road, and his car is there below, very small, lights long since out.

**Done when** each one kept has been seen working, and the opening is no longer or more crowded for someone who ignores them all.

### 7. Surprises

Things a player does not see coming, and does not see every time. The seed deals about **four from this list to each run**, spread out, at
most one in any ten minutes, and never two runs in a row alike. Keep them in one place, one small file each, so adding another is easy.

- **The frozen lake wakes.** Shapes under the ice turn to follow him as he crosses. If he runs or fires, they start to break through.
- **Someone else's fight.** Shots and flares over a hill: the band against a crowd of the dead. Watch, slip by, help one side lose, or wait
  and pick over what is left.
- **The bus.** On its side, windows black with frost, quite still. Knock or shoot near it, and it is full.
- **Avalanche.** In steep country a gunshot can bring the slope down. It buries whatever is under it, him included if he does not ride hard.
- **The generator.** A dark cabin has a switch that works. Every light comes on, with a string of coloured bulbs outside and a record
  playing. Lovely, warm, and seen for a kilometre.
- **Stolen ride.** One of the band makes off on a snowmobile, his own or yours, and there is a chase to be had. Never his only one while he is
  far from anywhere.
- **Fireworks.** A crate in a shed. The best lure in the game, and it can go off by accident.
- **The dog.** A sled dog tied outside an empty shelter. Freed, it follows, growls at the dead before he can hear them, and can warm him at
  night. It never dies: badly hurt, it runs home. At most one, and not in every run.
- **The one that waits.** One of the dead that keeps still while he looks at it, and is nearer each time he looks back.
- **Wrong footprints.** After a night's snow, a single set of tracks leads to the cabin window, stops, and does not lead away.

Rules: each can be survived by someone who keeps his head, each gives something back, and none needs words on screen to be understood.
Make the first five, see how they play, then the rest.

**Done when** each has been set off on purpose and by chance, and five runs in a row on new seeds each held something different.

### 8. Check and report

- **Testing, settled by the user (24 December 2026):** test only the new part, and a little just before and after it. No whole-game runs with the scripted player. `tools/bot.js` knows the new beginning; five short runs were played before this was settled.
- Set the ammunition so that all four guns matter but none can be fired freely: the scripted player should run short of something in most runs.
- Measure the speed on the road with everything in view, and in the woods at dusk.
- Update README.md, TASKS.md and the opening lines of PLAN-2.md. In PLAN-2.md, the stage "No two runs alike" now varies the road, not the cabin.
- Report what works, what is weak, and what needs the user's eyes and ears.

## Leave out for now

Driving the car, other cars that run, towns along the road, a second road, looting every wreck.

## Progress

- [x] 0. Clean and quick
- [x] 1. The road
- [x] 2. The car
- [x] 3. The trunk
- [x] 4. Getting off the road
- [x] 5. The cabin, and what follows
- [x] 6. Touches
- [x] 7. Surprises (the first five)
- [x] 8. Check and report

## Waiting for the user

Nothing yet.

## Decisions

Choices made along the way, newest last: what, why, and where to change it.

- **The silencer** is always on and has no key. A shot carries 18 m (`senses.noise.pistol`); the band's plain pistols still carry 130 (`pistolBare`).
  With six of the dead 14 to 44 m off, a quiet shot dropped the nearest and roused none of the rest; an unsilenced one roused them all. With two guards, the
  second took no notice in six tries out of six, unless he turned and saw the body: then he goes to look (`survivors.findsBody`).
- **One shot to the head** is enough for anyone living out there who is not yet fighting (`survivors.unawares`), with any gun.
- **Reloads:** a new click stops the loading and raises the gun, and the next fires what is in it (at once, if he is aiming). If it is empty, the shotgun and rifle fire the first round to go in; a
  magazine carries on, since there is nothing to fire. Changing weapon or taking out a flare stops it at once. A quick tap now always fires, even if the
  button is up before the gun is. Rounds were counted for all four guns, empty and part full, early, halfway and late: none lost or doubled.
- **Molotovs** are on key 7 and work like flares: click to light, click to throw. Lit and held for nine seconds, or if he is hurt, it goes off at his feet.
  Fire spreads a little down a slope, burns about fifteen seconds, lights trees it touches and eats at doors and boards without spreading indoors. The dead
  walk through it and keep coming until they drop (about four seconds alight); people and wolves run. Family never catch light, and keep out of it. Two at the
  start for now, eight while `start.armed` is on. Numbers under `molotov` in `src/config.ts`. Three fires with nine alight added about 0.4 ms a frame.
- **Tents:** 26 in a world, always among spruces, with one within 150 m of the start. Three in ten have come down under the snow. Each has a dead campfire and
  two to four things lying about it, and half have a body. Three bodies in ten are only frozen, and get up if something loud happens close by. They are placed
  from a random stream of their own, so shelters and the tower stay where they were. Numbers under `tents` in `src/config.ts`; the finds in `src/world/tents.ts`.
- **The face blur** needs no list of faces: the front of every head writes a mark into the picture's unused alpha, and the last pass smears only where it finds one.
  Whatever stands in front stays sharp. With 45 of the dead in view the difference was smaller than the noise between runs. `faceBlur` in `src/config.ts` (0 is
  off), and a slider in the tuning panel. Not looked at yet: a severed head from the front, and through the scope.
- **Clean and quick, measured** (seed s3, 2646×1505, quiet computer, usual frame): with 45 of the dead in view 29 ms before and 25 to 27 after; with nobody
  about, 19 both before and after. At sharpness 1.55 the empty scene takes 17 ms, at 1.25 with 26 dead 16.6, at 0.9 with 45 dead 14.3 (it was 16.8). Riding speed
  over fresh land, a night snowstorm and three fires had no frame over 29 ms, and thinking takes about half a millisecond. So the picture itself is the cost, not hitches.
- **What helped:** a middle grade of body from 7 m, and plainer ones from 14 m. Triangles smaller than a pixel were the waste. The scope still brings up the fine ones.
- **What piled up:** every new run left about 200 models on the graphics card. Twelve runs in a row now hold steady.
- **Tidied:** settings are one file per subject in `src/config/`, and `main.ts` is 940 lines instead of 1,120, with aiming, sounds, storms and stance in `src/game/`.
  **Not done:** `main.ts`, `Survivors.ts`, `Family.ts`, `Player.ts` and `Zombies.ts` are still over 500 lines. Split each when a later stage has to change it.
- **The road** keeps to the edge of the trees, 170 to 350 m south of the old start, so the cabin is 190 to 380 m from it on foot. That is nearer than the
  350 to 500 m assumed, because the coast is close behind it. It is found by trying every line across a strip of land and keeping the cheapest: level, dry, slow to turn.
  Checked in 20 worlds: unbroken, dry, no building within 40 m, a way through to the cabin in each, 15 to 28 vehicles. 14 to 16 ms a frame looking along it at sharpness 1.25.
- **The slide** is a heap 6 m high with whole trees leaning and lying in it. The bridge has dropped a length of deck on the ice, so the river can still be crossed there.
- **The car** is a red estate, so the back is one open space with everything in view. It always faces east, so his own door is on the side of the trees.
  G gets in and out, W tries the engine (six tries, then only a click), L is the lights. His own lamp and the car's share one light, so only one shines on the ground at a time.
- **In the car** he cannot shoot. The dead cannot see him through it, but once they know, they beat on the glass: four of them got through in about ten seconds.
- **The trunk** has 16 things in it. Holding G empties it in 6.0 seconds, into 8.6 of the 20 kg the pack holds. The camera leans in over his shoulder while it is open. Empty, it holds things like the chest at home.
- **The start** is half past five, an hour and a half before dark. The words about the stove and the empty cabin now wait until he first walks in, and so does the visitor at the door.
- **Saves from before the car** still load. The car stands on the road with its trunk full, since the guns used to be in the cabin.
- **The first minutes:** five of the dead lie on the road 24 to 70 m from the car. The first gets up after 60 seconds and one more every 13. A shot or the
  alarm wakes them sooner. Someone who stands about on the road for a minute and a half without fighting is caught; going early or late both work.
- **The alarm** is in the nearest whole sedan. A shot, or running into it, sets it off for 30 seconds, and it has three bouts in it. A red light winks on its
  dashboard beforehand.
- **The old track** runs 200 to 410 m, found as the easiest way on foot, so it goes round water and steep ground. Posts, blazed trunks and one with a child's
  red mitten stand every 20 to 36 m, and between them the family's half-filled prints come and go.
- **The first snowmobile** stands beside it, 140 to 220 m from the car, with a quarter of a tank. It starts within two pulls. Four of the dead come up behind,
  three stand in the way, and there is a bank to jump 34 m on. On foot, quietly, none of that happens.
- **Checked:** a scripted walk from the car to the cabin in 20 worlds. All were alive. Three stopped short because the track ran into the cabin wall, which is
  fixed. One ride took 18 seconds. He ran all the way with nothing to fight, so a slower player will have a harder time than this shows.
- **From the cabin on:** the visitor at the door and the first wolf pack are timed from the first time he steps inside. The rifle and the machine gun no longer lie in
  shelters: a kit and fuel are there instead, with one or two boxes for the machine gun in a world. A lookout still has his own rifle.
- **The save version was not raised.** Raising it would delete the run the user has saved now, and older saves load without trouble.
- **The child's coat** goes on Ada or Tom, whichever he reaches first, and keeps out more than half the cold.
- **Touches kept:** all eight, some smaller than written. In the seat, T is the radio (static, a scrap of a waltz, the voice, then nothing), E her message, H the horn,
  and X takes the children's things. Pressing H again wedges it with a tin for 75 seconds; the tin can be pulled out and kept.
- **Her message** plays only in the car, and the phone dies ten minutes in. Hearing it again from the pack would have needed a new kind of thing to carry.
- **The scarf** is not in the trunk, because Ruth's scarf is already one of the things found on the way to her. Ada's picture and Tom's bear are in the car.
  Given back, they let danger come nearly twice as near before the child bolts.
- **Headlights** draw the dead from 46 m in the dark, but not while he sits there, or getting ready in the seat would be a trap.
- **The trailer** stands 60 to 130 m along the road. One of the dead lies at the far end and gets up when he is halfway in. Fuel, a kit, eight shells and a box for the
  machine gun are behind it.
- **What happened here** is three scenes: a ring of suitcases round a dead fire, a dog's lead on a post by the bus or nearby, a sedan done up for a wedding. The car facing the
  other way was left out, as the wrecks already face both ways.
- **Surprises:** the first five are made: the frozen lake, someone else's fight, the full bus, the avalanche and the generator. Each run is dealt four of the five, so for now
  two runs in a row often share most of them; that gets better with each one added. The other five wait until the user has seen how these play.
- **The lake:** seven shapes gather under him and keep pace. Two shots, or running for a dozen steps, bring them up through the ice one by one.
- **The bus** is the one by the car, upright and not on its side. A shot within 17 m wakes it, then he has about four seconds before eight of them come out of the back,
  one every two seconds. They leave a few rounds and bandages behind.
- **The avalanche** needs a slope of about 20 m in 50 and an unsilenced gun. It takes half his health if it reaches him, and everything else in its path is killed.
- **The generator** runs five minutes. It heats the cabin, and the dead come to it from 170 m. Which cabin is one of the four nearest empty ones.
- **Setting one off for a look:** in the browser console while developing, `blackfrost.surprises.only('bus')` (or `ice`, `fight`, `avalanche`, `generator`).
- **Stage 8:** ended early at the user's wish. In five runs of up to 15 minutes he was home in 131 to 179 seconds, two died before 9 minutes, and the shotgun was dry by about minute 10 in the three that lasted,
  so the rounds in the trunk stay as they are. The scripted player never uses the machine gun, so its 160 rounds are untested. Speeds are at the end of PLAN-2.md.
