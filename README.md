# Blackfrost

A small survival game set in a frozen, procedurally generated Alaska. Built with Three.js, TypeScript and Vite.

    npm install
    npm run dev

Open http://localhost:5173 and choose New Game. Every game gets a new random world; add `?seed=anything` to choose the first one.
A game is one sitting of about half an hour. The game you are in is kept in the browser, so after closing or reloading
the page **Continue** on the main menu picks it up. There is only ever the one: a new game replaces it, and dying or getting home clears it.

| Key | Action |
| --- | --- |
| WASD / arrows | Move, relative to the camera |
| Shift | Run, gun raised or not; aim is a little off while he does |
| 1 to 9 | Take out or put away what you carry. To start with: 1 axe, 2 shotgun, 3 pistol, 4 AR-15, 5 flares, 6 machine gun, 7 molotovs. To change them, open your inventory and click a number, then press the new one, or drag one thing onto another. Your choice is kept between runs |
| Tab, held | The weapon wheel: move the mouse towards something, or turn its wheel, and let go. Time slows meanwhile |
| 5 | Bring out a flare. Click to light it, and click again to throw it where you look. 5 puts an unlit one away, and so does picking a weapon. With one burning, the axe or pistol comes out in his other hand, and a gun that needs both hands makes him drop it, still lit, where he stands. The dead go to a thrown one, and wolves keep off. Shift and 5 takes it in his left hand and keeps the axe or pistol in his right: the first click lights it, later ones use the weapon, and 5 then makes the next click throw it |
| 7 | Bring out a molotov: click to light it, click again to throw. Do not hold a lit one for long, or get hit with it in your hand. Whoever it catches burns, and the dead keep coming while they do. In the inventory, empty bottles, bandages and a can of fuel make up to three more |
| Click, or hold the left button | Swing the axe, or fire the gun in hand; the machine gun keeps going while it is held, and the silenced AR-15 fires once a click. A full axe blow needs you standing still; on the move it is quick and weak |
| Click with a gun | The first click raises it, and the next one fires. It comes down again after a moment |
| Right click, held | Zoom in close, or raise and aim a gun, so that the first click fires |
| Esc | Pause and free the mouse |
| Space | Vault a log, rock or stump in front of you, or hop if there is nothing there. At the edge of a drop, jump off it. He steps off low ledges by himself, stops at high ones at a walk, and goes over at a run; moving when he lands, he rolls, which hurts less |
| E | Build a fire from two kindling, or light or feed the one beside you |
| R | Load the gun in hand: shells one at a time, or a whole pistol magazine or machine gun box. A click, or changing weapon, breaks off a reload |
| T | Light a kindling at a fire to carry as a torch, or put it out. One hand means weak swings only |
| L | Headlamp on or off. In the dark, whoever it shines on sees you from far off, and keeping low hides you much less |
| G | Take what the prompt names. Log rounds are carried in both arms, so no running or swinging |
| G at the sled | Pull it, take a log off, or put on the round you are carrying |
| G at a snowmobile | Get on, and off again. W pulls the cord until it starts, then drives; S brakes and backs up; A and D steer. Space shifts up, twice shifts down |
| E at a snowmobile | Fill the tank from a can, or fit a spark plug |
| G at the crate | Open it, then take one thing, or hold to take everything |
| G inside the lab | Call the helicopter, once you have found the team |
| C | Sneak, bent low. Running stands you up again |
| H | Treat wounds with the best thing you have. Stand still: moving or being hit stops it, and nothing is used up |
| X | Put down what you are carrying, or let go of the sled |
| G at a door | Open or close it |
| E at a stove | Light it or add wood. It needs kindling to start, then takes logs |
| Walk into a round | Tip it over and roll it along. It runs away on its own down a slope |
| I, or tap Tab | Open or close your inventory |
| Mouse | Look around; he faces the way the camera does. Esc frees the cursor |
| Q | Look over the other shoulder. Turning the view across him does it too, except while aiming |
| Scroll | Zoom |
| M | Map, with the lab marked in gold |
| N | Sound on or off |
| ` | Tuning panel |

Contact with a remote research lab was lost four days ago. A helicopter comes over a clearing in whatever weather there is. A crate
with every weapon goes out first, and you jump after it. The lab is somewhere new each time, a kilometre or so from where you land: the yellow line on the
compass points to it, the white one north. Find whoever is left, call the helicopter back, hold out until it lands, and get everyone aboard.

**While the game is being built** the crate holds big piles of ammunition. For fewer, set `start.armed` to `false` in
`src/config/him.ts`; `?armed` in the address then turns it on again.

## Where things live

| To change | Edit |
| --- | --- |
| The jump, crate, lab, waves and pickup: every number | `src/config/mission.ts` |
| The main menu, and what is on it | `src/ui/MainMenu.ts`, `mainMenu` in `src/main.ts`; `.main-menu` in `src/ui/style.css`, its paint and wear in `src/ui/brush.ts` |
| The clearing behind the menu, and watching the helicopter come over, the crate and the jump | `glade` and `pass` in `src/config/mission.ts`, `src/game/Drop.ts`; how things fall in `src/core/Fall.ts` |
| The far country seen on the flight home | `vista` in `src/config/mission.ts`, `src/world/Vista.ts` |
| What is kept of a game across page loads, and how often | `save` in `src/main.ts`, `src/game/Save.ts`, `saveEvery` in `src/config/mission.ts` |
| What the weather is when a game begins | `skies` in `src/config/mission.ts` |
| Sound, mouse, outfit and fullscreen settings, and the list of keys, in both menus | `src/ui/options.ts`, `src/core/fullscreen.ts` |
| Trees in autumn leaf: height, crown, colours | `LEAFY` in `src/world/props/trees.ts` |
| The ride in, the fall, the camera on the way | `src/game/Drop.ts` |
| Getting into the helicopter: his moves, and where it is seen from | `HOP` and `begin` in `src/game/Boarding.ts`, `boards` under `drop` in `src/config/mission.ts`; `tools/homeward.js` |
| The flight home and the blue line of the way he went | `route` under `drop` in `src/config/mission.ts`, `src/game/{Homeward,Trail}.ts`, `src/render/RouteLine.ts`; `tools/homeward.js` |
| Waves of the dead while waiting for the helicopter | `waves` and `comes` under `lab` in `src/config/mission.ts` |
| The helicopter: how it looks, moves and sounds | `src/world/helicopterModel.ts`, `src/world/Helicopter.ts`, `src/audio/RotorBed.ts` |
| The crate, and what is packed in it | `src/world/Crate.ts`, `PACKED` in `src/car/Trunk.ts` |
| The mission from landing to flying home | `src/game/Mission.ts` |
| What happened at the lab: what the team says, and the endings | `src/game/stories.ts` |
| The team: names, how they run and sit; their clothes | `src/game/Team.ts`, `RESEARCHERS` in `src/people/looks.ts` |
| Where the lab may stand | `src/world/labSite.ts` |
| The lab: rooms and walls; benches, mast, tanks | `LAB` in `src/world/shelters/layout.ts`, `src/world/labModel.ts` |
| The compass: white for north, yellow for the lab, and how long it stays large at the start | `src/ui/Compass.ts`, `.compass` in `src/ui/style.css`, `teaches` in `src/config/mission.ts` |
| The kill counter | `src/ui/KillCount.ts`, `.kills` in `src/ui/style.css`; what counts is `onKill` in `src/creatures/Zombies.ts` |
| The end screen | `src/ui/EndScreen.ts` |
| Any number: speeds, camera, density, world size | `src/config/` |
| How much one world differs from the next: rivers, lakes, ridges, where things gather | `lay` in `src/config/land.ts`; `tools/lay.js` draws many worlds side by side |
| How far off trees and the rest change to simpler models, and how gradually | `detail` in `src/config/land.ts`, `src/world/props/PropRenderer.ts`; `tools/nearing.js` |
| Shape of the land, rivers, lakes, sea | `src/world/WorldGen.ts` |
| What grows where, snow depth | `src/world/biomes.ts` |
| Add or resize a tree, rock or plant | `src/world/props/catalog.ts` |
| How snow, rock and ice look | `src/world/terrainMaterial.ts` |
| Who wears what, and in which colours | `src/people/looks.ts` |
| The coats, hats, boots and builds to choose from | `src/people/wardrobe.ts` |
| The highway: its line, the bridge and the slide | `road` in `src/config/land.ts`, `src/world/Road.ts` |
| The wrecks, rails, poles and signs along it | `src/world/wrecks.ts`, `src/world/props/{vehicles,roadside}.ts` |
| The old track to the cabin and all that stands or lies along it | `src/world/Track.ts`, `track` in `src/config/land.ts` |
| The car alarm | `src/world/Alarm.ts` |
| The radio and the horn | `src/car/Dashboard.ts` |
| The long trailer; the small scenes among the wrecks | `src/world/Trailer.ts`, `jackknife` and `scenes` in `src/world/wrecks.ts` |
| The crashed plane: where it may come down, what is in it, its light and its wolves | `src/world/landmarks.ts`, `src/world/props/aircraft.ts`, `landmarks` in `src/config/land.ts` |
| Colours the shelters are painted | `PAINTS` in `src/world/shelters/layout.ts`; the village's huts in the same file |
| The fishing village and its bell | `placeVillage` in `src/world/landmarks.ts`, `src/world/props/harbour.ts`, `landmarks` in `src/config/land.ts` |
| The mine: its shape, finds and who waits in it | `MINE` and `placeMine` in `src/world/landmarks.ts`, `src/world/Mine.ts` |
| Loading: how he turns and holds the gun, where old magazines go and how many stay | `loading` and `magazines` in `src/config/weapons.ts`; when each thing happens is `LOADING` in `src/gear/SelfLoader.ts` |
| Wandering hordes: how many, how big, how near they start | `hordes` in `src/config/creatures.ts`, `src/creatures/Hordes.ts` |
| What the dead do to him: bites, rakes of the hand, how often | `bite`, `claw` and those after them in `zombies`, `src/config/creatures.ts` |
| The herd: how many, when it sets off, how near home it passes, what turns it | `herd` in `src/config/creatures.ts`, `src/creatures/Herd.ts` |
| Deer and elk: how many, how near they let him, how they run | `grazers` in `src/config/creatures.ts`, `src/creatures/Grazers.ts` |
| What deer and elk look like | `LOOKS`, `ANTLERS` and `shapes` in `src/creatures/deerModel.ts`; fur is in `src/creatures/fur.ts` |
| Falls: odds of a blow knocking the dead over, tripping, how far a body slides | `falls` in `src/config/him.ts`, `src/people/Ragdoll.ts` |
| Dodging and rolling | `dodge` in `src/config/him.ts`, `src/player/Dodge.ts`; how it looks is `dip`, `ball` and `goOver` in `src/player/Animator.ts` |
| Being lunged at, held, thrown and kicked off: timing, strength, what a tap is worth | `grapple` in `src/config/him.ts`, `lunges` to `breakFree` in `src/config/creatures.ts`; `src/game/grapple.ts`; how the throw goes in `src/combat/Throw.ts`, how he looks doing it under `wrestle` and `thrown` in `src/player/Animator.ts` |
| Controller: which button does what | `KEYS`, `TWICE` and `RIDING` in `src/core/Pad.ts`; dead zone, turning speed and slowing on a target under `pad` in `src/config/him.ts`; menus in `src/ui/PadMenu.ts`; its list of controls in `src/ui/options.ts` |
| Freezes the first time something is seen: what is made ready while the page loads | `src/game/samples.ts`; how, in `src/render/Readied.ts` |
| Stamina: how long he can run, how fast it comes back, what things cost | `stamina` in `src/config/him.ts`, `src/player/Stamina.ts` |
| Speed against looks: how near things are drawn in full | `detail` in `src/config/land.ts`, `furTo` in `src/config/creatures.ts`, `smoothing` and `maxPixelRatio` under `render` in `src/config/picture.ts` |
| Timing a frame | `tools/costs.js`, `tools/spots.js` |
| Cliffs and great boulders: how many, how high, what a fall costs | `crags` in `src/config/land.ts` (`enabled: false` takes them away), `src/world/crags.ts` |
| Which number brings out what, to begin with | `src/gear/Keys.ts` |
| Weapon wheel: how long to hold, how much time slows | `wheel` in `src/config/him.ts`, `src/ui/WeaponWheel.ts` |
| Weapon wheel: its painted look | `paint` in `src/ui/WeaponWheel.ts`, strokes and stains in `src/ui/brush.ts`, `.wheel` in `src/ui/style.css` |
| Number dial: how many show above and below | `DIAL` in `src/ui/WeaponBar.ts` |
| Pause menu | `src/ui/PauseMenu.ts` |
| Vaulting: what he does over each kind of thing | `src/player/vault.ts`, `vault` lines under `player` in `src/config/him.ts` |
| Jumping off ledges and cliffs: how high he steps off, when he rolls, stumbles or tumbles | `drops` in `src/config/him.ts`, `overEdge`, `fly` and `touchDown` in `src/player/Player.ts` |
| Gullies | `gully` lines under `crags` in `src/config/land.ts`, `src/world/crags.ts` |
| Natural jumps for the snowmobile | `leaps` in `src/config/land.ts`, `src/world/leaps.ts` |
| Hands out of the ground: how often, where, how slowly it comes up, whether it ever holds on (`holds`) | `underfoot` in `src/config/land.ts`, the stumble is `lurchSeconds` and `lurchPace` in `src/config/him.ts`, `src/surprises/Underfoot.ts`; how it looks, `src/creatures/buried.ts` |
| Surprises: which there are, and how many a run is dealt | `LIST` in `src/surprises/Surprises.ts`, one file each beside it, `surprises` in `src/config/land.ts` |
| The abandoned car: how it looks, the seat, the lamps, the battery | `src/car/{carModel,Car}.ts`, `car` in `src/config/land.ts` |
| What is in its trunk (`FEW`), and in what order things come out | `PACKED` in `src/car/Trunk.ts`, `src/car/unpacking.ts` |
| The faces of the dead: what flesh is left on each skull, blood, teeth | `FACES` in `src/people/deadFaces.ts`; skin is painted in `deadSkin.ts`, who wears which is `DEAD` in `looks.ts` beside it; `tools/faces.js` |
| The blur over the faces of the living | `faceBlur` in `src/config/`, `src/render/faceBlur.ts` |
| The painted look | `src/render/paint.ts`, `paint` (people, wolves) and `paintWorld` (trees, rocks, buildings) in `src/config/` |
| Test tools | `tools/bot.js`, `tools/speed.js`, `tools/crowd.js`, `tools/hunt.js` (what a chase costs, and any frame that hangs), `tools/grab.js` (being lunged at, held and throwing one), `tools/pad.js` (a pretend controller), `tools/stalls.js` (catches freezes and says what caused them), `tools/firsts.js` (brings in new things one by one), `tools/roam.js` (has him run about by himself), `tools/horde.js` (a horde after him, and where the time goes), `tools/trek.js` (across the map), `tools/start.js` (from an open page, `cold` or not), `tools/woods.js` (what each kind of tree costs), `tools/slip.js`, `tools/ride.js`, `tools/drop.js` (the way in), `tools/keep.js` (a game is the same after a reload), `tools/pack.js` (the dead following each other, and running him down), `tools/swing.js` (the axe on the move), `tools/fence.js` (the dead getting over things), `tools/lab.js` (the lab and the pickup), `tools/trees.js` (how the trees look and what they cost), `tools/menu.js` (the menu in every weather, and the arrival), `tools/chop.js`, `tools/gait.js`; each says how to use it at the top |
| How far noise carries and how well you are seen | `senses` in `src/config/`, `src/world/Senses.ts`; the tuning panel can draw it |
| Walk, run and idle motion | `src/player/Animator.ts` |
| Axe swing poses and timing | `src/player/AxeSwing.ts` |
| Add a weapon or tool, swap a model, where it hangs on his back | `src/gear/gear.ts` |
| How the axe and guns look | `src/gear/axe.ts`, `src/gear/shotgunModel.ts`, `src/gear/pistolModel.ts` |
| How each is held, aimed and loaded | `src/gear/holds.ts` |
| Gun numbers: rounds, spread, damage, timing | `shotgun` and `pistol` in `src/config/` |
| Add a gun: its ammunition, sounds and workings | `src/gear/firearms.ts`, `src/gear/Repeater.ts`, `src/gear/SelfLoader.ts` |
| What a shot hits, muzzle flash, smoke | `src/combat/Ballistics.ts`, `src/combat/Gunfire.ts` |
| Blood | `blood` in `src/config/`, `src/render/Blood.ts` |
| The zoom, and the view along the gun | `camera` in `src/config/` (`aim...`, `sights`) |
| How close the camera stands outdoors, and how far to one side | `startDistance` and `beside` under `camera` in `src/config/` |
| How much ammunition the crate holds | `start` and `startAmmo` in `src/config/` |
| What the other shelters hold, and which guns are where | `stock` in `src/config/`, `src/world/shelters/stock.ts` |
| Snowmobiles: speed, gears, grip, fuel, crashes, how many there are | `snowmobile` in `src/config/`; driving in `src/vehicles/Snowmobile.ts`, finding, riding and saving in `src/vehicles/Garage.ts`, looks in `src/vehicles/snowmobileModel.ts`, sound in `src/audio/EngineBed.ts` |
| How many of the dead there are, and where | `zombies` in `src/config/` (`farOut`, `roundPeople`, `most`, `knot`) |
| The sled: weight, glide, how many logs | `sled` in `src/config/`, `src/world/Sled.ts` |
| Items, their weight, what can be stowed | `src/items/items.ts` |
| Hits to fell a tree and what it gives | `src/world/Woodcutting.ts` |
| Fires: fuel, light, what frightens wolves | `fire` in `src/config/`, `src/world/Fires.ts` |
| Tents in the woods: how many, what lies about, bodies | `tents` in `src/config/`, `src/world/tents.ts`; looks in `src/world/props/tent.ts` |
| How many shelters, and how far apart | `shelters` in `src/config/` |
| Cabin size, door, windows, furniture positions | `src/world/shelters/layout.ts` |
| How the cabin and stove look | `src/world/shelters/cabinModel.ts` |
| Light through doors and windows | `src/render/shelterLight.ts` |
| Over-the-shoulder camera indoors | `camera.indoors` in `src/config/` |
| Stove burn time and glow | `stove` in `src/config/` |
| Rolling rounds: push speed, grip, top speed | `rolling` in `src/config/`, `src/world/Rolling.ts` |
| Trees catching fire | `wildfire` in `src/config/`, `src/world/Wildfire.ts` |
| How flames and embers look | `src/render/flame.ts`, `src/render/embers.ts` |
| Woodpiles at each stage of a fire | `buildCampfire` in `src/world/props/wood.ts` |
| The torch | `src/items/Torch.ts` |
| Molotovs: throwing, burning ground, people alight | `molotov` in `src/config/`, `src/items/Molotovs.ts`, `src/world/Spills.ts`, `src/combat/Alight.ts` |
| The pistol's silencer, and how loud it is without | `pistol` and `pistolBare` in `src/config/` |
| Flares | `src/items/Flares.ts`, `flare` in `src/config/` |
| Recorded zombie voices | `src/audio/voices` (drop files in; see its README) |
| The dead: how many, how fast, how many run and scream (`fast`, `run`), how they wander (`pauses`, `strays`), how well they see and hear (`eyes`, `ears`, `spots`), how they hunt (`cutsOff`, `fansOut`, `presses`), getting over fences (`climbs`, `haulsIn`; poses in `src/creatures/haul.ts`), how readily they follow each other (`follows`, `followsAfter`), how hard they bite | `zombies` in `src/config/`, `src/creatures/Zombies.ts` |
| Their jackets' colours | `JACKETS` in `src/people/looks.ts` |
| How the dead move | `src/creatures/ZombieAnimator.ts` |
| How long doors, windows and boards hold | `home` in `src/config/` |
| Finding a way on foot, round and into buildings | `src/creatures/Walker.ts`, `way` in `src/world/shelters/Shelters.ts` |
| Boarding up, the chest, sleeping | `src/game/Homestead.ts`, `src/game/Rest.ts` |
| Who lives in each shelter and what is there | `src/world/shelters/stock.ts` |
| People in other shelters | `src/creatures/Survivors.ts`, `survivors` in `src/config/` |
| AR-15 | `ar15` in `src/config/weapons.ts`, `src/gear/ar15Model.ts` |
| Radio tower | `src/world/Tower.ts`, `tower` in `src/config/` |
| What counts as something that can be hit | `src/combat/Foes.ts` |
| The headlamp | `headlamp` in `src/config/`, `src/items/Headlamp.ts` |
| The jacket's seams, wax and the beanie's knitting | `src/people/clothMaterial.ts` |
| How wolves behave | `src/creatures/Wolves.ts` |
| How wolves look and move | `src/creatures/wolfModel.ts`, `src/creatures/WolfAnimator.ts` |
| Wounds, bleeding and dying | `health` in `src/config/`, `src/player/Condition.ts` |
| Bandages and first aid kits | `src/items/Medicine.ts`, models in `src/world/props/goods.ts` |
| Body heat, wet clothes, wind | `cold` in `src/config/`, `src/player/Cold.ts` |
| Frost and red at the edges of the view | `src/ui/Vignette.ts` |
| Blood: hits, trails, pools | `src/render/Blood.ts`, `blood` in `src/config/` |
| Lying down: speed, how long C is held, camera, how well it hides you | `player.crawlSpeed`, `player.proneHold`, `camera.prone`, `senses.proneHides` and `coverHides` in `src/config/`; crawl, twist and roll in `src/player/Prone.ts` |
| Coughing fits: how often, how many at once | `coughs`, `coughsAtOnce` in `zombies`, `src/config/creatures.ts`; the movement is `src/creatures/cough.ts`, the sound `retch` in `src/audio/throat.ts` |
| Zombie growls and screams | `growl`, `roar`, `shriek` in `src/audio/throat.ts`; how often in `zombies.screams` and `screamGap` |
| Where sounds are heard from: direction, distance, walls | `src/audio/Space.ts` |
| How zombies walk, run and flail | `src/creatures/ZombieAnimator.ts`; see a stride with `tools/gait.js` |
| How hard each weapon hits: knock-back, jolt, thump, blood, limbs, doors | `impact` in `src/config/`, one row a weapon; `src/combat/impact.ts`. `tools/hits.js` measures it, `tools/duel.js` tries whole fights |
| What a blow does to a body: limbs, wounds, recoil | `gore` in `src/config/`; `src/combat/wounds.ts`, `src/people/limbs.ts`, `src/people/Jolt.ts` (the whole body), `src/people/Flinch.ts` (the part that was hit), `src/render/Limbs.ts` |
| The camera with his back to a wall or a cliff: how steep a hill it rises over (`climbs`), how close it may come (`nearest`) | `camera` in `src/config/picture.ts`, `squeezed` and `stayInFront` in `src/render/CameraRig.ts` |
| Reticle for each gun | `src/ui/AimDot.ts` |
| How guns are held lying down | `Lying` in `src/gear/holds.ts` |
| Weapons list and key order | `src/ui/WeaponBar.ts`, `src/gear/Loadout.ts`; how long a gun stays out: `player.gunStaysUp`, `gunStaysOut` |
| Rounds in the gun | `src/ui/ShellCount.ts` |
| Health and warmth marks, and the compass | `src/ui/Vitals.ts`, `src/ui/Compass.ts`; sizes and colours in `src/ui/style.css` |
| Slow things made on other threads while the game runs: sounds, people's bodies | `src/workshop/` (`jobs.ts` is what it can make) |
| The ring while the page loads, and what it waits for | `src/ui/Loading.ts`, `loading` in `src/main.ts`, `src/start.ts`; `#loading` in `index.html` and `src/ui/style.css` |
| How long until he jumps, and how the helicopter comes in | `drop.pass` in `src/config/mission.ts` |
| Birds: how many, how often they call | `birds` in `src/config/`, `src/creatures/Birds.ts`, `src/creatures/birdModel.ts` |
| What can be vaulted | `vault` in `src/world/props/catalog.ts` |
| Picking up and putting down | `src/items/Gather.ts` |
| Which swing suits which prop | `chop` in `src/world/props/catalog.ts` |
| Movement rules and collisions | `src/player/Player.ts` |
| Light, fog and colour of each mood | `src/render/Atmosphere.ts` |
| Length of a day, sunrise, sun height | `time` in `src/config/` |
| Which mood belongs to which hour | `src/render/DayCycle.ts` |
| Storms: strength, wind, sight | `FRONTS` in `src/render/Weather.ts` |
| How often storms come, lightning brightness | `weather` in `src/config/` |
| Clear nights under a yellow moon: how likely, how long | `moonlit` and `moonlitMinutes` in `weather`, `src/config/skies.ts`; the moon and wisps are drawn in `src/render/Sky.ts` |
| How winter deepens, great storms, how soon | `winter` in `src/config/`, `src/game/Winter.ts` |
| Rain and lightning | `src/render/Rain.ts`, `src/render/Lightning.ts` |
| Clouds, stars, aurora, sun and moon | `src/render/Sky.ts` |
| Leaves blowing by: how many, 0 for none | `leaves` in `src/config/picture.ts`; `src/render/Leaves.ts` |
| What his hands do: take, drop, feed fires, flares, torch, number keys | `src/game/hands.ts` |
| Blows landing: sounds, the catch, breaking glass and doors | `src/game/blows.ts` |
| Camera angle and following | `src/render/CameraRig.ts` |
| Sound of each area | `src/audio/soundscapes.ts` |
| The sound of fire | `src/audio/FireBed.ts`, and `crackle`, `pop`, `flare` in `src/audio/Foley.ts` |
| Wind layers, footstep surfaces | `src/audio/Wind.ts`, `src/audio/Footsteps.ts` |
| Aim dot: size, when it turns from black to white | `aimDot` in `src/config/` |
| Sharpness against frame rate | `src/render/AdaptiveResolution.ts` |
| Film grading | `src/render/Renderer.ts` |

Trees fall into logs. Big logs are cut into rounds, thin ones and brush split into kindling, and so do rounds.
Kindling gives a small fire a real boost and barely helps a big one; rounds are worth most once it is roaring. The
woodpile and flames show how much is left, and with enough logs a campfire grows into a bonfire that is brighter, warmer
and lasts longer. A fire within about three metres of a tree may set it alight, further for a bonfire, and that can
spread to a tree touching it. `World` remembers every
change, so felled trees stay felled when you come back.

`WorldGen` is a pure function of seed and position and knows nothing about rendering. `World` streams chunks around
the player and answers gameplay questions through `heightAt` and `siteAt`. `main.ts` only wires modules together.

In development the browser console has `blackfrost.goTo(x, z)` for jumping around the map.
