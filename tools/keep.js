/** Is a run the same after the page is loaded again? `before` plays a moment and notes how things stand; reload; press Continue; `after` compares. */
import { land } from './lab.js';
const step = (B, n) => { for (let i = 0; i < n; i++) { B.condition.restore(); B.update(1 / 60); } };
export const state = (B) => {
  const p = B.player.position, r = (n) => Math.round(n * 10) / 10, l = B.mission.lab?.plan;
  return {
    seed: B.world.gen.seedText, at: [r(p.x), r(p.z)], phase: B.drop.phase, mission: B.mission.phase, lasted: r(B.mission.lasted / 60), lab: l && [r(l.x), r(l.z)], labLevel: l && r(B.world.gen.sample(l.x, l.z).height),
    shelters: B.world.shelters.list.length, crate: [r(B.crate.position.x), r(B.crate.position.z), B.crate.landed], inCrate: B.crate.trunk.list.map((i) => i.key), guns: [...B.loadout.owned].sort(), shotgun: B.guns.shotgun.loaded, bag: JSON.stringify(B.bag.save()),
    team: B.mission.team.names, machine: B.garage.list.filter((m) => m.n === -1).map((m) => [r(m.position.x), r(m.position.z), r(m.fuel)]), weather: B.weather.kind, hour: r(B.clock.hour), trees: B.world.propsNear(p.x, p.z, 40).filter((t) => t.radius > 0).length, notes: B.mission.notes[0],
  };
};
/** To the ground, a few things out of the crate, a tree felled, and into the lab if asked. */
export function before(B, lab = false) {
  land(B); let n = 0; while (!B.crate.landed && n++ < 900) step(B, 1);
  const c = B.crate.position; B.goTo(c.x + Math.sin(B.crate.heading) * 1.5, c.z + Math.cos(B.crate.heading) * 1.5); B.rig.snapTo(B.player.position, B.crate.heading + Math.PI); step(B, 20);
  B.input.held.add('KeyG'); B.input.pressed.add('KeyG'); step(B, 200); B.input.held.delete('KeyG'); step(B, 60);
  const p = B.player.position, t = B.world.propsNear(p.x, p.z, 38).find((q) => ['spruce', 'spruceTall', 'aspen', 'maple', 'birch', 'larch'].includes(q.kind));
  if (t) { for (let i = 0; i < 12 && B.world.propsNear(t.x, t.z, 2).includes(t); i++) { B.wood.hit(t, p.clone().set(t.x + 0.2, t.y + 0.9, t.z), 1, 1); step(B, 2); } step(B, 500); }
  if (lab) { const i = B.mission.lab.toWorld(0.6, 0.6); B.goTo(i.x, i.z); step(B, 60); }
  return state(B);
}
