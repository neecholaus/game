# Blackfrost

A small survival game set in a frozen, procedurally generated Alaska. Built with Three.js, TypeScript and Vite.

    npm install
    npm run dev

Open http://localhost:5173. Add `?seed=anything` for a different world.

| Key | Action |
| --- | --- |
| WASD / arrows | Move, relative to the camera |
| Shift | Run |
| Click, or hold Space | Swing the axe. A full blow needs you standing still; on the move it is quick and weak |
| G | Take what the prompt names. Log rounds are carried in both arms, so no running or swinging |
| X | Put down what you are carrying |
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
| Picking up and putting down | `src/items/Gather.ts` |
| The backpack you find, where it lies | `src/items/Pickups.ts` |
| Which swing suits which prop | `chop` in `src/world/props/catalog.ts` |
| Movement rules and collisions | `src/player/Player.ts` |
| Light, fog and weather moods | `src/render/Atmosphere.ts` |
| Clouds, stars, aurora, sun and moon | `src/render/Sky.ts` |
| Camera angle and following | `src/render/CameraRig.ts` |
| Sound of each area | `src/audio/soundscapes.ts` |
| Wind layers, footstep surfaces | `src/audio/Wind.ts`, `src/audio/Footsteps.ts` |
| Sharpness against frame rate | `src/render/AdaptiveResolution.ts` |
| Film grading | `src/render/Renderer.ts` |

Trees fall into logs. Big logs are cut into rounds, thin ones and brush split into kindling. `World` remembers every
change, so felled trees stay felled when you come back, until the page reloads.

`WorldGen` is a pure function of seed and position and knows nothing about rendering. `World` streams chunks around
the player and answers gameplay questions through `heightAt` and `siteAt`. `main.ts` only wires modules together.

In development the browser console has `blackfrost.goTo(x, z)` for jumping around the map.
