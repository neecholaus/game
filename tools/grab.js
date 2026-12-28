/**
 * Being lunged at: thrown from the front or behind, kicked off, or held. In the page, once a game has begun:
 * const G = await import('/tools/grab.js'); G.place(blackfrost); await G.shots(blackfrost, { from: 0, press: 0.3 })
 */
import { sheet } from '/tools/jumps.js';

/** Somewhere open, by day, with nobody else about. */
export function place(B) {
  window.requestAnimationFrame = () => 0;
  for (const z of [...B.zombies.list]) B.zombies.remove(z);
  B.zombies.scan = () => {}; B.wolves.held = true; B.CONFIG.grazers.enabled = false; B.clock.hour = 12; B.applyMood(B.MOODS.noon);
  B.input.takeLook = () => ({ x: 0, y: 0 });
  step(B, 60);
}
export function step(B, n, ...keys) { for (let i = 0; i < n; i++) { B.input.held.clear(); keys.forEach((k) => B.input.held.add(k)); B.update(1 / 60); } }

/** One of them `far` metres off, `from` radians round from the way he faces, after him. */
export function bring(B, from = 0, far = 4, fast = true) {
  const P = B.player, a = P.heading + from, z = B.zombies.bring(`+t${Math.random()}`, P.position.x + Math.sin(a) * far, P.position.z + Math.cos(a) * far, a + Math.PI, 1, 0, Math.random);
  Object.assign(z, { fast, thaw: 1, roused: 90, notice: 1, goal: { x: P.position.x, z: P.position.z } }); z.turnTo('chase');
  return z;
}

/** What happens when F is pressed `press` seconds into the lunge (null: never), and then every `tap` seconds while held. */
export function run(B, { from = 0, far = 4, fast = true, press = 0.3, tap = null, crawls = false, others = 0, seconds = 5, each = null } = {}) {
  const P = B.player, z = bring(B, from, far, fast), said = [], hp = B.condition.health; P.stamina.refill(); B.zombies.slipping = 0;
  if (crawls) { z.crawls = true; z.lying = 1; }
  for (let i = 0; i < others; i++) bring(B, from + 0.5 + i * 0.4, far + 0.6 + i * 0.3, fast);
  let was = '', done = false, since = 0;
  for (let i = 0; i < seconds * 60; i++) {
    if (!done && press !== null && z.mood === 'lunge' && z.time >= press) { B.input.pressed.add('KeyF'); done = true; }
    if (tap && P.grabbed && (since += 1 / 60) >= tap) { since = 0; B.input.pressed.add('KeyF'); }
    step(B, 1);
    const now = `${z.mood}${z.rag ? (z.rising ? ' rising' : ' down') : ''}${P.grabbed ? ' HELD' : ''}${P.judo ? ' judo' : ''}`;
    if (now !== was) { said.push(`${(i / 60).toFixed(2)} ${now}`); was = now; }
    each?.(z, i);
  }
  const out = { said, lost: +(hp - B.condition.health).toFixed(3), far: +z.position.distanceTo(P.position).toFixed(2), harm: +z.health.toFixed(2) };
  B.condition.restore(1);
  return out;
}
/** Pictures of him every `every` frames from when `when` first holds. `eye` null is the game's own camera. */
export function shots(B, o = {}, { cols = 5, rows = 2, every = 5, when = (z, P) => P.judo, eye = [1.9, 3.2], fov = 42 } = {}) {
  const pic = sheet(B, cols, rows), P = B.player; let n = 0, start = null, look = null;
  document.getElementById('sheet').style.opacity = 1;
  const out = run(B, { ...o, each: (z, i) => {
    if (start === null && when(z, P)) { start = i; const h = P.heading + (eye?.[0] ?? 0); look = [P.position.clone(), h]; }
    if (start === null || n >= cols * rows || (i - start) % every) return;
    const [p, h] = look;
    if (eye) pic(n++, [p.x + Math.sin(h) * eye[1], p.y + 1.3, p.z + Math.cos(h) * eye[1]], [p.x, p.y + 0.75, p.z], fov); else pic(n++);
  } });
  return { ...out, n };
}
export const clear = (B) => { for (const z of [...B.zombies.list]) B.zombies.remove(z); document.getElementById('sheet')?.remove(); };
