/** Several moments of a zombie's stride side by side. Dev tool: `(await gait(blackfrost)).zombie(true)`, then take a picture. */
export async function gait(B) {
  window.requestAnimationFrame = () => 0;
  const P = B.player, Z = B.zombies, home = B.home.plan;
  B.CONFIG.wolves.enabled = false; Z.scan = () => {}; B.clock.hour = 11;
  B.goTo(home.x + 40, home.z + 30);
  const step = (n) => { for (let i = 0; i < n; i++) { B.condition.restore(1); B.cold.heat = 1; B.update(1 / 60); } };
  let sheet = document.getElementById('gait');
  if (!sheet) { sheet = document.body.appendChild(document.createElement('canvas')); sheet.id = 'gait'; sheet.width = 1200; sheet.height = 800; sheet.style.cssText = 'position:fixed;left:0;top:0;width:100%;z-index:99'; }
  const ink = sheet.getContext('2d');
  /** Eight pictures `every` frames apart, from `round` radians off his front. */
  const film = (who, heading, every, round = 1.2, away = 3) => {
    for (let i = 0; i < 8; i++) {
      step(every);
      const cam = B.rig.camera, f = who.position, h = heading() + round, x = f.x + Math.sin(h) * away, z = f.z + Math.cos(h) * away;
      cam.position.set(x, B.world.heightAt(x, z) + 1.2, z); cam.fov = 45; cam.lookAt(f.x, f.y + 0.9, f.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); B.render();
      const from = document.querySelector('canvas:not(#gait)'), s = from.height * 0.9, w = s * 0.75;
      ink.drawImage(from, (from.width - w) / 2, from.height * 0.05, w, s, (i % 4) * 300, Math.floor(i / 4) * 400, 300, 400);
    }
  };
  return {
    step, film,
    /** One coming at him from `off` metres. */
    zombie(fast, every = 5, off = 26, round = 1.2) {
      for (const z of [...Z.list]) Z.remove(z);
      const h = B.rig.heading, z = Z.bring('+gait' + Math.random(), P.position.x + Math.sin(h) * off, P.position.z + Math.cos(h) * off, h + Math.PI, 0, 0, Math.random);
      z.fast = fast; z.thaw = 1; z.roused = 90; z.notice = 1; z.goal = { x: P.position.x, z: P.position.z }; z.turnTo('chase'); Z.slipping = 1e9;
      step(70); film(z, () => z.heading, every, round);
      return { speed: z.speed, mood: z.mood };
    },
  };
}
