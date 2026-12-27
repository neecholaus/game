/** The dead in motion, side by side. After begin(B) from shoulder.js. `rows` are lists of what each has lost and how it moves:
 *  film(B, [{ lost: ['shinL'], fast: false, style: 0 }], { every: 5, cols: 6, round: 1.2, away: 3 }) */
import { sheet } from '/tools/jumps.js';
export function film(B, rows, { every = 5, cols = 6, round = 1.2, away = 3, up = 1.1, settle = 100, mood = 'chase' } = {}) {
  const Z = B.zombies, P = B.player, pic = sheet(B, cols, rows.length), out = [];
  Z.scan = () => {}; Z.slipping = 1e9; B.CONFIG.wolves.enabled = false; B.CONFIG.falls.theirTrips = 0; B.input.takeLook = () => ({ x: 0, y: 0 });
  const step = (n) => { for (let i = 0; i < n; i++) { B.condition.restore(1); B.cold.heat = 1; B.update(1 / 60); } };
  rows.forEach((r, row) => {
    for (const z of [...Z.list]) Z.remove(z);
    const h = B.rig.heading, off = r.off ?? 24, z = Z.bring('+f' + Math.random(), P.position.x + Math.sin(h) * off, P.position.z + Math.cos(h) * off, h + Math.PI, r.look ?? row % 3, 0, Math.random);
    z.fast = r.fast ?? false; z.thaw = 1; z.roused = 1e4; z.notice = 1; z.goal = { x: P.position.x, z: P.position.z }; z.turnTo(mood);
    if (r.style !== undefined && z.animator.setStyle) z.animator.setStyle(r.style);
    for (const part of r.lost ?? []) z.rig.sever(part);
    if ((r.lost ?? []).some((p) => /shin|thigh/.test(p))) { z.crawls = true; z.lying = 1; }
    step(r.settle ?? settle); const from = z.position.clone(); let slip = 0;
    for (let i = 0; i < cols; i++) {
      step(every);
      const f = z.position, a = z.heading + round, x = f.x + Math.sin(a) * away, w = f.z + Math.cos(a) * away, low = z.lying ? 0.25 : 0.95;
      pic(row * cols + i, [x, B.world.heightAt(x, w) + up, w], [f.x, f.y + low, f.z], 38);
    }
    out.push(`${row}: ${(z.position.distanceTo(from) / ((cols * every) / 60)).toFixed(2)} m/s, ${z.mood}, arms ${z.arms}`);
  });
  return out.join('; ');
}
