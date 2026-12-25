/** How it looks along each raised gun. Start with begin(B) from shoulder.js. `sights(B, framings)` draws a row per framing. */
import { sheet } from '/tools/jumps.js';
export function sights(B, framings, guns = ['pistol', 'shotgun', 'machinegun']) {
  const pic = sheet(B, guns.length, framings.length), out = [];
  const run = (n) => { for (let i = 0; i < n; i++) { B.cold.heat = 1; B.condition.restore(1); B.update(1 / 60); } };
  for (const g of guns) { B.loadout.gain(g); B.guns[g].reset?.(6); }
  B.input.takeLook = () => ({ x: 0, y: 0 });
  guns.forEach((g, i) => {
    B.input.aiming = false; run(30); B.loadout.put(g); run(120);
    framings.forEach((f, j) => { Object.assign(B.CONFIG.camera.sights, f); B.input.aiming = true; run(110); pic(j * guns.length + i); out.push(`${B.loadout.inHand} raised ${B.player.raise.toFixed(1)}`); });
  });
  B.input.aiming = false;
  return out.join(', ');
}
