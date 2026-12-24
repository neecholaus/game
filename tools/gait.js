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
  const film = (who, heading, every, round = 1.2, away = 3, up = 1.5) => {
    for (let i = 0; i < 8; i++) {
      step(every);
      const cam = B.rig.camera, f = who.position, h = heading() + round, x = f.x + Math.sin(h) * away, z = f.z + Math.cos(h) * away;
      cam.position.set(x, B.world.heightAt(x, z) + (who.low > 0.5 ? up : 1.2), z); cam.fov = 45; cam.lookAt(f.x, f.y + (who.low > 0.5 ? 0.25 : 0.9), f.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); B.render();
      const from = document.querySelector('canvas:not(#gait)'), s = from.height * 0.9, w = s * 0.75;
      ink.drawImage(from, (from.width - w) / 2, from.height * 0.05, w, s, (i % 4) * 300, Math.floor(i / 4) * 400, 300, 400);
    }
  };
  /** The view swung round him by `turn` in eight steps while the player lies or stands still, seen from a fixed side. */
  const sweep = (turn, round = 1.3, up = 1.6, away = 2.8) => {
    const cam = B.rig.camera, gaps = [];
    for (let i = 0; i < 8; i++) {
      for (let n = 0; n < 45; n++) { B.rig.aim += turn / 360; step(1); }
      const f = P.position, h = P.heading + round, x = f.x + Math.sin(h) * away, z = f.z + Math.cos(h) * away, was = [cam.position.clone(), cam.quaternion.clone(), cam.fov];
      cam.position.set(x, B.world.heightAt(x, z) + up, z); cam.fov = 45; cam.lookAt(f.x, f.y + 0.25, f.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); B.render();
      const from = document.querySelector('canvas:not(#gait)'), s = from.height * 0.9, w = s * 0.75;
      ink.drawImage(from, (from.width - w) / 2, from.height * 0.05, w, s, (i % 4) * 300, Math.floor(i / 4) * 400, 300, 400);
      cam.position.copy(was[0]); cam.quaternion.copy(was[1]); cam.fov = was[2]; cam.updateProjectionMatrix();
      gaps.push(clear());
    }
    return gaps;
  };
  /** How far each joint is above the snow, in centimetres. */
  const clear = () => Object.fromEntries(['hips', 'shinL', 'shinR', 'footL', 'footR', 'foreL', 'foreR', 'handL', 'handR', 'head'].map((k) => {
    const e = P.rig.bones[k].matrixWorld.elements;
    return [k, Math.round((e[13] - B.world.heightAt(e[12], e[14])) * 100)];
  }));
  /**
   * How he holds a gun lying down, looking `turns` (radians, left is positive) and `tilts` up from where he lies. Top row lowered,
   * bottom row raised. Gives how many degrees the barrel is off the look, and in
   * centimetres how far his right hand is from the grip and that elbow is above the snow.
   */
  const guns = (id, turns = [0, 0.6, 1.4, -1.4], tilts = [0, 0, 0, 0], round = 1.2, up = 0.8, away = 3.1) => {
    for (const z of [...Z.list]) Z.remove(z);
    Z.slipping = 1e9; B.rig.mode = 'look';
    if (!P.prone) { P.lieDown(); step(60); }
    B.loadout.load({ owned: ['axe', 'rifle', 'shotgun', 'pistol'], chosen: id });
    B.goTo(P.position.x + 6, P.position.z + 4); B.rig.focus && step(30); if (!P.prone) { P.lieDown(); step(60); }
    const cam = B.rig.camera, out = [], base = P.heading, V = cam.position.constructor;
    for (let i = 0; i < 8; i++) {
      B.input.aiming = false; B.rig.aim += Math.atan2(Math.sin(base + turns[i % 4] - B.rig.heading), Math.cos(base + turns[i % 4] - B.rig.heading)); B.rig.tilt = tilts[i % 4];
      P.wantGun(); step(i % 4 ? 90 : 160); P.wantGun(); step(60);
      if (i > 3) { B.input.aiming = true; step(80); }
      const gear = P.animator.gear, model = gear.models[id], dir = new V(0, 0, 1).transformDirection(model.matrixWorld), look = cam.getWorldDirection(new V());
      const off = (a, b) => Math.round((Math.atan2(Math.sin(a - b), Math.cos(a - b)) * 180) / Math.PI);
      out.push({ raise: +P.raise.toFixed(1), body: off(P.heading, base), side: off(Math.atan2(dir.x, dir.z), B.rig.heading), rise: off(Math.asin(dir.y), Math.asin(look.y)), true: Math.round((dir.angleTo(P.aimDir) * 180) / Math.PI) });
      const arms = P.animator.arms, { grip } = B.GEAR[id], elbow = P.rig.bones.foreR.matrixWorld.elements;
      Object.assign(out[i], { hand: Math.round(arms.palm('R').distanceTo(grip.clone().applyQuaternion(model.quaternion).add(model.position)) * 100), elbow: Math.round((elbow[13] - B.world.heightAt(elbow[12], elbow[14])) * 100) });
      const was = [cam.position.clone(), cam.quaternion.clone(), cam.fov], f = P.position, h = B.rig.heading + round, x = f.x + Math.sin(h) * away, z = f.z + Math.cos(h) * away;
      const seen = P.rig.object.visible; P.rig.object.visible = true;
      cam.position.set(x, Math.max(B.world.heightAt(x, z) + 0.25, f.y + up), z); cam.fov = 45; cam.lookAt(f.x + Math.sin(P.heading) * 0.35 + Math.sin(B.rig.heading) * 0.4, f.y + 0.3, f.z + Math.cos(P.heading) * 0.35 + Math.cos(B.rig.heading) * 0.4); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); B.render();
      const from = document.querySelector('canvas:not(#gait)'), s = from.height * 0.9, w = s * 0.75;
      ink.drawImage(from, (from.width - w) / 2, from.height * 0.05, w, s, (i % 4) * 300, Math.floor(i / 4) * 400, 300, 400);
      P.rig.object.visible = seen; cam.position.copy(was[0]); cam.quaternion.copy(was[1]); cam.fov = was[2]; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    }
    B.input.aiming = false; B.rig.tilt = 0; step(200);
    return out;
  };
  return {
    step, film, sweep, clear, guns,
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
