# Blackfrost

A small survival game set in a frozen, procedurally generated Alaska. Built with Three.js, TypeScript and Vite.

    npm install
    npm run dev

Open http://localhost:5173. Add `?seed=anything` for a different world.

| Key | Action |
| --- | --- |
| WASD / arrows | Move, relative to the camera |
| Shift | Run |
| Click, or hold the left button | Swing the axe. A full blow needs you standing still; on the move it is quick and weak |
| Right click, held | Zoom in, with a slower, finer look |
| Space | Vault a log, rock or stump in front of you, or hop if there is nothing there |
| R | Build a fire from two kindling, or feed the one beside you |
| T | Light a kindling at a fire to carry as a torch, or put it out. One hand means weak swings only |
| G | Take what the prompt names. Log rounds are carried in both arms, so no running or swinging |
| X | Put down what you are carrying |
| G at a door | Open or close it |
| R at a stove | Light it or add wood. It needs kindling to start, then takes logs |
| Walk into a round | Tip it over and roll it along. It runs away on its own down a slope |
| I or Tab | Open or close your pack |
| Mouse, or Q and E | Look around, in mouse look |
| F | Switch between follow camera and mouse look, where you face the way the camera does (Esc frees the cursor) |
| Scroll | Zoom |
| M | Map |
| N | Sound on or off |
| ` | Tuning panel |

Plans and reminders are in [TASKS.md](TASKS.md).

## Where things live

| To change | Edit |
| --- | --- |
| Any number: speeds, camera, density, world size | `src/config.ts` |
| Shape of the land, rivers, lakes, sea | `src/world/WorldGen.ts` |
| What grows where, snow depth | `src/world/biomes.ts` |
| Add or resize a tree, rock or plant | `src/world/props/catalog.ts` |
| How snow, rock and ice look | `src/world/terrainMaterial.ts` |
| Outfit, colours and body shape | `src/player/survivor.ts` |
| Walk, run and idle motion | `src/player/Animator.ts` |
| Axe swing poses and timing | `src/player/AxeSwing.ts` |
| Items, their weight, what can be stowed | `src/items/items.ts` |
| Hits to fell a tree and what it gives | `src/world/Woodcutting.ts` |
| Fires: fuel, light, what frightens wolves | `fire` in `src/config.ts`, `src/world/Fires.ts` |
| How many shelters, and how far apart | `shelters` in `src/config.ts` |
| Cabin size, door, windows, furniture positions | `src/world/shelters/layout.ts` |
| How the cabin and stove look | `src/world/shelters/cabinModel.ts` |
| Light through doors and windows | `src/render/shelterLight.ts` |
| Over-the-shoulder camera indoors | `camera.indoors` in `src/config.ts` |
| Stove burn time and glow | `stove` in `src/config.ts` |
| Rolling rounds: push speed, grip, top speed | `rolling` in `src/config.ts`, `src/world/Rolling.ts` |
| Trees catching fire | `wildfire` in `src/config.ts`, `src/world/Wildfire.ts` |
| How flames and embers look | `src/render/flame.ts`, `src/render/embers.ts` |
| Woodpiles at each stage of a fire | `buildCampfire` in `src/world/props/wood.ts` |
| The torch | `src/items/Torch.ts` |
| How wolves behave | `src/creatures/Wolves.ts` |
| How wolves look and move | `src/creatures/wolfModel.ts`, `src/creatures/WolfAnimator.ts` |
| Health and blacking out | `health` in `src/config.ts`, `src/player/Condition.ts` |
| What can be vaulted | `vault` in `src/world/props/catalog.ts` |
| Picking up and putting down | `src/items/Gather.ts` |
| The backpack you find, where it lies | `src/items/Pickups.ts` |
| Which swing suits which prop | `chop` in `src/world/props/catalog.ts` |
| Movement rules and collisions | `src/player/Player.ts` |
| Light, fog and colour of each mood | `src/render/Atmosphere.ts` |
| Length of a day, sunrise, sun height | `time` in `src/config.ts` |
| Which mood belongs to which hour | `src/render/DayCycle.ts` |
| Storms: strength, wind, sight | `FRONTS` in `src/render/Weather.ts` |
| How often storms come, lightning brightness | `weather` in `src/config.ts` |
| Rain and lightning | `src/render/Rain.ts`, `src/render/Lightning.ts` |
| Clouds, stars, aurora, sun and moon | `src/render/Sky.ts` |
| Camera angle and following | `src/render/CameraRig.ts` |
| Sound of each area | `src/audio/soundscapes.ts` |
| The sound of fire | `src/audio/FireBed.ts`, and `crackle`, `pop`, `flare` in `src/audio/Foley.ts` |
| Wind layers, footstep surfaces | `src/audio/Wind.ts`, `src/audio/Footsteps.ts` |
| Sharpness against frame rate | `src/render/AdaptiveResolution.ts` |
| Film grading | `src/render/Renderer.ts` |

Trees fall into logs. Big logs are cut into rounds, thin ones and brush split into kindling, and so do rounds.
Kindling gives a small fire a real boost and barely helps a big one; rounds are worth most once it is roaring. The
woodpile and flames show how much is left, and with enough logs a campfire grows into a bonfire that is brighter, warmer
and lasts longer. A fire within about three metres of a tree may set it alight, further for a bonfire, and that can
spread to a tree touching it. `World` remembers every
change, so felled trees stay felled when you come back, until the page reloads.

`WorldGen` is a pure function of seed and position and knows nothing about rendering. `World` streams chunks around
the player and answers gameplay questions through `heightAt` and `siteAt`. `main.ts` only wires modules together.

In development the browser console has `blackfrost.goTo(x, z)` for jumping around the map.
