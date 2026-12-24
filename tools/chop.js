/** Stand someone in front of him and swing the axe at them. Dev tool: `const c = await chop(blackfrost); c.swing(0.99, 40)`. */
export async function chop(B, gap = 1.35) {
  window.requestAnimationFrame = () => 0;
  const P = B.player, Z = B.zombies, home = B.home.plan, random = Math.random;
  B.CONFIG.wolves.enabled = false; Z.scan = () => {}; B.clock.hour = 11;
  B.goTo(home.x + 40, home.z + 30);
  B.rig.mode = 'look'; B.rig.tiltAim = 0;
  const run = (frames) => { for (let i = 0; i < frames; i++) { B.condition.restore(1); B.cold.heat = 1; B.update(1 / 60); } };
  B.loadout.gain('axe');
  run(90);
  document.querySelector('.help')?.classList.add('dim');
  const c = {
    foe: null,
    /** Clear the last one away and stand a new one in front of him. */
    stand(look = 0) {
      for (const z of [...Z.list]) Z.remove(z);
      B.blood.clear();
      const h = B.rig.heading, z = Z.bring('+chop' + Math.floor(random() * 1e6), P.position.x + Math.sin(h) * gap, P.position.z + Math.cos(h) * gap, h + Math.PI, look, 0, random);
      z.thaw = 1; z.roused = 90; Z.slipping = 1e9; c.foe = z;
      run(20);
      return z;
    },
    /** One swing. `luck` replaces every dice roll as the blow lands: 0 takes a limb, 0.99 does not. Then `after` frames more. */
    swing(luck, after = 0) {
      const strike = c.foe.onHit;
      c.foe.onHit = (blow) => { const r = Math.random; Math.random = () => luck; try { strike(blow); } finally { Math.random = r; } c.landed = true; };
      c.landed = false; B.input.chopping = true; B.update(1 / 60); B.input.chopping = false;
      let n = 0; while (!c.landed && n++ < 120) run(1);
      run(after); B.render(); c.foe.onHit = strike;
      return { landed: c.landed, frames: n, health: +c.foe.health.toFixed(2), mood: c.foe.mood, lost: [...c.foe.rig.lost], crawls: c.foe.crawls };
    },
    /** Look at them from the side, `away` metres off. */
    view(away = 2.6, up = 1.3, round = 1.3) {
      const h = B.rig.heading + round, cam = B.rig.camera, f = c.foe.position, x = f.x + Math.sin(h) * away, z = f.z + Math.cos(h) * away;
      cam.position.set(x, B.world.heightAt(x, z) + up, z); cam.fov = 45; cam.lookAt(f.x, f.y + 0.75, f.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); B.render();
    },
    run(frames) { run(frames); B.render(); },
  };
  return c;
}
