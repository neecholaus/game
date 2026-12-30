/** Loading a gun, seen as it is played. `film(B, 'pistol', { frames, empty })` draws one reload as a sheet of pictures; `stages(B, id)` lists when each sound plays. */
import { sheet } from '/tools/jumps.js';
const quiet = (B) => { B.clock.hour = 12; B.applyMood(B.MOODS.noon); B.CONFIG.hordes.enabled = B.CONFIG.underfoot.enabled = false; B.herd.update = () => {}; };
const run = (B, n) => { for (let i = 0; i < n; i++) { B.cold.heat = 1; B.condition.restore(1); B.update(1 / 60); } };
const AMMO = { shotgun: 'shells', pistol: 'bullets', ar15: 'cartridges', machinegun: 'belt' };
export function ready(B, id, left = 0) {
  quiet(B); B.loadout.gain(id); B.bag.stow(AMMO[id], 60, true);
  B.input.aiming = false; B.loadout.put(id); run(B, 150);
  B.guns[id].reset(left); run(B, 20);
}
export function film(B, id, { frames = 12, columns = 6, left = 0, seconds, keys, wide = false } = {}) {
  ready(B, id, left);
  if (keys) keys(B);
  const gun = B.guns[id], long = seconds ?? gun.numbers.loadSeconds * (id === 'shotgun' ? 3 : 1.08), pic = (wide ? sheet : close)(B, columns, Math.ceil(frames / columns));
  B.input.pressed.add('KeyR'); run(B, 1);
  for (let i = 0; i < frames; i++) { pic(i); run(B, Math.round((long * 60) / frames)); }
  return `${id}: ${gun.loaded} in it, ${gun.loading ? 'still loading' : 'done'}`;
}
/** Like `sheet`, but only the part of the view round him, as large as it will go. */
function close(B, cols, rows) {
  sheet(B, cols, rows);
  const o = document.getElementById('sheet'), c = o.getContext('2d'), cv = B.gl.domElement;
  return (i) => {
    B.render();
    c.filter = 'brightness(1)'; const w = o.width / cols, h = o.height / rows, at = B.player.position.clone().setY(B.player.position.y + 1).project(B.rig.camera), sh = cv.height * 0.56, sw = (sh * w) / h;
    c.drawImage(cv, ((at.x + 1) / 2) * cv.width - sw * 0.5, Math.min(cv.height - sh, ((1 - at.y) / 2) * cv.height - sh * 0.5), sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w, h);
  };
}
/** When each sound starts and each magazine lands, in seconds from pressing R. */
export function stages(B, id, left = 0) {
  ready(B, id, left);
  const gun = B.guns[id], said = [], was = gun.onHandling, land = B.magazines.onLand; let t = 0;
  gun.onHandling = (w) => { said.push(`${t.toFixed(2)} ${w}`); was(w); };
  B.magazines.onLand = (at, ...r) => { said.push(`${t.toFixed(2)} lands ${at.distanceTo(B.player.position).toFixed(1)} m off`); land(at, ...r); };
  gun.reload();
  for (; t < 6 && (t < 0.1 || !gun.idle); t += 1 / 60) run(B, 1);
  gun.onHandling = was; B.magazines.onLand = land;
  return `${id} ${t.toFixed(2)} s, ${gun.loaded} in it: ${said.join(', ')}`;
}
