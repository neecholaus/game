/**
 * The same few views timed the same way, to compare two versions of the game:
 *   const { spots } = await import('/tools/spots.js'); await spots(blackfrost)
 * Gives milliseconds a picture, how many draws, and thousands of triangles. Uses seed s3.
 */
import { bench } from './costs.js';
export async function spots(B, ratio = 1.75) {
  window.requestAnimationFrame = () => 0; B.save.write = () => true; B.weather.hold('clear'); B.clock.hour = 13; B.wolves.held = true;
  for (let i = 0; i < 5; i++) B.update(1 / 60);
  B.input.pressed.add('KeyG'); for (let i = 0; i < 30; i++) B.update(1 / 60);
  B.zombies.scan = () => {}; for (const z of [...B.zombies.list]) B.zombies.remove(z);
  B.sizeTo(1512, 860, ratio); B.rig.mode = 'look';
  const { draw, think } = bench(B), out = {};
  const at = async (x, z, h) => { B.goTo(x, z); B.player.heading = h; B.rig.aim = h + Math.PI; await think(70); };
  const note = async (name) => { const d = await draw(60); out[name] = [+d.all.toFixed(1), d.calls, Math.round(d.tris / 1000)]; };
  B.goTo(844, 623); await think(70);
  const elk = B.grazers.list.slice(0, 6), own = B.grazers.update; B.CONFIG.grazers.enabled = true;
  B.grazers.update = () => {};
  const stand = (d) => { const h = 0.5; elk.forEach((g, i) => { const a = h + (i / 5 - 0.5) * Math.min(0.5, 6 / d), x = 739 + Math.sin(a) * d, z = 451.5 + Math.cos(a) * d, o = g.rig.object; o.visible = true; g.rig.detail?.(d); o.position.set(x, B.world.heightAt(x, z), z); }); B.update(1 / 60); };
  const away = () => elk.forEach((g) => { g.rig.object.visible = false; });
  await at(739, 451.5, 0.5); away(); await note('open'); stand(9); await note('open, 6 elk at 9 m'); stand(30); await note('open, 6 elk at 30 m'); away();
  await at(864, 416, 0.8); away(); await note('forest');
  const c = B.car.position; await at(c.x + 4.5, c.z + 4.5, -2.36); away(); await note('road, by the car');
  B.grazers.update = own;
  return out;
}
