/** A roll with each weapon out, a few moments of each in a row. const R = await import('/tools/roll.js'); R.rolls(blackfrost) after begin(B) from shoulder.js */
import { sheet } from '/tools/jumps.js';
export function rolls(B, gear = ['axe', 'pistol', 'shotgun', 'machinegun', 'bow'], at = [0.12, 0.3, 0.5, 0.7, 0.95], angle = 1.9, far = 3.2) {
  const pic = sheet(B, at.length, gear.length), P = B.player, I = B.input, out = [], home = P.position.clone();
  const run = (n, ...keys) => { for (let i = 0; i < n; i++) { I.held.clear(); keys.forEach((k) => I.held.add(k)); B.cold.heat = 1; B.condition.restore(1); B.update(1 / 60); } };
  I.takeLook = () => ({ x: 0, y: 0 });
  gear.forEach((g, row) => {
    P.stamina.refill(); B.goTo(home.x, home.z); B.loadout.gain(g); B.guns[g]?.reset?.(6); I.aiming = false; run(130);
    run(50, 'KeyW', 'ShiftLeft'); I.pressed.add('AltLeft'); run(1, 'KeyW', 'ShiftLeft');
    if (!P.dodge.now?.roll) return out.push(`${g}: no roll`);
    let least = 1, col = 0, up = null; I.aiming = true;
    for (let i = 0; i < 110; i++) {
      const d = P.dodge.now;
      if (d) least = Math.min(least, B.loadout.drawn);
      while (col < at.length && (d ? d.t : 1) >= at[col]) {
        const p = P.position, h = P.heading + angle, y = B.world.heightAt(p.x, p.z);
        pic(row * at.length + col++, [p.x + Math.sin(h) * far, y + 1.1, p.z + Math.cos(h) * far], [p.x, y + 0.6, p.z], 38);
      }
      if (up === null && !d && P.raise >= 1) up = i / 60;
      run(1);
    }
    I.aiming = false;
    out.push(`${g}: least drawn ${least.toFixed(2)}, ready ${B.loadout.ready}, aimed ${up?.toFixed(2)} s after setting off`);
  });
  return out.join('\n');
}
