// Try the gullies on foot and the jumps by snowmobile, a few at a time. In the page: const J = await import('/tools/jumps.js'); J.begin(blackfrost)
export function begin(B) {
  window.requestAnimationFrame = () => 0; B.save.write = () => true;
  for (let i = 0; i < 5; i++) B.update(1 / 60);
  B.input.pressed.add('KeyG');
  for (let i = 0; i < 40; i++) B.update(1 / 60);
  B.zombies.scan = () => {}; B.zombies.list.length = 0; B.wolves.held = true; B.CONFIG.grazers.enabled = false; B.clock.hour = 12;
  document.getElementById('hud').style.opacity = 0; B.rig.mode = 'look';
}

/** A page-sized sheet to put several pictures on. */
export function sheet(B, cols, rows) {
  let o = document.getElementById('sheet');
  if (!o) { o = document.createElement('canvas'); o.id = 'sheet'; o.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99'; document.body.append(o); }
  o.width = 1440; o.height = 860;
  const c = o.getContext('2d'), cv = B.gl.domElement;
  return (i, from, to, fov = 50) => {
    const cam = B.rig.camera;
    if (from) { cam.position.set(...from); cam.lookAt(...to); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); B.world.cull(cam); }
    B.render();
    const w = 1440 / cols, h = 860 / rows, sw = Math.min(cv.width, (cv.height * w) / h), sh = (sw * h) / w;
    c.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w, h);
  };
}

/** Walk from one end of a gully to the other. */
export function walk(B, g) {
  const P = B.player, cr = B.world.gen.crags, s = cr.on(g, 2, 0);
  B.goTo(s.x, s.z);
  for (let k = 0; k < 5; k++) B.update(1 / 60);
  let a = 2, far = 0, since = 0, n = 0;
  for (; n < 2100; n++) {
    const f = cr.foot(g, P.position.x, P.position.z);
    if (f) a = f.along;
    if (a > far + 0.5) { far = a; since = n; }
    if (a > g.long - 3 || n - since > 160) break;
    const t = cr.on(g, Math.min(g.long, a + 3), 0), h = Math.atan2(t.x - P.position.x, t.z - P.position.z);
    P.update({ x: Math.sin(h), z: Math.cos(h), run: false, swing: false, press: false, raise: false, aim: { heading: h, pitch: 0 } }, 1 / 30);
    if (n % 20 === 0) B.world.update(P.position.x, P.position.z);
  }
  return `got ${far.toFixed(0)} of ${g.long} m`;
}

/** Full throttle at a jump from `back` metres off. */
export function ride(B, l, back = 45, seen = null) {
  const m = B.garage.list[0], s = Math.sin(l.heading), c = Math.cos(l.heading), x = l.x - s * back, z = l.z - c * back;
  B.goTo(l.x, l.z);
  for (let k = 0; k < 6; k++) B.world.update(l.x, l.z);
  Object.assign(m, { settled: true, running: true, fuel: 1, plug: true, buried: false, heading: l.heading, airborne: false, lift: 0, gear: 0 });
  m.position.set(x, B.world.heightAt(x, z), z); m.velocity.set(0, 0, 0); m.lay(1);
  let air = 0, from = null, to = null, fast = 0, hit = 0, hard = 0, high = 0;
  const on = m.onLand; m.onLand = (h) => { hard = Math.max(hard, h); };
  for (let n = 0; n < 840; n++) {
    const was = m.airborne, off = ((l.heading - m.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI, aside = (m.position.x - l.x) * c - (m.position.z - l.z) * s;
    if (m.speed > B.CONFIG.snowmobile.gears[m.gear].top * 0.8) m.shift(1);
    hit = Math.max(hit, m.update({ throttle: 1, steer: Math.max(-1, Math.min(1, off * 3 - aside * 0.15)) }, 1 / 60));
    if (n % 15 === 0) B.world.update(m.position.x, m.position.z);
    const u = (m.position.x - l.x) * s + (m.position.z - l.z) * c;
    if (m.airborne) { air++; if (from === null) { from = u; fast = Math.hypot(m.velocity.x, m.velocity.z); } high = Math.max(high, m.position.y - B.world.heightAt(m.position.x, m.position.z)); } else if (was && to === null) to = u;
    seen?.(m, u, n);
    if (u > l.clear) break;
    if (n === 839) to = `stopped at ${u.toFixed(0)}`;
  }
  m.onLand = on;
  const say = (v) => v?.toFixed?.(1) ?? v;
  return `${say(fast)} m/s, flew ${say(from)} to ${say(to)} m, ${(air / 60).toFixed(2)} s, ${say(high)} m up, landed at ${say(hard)}, struck ${say(hit)}${l.over ? `, far edge at ${say(l.clear - 14)}` : ''}`;
}
