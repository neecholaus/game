/** A coughing fit from the side, one row for each kind asked for. `cough(B, [0, 3])` */
import { sheet } from '/tools/jumps.js';
export function cough(B, looks = [0, 3], { cols = 6, away = 2.7, round = 1.1 } = {}) {
  const Z = B.zombies, P = B.player, pic = sheet(B, cols, looks.length), heard = [], was = Z.onSound, out = [];
  Z.scan = () => {}; Z.onSound = (...a) => { heard.push(a[0]); was(...a); };
  const step = (n) => { for (let i = 0; i < n; i++) { B.condition.restore(1); B.cold.heat = 1; B.update(1 / 60); } };
  looks.forEach((look, row) => {
    for (const z of [...Z.list]) Z.remove(z);
    const h = B.rig.heading, z = Z.bring('+c' + Math.random(), P.position.x + Math.sin(h) * 14, P.position.z + Math.cos(h) * 14, h, look, 0, Math.random);
    z.thaw = 1; z.roused = 1e4; z.stands = 0; z.coughsIn = 1e9; step(90); z.coughsIn = 0; const from = z.position.clone(); let slowest = 0;
    for (let i = 0; i < cols; i++) {
      for (let k = 0; k < Math.round(264 / cols); k++) { const t = performance.now(); step(1); slowest = Math.max(slowest, performance.now() - t); }
      const f = z.position, a = z.heading + round, x = f.x + Math.sin(a) * away, w = f.z + Math.cos(a) * away;
      pic(row * cols + i, [x, B.world.heightAt(x, w) + 1.25, w], [f.x, f.y + 0.8, f.z], 42);
    }
    out.push({ moved: +z.position.distanceTo(from).toFixed(2), still: z.cough, slowest: +slowest.toFixed(1), mood: z.mood });
  });
  Z.onSound = was;
  return { out, heard: heard.join(' ') };
}
