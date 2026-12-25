// Open the weapon wheel with everything on it: const W = await import('/tools/wheel.js'); await W.show(blackfrost, 70, 45)
import { begin } from '/tools/jumps.js';
export async function show(B, dx = 0, dy = 0) {
  begin(B); B.goTo(739, 451.5);
  document.getElementById('hud').style.opacity = 1;
  const run = (n) => { for (let i = 0; i < n; i++) { B.cold.heat = 1; B.condition.restore(1); B.update(1 / 60); } };
  for (const g of ['axe', 'bow', 'shotgun', 'pistol', 'rifle', 'machinegun']) B.loadout.gain(g, false);
  for (const [k, n] of Object.entries({ arrow: 30, shells: 20, bullets: 20, flare: 4, molotov: 2, cartridges: 9, belt: 60 })) B.bag.stow(k, n);
  B.input.pressed.add('Digit3'); run(80);
  B.input.pressed.add('Tab'); B.input.held.add('Tab'); run(12);
  B.input.nudge.x = dx; B.input.nudge.y = dy; run(1);
  await new Promise((r) => setTimeout(r, 400));
  B.render();
}
